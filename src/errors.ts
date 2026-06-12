/**
 * Error types raised by the MojaWave SDK.
 *
 * Every API error carries a machine-readable `code` and a human-readable
 * `message`. Each documented HTTP status maps to a dedicated subclass so callers
 * can catch precisely, while still being able to fall back to {@link MojaWaveError}.
 */

export interface MojaWaveErrorOptions {
  code?: string;
  statusCode?: number;
  requestId?: string;
  response?: unknown;
}

/** Base class for every error thrown by the SDK. */
export class MojaWaveError extends Error {
  readonly code?: string;
  readonly statusCode?: number;
  readonly requestId?: string;
  readonly response?: unknown;

  constructor(message: string, options: MojaWaveErrorOptions = {}) {
    super(message);
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.requestId = options.requestId;
    this.response = options.response;
    // Restore prototype chain for instanceof across compile targets.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** The request could not reach MojaWave (network failure, DNS, abort). */
export class APIConnectionError extends MojaWaveError {}

/** The request exceeded the configured timeout. */
export class APITimeoutError extends APIConnectionError {}

/** 400 — required parameters are missing or malformed. */
export class InvalidRequestError extends MojaWaveError {}

/** 401 — the API key is missing or invalid. */
export class AuthenticationError extends MojaWaveError {}

/** 402 — the account balance is too low to complete the request. */
export class InsufficientBalanceError extends MojaWaveError {}

/** 422 — the request body failed validation. */
export class UnprocessableError extends MojaWaveError {}

/** 429 — too many requests; back off and retry. */
export class RateLimitError extends MojaWaveError {
  /** Seconds to wait before retrying, from `Retry-After` / `X-RateLimit-Reset`. */
  readonly retryAfter?: number;

  constructor(
    message: string,
    options: MojaWaveErrorOptions & { retryAfter?: number } = {},
  ) {
    super(message, options);
    this.retryAfter = options.retryAfter;
  }
}

/** 5xx — something went wrong on MojaWave's end. */
export class ServerError extends MojaWaveError {}

/** Build the most specific error for an HTTP response. */
export function errorFromResponse(
  statusCode: number,
  opts: {
    code?: string;
    message: string;
    requestId?: string;
    response?: unknown;
    retryAfter?: number;
  },
): MojaWaveError {
  const base: MojaWaveErrorOptions = {
    code: opts.code,
    statusCode,
    requestId: opts.requestId,
    response: opts.response,
  };

  switch (statusCode) {
    case 400:
      return new InvalidRequestError(opts.message, base);
    case 401:
      return new AuthenticationError(opts.message, base);
    case 402:
      return new InsufficientBalanceError(opts.message, base);
    case 422:
      return new UnprocessableError(opts.message, base);
    case 429:
      return new RateLimitError(opts.message, { ...base, retryAfter: opts.retryAfter });
    default:
      if (statusCode >= 500) return new ServerError(opts.message, base);
      return new MojaWaveError(opts.message, base);
  }
}
