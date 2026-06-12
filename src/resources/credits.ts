/** Credits resource: check SMS and email balances. */

import type { Transport } from "../transport.js";
import type { CreditBalances, ServiceCredits } from "../types.js";

export class CreditsResource {
  constructor(private readonly transport: Transport) {}

  /** Retrieve SMS and email credit balances in a single call. */
  async balance(): Promise<CreditBalances> {
    const data = await this.transport.request<Record<string, unknown>>({
      method: "GET",
      path: "/credits",
    });
    return {
      sms: (data.sms as ServiceCredits | undefined) ?? undefined,
      email: (data.email as ServiceCredits | undefined) ?? undefined,
      raw: data,
    };
  }
}
