// Real-data smoke test against the live MojaWave API.
// Sends ONE real SMS and polls it to delivery — costs credits, delivers a real
// message. Run with a number you own:
//   export MOJAWAVE_API_KEY="sk_live_mw_..."
//   export MOJAWAVE_TEST_TO="+255XXXXXXXXX"
//   node examples/test_sdk.mjs
import { MojaWave, MojaWaveError } from "mojawave";

const to = process.env.MOJAWAVE_TEST_TO;
if (!to) throw new Error("Set MOJAWAVE_TEST_TO to your phone number (E.164).");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const client = new MojaWave(); // reads MOJAWAVE_API_KEY

try {
  // 1. Auth + balance.
  const bal = await client.credits.balance();
  console.log(`✓ Auth OK — SMS credits: ${bal.sms?.balance}`);

  // 2. Send.
  const msg = await client.sms.send({
    to,
    sender: "MojaWave",
    message: "MojaWave Node SDK live smoke test ✅",
  });
  console.log(`✓ Sent ${msg.id} — status=${msg.status}, cost=${msg.credits_cost}`);

  // 3. Poll to delivery.
  for (let i = 0; i < 10; i++) {
    await sleep(3000);
    const cur = await client.sms.get(msg.id);
    console.log(`  status=${cur.status}`);
    if (cur.status === "delivered") {
      console.log(`✓ Delivered at ${cur.timeline.delivered_at}`);
      break;
    }
    if (cur.status === "failed") {
      console.log(`✗ Failed: ${cur.failure_reason}`);
      break;
    }
  }

  const rl = client.rateLimit;
  if (rl) console.log(`Rate limit: ${rl.remaining}/${rl.limit} remaining`);
} catch (err) {
  if (err instanceof MojaWaveError) {
    console.error(`API error: ${err.message} (code=${err.code}, status=${err.statusCode})`);
  } else {
    throw err;
  }
}
