# RecoverAI Demo Guide

This guide is designed to walk a judge or reviewer through a 5-minute interactive checkout simulation of RecoverAI.

---

## 1. Resetting the Demo Environment

Click **Reset Demo** inside the simulator panel to clear any previous runs and restore database records.

---

## 2. Interactive Scenarios Presets

### Scenario A: Temporary Failure (Easy Recovery)
*   **Action**: Click **Easy Recovery** on the simulator panel.
*   **Result**: The AI Agent loop starts and displays live steps animation. `SMART_RETRY` is chosen, the payment succeeds, and the recovered revenue dashboard updates.

### Scenario B: Low Probability Failure
*   **Action**: Click **Low Probability** on the simulator panel.
*   **Result**: The AI Agent detects a low ML probability (12%) and triggers `STOP` safety rules. No automated actions are run, saving contact resources.

### Scenario C: High-Value Alert (₹60,000 Payment)
*   **Action**: Click **High Value Trigger** on the simulator panel.
*   **Result**: The amount exceeds the ₹50,000 safety threshold. The agent pauses, setting the case status to `Needs Approval`. Go to the table queue and click **Approve** to authorize the transaction.

---

## 3. Webhook signature testing via CLI

Send a simulated webhook manually using PowerShell:
```powershell
Invoke-RestMethod -Uri http://localhost:5000/api/webhooks/razorpay `
  -Method Post `
  -Headers @{ "x-razorpay-signature"="your_signature" } `
  -Body '{"id":"evt_test_123","event":"payment.failed"}'
```
*(If signatures are empty or invalid, the request is rejected with 400 Bad Request error).*
