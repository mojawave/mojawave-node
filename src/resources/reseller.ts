/**
 * Reseller resource. Only available to accounts MojaWave has made a reseller; others get 403.
 * Your API key needs the `reseller:manage` permission.
 */

import { randomUUID } from "node:crypto";

import type { Transport } from "../transport.js";
import type {
  CreateCustomerParams,
  PriceTier,
  ResellerCustomer,
  TransferParams,
} from "../types.js";

export class ResellerResource {
  constructor(private readonly transport: Transport) {}

  /** Customers attached to you. */
  async customers(): Promise<ResellerCustomer[]> {
    return this.transport.request<ResellerCustomer[]>({ method: "GET", path: "/reseller/customers" });
  }

  /** Create a customer. Its owner gets an email to set a password. */
  async createCustomer(params: CreateCustomerParams): Promise<ResellerCustomer> {
    return this.transport.request<ResellerCustomer>({
      method: "POST",
      path: "/reseller/customers",
      body: {
        name: params.name,
        email: params.email,
        owner_name: params.ownerName,
        phone: params.phone,
        business_type: params.businessType,
      },
    });
  }

  async customer(customerId: string): Promise<ResellerCustomer> {
    return this.transport.request<ResellerCustomer>({
      method: "GET",
      path: `/reseller/customers/${encodeURIComponent(customerId)}`,
    });
  }

  /** Set what a customer pays per credit. Refused below your own cost. */
  async setPrices(customerId: string, tiers: PriceTier[], channel: "sms" | "email" = "sms"): Promise<void> {
    await this.transport.request({
      method: "PUT",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/prices`,
      body: { channel, tiers: tiers.map((t) => ({ ...t, price_per_credit: String(t.price_per_credit) })) },
    });
  }

  /** Move credits from your wallet to a customer's. Safe to retry with the same key. */
  async transfer(customerId: string, params: TransferParams): Promise<{ transfer_id: string; credits: number; your_balance: number }> {
    return this.transport.request({
      method: "POST",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/wallet/transfer`,
      body: { credits: params.credits, service_type: params.serviceType ?? "sms", note: params.note },
      headers: { "Idempotency-Key": params.idempotencyKey ?? randomUUID() },
    });
  }

  async usage(customerId: string, days = 30): Promise<{ days: number; messages_sent: number; messages_failed: number; credits_used: number }> {
    return this.transport.request({
      method: "GET",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/usage`,
      query: { days: String(days) },
    });
  }

  /** Commissions earned when your customers buy credits directly from MojaWave. */
  async commissions(): Promise<{ totals_tzs: Record<string, string>; items: Record<string, unknown>[] }> {
    return this.transport.request({ method: "GET", path: "/reseller/commissions" });
  }
}
