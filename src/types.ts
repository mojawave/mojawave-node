/** Response and request types for the MojaWave API. */

export type MessageStatus = "queued" | "sent" | "delivered" | "failed";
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
  /** Sender ID (max 11 alphanumeric chars) or `MojaWave`. Sent as `from`. */
  sender?: string;
  /** URL to receive delivery-status webhooks for this message. */
  webhookUrl?: string;
  /** ISO-8601 timestamp for scheduled delivery. */
  scheduleAt?: string;
  /** Custom key-value pairs echoed back for your own tracking. */
  metadata?: Record<string, unknown>;
  /** Optional labels for categorising the message. */
  tags?: string[];
}

export interface BulkParams {
  recipients: Recipient[];
  message: string;
  sender?: string;
  name?: string;
  webhookUrl?: string;
  scheduleAt?: string;
}
