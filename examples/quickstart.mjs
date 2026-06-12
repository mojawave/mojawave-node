// Minimal example. Run with MOJAWAVE_API_KEY set in your env:
//   MOJAWAVE_API_KEY="sk_test_mw_..." node examples/quickstart.mjs
import { MojaWave, InsufficientBalanceError } from "mojawave";

const client = new MojaWave(); // reads MOJAWAVE_API_KEY

// Check balance.
const balances = await client.credits.balance();
console.log(`SMS credits remaining: ${balances.sms?.balance}`);

// Send a single message.
try {
  const msg = await client.sms.send({
    to: "+255753276939",
    sender: "MojaWave",
    message: "Hello from Mojawave! Your code is 1234.",
    metadata: { customer_id: "cust98765" },
  });
  console.log(`Sent ${msg.id} — status=${msg.status}, cost=${msg.credits_cost}`);
} catch (err) {
  if (err instanceof InsufficientBalanceError) {
    console.log("Top up your account to send messages.");
  } else {
    throw err;
  }
}

// Bulk send with per-recipient personalization.
const job = await client.sms.bulk({
  name: "Marketing Campaign Q1",
  sender: "MojaWave",
  message: "Hello {name}, your code is {code}",
  recipients: [
    { to: "+255712345678", personalization: { name: "John", code: "ABC123" } },
    { to: "+255712345679", personalization: { name: "Jane", code: "XYZ789" } },
  ],
});
console.log(`Bulk job ${job.id}: ${job.status} (${job.total_recipients} recipients)`);
