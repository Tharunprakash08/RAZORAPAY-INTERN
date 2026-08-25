# RecoverAI Submission Description

## 1. Short Description (90 words)
RecoverAI is an autonomous revenue recovery agent that predicts which failed checkouts are worth recovering, chooses the next-best intervention, executes it within safety guardrails, and measures the revenue recovered. Utilizing a Scikit-Learn Random Forest model for probability prediction and a policy-guided agent loop for tool execution, RecoverAI prioritizes payments by Expected Recovery Value rather than raw transaction amount. This reduces support overhead, avoids customer communication fatigue, and optimizes recaptured revenue. Integrates with Razorpay Test Mode webhooks, featuring de-duplication idempotency tracking and signature verification.

---

## 2. Full Description (400 words)

### The Problem
When online payments fail, merchants suffer significant revenue leakage. Traditional recovery mechanisms are static and naive; they retry every transaction blindly, leading to customer communication fatigue, wasted contact credits, and high support overhead.

### The Solution: RecoverAI
RecoverAI transforms static recovery pipelines into autonomous, policy-guarded workflows:
1.  **Event Capture**: Listens to payment failures in real-time.
2.  **ML Risk Prediction**: Analyzes transaction amount, failure reason, customer history, and lifetime value using a Scikit-Learn Random Forest model to calculate a recovery probability.
3.  **Expected Value Prioritization**: Prioritizes cases by Expected Recovery Value ($\text{amount} \times \text{ML probability}$). A ₹10,000 payment with a 90% probability is prioritised over a ₹50,000 payment with a 10% probability, optimizing contact yield.
4.  **Agentic Decision**: The AI Agent selects the optimal intervention (Smart Retry, Payment Link, Escalation) and requests tool execution.
5.  **Policy Guardrails**: An Express-native guardrail intercept checks safety limits (max attempts, high value threshold ₹50,000) and triggers human approvals.
6.  **Tool Sandbox**: Bounded execution calls registered tools (mock payment link generators, scheduled retries) and records outcomes.

### Webhook & Integration Architecture
*   **Idempotency Engine**: Uses a database check constraint to ignore duplicate webhook retries.
*   **Signature Security**: Authenticates raw payload signatures using HMAC-SHA256.
*   **Attribution Model**: Evaluates preceding action tables to trace recoveries as `RECOVERAI` or `ORGANIC`.
*   **Failsafe fallback**: Operates in offline Demo Mode using simulated adapters if gateway connection is missing.
