# AI Recovery Agent Specification

The RecoverAI agent acts within a policy-guarded sandboxed loop to recommend, validate, and execute recovery actions.

---

## 1. Sequence Workflow

```text
[Recovery Case] 
      ↓
[Agent Context] ── (Payment, Customer, LTV, ML Prediction, History)
      ↓
[AI Provider] ── (Ollama / Fallback Provider)
      ↓
[Agent Decision JSON] ── { decision, reason, confidence, tool, requires_human_approval }
      ↓
[Guardrail Engine] ── (Verify Max Attempts, High-Value limits check)
      ↓
[Tool Execution] ── (schedule_retry, create_payment_link, send_recovery_message)
      ↓
[Outcome Observation] ── (Succeeds or logs failed action)
      ↓
[Audit trail logs]
```

---

## 2. Agent Core Limits & Controls
*   **Loop Bounding**: Limits steps to a maximum of 5 to prevent runaway execution loops.
*   **Tool Registry**: Explicit permissions (`READ`, `WRITE`, `ACTION`, `CONTROL`, `DECISION`, `READ/COMPUTE`) map to tools. Arbitrary command execution is strictly blocked.
*   **High-Value Guardrails**: Payments $\ge$ ₹50,000 are paused, changing status to `Needs Approval` and requiring manual administrator override.
