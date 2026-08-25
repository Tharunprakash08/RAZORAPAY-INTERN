# RecoverAI Deployment Guide

RecoverAI is ready for production and sandbox hosting. Follow these instructions to deploy.

---

## 1. Hosting Options

*   **Frontend Client**: Host on Vercel or Netlify.
    *   Set the backend API connection URL inside the client.
*   **Backend Server**: Deploy to Heroku, Render, or Railway.
*   **Database Store**: SQLite is packaged for local dev. Swap the `DATABASE_URL` key with an external PostgreSQL or Supabase endpoint in production.

---

## 2. Server Environment Variables

Configure the following variables on your hosting provider:
```env
PORT=5000
NODE_ENV=production
DATABASE_URL=postgres://user:password@host:port/database
RAZORPAY_KEY_ID=rzp_test_xxxxxx
RAZORPAY_KEY_SECRET=secret_xxxxxx
RAZORPAY_WEBHOOK_SECRET=webhook_secret_xxxxxx
AI_PROVIDER=fallback
```

---

## 3. Webhook URL Registration

Register the deployed webhook URL in your **Razorpay Test Dashboard**:
`https://your-backend.com/api/webhooks/razorpay`
Subscribe to:
*   `payment.failed`
*   `payment.captured`
*   `payment.authorized`
