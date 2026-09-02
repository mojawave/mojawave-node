/**
 * Webhook signature verification and event parsing.
 *
 * MojaWave signs every webhook with an `X-MojaWave-Signature` header containing
 * an HMAC-SHA256 hex digest of the *raw* request body. Always verify against the
 * raw bytes — parsing to JSON first can alter whitespace and invalidate the check.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { MojaWaveError } from "./errors.js";

export const SIGNATURE_HEADER = "X-MojaWave-Signature";

export class WebhookVerificationError extends MojaWaveError {}

export interface WebhookEvent {
  id: string;
  type: string;
  created_at?: string;
  livemode?: boolean;
  data: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export type Payload = string | Buffer | Uint8Array;

function toBuffer(payload: Payload): Buffer {
  if (typeof payload === "string") return Buffer.from(payload, "utf8");
  return Buffer.from(payload);
}

/** Compute the expected HMAC-SHA256 hex signature for `payload`. */
export function computeSignature(payload: Payload, secret: string): string {
  return createHmac("sha256", secret).update(toBuffer(payload)).digest("hex");
}

/**
 * Return `true` if `signature` matches `payload` signed with `secret`.
 * Uses a constant-time comparison; never throws for a bad signature.
 */
export function verifySignature(
  payload: Payload,
  signature: string | null | undefined,
  secret: string,
): boolean {
  if (!signature) return false;
  // The header carries a "sha256=" prefix (e.g. "sha256=<hex>"); strip it
  // before comparing against the bare hex digest we compute.
  const providedHex = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  const expected = Buffer.from(computeSignature(payload, secret), "utf8");
  const provided = Buffer.from(providedHex, "utf8");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/**
 * Verify `payload` and return the parsed event.
 *
 * @throws {WebhookVerificationError} if the signature is missing or invalid.
 * @throws {MojaWaveError} if the verified payload is not valid JSON.
 */
export function constructEvent(
  payload: Payload,
  signature: string | null | undefined,
  secret: string,
): WebhookEvent {
  if (!verifySignature(payload, signature, secret)) {
    throw new WebhookVerificationError("Webhook signature verification failed");
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(toBuffer(payload).toString("utf8"));
  } catch {
    throw new MojaWaveError("Webhook payload is not valid JSON");
  }
  return {
    id: (body.id as string) ?? "",
    type: (body.type as string) ?? "",
    created_at: body.created_at as string | undefined,
    livemode: body.livemode as boolean | undefined,
    data: (body.data as Record<string, unknown>) ?? {},
    raw: body,
  };
}
