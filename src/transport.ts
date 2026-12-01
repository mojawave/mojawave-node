/**
 * Low-level HTTP transport. Owns auth headers, retry/backoff, and translation of
 * HTTP errors into typed {@link MojaWaveError}s. Uses the global `fetch` (Node 18+).
 */

import {
  APIConnectionError,
  APITimeoutError,
  MojaWaveError,
  errorFromResponse,
} from "./errors.js";

export const DEFAULT_BASE_URL = "https://api.mojawave.com/v1";
const VERSION = "1.3.0";

export interface RateLimit {
  limit: number | null;
  remaining: number | null;
  reset: number | null;
}

export interface TransportOptions {
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
  userAgent?: string;
  /** Headers sent on every request (e.g. `X-MojaWave-On-Behalf-Of`). */
  defaultHeaders?: Record<string, string>;
}

interface RequestOptions {
  method: string;
  path: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
  /** Extra request headers, e.g. `Idempotency-Key`. */
  headers?: Record<string, string>;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class Transport {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly defaultHeaders: Record<string, string>;
  lastRateLimit: RateLimit | null = null;

  constructor(apiKey: string, options: TransportOptions = {}) {
    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeout = options.timeout ?? 30_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.userAgent = options.userAgent ?? `mojawave-node/${VERSION}`;
    this.defaultHeaders = { ...(options.defaultHeaders ?? {}) };
    if (typeof this.fetchImpl !== "function") {
      throw new MojaWaveError(
        "No fetch implementation available. Use Node 18+ or pass `fetch` in options.",
      );
    }
  }

  /** Perform a request and return the unwrapped `data` payload. */
  async request<T = unknown>(opts: RequestOptions): Promise<T> {
    const url = new URL(`${this.baseUrl}/${opts.path.replace(/^\/+/, "")}`);
    if (opts.query) {
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined) url.searchParams.set(k, v);
      }
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "X-API-Key": this.apiKey,
      Accept: "application/json",
      "User-Agent": this.userAgent,
    };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    Object.assign(headers, this.defaultHeaders);
    if (opts.headers) Object.assign(headers, opts.headers);

    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeout);
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          method: opts.method,
          headers,
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
          signal: controller.signal,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          throw new APITimeoutError(
            `Request to ${url.pathname} timed out after ${this.timeout}ms`,
          );
        }
        throw new APIConnectionError(
          `Could not reach MojaWave: ${(err as Error).message}`,
        );
      } finally {
        clearTimeout(timer);
      }

      this.lastRateLimit = parseRateLimit(response.headers);

      if (response.ok) {
        return this.unwrap<T>(response);
      }

      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < this.maxRetries) {
        attempt += 1;
        await sleep(this.backoff(response, attempt));
        continue;
      }

      throw await this.buildError(response);
    }
  }

  private async unwrap<T>(response: Response): Promise<T> {
    const text = await response.text();
    if (!text) return undefined as T;
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new MojaWaveError("MojaWave returned a non-JSON response", {
        statusCode: response.status,
        requestId: response.headers.get("X-Request-Id") ?? undefined,
      });
    }
    if (payload && typeof payload === "object" && "data" in payload) {
      return (payload as { data: T }).data;
    }
    return payload as T;
  }

  private async buildError(response: Response): Promise<MojaWaveError> {
    let code: string | undefined;
    let message = `HTTP ${response.status}`;
    let body: unknown;
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
        const obj = body as Record<string, unknown>;
        const nested =
          obj.error && typeof obj.error === "object"
            ? (obj.error as Record<string, unknown>)
            : obj;
        code = (nested.code as string) ?? (obj.code as string);
        message = (nested.message as string) ?? (obj.message as string) ?? message;
      } catch {
        message = text;
      }
    }

    return errorFromResponse(response.status, {
      code,
      message,
      requestId: response.headers.get("X-Request-Id") ?? undefined,
      response: body,
      retryAfter: this.retryAfter(response),
    });
  }

  private retryAfter(response: Response): number | undefined {
    const header = response.headers.get("Retry-After");
    if (header) {
      const n = Number(header);
      if (!Number.isNaN(n)) return n;
    }
    const reset = response.headers.get("X-RateLimit-Reset");
    if (reset) {
      const delta = Number(reset) - Math.floor(Date.now() / 1000);
      if (delta > 0) return delta;
    }
    return undefined;
  }

  private backoff(response: Response, attempt: number): number {
    const explicit = this.retryAfter(response);
    if (explicit !== undefined) return Math.min(explicit, 30) * 1000;
    // Exponential backoff with full jitter: base 500ms, capped at 8s.
    return Math.random() * Math.min(8000, 500 * 2 ** attempt);
  }
}

function parseRateLimit(headers: Headers): RateLimit {
  const num = (name: string): number | null => {
    const v = headers.get(name);
    if (v === null) return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
  };
  return {
    limit: num("X-RateLimit-Limit"),
    remaining: num("X-RateLimit-Remaining"),
    reset: num("X-RateLimit-Reset"),
  };
}
