// Receive and verify MojaWave webhooks with Express.
//   npm install express
//   MOJAWAVE_WEBHOOK_SECRET=whsec_... node examples/express_webhook.mjs
import express from "express";
import { SIGNATURE_HEADER, WebhookVerificationError, constructEvent } from "mojawave";

const app = express();
const SECRET = process.env.MOJAWAVE_WEBHOOK_SECRET;

// IMPORTANT: capture the RAW body — signatures are computed over raw bytes.
app.post(
  "/webhooks/mojawave",
  express.raw({ type: "application/json" }),
  (req, res) => {
    const signature = req.header(SIGNATURE_HEADER);
    let event;
    try {
      event = constructEvent(req.body, signature, SECRET);
    } catch (err) {
      if (err instanceof WebhookVerificationError) return res.sendStatus(403);
      throw err;
    }

    switch (event.type) {
      case "message.delivered":
        console.log(`Delivered: ${event.data.id} -> ${event.data.to}`);
        break;
      case "message.failed":
        console.log(`Failed: ${event.data.id} (${event.data.failure_reason})`);
        break;
      case "credits.low":
        console.log("Credit balance is low — top up soon.");
        break;
    }

    res.sendStatus(204);
  },
);

app.listen(4242, () => console.log("Listening on http://localhost:4242"));
