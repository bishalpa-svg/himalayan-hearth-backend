"use strict";

const { initializeApp } = require("firebase-admin/app");
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");

initializeApp();

// --- Secrets ---
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const TWILIO_ACCOUNT_SID = defineSecret("TWILIO_ACCOUNT_SID");
const TWILIO_AUTH_TOKEN = defineSecret("TWILIO_AUTH_TOKEN");
const TWILIO_PHONE_NUMBER = defineSecret("TWILIO_PHONE_NUMBER"); 
const ADMIN_PHONE_NUMBER = defineSecret("ADMIN_PHONE_NUMBER");

// --- createPaymentIntentV2 ---
exports.createPaymentIntentV2 = onRequest(
  { region: "us-central1", secrets: [STRIPE_SECRET_KEY] },
  async (req, res) => {
    try {
      const { amountCents } = req.body || {};
      const stripe = require("stripe")(STRIPE_SECRET_KEY.value());
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amountCents,
        currency: "usd",
        automatic_payment_methods: { enabled: true },
      });
      res.json({ clientSecret: paymentIntent.client_secret });
    } catch (error) {
      logger.error("❌ Stripe Error:", error);
      res.status(500).json({ error: error?.message || String(error) });
    }
  }
);

// --- sendOrderNotificationV2 ---
exports.sendOrderNotificationV2 = onDocumentCreated(
  {
    document: "orders/{orderId}",
    region: "us-central1",
    secrets: [
      TWILIO_ACCOUNT_SID,
      TWILIO_AUTH_TOKEN,
      TWILIO_PHONE_NUMBER,
      ADMIN_PHONE_NUMBER,
    ],
  },
  async (event) => {
    logger.info("🔥 sendOrderNotificationV2 fired");
    try {
      const snap = event.data;
      if (!snap) return;

      const orderId = event.params.orderId;
      const order = snap.data() || {};
      const customerName = order.customerName || "Customer";
      const total = order.total != null ? `$${Number(order.total).toFixed(2)}` : "N/A";

      const message = `🍽️ NEW ORDER RECEIVED\nName: ${customerName}\nTotal: ${total}\nID: ${orderId}`;

      const adminNumbers = (ADMIN_PHONE_NUMBER.value() || "")
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);

      const twilioClient = require("twilio")(
        TWILIO_ACCOUNT_SID.value(),
        TWILIO_AUTH_TOKEN.value()
      );

      const fromNumber = TWILIO_PHONE_NUMBER.value();
      logger.info("📤 Using Twilio FROM number:", fromNumber);

      for (const to of adminNumbers) {
        try {
          const result = await twilioClient.messages.create({
            from: fromNumber,
            to,
            body: message,
          });
          logger.info("✅ SMS sent. SID:", result.sid);
        } catch (twilioErr) {
          logger.error("❌ Twilio failed for:", to, twilioErr);
        }
      }
    } catch (error) {
      logger.error("❌ Function crashed:", error);
    }
  }
);