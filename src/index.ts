/**
 * MojaWave Node.js SDK.
 *
 * A thin, typed client for the MojaWave REST API — send SMS (single, bulk, OTP),
 * check credit balances, and verify webhooks.
 *
 * @example
 * ```ts
 * import { MojaWave } from "mojawave";
 * const client = new MojaWave({ apiKey: "sk_live_mw_..." });
 * await client.sms.send({ to: "+255712345678", message: "Hello!" });
 * ```
 */

export { MojaWave, ON_BEHALF_HEADER } from "./client.js";
export type { MojaWaveOptions, Environment } from "./client.js";
export type { RateLimit } from "./transport.js";

export {
  MojaWaveError,
  APIConnectionError,
  APITimeoutError,
  AuthenticationError,
  InsufficientBalanceError,
  InvalidRequestError,
  RateLimitError,
  ServerError,
  UnprocessableError,
} from "./errors.js";

export {
  SIGNATURE_HEADER,
  WebhookVerificationError,
  computeSignature,
  constructEvent,
  verifySignature,
} from "./webhooks.js";
export type { WebhookEvent, Payload } from "./webhooks.js";

export type {
  Message,
  MessageStatus,
  BulkJob,
  BulkStatus,
  Timeline,
  ServiceCredits,
  CreditBalances,
  Recipient,
  SendParams,
  BulkParams,
  ResellerCustomer,
  PriceTier,
  CreateCustomerParams,
  TransferParams,
  Transfer,
  TransferPage,
  ListTransfersParams,
  ReverseTransferParams,
  CloseCustomerParams,
} from "./types.js";

export const VERSION = "1.2.0";

// Default export for `const { MojaWave } = require("mojawave")` ergonomics.
export { MojaWave as default } from "./client.js";
