# Demo Fail-Safe Backup Matrix

To prevent presentation failure due to network issues or API outages, RecoverAI utilizes the following fallback mechanisms:

---

## 1. Razorpay Gateway Outage
*   **Fail-Safe**: If client credentials are not configured or connection checks fail, the application defaults to **Demo Mode Active**. Mock failed events enter via the `DemoEventAdapter` and proceed downstream.

---

## 2. LLM / AI Provider Outage
*   **Fail-Safe**: If Ollama or cloud provider requests timeout, the factory service switches to the `FallbackAgentProvider`. The agent evaluates features via a deterministic rules matrix, outputting the identical JSON schema.

---

## 3. ML Subprocess Outage
*   **Fail-Safe**: If Python is missing or execution errors occur during subprocess spawn, the Node.js backend switches to the fallback rules calculator to assign recovery probability scores.
