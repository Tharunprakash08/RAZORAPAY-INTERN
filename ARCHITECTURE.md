# RecoverAI Architecture Blueprint

RecoverAI is structured as a decoupled architecture where a React single-page frontend communicates with a Node/Express REST API backend, which delegates real-time mathematical inferences to a Python ML subprocess.

---

## 1. Directory Layout

```text
/razorpay-revenue-recovery/
  ├── data/                  # Persistent SQLite database store
  ├── ml/                    # Machine Learning pipeline, model binaries & metrics
  │     ├── data/            # Generated training csv files
  │     ├── models/          # joblib serialized pipelines
  │     ├── generate_dataset.py
  │     ├── train_model.py
  │     ├── evaluate_model.py
  │     └── predict.py
  ├── backend/               # REST APIs using Express and SQLite
  │     ├── src/
  │     │     ├── db/        # SQL Migrations, Seeder helper, and Database client
  │     │     ├── services/  # Agent loops, Tool registries, Razorpay service API
  │     │     ├── index.ts   # Express routing endpoints, ML adapter and error handling
  │     │     └── index.test.ts
  ├── frontend/              # Frontend client using React, Vite, TS and Tailwind
  │     ├── src/
  │     │     ├── App.tsx    # Dashboard core panel layout
  │     │     ├── index.css
  │     │     └── main.tsx
```

---

## 2. Core Service Components

### A. Revenue Risk Engine & Prioritization
Computes expected recovery value for every failed payment:
$$\text{Expected Recovery Value} = \text{Payment Amount} \times \text{ML Recovery Probability}$$
Cases in the recovery queue are ordered strictly by this Expected Recovery Value descending.

### B. Machine Learning Inference Pipeline
The backend spawns a python subprocess running `python ml/predict.py '<json_input>'` which evaluates random forest metrics. Fallbacks behave natively in Node if Python environments are missing.

### C. Webhook Signature & Idempotency Pipeline
*   **Signature Verification**: Authenticates raw payload signatures using `RAZORPAY_WEBHOOK_SECRET`.
*   **Idempotency Engine**: Intercepts webhook delivery events, checking for uniqueness on `(provider, event_id)` inside the `webhook_events` SQLite table.
*   **Attribution Engine**: Maps payment recovery source as `RECOVERAI` or `ORGANIC` based on preceding action logs.
