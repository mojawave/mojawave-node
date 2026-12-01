/**
 * Reseller resource. Only available to accounts MojaWave has made a reseller; others get 403.
 * Your API key needs the `reseller:manage` permission.
 */

import { randomUUID } from "node:crypto";

import type { Transport } from "../transport.js";
import type {
  CloseCustomerParams,
  CreateCustomerParams,
  ListTransfersParams,
  PriceTier,
  ResellerCustomer,
  ReverseTransferParams,
  Transfer,
  TransferPage,
  TransferParams,
} from "../types.js";

const tiersBody = (tiers: PriceTier[]) =>
  tiers.map((t) => ({ ...t, price_per_credit: String(t.price_per_credit) }));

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
        managed_by_reseller: params.managedByReseller,
        external_ref: params.externalRef,
        prices: params.prices ? tiersBody(params.prices) : undefined,
      },
    });
  }

  /** The customer you created with this external ref, or null. */
  async customerByExternalRef(externalRef: string): Promise<ResellerCustomer | null> {
    const found = await this.transport.request<ResellerCustomer[]>({
      method: "GET",
      path: "/reseller/customers",
      query: { external_ref: externalRef },
    });
    return found[0] ?? null;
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
      body: { channel, tiers: tiersBody(tiers) },
    });
  }

  /** What a customer pays now, and where it comes from (retail, retail_default or standard). */
  async prices(customerId: string, channel: "sms" | "email" = "sms"): Promise<{ source: string; tiers: PriceTier[] }> {
    return this.transport.request({
      method: "GET",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/prices`,
      query: { channel },
    });
  }

  /** Your default retail card (empty if none). */
  async defaultPrices(channel: "sms" | "email" = "sms"): Promise<{ channel: string; tiers: PriceTier[] }> {
    return this.transport.request({ method: "GET", path: "/reseller/prices/default-retail", query: { channel } });
  }

  /** What every customer of yours without its own card pays. Refused below your cost. */
  async setDefaultPrices(tiers: PriceTier[], channel: "sms" | "email" = "sms"): Promise<void> {
    await this.transport.request({ method: "PUT", path: "/reseller/prices/default-retail", body: { channel, tiers: tiersBody(tiers) } });
  }

  async clearDefaultPrices(channel: "sms" | "email" = "sms"): Promise<void> {
    await this.transport.request({ method: "DELETE", path: "/reseller/prices/default-retail", query: { channel } });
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

  /** Your transfers, newest first. With `idempotencyKey`: the transfer made with that key, if any. */
  async transfers(params: ListTransfersParams = {}): Promise<TransferPage> {
    return this.transport.request<TransferPage>({
      method: "GET",
      path: "/reseller/transfers",
      query: {
        customer_id: params.customerId,
        idempotency_key: params.idempotencyKey,
        cursor: params.cursor,
        limit: params.limit !== undefined ? String(params.limit) : undefined,
      },
    });
  }

  async getTransfer(transferId: string): Promise<Transfer> {
    return this.transport.request<Transfer>({ method: "GET", path: `/reseller/transfers/${encodeURIComponent(transferId)}` });
  }

  /** Take back unspent credits of a transfer (within 30 days; partials allowed). */
  async reverseTransfer(transferId: string, params: ReverseTransferParams): Promise<Record<string, unknown>> {
    return this.transport.request({
      method: "POST",
      path: `/reseller/transfers/${encodeURIComponent(transferId)}/reverse`,
      body: { credits: params.credits, reason: params.reason },
      headers: { "Idempotency-Key": params.idempotencyKey ?? randomUUID() },
    });
  }

  /** Close a customer you manage: sending stops, unused credits come back to you (or are forfeited). */
  async closeCustomer(customerId: string, params: CloseCustomerParams = {}): Promise<Record<string, unknown>> {
    return this.transport.request({
      method: "POST",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/close`,
      body: { unused_credits: params.unusedCredits, reason: params.reason },
    });
  }

  /** Release a customer as an independent MojaWave customer (a managed one needs an email). */
  async detachCustomer(customerId: string, params: { email?: string; ownerName?: string } = {}): Promise<Record<string, unknown>> {
    return this.transport.request({
      method: "POST",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/detach`,
      body: { email: params.email, owner_name: params.ownerName },
    });
  }

  /** Below this balance the customer's wallet sends credits.low (to it and to you). */
  async setLowBalanceThreshold(customerId: string, threshold: number, serviceType: "sms" | "email" = "sms"): Promise<void> {
    await this.transport.request({
      method: "PUT",
      path: `/reseller/customers/${encodeURIComponent(customerId)}/low-balance-threshold`,
      body: { threshold, service_type: serviceType },
    });
  }

  /** Default threshold for customers you create; `applyToExisting` also updates current ones. */
  async setDefaultLowBalanceThreshold(
    threshold: number,
    options: { serviceType?: "sms" | "email"; applyToExisting?: boolean } = {},
  ): Promise<{ defaults: Record<string, number>; customers_updated: number }> {
    return this.transport.request({
      method: "PUT",
      path: "/reseller/low-balance-threshold",
      body: { threshold, service_type: options.serviceType ?? "sms", apply_to_existing: options.applyToExisting ?? false },
    });
  }

  async usage(customerId: string, days = 30): Promise<{
    days: number;
    messages_sent: number;
    messages_failed: number;
    credits_used: number;
    /** The part of the above you sent on the customer's behalf. */
    messages_sent_on_behalf?: number;
    credits_used_on_behalf?: number;
  }> {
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
