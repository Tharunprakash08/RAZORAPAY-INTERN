# Razorpay Test Mode Setup & Verification Guide

Follow these steps to configure and verify Razorpay Test Mode webhooks with RecoverAI.

---

## 1. Create Razorpay Test Credentials

1.  Log in to the [Razorpay Dashboard](https://dashboard.razorpay.com).
2.  Switch to **Test Mode** using the toggle in the top navigation bar.
3.  Navigate to **Account & Settings** > **API Keys** > **Generate Key**.
4.  Copy your generated `Key ID` and `Key Secret`.

---

## 2. Set Up Environment Variables

Paste your keys in the `/backend/.env` file:
```env
RAZORPAY_KEY_ID=rzp_test_xxxxxx
RAZORPAY_KEY_SECRET=yyyyyy
RAZORPAY_WEBHOOK_SECRET=webhook_secret_key_123
```

---

## 3. Webhook Configuration

1.  Navigate to **Account & Settings** > **Webhooks** > **Add New Webhook**.
2.  Set the **Webhook URL** to your server endpoint (e.g. `https://yourdomain.com/api/webhooks/razorpay`). For local testing, use a tunneling service like Ngrok:
    `ngrok http 5000`
3.  Set the **Secret** to match `RAZORPAY_WEBHOOK_SECRET`.
4.  Under **Active Events**, check the following payment lifecycle events:
    *   `payment.failed`
    *   `payment.captured`
    *   `payment.authorized`

---

## 4. Triggering Webhook Events in Test Mode

*   **Failed Payment simulation**: Initiate a checkout and select **Netbanking** or **Card** with failure status simulation. This triggers `payment.failed` to the webhook, launching the RecoverAI agent queue.
*   **Captured Payment simulation**: complete checkout successfully in test mode. This triggers `payment.captured`, marking the active recovery case status completed and calculating attribution.
