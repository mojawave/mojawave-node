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
  /**
   * Resellers only: act as this customer (its id from `reseller.createCustomer`).
   * Sends `X-MojaWave-On-Behalf-Of` on every request: the customer's wallet is charged
   * and its sender IDs apply. Your key needs `reseller:manage` and `sms:send`.
   * Prefer {@link MojaWave.forCustomer}.
   */
  onBehalfOf?: string;
}

/** Header a reseller sends to act as one of its customers. */
export const ON_BEHALF_HEADER = "X-MojaWave-On-Behalf-Of";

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
  /** The customer this client acts for, if any (see {@link MojaWave.forCustomer}). */
  readonly onBehalfOf: string | undefined;
  private readonly transport: Transport;
  private readonly options: MojaWaveOptions;

  constructor(options: MojaWaveOptions = {}) {
    const apiKey = options.apiKey ?? process.env.MOJAWAVE_API_KEY;
    if (!apiKey) {
      throw new MojaWaveError(
        "An API key is required. Pass `apiKey` or set MOJAWAVE_API_KEY.",
      );
    }
    this.environment = options.environment ?? "live";
    this.options = { ...options, apiKey };
    this.onBehalfOf = options.onBehalfOf;

    this.transport = new Transport(apiKey, {
      baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
      timeout: options.timeout,
      maxRetries: options.maxRetries,
      fetch: options.fetch,
      defaultHeaders: options.onBehalfOf ? { [ON_BEHALF_HEADER]: options.onBehalfOf } : undefined,
    });

    this.sms = new SMSResource(this.transport);
    this.credits = new CreditsResource(this.transport);
    this.reseller = new ResellerResource(this.transport);
  }

  /**
   * Resellers only: a client that acts as one of your customers. Sends, bulk jobs,
   * message lookups and balance checks then use that customer's wallet and sender IDs.
   *
   * @example
   * ```ts
   * const shop = client.forCustomer(customerId);
   * await shop.sms.send({ to: "+255712345678", sender: "DUKAMASTA", message: "Ofa leo!" });
   * ```
   */
  forCustomer(customerId: string): MojaWave {
    if (!customerId) throw new MojaWaveError("forCustomer needs a customer id.");
    return new MojaWave({ ...this.options, onBehalfOf: customerId });
  }

  /** Rate-limit headers from the most recent response, if any. */
  get rateLimit(): RateLimit | null {
    return this.transport.lastRateLimit;
  }
}
