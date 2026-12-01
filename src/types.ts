/** Response and request types for the MojaWave API. */

/**
 * `queued` is returned immediately by organizations that use queue-first sending:
 * a worker sends the message moments later. Use webhooks or `sms.get` for the outcome.
 */
export type MessageStatus = "queued" | "scheduled" | "sent" | "delivered" | "failed";
export type BulkStatus =
  | "scheduled"
  | "queued"
  | "processing"
  | "completed"
  | "failed";

export interface Timeline {
  queued_at?: string;
  sent_at?: string;
  delivered_at?: string;
}

/** A single SMS message resource (from `sms.send` and `sms.get`). */
export interface Message {
  id: string;
  status: MessageStatus;
  type?: string;
  to?: string;
  /** Sender ID; the API field is `from`. */
  from?: string;
  body?: string;
  segments?: number;
  credits_cost?: number;
  timeline: Timeline;
  failure_reason?: string;
  metadata?: Record<string, unknown>;
  /** The raw `data` object exactly as returned by the API. */
  raw: Record<string, unknown>;
}

/** A bulk SMS job (from `sms.bulk` and `sms.getBulk`). */
export interface BulkJob {
  id: string;
  status: BulkStatus;
  name?: string;
  total_recipients?: number;
  sent_count?: number;
  progress_percent?: number;
  estimated_credits?: number;
  total_credits_cost?: number;
  has_personalization?: boolean;
  personalization_fields?: string[];
  scheduled_at?: string;
  created_at?: string;
  completed_at?: string;
  raw: Record<string, unknown>;
}

export interface ServiceCredits {
  service_type: "sms" | "email";
  balance: number;
  total_purchased?: number;
  total_consumed?: number;
  low_balance_threshold?: number;
  is_low_balance?: boolean;
}

export interface CreditBalances {
  sms?: ServiceCredits;
  email?: ServiceCredits;
  raw: Record<string, unknown>;
}

/** A recipient for a bulk send: a bare phone string or an object. */
export type Recipient =
  | string
  | { to: string; personalization?: Record<string, unknown> };

export interface SendParams {
  /** Recipient phone in E.164 format, e.g. `+255712345678`. */
  to: string;
  /** Message content. Long messages are split into segments automatically. */
  message: string;
  /**
   * Sender ID (max 11 alphanumeric chars). Sent as `from`. Leave it out to use your
   * organization's default sender (or the platform sender if none is set).
   */
  sender?: string;
  /** URL to receive delivery-status webhooks for this message. */
  webhookUrl?: string;
  /** ISO-8601 timestamp for scheduled delivery. */
  scheduleAt?: string;
  /** Custom key-value pairs echoed back for your own tracking. */
  metadata?: Record<string, unknown>;
  /** Optional labels for categorising the message. */
  tags?: string[];
  /**
   * Sent as the `Idempotency-Key` header. Retrying with the same key never sends or
   * charges the message twice. A key is generated for you when omitted, so the SDK's
   * automatic retries are always safe.
   */
  idempotencyKey?: string;
}

export interface BulkParams {
  recipients: Recipient[];
  message: string;
  sender?: string;
  name?: string;
  webhookUrl?: string;
  scheduleAt?: string;
}


/** A customer attached to a reseller (see `client.reseller`). */
export interface ResellerCustomer {
  id: string;
  name: string;
  /** null for reseller-managed customers created without one. */
  email: string | null;
  phone?: string | null;
  status: string;
  sms_credits: number;
  email_credits: number;
  attached_at?: string;
  managed_by_reseller?: boolean;
  /** Your own id for this customer. */
  external_ref?: string | null;
}

export interface PriceTier {
  min_credits: number;
  /** TZS per credit for orders of at least `min_credits`. */
  price_per_credit: string | number;
}

export interface CreateCustomerParams {
  name: string;
  /** Required unless `managedByReseller` is true. */
  email?: string;
  ownerName: string;
  /** Required (a Tanzanian number) when `managedByReseller` is true. */
  phone?: string;
  businessType?: "startup" | "enterprise" | "agency" | "individual";
  /** A customer you fully manage: no MojaWave login, and MojaWave never emails it. */
  managedByReseller?: boolean;
  /** Your own id, unique among your customers. Creating again with it returns the same customer. */
  externalRef?: string;
  /** SMS retail card, set in the same transaction as the customer. */
  prices?: PriceTier[];
}

export interface Transfer {
  transfer_id: string;
  customer_id: string;
  service_type: string;
  credits: number;
  reversed_credits: number;
  idempotency_key: string | null;
  status: "completed" | "partially_reversed" | "reversed";
  created_at: string;
  reseller_balance_after: number;
  customer_balance_after: number | null;
}

export interface TransferPage {
  items: Transfer[];
  next_cursor: string | null;
}

export interface ListTransfersParams {
  customerId?: string;
  /** Find the transfer made with this Idempotency-Key (works at any age). */
  idempotencyKey?: string;
  cursor?: string;
  limit?: number;
}

export interface ReverseTransferParams {
  credits: number;
  reason?: string;
  /** Generated for you when omitted; pass your own to retry safely. */
  idempotencyKey?: string;
}

export interface CloseCustomerParams {
  unusedCredits?: "return_to_reseller" | "forfeit";
  reason?: string;
}

export interface TransferParams {
  /** Credits to move from your wallet to the customer's. */
  credits: number;
  serviceType?: "sms" | "email";
  note?: string;
  /** Required for safe retries; generated for you when omitted. */
  idempotencyKey?: string;
}
