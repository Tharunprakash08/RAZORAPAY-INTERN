# Final Demo Presentation Script (5-Minute Path)

Follow this deterministic sequence during the video recording:

---

## 0:00–0:30 — Problem & Hook
> "Imagine a merchant has ₹10 Lakhs in failed payments. A traditional system retries everything, leading to wasted contact credits and communication fatigue. RecoverAI asks: Which payments are actually worth recovering? It calculates the Expected Recovery Value (payment amount × probability) and prioritizes the highest values first."

---

## 0:30–1:00 — Overview Dashboard
*   Point out KPIs: Revenue at Risk, Expected Recovery, Recovered Revenue, Recovery Rate.
*   Point out the Funnel chart mapping failed checkouts to successful recoveries.

---

## 1:00–1:30 — Trigger Judge Demo
*   Click **⚡ Run Judge Demo (Scenario A)** inside the simulator presets card.
*   Show step-by-step pipeline animation (EVENT $\rightarrow$ ANALYZE $\rightarrow$ PREDICT $\rightarrow$ DECIDE $\rightarrow$ GUARDRAIL $\rightarrow$ ACT $\rightarrow$ OBSERVE).

---

## 1:30–2:00 — ML Probability
*   Point out recovery probability (84%), risk score, and expected value (₹4,200).
*   Explain the Random Forest classifier.

---

## 2:00–2:45 — AI Agent Decision
*   Inspect decision details: `SMART_RETRY` selection, confidence (91%), and positive/negative features analyzed.

---

## 2:45–3:15 — Safety Guardrails
*   Explain how the Guardrail Engine checks bounds (max retries, high value).
*   "AI recommends the action, but backend policies determine whether it is allowed."

---

## 3:15–3:45 — Recovery Capture
*   Show retry execution, payment status changing to `recovered`, and dashboard metrics increasing.

---

## 3:45–4:15 — Audit Log Trail
*   Open **Audit Trail** page to show chronological records (actor, reasoning, event type).

---

## 4:15–4:45 — Safety Override Scenarios
*   Click **High Value Trigger** (₹60,000 scenario). Show case paused on `needs_approval`. Click **Approve** to execute manually.
*   Click **Low Probability** (₹2,000 scenario). Show case resolving to `STOP` with zero contact actions.

---

## 4:45–5:00 — Closing
> "RecoverAI doesn't blindly retry failed payments. It predicts what is worth recovering, chooses the best intervention, acts within guardrails, and measures the outcome."
