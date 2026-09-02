import { test } from "node:test";
import assert from "node:assert/strict";

import {
  computeSignature,
  constructEvent,
  verifySignature,
  WebhookVerificationError,
} from "../dist/index.js";

const SECRET = "whsec_test";

const payload = () =>
  JSON.stringify({
    id: "evt_3r9qhz7b1k",
    type: "message.delivered",
    created_at: "2026-04-05T12:05:01Z",
    livemode: true,
    data: { id: "abc", status: "delivered", to: "+255753276939" },
  });

test("verifySignature round-trips and rejects bad/missing sigs", () => {
  const body = payload();
  const sig = computeSignature(body, SECRET);
  assert.equal(verifySignature(body, sig, SECRET), true);
  assert.equal(verifySignature(body, "deadbeef", SECRET), false);
  assert.equal(verifySignature(body, null, SECRET), false);
});

test("verifySignature accepts the real 'sha256=' prefixed header value", () => {
  const body = payload();
  const header = `sha256=${computeSignature(body, SECRET)}`;
  assert.equal(verifySignature(body, header, SECRET), true);
});

test("constructEvent parses a verified payload", () => {
  const body = payload();
  const event = constructEvent(body, computeSignature(body, SECRET), SECRET);
  assert.equal(event.type, "message.delivered");
  assert.equal(event.data.status, "delivered");
  assert.equal(event.livemode, true);
});

test("constructEvent throws on bad signature", () => {
  assert.throws(() => constructEvent(payload(), "bad", SECRET), WebhookVerificationError);
});
