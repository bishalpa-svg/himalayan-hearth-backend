const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const {onRequest} = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");


exports.createPaymentIntent = onRequest(async (req, res) => {
  // 1. Calculate the price
  const {amountCents} = req.body;
  
  try {
    // 2. Ask Stripe to get ready to charge
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "usd",
      automatic_payment_methods: {
        enabled: true,
      },
    });

    // 3. Send the "Secret Handshake" back to the iPhone
    res.json({clientSecret: paymentIntent.client_secret});
    
  } catch (error) {
    logger.error("Stripe Error:", error);
    res.status(500).send({error: error.message});
  }
});
