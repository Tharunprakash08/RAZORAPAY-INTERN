# RecoverAI Security & Guardrails Protocol

RecoverAI employs security layers to isolate model predictions, restrict agent executions, validate inputs, and safeguard merchant credentials.

---

## 1. Tool Sandbox & Permissions Boundary

The AI Agent never executes code directly. It can only request execution of registered tools mapping to the following permissions:
*   `READ` / `READ/COMPUTE`: Fetches payment data and prediction probability scores. No state modification allowed.
*   `WRITE`: Appends logs to the audit database.
*   `ACTION` / `CONTROL`: Triggers transaction adjustments and mock notifications.

---

## 2. Webhook Signature Verification

Before updating transaction records or running Agent loops, the webhook endpoint parses the raw request body and computes a cryptographic signature matching `x-razorpay-signature` using HMAC-SHA256 and `RAZORPAY_WEBHOOK_SECRET`. Unsigned or invalid requests are instantly rejected.

---

## 3. Idempotency & Unique Constraints

To prevent duplicate webhook retries from triggering concurrent Agent runs, the `webhook_events` table enforces a unique constraint on `(provider, event_id)`. Duplicate webhook requests are short-circuited and ignored without launching redundant operations.

---

## 4. Secret Isolation

Merchant keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) remain strictly server-side. The frontend settings page only queries connection status results and displays masked values (`rzp_test_xxxxxx...`), preventing credential exposure.

---

## 5. High-Value Guardrails Escalation

If a transaction amount exceeds the `HIGH_VALUE_THRESHOLD = 50000` (INR):
1.  The Agent loops pauses.
2.  The case status in the SQLite database is changed to `needs_approval`.
3.  A `HUMAN_APPROVAL_REQUESTED` event is logged in the audit trail.
4.  Override controls are disabled until an administrator manually executes approve or reject actions.
