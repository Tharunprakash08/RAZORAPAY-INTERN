# Security Protocols & Policies

RecoverAI enforces strict security controls to safeguard merchant data and isolate operations.

---

## 1. Secrets Isolation
All keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) are loaded from server-side environment variables. Secrets are never sent to the frontend or printed in console logs.

---

## 2. Webhook Signature Validation
Webhook requests must include the `x-razorpay-signature` header. The backend computes the HMAC-SHA256 signature using the raw payload body and compares it directly:
```typescript
const isValid = crypto
  .createHmac('sha256', secret)
  .update(rawBody)
  .digest('hex') === signature;
```

---

## 3. Idempotency Controls
The `webhook_events` table enforces a unique constraint on `(provider, event_id)`. Duplicate webhook requests are short-circuited immediately to prevent redundant Agent runs and API calls.

---

## 4. Bounded Agent Executions
*   **Max Steps**: Agent loop is capped at a maximum of 5 steps to prevent runaway loops.
*   **Tool Sandboxing**: The agent is restricted to calling explicit backend tools matching strict schema parameter types. Arbitrary commands are blocked.
*   **Human Approvals**: High-value transactions ($\ge$ ₹50,000) are paused and require manual administrator override.
