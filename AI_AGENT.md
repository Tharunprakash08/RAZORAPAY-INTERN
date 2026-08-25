# RecoverAI Controlled AI Agent Specification

RecoverAI implements a policy-guarded AI Recovery Agent. The agent executes within a bounded runtime loop with explicit tool access and strict safety validation.

---

## 1. Separation of Responsibilities

*   **Machine Learning Model**: Computes recovery probability, risk, and expected value.
*   **AI Agent Service**: Analyzes metrics and customer history to select the intervention strategy and invoke tools.
*   **Guardrail Engine**: Intercepts decisions to enforce limits (retries, messages) and escalates high-value transactions.
*   **Tools Engine**: Performs actual database updates and generates mock payment links.

---

## 2. Tool Registry Specification

| Tool Name | Scope | Permission | Risk Level | Description |
| :--- | :--- | :--- | :--- | :--- |
| `get_payment` | Read | `READ` | Low | Fetches payment variables |
| `get_customer` | Read | `READ` | Low | Fetches customer CLV details |
| `get_payment_history` | Read | `READ` | Low | Retrieves success/failure history |
| `calculate_recovery_prediction` | ML Compute | `READ/COMPUTE` | Low | Runs ML random forest classifier |
| `recommend_intervention` | Decision | `DECISION` | Low | Recommends optimal strategy |
| `create_payment_link` | Action | `ACTION` | Medium | Generates simulated payment link |
| `schedule_retry` | Action | `ACTION` | Medium | Schedules automated retry attempt |
| `send_recovery_message` | Action | `ACTION` | Medium | Sends SMS or email checkout link |
| `check_payment_status` | Read | `READ` | Low | Inspects payment captured status |
| `record_action` | Write | `WRITE` | Low | Records audit trail event logs |
| `stop_recovery` | Control | `CONTROL` | High | Cancels recovery workflow |

---

## 3. Policy Guardrails Engine

All agent decisions are checked against the hardcoded safety engine in backend code prior to tool execution:
*   `MAX_RETRY_ATTEMPTS = 3` (stops execution if attempts >= 3).
*   `MAX_MESSAGES = 2` (stops SMS/Email spam).
*   `HIGH_VALUE_THRESHOLD = 50000` (Transactions >= ₹50,000 are locked waiting for admin approval).

---

## 4. LLM Fallback Provider

To guarantee offline operation, RecoverAI abstracts LLM connections:
*   **Ollama Local Engine**: Connects via native fetch query to `http://localhost:11434` parsing JSON templates.
*   **Fallback Agent Provider**: A deterministic matrix resolving state variables directly if Ollama is offline or returns invalid objects.
*   Both providers share the same JSON output schema, ensuring consistent guardrail enforcement and audit trails.
