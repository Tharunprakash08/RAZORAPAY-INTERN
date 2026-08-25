# RecoverAI Pitch Presentation Slides

Autonomous Revenue Recovery Agent for failed checkouts.

---

## Slide 1: Cover
*   **Title**: RecoverAI
*   **Subtitle**: Autonomous Revenue Recovery Engine
*   **Tagline**: Predict. Decide. Recover.

---

## Slide 2: The Problem
*   Failed checkouts result in massive revenue leakage.
*   Traditional systems retry everything blindly, causing support costs and customer communication fatigue.

---

## Slide 3: Our Solution
*   Real-time payment failure capture.
*   ML-driven probability scoring + AI agentic strategy selection.
*   Decentralized, policy-controlled backend tools execution.

---

## Slide 4: Expected Value Prioritization
*   Sorts cases by Expected Recovery Value ($\text{Amount} \times \text{ML Probability}$) rather than raw transaction amount.
*   Payment B (₹10,000 × 90% = ₹9,000) is prioritized over Payment A (₹50,000 × 10% = ₹5,000).

---

## Slide 5: Decoupled Architecture
*   **Express Webhooks Router**: capture raw bodies, verify signatures, enforce idempotency checks.
*   **Python Subprocess**: spawns Scikit-Learn models.
*   **Agent Service**: resolves Ollama/fallback loop actions.

---

## Slide 6: Bounded Safety Guardrails
*   `MAX_RETRY_ATTEMPTS = 3`.
*   `MAX_MESSAGES = 2`.
*   `HIGH_VALUE_THRESHOLD = 50000` (Transactions $\ge$ ₹50,000 require manual admin approval).

---

## Slide 7: Business Value ROI
*   Selective customer contacts optimize message yield.
*   Baseline comparisons map captured net revenue improvements.

---

## Slide 8: Future Vision
*   Production-scale agent orchestrators.
*   Multi-channel notifications integrations (WhatsApp/Email/SMS).
*   Online learning retraining loops.
