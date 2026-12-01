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

test("createCustomer sends managed-customer fields and prices", async () => {
  const mock = mockFetch([{ status: 201, json: { data: { id: "c1", email: null, managed_by_reseller: true } } }]);
  await mk(mock).reseller.createCustomer({
    name: "Ngosha", ownerName: "Juma", phone: "0712345678", managedByReseller: true,
    externalRef: "dm:1", prices: [{ min_credits: 1, price_per_credit: 25 }],
  });
  const body = mock.calls[0].body;
  assert.equal(body.managed_by_reseller, true);
  assert.equal(body.external_ref, "dm:1");
  assert.deepEqual(body.prices, [{ min_credits: 1, price_per_credit: "25" }]);
  assert.equal(body.email, undefined);
});

test("customerByExternalRef returns the match or null", async () => {
  const mock = mockFetch([{ json: { data: [{ id: "c1" }] } }, { json: { data: [] } }]);
  const r = mk(mock).reseller;
  assert.equal((await r.customerByExternalRef("dm:1")).id, "c1");
  assert.equal(await r.customerByExternalRef("none"), null);
  assert.ok(mock.calls[0].url.includes("external_ref=dm%3A1"));
});

test("transfers can be looked up by idempotency key", async () => {
  const mock = mockFetch([{ json: { data: { items: [{ transfer_id: "t1" }], next_cursor: null } } }]);
  const page = await mk(mock).reseller.transfers({ idempotencyKey: "sms_purchase:1" });
  assert.equal(page.items[0].transfer_id, "t1");
  assert.ok(mock.calls[0].url.includes("idempotency_key=sms_purchase%3A1"));
});

test("reverseTransfer, closeCustomer, detachCustomer and thresholds hit the right endpoints", async () => {
  const mock = mockFetch([{ status: 201, json: { data: {} } }, { json: { data: {} } }, { json: { data: {} } },
    { json: { data: {} } }, { json: { data: { defaults: { sms: 50 }, customers_updated: 2 } } },
    { json: { data: { updated: true } } }]);
  const r = mk(mock).reseller;
  await r.reverseTransfer("t1", { credits: 100, reason: "payment_reversed" });
  await r.closeCustomer("c1", { unusedCredits: "forfeit" });
  await r.detachCustomer("c1", { email: "a@b.co" });
  await r.setLowBalanceThreshold("c1", 50);
  await r.setDefaultLowBalanceThreshold(50, { applyToExisting: true });
  await r.setDefaultPrices([{ min_credits: 1, price_per_credit: 20 }]);
  const [rev, close, detach, thr, def, prices] = mock.calls;
  assert.ok(rev.url.endsWith("/reseller/transfers/t1/reverse") && rev.headers["Idempotency-Key"]);
  assert.deepEqual(close.body, { unused_credits: "forfeit" });
  assert.ok(detach.url.endsWith("/reseller/customers/c1/detach"));
  assert.equal(thr.method, "PUT");
  assert.equal(def.body.apply_to_existing, true);
  assert.deepEqual(prices.body.tiers, [{ min_credits: 1, price_per_credit: "20" }]);
});
