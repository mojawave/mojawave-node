import { test } from "node:test";
import assert from "node:assert/strict";

import { MojaWave } from "../dist/index.js";
import { mockFetch } from "./helpers.mjs";

const BASE = "https://api.mojawave.test/v1";
const mk = (mock) => new MojaWave({ apiKey: "sk_test_mw_unit", baseUrl: BASE, fetch: mock.fetch });

test("reseller.createCustomer maps camelCase params to the API", async () => {
  const mock = mockFetch([{ json: { data: { id: "c1", name: "FPCT", sms_credits: 0 } } }]);
  const c = await mk(mock).reseller.createCustomer({ name: "FPCT", email: "a@b.co", ownerName: "Head Teacher" });
  assert.equal(c.id, "c1");
  assert.deepEqual(mock.calls[0].body, { name: "FPCT", email: "a@b.co", owner_name: "Head Teacher" });
  assert.ok(mock.calls[0].url.endsWith("/reseller/customers"));
});

test("reseller.transfer always carries an Idempotency-Key", async () => {
  const mock = mockFetch([{ json: { data: { transfer_id: "t1", credits: 500, your_balance: 1500 } } }]);
  const r = await mk(mock).reseller.transfer("c1", { credits: 500 });
  assert.equal(r.your_balance, 1500);
  assert.ok(mock.calls[0].headers["Idempotency-Key"]);
  assert.equal(mock.calls[0].body.service_type, "sms");
});

test("reseller.setPrices sends prices as strings", async () => {
  const mock = mockFetch([{ json: { data: { updated: true } } }]);
  await mk(mock).reseller.setPrices("c1", [{ min_credits: 1, price_per_credit: 15 }]);
  assert.equal(mock.calls[0].method, "PUT");
  assert.deepEqual(mock.calls[0].body.tiers, [{ min_credits: 1, price_per_credit: "15" }]);
});

test("forCustomer sends the on-behalf header on every request; the parent client does not", async () => {
  const mock = mockFetch([{ json: { data: { id: "m1", status: "queued" } } }]);
  const client = mk(mock);
  const shop = client.forCustomer("cust-123");
  assert.equal(shop.onBehalfOf, "cust-123");

  await shop.sms.send({ to: "+255712345678", sender: "DUKAMASTA", message: "Ofa leo" });
  await shop.credits.balance();
  await client.credits.balance();

  assert.equal(mock.calls[0].headers["X-MojaWave-On-Behalf-Of"], "cust-123");
  assert.ok(mock.calls[0].headers["Idempotency-Key"], "per-request headers still added");
  assert.equal(mock.calls[1].headers["X-MojaWave-On-Behalf-Of"], "cust-123");
  assert.equal(mock.calls[2].headers["X-MojaWave-On-Behalf-Of"], undefined);
});

test("onBehalfOf can be passed as an option", async () => {
  const mock = mockFetch([{ json: { data: { sms: { balance: 5 } } } }]);
  const shop = new MojaWave({ apiKey: "sk_test_mw_unit", baseUrl: BASE, fetch: mock.fetch, onBehalfOf: "c9" });
  await shop.credits.balance();
  assert.equal(mock.calls[0].headers["X-MojaWave-On-Behalf-Of"], "c9");
});

test("forCustomer refuses an empty id", () => {
  assert.throws(() => mk(mockFetch([{ json: {} }])).forCustomer(""));
});
