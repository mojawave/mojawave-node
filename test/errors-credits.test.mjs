import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MojaWave,
  AuthenticationError,
  InsufficientBalanceError,
  RateLimitError,
} from "../dist/index.js";
import { mockFetch } from "./helpers.mjs";

const BASE = "https://api.mojawave.test/v1";
const mk = (mock) =>
  new MojaWave({ apiKey: "sk_test_mw_unit", baseUrl: BASE, fetch: mock.fetch });

test("credits balance parses both services", async () => {
  const mock = mockFetch([
    {
      json: {
        data: {
          sms: { service_type: "sms", balance: 5000, is_low_balance: false },
          email: { service_type: "email", balance: 200, is_low_balance: true },
        },
      },
    },
  ]);
  const bal = await mk(mock).credits.balance();
  assert.equal(bal.sms.balance, 5000);
  assert.equal(bal.email.is_low_balance, true);
});

test("401 throws AuthenticationError with code", async () => {
  const mock = mockFetch([
    { status: 401, json: { code: "unauthorized", message: "Invalid API key" } },
  ]);
  await assert.rejects(
    () => mk(mock).sms.send({ to: "+255712345678", message: "hi" }),
    (err) => {
      assert.ok(err instanceof AuthenticationError);
      assert.equal(err.code, "unauthorized");
      assert.equal(err.statusCode, 401);
      return true;
    },
  );
});

test("402 throws InsufficientBalanceError", async () => {
  const mock = mockFetch([
    { status: 402, json: { code: "insufficient_balance", message: "low" } },
  ]);
  await assert.rejects(
    () => mk(mock).sms.send({ to: "+255712345678", message: "hi" }),
    InsufficientBalanceError,
  );
});

test("429 retries to exhaustion then throws RateLimitError", async () => {
  const r429 = {
    status: 429,
    headers: { "Retry-After": "0" },
    json: { code: "rate_limit_exceeded", message: "slow" },
  };
  const mock = mockFetch([r429, r429, r429]);
  await assert.rejects(
    () => mk(mock).sms.send({ to: "+255712345678", message: "hi" }),
    (err) => {
      assert.ok(err instanceof RateLimitError);
      assert.equal(err.retryAfter, 0);
      return true;
    },
  );
  assert.equal(mock.calls.length, 3); // 1 initial + 2 retries
});

test("captures rate-limit headers on success", async () => {
  const mock = mockFetch([
    {
      headers: {
        "X-RateLimit-Limit": "600",
        "X-RateLimit-Remaining": "599",
        "X-RateLimit-Reset": "1700000000",
      },
      json: { data: { sms: null, email: null } },
    },
  ]);
  const client = mk(mock);
  await client.credits.balance();
  assert.equal(client.rateLimit.limit, 600);
  assert.equal(client.rateLimit.remaining, 599);
});
