/** The public `MojaWave` client — the main entry point to the SDK. */

import { CreditsResource } from "./resources/credits.js";
import { ResellerResource } from "./resources/reseller.js";
import { SMSResource } from "./resources/sms.js";
import { MojaWaveError } from "./errors.js";
import {
  DEFAULT_BASE_URL,
  Transport,
  type RateLimit,
} from "./transport.js";

export type Environment = "live" | "sandbox";

export interface MojaWaveOptions {
  /** Your MojaWave API key. Falls back to `process.env.MOJAWAVE_API_KEY`. */
  apiKey?: string;
  /** `"live"` or `"sandbox"`. Informational; the key prefix selects the env. */
  environment?: Environment;
  /** Override the API base URL (useful for testing/self-hosting). */
  baseUrl?: string;
  /** Per-request timeout in milliseconds (default 30000). */
  timeout?: number;
  /** How many times to retry 429 / 5xx responses with backoff (default 2). */
  maxRetries?: number;
  /** Inject a custom `fetch` (e.g. for testing or a proxy). */
  fetch?: typeof fetch;
}

/**
 * Client for the MojaWave REST API.
 *
 * @example
 * ```ts
 * import { MojaWave } from "mojawave";
 * const client = new MojaWave({ apiKey: "sk_test_mw_..." });
 * const msg = await client.sms.send({ to: "+255712345678", message: "Hi!" });
 * console.log(msg.status);
 * ```
 */
export class MojaWave {
  readonly sms: SMSResource;
  readonly credits: CreditsResource;
  /** Reseller partner API (403 unless MojaWave enabled reseller for your account). */
  readonly reseller: ResellerResource;
  readonly environment: Environment;
  private readonly transport: Transport;

  constructor(options: MojaWaveOptions = {}) {
    const apiKey = options.apiKey ?? process.env.MOJAWAVE_API_KEY;
    if (!apiKey) {
      throw new MojaWaveError(
        "An API key is required. Pass `apiKey` or set MOJAWAVE_API_KEY.",
      );
    }
    this.environment = options.environment ?? "live";

    this.transport = new Transport(apiKey, {
      baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
      timeout: options.timeout,
      maxRetries: options.maxRetries,
      fetch: options.fetch,
    });

    this.sms = new SMSResource(this.transport);
    this.credits = new CreditsResource(this.transport);
    this.reseller = new ResellerResource(this.transport);
  }

  /** Rate-limit headers from the most recent response, if any. */
  get rateLimit(): RateLimit | null {
    return this.transport.lastRateLimit;
  }
}
