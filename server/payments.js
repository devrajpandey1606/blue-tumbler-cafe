/* PAYMENT GATEWAY SLOT, for the backend team.
   Works with any gateway that has a hosted payment page (Razorpay Payment Links, Stripe Checkout and so on).

   1. Fill in start() and readWebhook() below. Keep keys in environment variables, never in this file.
   2. Set enabled to true here, and PAYMENT.enabled to true in backend.js.
   3. In the gateway's dashboard, point the webhook at https://YOUR-SITE/api/payments/webhook */
module.exports = {
  enabled: false,

  // Create a payment for order.total rupees (gateways usually want paise: order.total * 100).
  // Put order.id in the payment's reference or metadata, and return the address of the payment page:
  // return { url: "https://..." };
  async start(order) {
    throw new Error("No payment gateway yet");
  },

  // Check the gateway's signature against rawBody (a Buffer) BEFORE trusting anything in it.
  // Return null for a bad signature or an event you don't need. For a finished payment, in rupees:
  // return { orderId: "...", amount: 460, reference: "the gateway's payment id" };
  async readWebhook(headers, rawBody) {
    return null;
  }
};
