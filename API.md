# RecoverAI API Specifications

## 1. Webhook Endpoints
*   `POST /api/webhooks/razorpay` — Receives and validates signed Razorpay webhooks.

## 2. Agent Management Endpoints
*   `POST /api/agent/run/:recoveryCaseId` — Runs the recovery agent loop.
*   `GET /api/agent/runs/:runId/events` — Fetches agent loop sequential execution steps log.
*   `POST /api/agent/approval/:runId/approve` — Approves human override locked actions.
*   `POST /api/agent/approval/:runId/reject` — Rejects human override actions.

## 3. Settings & Logs Endpoints
*   `GET /api/settings/connection` — Returns status of Razorpay connection keys and webhook counters.
*   `POST /api/settings/test-connection` — Runs real-time validation checks with Razorpay.
*   `GET /api/payment-events` — Fetches list of all processed webhook events.
