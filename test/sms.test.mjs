import { test } from "node:test";
import assert from "node:assert/strict";

import { MojaWave } from "../dist/index.js";
import { mockFetch } from "./helpers.mjs";

const BASE = "https://api.mojawave.test/v1";
const client = (mock) =>
  new MojaWave({ apiKey: "sk_test_mw_unit", baseUrl: BASE, fetch: mock.fetch });

test("send SMS posts the right body and parses the message", async () => {
  const mock = mockFetch([
    {
      status: 201,
      json: {
        success: true,
        data: {
          id: "89b82624",
          type: "sms",
          to: "+255753276939",
          status: "sent",
          segments: 1,
          credits_cost: 1,
          queued_at: "2026-04-05T12:03:04.485Z",
          sent_at: "2026-04-05T12:04:04.393Z",
        },
      },
    },
  ]);

  const msg = await client(mock).sms.send({
    to: "+255753276939",
    message: "Hello!",
    sender: "MojaWave",
    metadata: { customer_id: "cust98765" },
    tags: ["onboarding"],
  });

  assert.equal(msg.status, "sent");
  assert.equal(msg.segments, 1);
  assert.equal(msg.timeline.queued_at, "2026-04-05T12:03:04.485Z");

  const call = mock.calls[0];
  assert.equal(call.method, "POST");
  assert.match(call.url, /\/sms\/send$/);
  assert.equal(call.headers["Authorization"], "Bearer sk_test_mw_unit");
  assert.equal(call.body.from, "MojaWave");
  assert.deepEqual(call.body.tags, ["onboarding"]);
});

test("send leaves `from` out when no sender is given (the server applies your default sender)", async () => {
  const mock = mockFetch([{ status: 201, json: { data: { id: "x", status: "sent" } } }]);
  await client(mock).sms.send({ to: "+255712345678", message: "hi" });
  assert.equal("from" in mock.calls[0].body, false);
});

test("get message parses a nested timeline", async () => {
  const mock = mockFetch([
    {
      json: {
        data: {
          id: "89b82624",
          status: "delivered",
          timeline: {
            queued_at: "2026-04-05T12:03:04.485Z",
            delivered_at: "2026-04-05T12:05:06.751Z",
          },
        },
      },
    },
  ]);
  const msg = await client(mock).sms.get("89b82624");
  assert.equal(msg.status, "delivered");
  assert.equal(msg.timeline.delivered_at, "2026-04-05T12:05:06.751Z");
  assert.match(mock.calls[0].url, /\/messages\/89b82624$/);
});

test("bulk maps job_id onto id and accepts mixed recipients", async () => {
  const mock = mockFetch([
    {
      status: 202,
      json: {
        data: {
          job_id: "ec0fb57c",
          status: "scheduled",
          total_recipients: 2,
          has_personalization: true,
        },
      },
    },
  ]);
  const job = await client(mock).sms.bulk({
    name: "Q1",
    message: "Hi {name}",
    recipients: [
      { to: "+255712345678", personalization: { name: "John" } },
      "+255712345679",
    ],
  });
  assert.equal(job.id, "ec0fb57c");
  assert.equal(job.total_recipients, 2);
  assert.deepEqual(mock.calls[0].body.recipients[1], { to: "+255712345679" });
});

test("getBulk reads progress", async () => {
  const mock = mockFetch([
    {
      json: {
        data: { id: "ec0fb57c", status: "completed", progress_percent: 100, sent_count: 2 },
      },
    },
  ]);
  const job = await client(mock).sms.getBulk("ec0fb57c");
  assert.equal(job.status, "completed");
  assert.equal(job.progress_percent, 100);
});

test("bulk with no recipients throws", async () => {
  const mock = mockFetch([{ json: { data: {} } }]);
  await assert.rejects(
    () => client(mock).sms.bulk({ recipients: [], message: "x" }),
    /at least one recipient/,
  );
});

test("send omits `from` when no sender is given and sends an Idempotency-Key", async () => {
  const mock = mockFetch([{ json: { data: { id: "m1", status: "queued" } } }]);
  const msg = await client(mock).sms.send({ to: "+255712345678", message: "hi" });
  assert.equal(msg.status, "queued");
  assert.equal("from" in mock.calls[0].body, false);
  assert.match(mock.calls[0].headers["Idempotency-Key"], /^[0-9a-f-]{36}$/);
});

test("send uses the caller's idempotency key and keeps it across automatic retries", async () => {
  const mock = mockFetch([
    { status: 503, json: { message: "down" } },
    { json: { data: { id: "m1", status: "sent" } } },
  ]);
  const client = new MojaWave({ apiKey: "sk_test_mw_unit", baseUrl: BASE, fetch: mock.fetch, maxRetries: 2 });
  await client.sms.send({ to: "+255712345678", message: "hi", sender: "ShuleMasta", idempotencyKey: "order-42" });
  assert.equal(mock.calls.length, 2);
  assert.equal(mock.calls[0].headers["Idempotency-Key"], "order-42");
  assert.equal(mock.calls[1].headers["Idempotency-Key"], "order-42");
  assert.equal(mock.calls[1].body.from, "ShuleMasta");
});
