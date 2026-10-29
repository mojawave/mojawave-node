/** SMS resource: single send, bulk send, and message/job lookups. */

import { randomUUID } from "node:crypto";

import type { Transport } from "../transport.js";
import type {
  BulkJob,
  BulkParams,
  Message,
  Recipient,
  SendParams,
} from "../types.js";

function normalizeMessage(data: Record<string, unknown>): Message {
  // `send` flattens the timeline; `get` nests it under `timeline`. Support both.
  let timeline = data.timeline as Record<string, unknown> | undefined;
  if (!timeline && ("queued_at" in data || "sent_at" in data)) {
    timeline = {
      queued_at: data.queued_at,
      sent_at: data.sent_at,
      delivered_at: data.delivered_at,
    };
  }
  return {
    id: data.id as string,
    status: data.status as Message["status"],
    type: data.type as string | undefined,
    to: data.to as string | undefined,
    from: data.from as string | undefined,
    body: (data.body ?? data.message) as string | undefined,
    segments: data.segments as number | undefined,
    credits_cost: data.credits_cost as number | undefined,
    timeline: (timeline ?? {}) as Message["timeline"],
    failure_reason: data.failure_reason as string | undefined,
    metadata: data.metadata as Record<string, unknown> | undefined,
    raw: data,
  };
}

function normalizeBulk(data: Record<string, unknown>): BulkJob {
  // `bulk` returns `job_id`; `getBulk` returns `id`.
  const id = (data.id ?? data.job_id) as string;
  return {
    id,
    status: data.status as BulkJob["status"],
    name: data.name as string | undefined,
    total_recipients: data.total_recipients as number | undefined,
    sent_count: data.sent_count as number | undefined,
    progress_percent: data.progress_percent as number | undefined,
    estimated_credits: data.estimated_credits as number | undefined,
    total_credits_cost: data.total_credits_cost as number | undefined,
    has_personalization: data.has_personalization as boolean | undefined,
    personalization_fields: data.personalization_fields as string[] | undefined,
    scheduled_at: data.scheduled_at as string | undefined,
    created_at: data.created_at as string | undefined,
    completed_at: data.completed_at as string | undefined,
    raw: data,
  };
}

function normalizeRecipient(r: Recipient): Record<string, unknown> {
  if (typeof r === "string") return { to: r };
  if (!r.to) throw new TypeError("each recipient object must include a `to` field");
  return r as Record<string, unknown>;
}

export class SMSResource {
  constructor(private readonly transport: Transport) {}

  /** Send a single SMS. */
  async send(params: SendParams): Promise<Message> {
    const body: Record<string, unknown> = {
      to: params.to,
      message: params.message,
    };
    if (params.sender !== undefined) body.from = params.sender;
    if (params.webhookUrl !== undefined) body.webhook_url = params.webhookUrl;
    if (params.scheduleAt !== undefined) body.schedule_at = params.scheduleAt;
    if (params.metadata !== undefined) body.metadata = params.metadata;
    if (params.tags !== undefined) body.tags = params.tags;

    const data = await this.transport.request<Record<string, unknown>>({
      method: "POST",
      path: "/sms/send",
      body,
      headers: { "Idempotency-Key": params.idempotencyKey ?? randomUUID() },
    });
    return normalizeMessage(data);
  }

  /** Retrieve full details of a message, including its delivery timeline. */
  async get(messageId: string): Promise<Message> {
    const data = await this.transport.request<Record<string, unknown>>({
      method: "GET",
      path: `/messages/${encodeURIComponent(messageId)}`,
    });
    return normalizeMessage(data);
  }

  /** Send the same message to many recipients (up to 10,000) in one call. */
  async bulk(params: BulkParams): Promise<BulkJob> {
    const recipients = params.recipients.map(normalizeRecipient);
    if (recipients.length === 0) {
      throw new TypeError("bulk() requires at least one recipient");
    }
    const body: Record<string, unknown> = {
      from: params.sender ?? "MojaWave",
      message: params.message,
      recipients,
    };
    if (params.name !== undefined) body.name = params.name;
    if (params.webhookUrl !== undefined) body.webhook_url = params.webhookUrl;
    if (params.scheduleAt !== undefined) body.schedule_at = params.scheduleAt;

    const data = await this.transport.request<Record<string, unknown>>({
      method: "POST",
      path: "/sms/bulk",
      body,
    });
    return normalizeBulk(data);
  }

  /** Retrieve status, progress, and statistics for a bulk SMS job. */
  async getBulk(jobId: string): Promise<BulkJob> {
    const data = await this.transport.request<Record<string, unknown>>({
      method: "GET",
      path: `/sms/bulk/${encodeURIComponent(jobId)}`,
    });
    return normalizeBulk(data);
  }
}
