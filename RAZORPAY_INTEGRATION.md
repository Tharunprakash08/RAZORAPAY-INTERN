# Razorpay Webhook & Integration Architecture

This document maps webhook flows, verification, and database state updates for the Razorpay Test Mode integration in RecoverAI.

---

## 1. Webhook Signature Verification

Signature check ensures that payloads are originating from Razorpay. The backend computes the HMAC-SHA256 signature using the raw payload body and compared to the request header value:
```typescript
const isValid = crypto
  .createHmac('sha256', secret)
  .update(rawBody)
  .digest('hex') === signature;
```

---

## 2. Event Mapping Matrix

The adapter class maps incoming payloads to consistent internal events:

| Razorpay Event Type | Internal Event Type | Description |
| :--- | :--- | :--- |
| `payment.failed` | `PAYMENT_FAILED` | Captures failures, creates recovery cases and runs agent loop. |
| `payment.captured` | `PAYMENT_CAPTURED` | Resolves active cases and marks payments recovered. |
| `payment.authorized` | `PAYMENT_CAPTURED` | Alternative captured validation lifecycle trigger. |

---

## 3. Idempotency & De-duplication

To guard against duplicate deliveries, `webhook_events` enforces unique constraints on `(provider, event_id)`.
*   **Duplicate Request**: Database transaction rejects the duplicate event ID, short-circuiting the endpoint and returning `status: 'ignored'`.

---

## 4. Recovery Attribution Rules

When a successful `PAYMENT_CAPTURED` event occurs:
*   If recovery actions were previously executed for this case -> `recovery_source = 'RECOVERAI'`.
*   Else -> `recovery_source = 'ORGANIC'`.
