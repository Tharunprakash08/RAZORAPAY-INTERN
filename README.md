# RecoverAI

> Autonomous Revenue Recovery Agent
> **Predict. Decide. Recover.**

RecoverAI is an AI-powered revenue recovery agent that identifies failed payments at risk, predicts the probability of recovery, decides the best intervention, executes a bounded recovery workflow, observes the result, and measures recovered revenue.

---

## 📌 Problem
When checkout payments fail, merchants experience significant revenue leakage. Rules-based recovery engines retry every failed payment blindly, resulting in high contact costs, communication fatigue, and customer churn.

## 💡 Solution
RecoverAI evaluates failed transactions in real-time, predicting recovery probabilities, choosing optimal intervention strategies, and executing them via a sandboxed tools registry under strict safety guardrails.

## 🌟 Why RecoverAI?
Unlike static rules, RecoverAI adapts to the failure reason, historical loyalty metrics, and transaction values. It optimizes support costs by only contacting customers when expected yield outweighs contact costs.

## 🚀 Key Innovation: Expected Recovery Value
RecoverAI prioritizes the recovery queue by **Expected Recovery Value** instead of raw payment amount:
$$\text{Expected Recovery Value} = \text{Payment Amount} \times \text{ML Probability}$$
*   **Payment A**: ₹50,000 × 10% Probability = ₹5,000 Expected Value (Priority: LOW)
*   **Payment B**: ₹10,000 × 90% Probability = ₹9,000 Expected Value (Priority: HIGH)

## 🔄 How It Works
$$\text{Predict} \rightarrow \text{Reason} \rightarrow \text{Decide} \rightarrow \text{Guardrail} \rightarrow \text{Act} \rightarrow \text{Observe} \rightarrow \text{Recover}$$

1.  **Predict**: ML model scores probability of recovery.
2.  **Reason/Decide**: AI Agent selects strategy and requests tool execution.
3.  **Guardrail**: Enforces retry thresholds and triggers admin override blocks on high values.
4.  **Act/Observe**: Sandbox tools execute retries, verify captures, and update analytics.

---

## 🛠️ Architecture
RecoverAI uses a decoupled architecture:
*   **Frontend**: Single-page client dashboard in React/Vite.
*   **Backend**: Node/Express server and persistent SQLite storage.
*   **ML Pipeline**: Python subprocess executing Random Forest classifiers.

## 🤖 AI Agent
*   **Bounded Loop**: Limited to `MAX_AGENT_STEPS = 5`.
*   **Tool Registry**: Explicit permissions (`READ`, `WRITE`, `ACTION`, `CONTROL`) map to sandboxed functions.
*   **LLM Provider**: Connects to local Ollama endpoints and falls back to a rules provider if offline.

## 📊 ML Model
*   **Model**: Random Forest Classifier trained on 5,000 logs (F1-score: **0.7845**).
*   **Fallback**: Standard rules calculator evaluates variables if Python is missing.

## 🔗 Razorpay Integration
*   **Webhook endpoint**: `POST /api/webhooks/razorpay` captures events (`payment.failed`, `payment.captured`).
*   **Security**: Signature verification using HMAC-SHA256.
*   **Idempotency**: Unique constraint checks on `(provider, event_id)` inside `webhook_events`.

## 🛡️ Safety & Guardrails
*   `MAX_RETRY_ATTEMPTS = 3`
*   `MAX_MESSAGES = 2`
*   `HIGH_VALUE_THRESHOLD = 50000` (Transactions $\ge$ ₹50,000 require manual override).

## 🎮 Demo Mode
If Razorpay keys are not configured, RecoverAI operates in offline Demo Mode using simulated adapters, ensuring the application remains functional.

---

## 💻 Tech Stack
*   **Frontend**: React, Vite, TS, Tailwind CSS, Recharts, Lucide Icons
*   **Backend**: Node.js, Express, TS, SQLite, Razorpay Node SDK
*   **ML Pipeline**: Python 3 (pandas, numpy, scikit-learn, joblib)

## 📥 Installation & Setup
1.  **Clone the workspace** and install Python packages:
    ```bash
    pip install -r ml/requirements.txt
    ```
2.  **Generate Dataset & Train Model**:
    ```bash
    python ml/generate_dataset.py
    python ml/train_model.py
    python ml/evaluate_model.py
    ```
3.  **Install Backend & Frontend dependencies**:
    ```bash
    cd backend && npm install
    cd ../frontend && npm install
    ```

## ⚙️ Environment Variables
Create a `.env` file in the `/backend` folder:
```env
PORT=5000
NODE_ENV=development
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=test_webhook_secret_key_123
AI_PROVIDER=fallback
```

## 🏃 Running Locally
1.  **Start Backend**: `cd backend && npm run dev`
2.  **Start Frontend**: `cd frontend && npm run dev`
3.  Open `http://localhost:5173`.

## 🧪 Testing
```bash
cd backend
npm test
```

## ☁️ Deployment
*   **Frontend**: Host client on Vercel/Netlify.
*   **Backend**: Host server on Heroku/Render/Railway. Set connection variables.
*   **Database**: Replace local SQLite with PostgreSQL/Supabase.

---

## 📈 Evaluation
Calculated business impact on test subsets demonstrates net savings of **INR 62,012.41** compared to naive retry sorting by avoiding contact costs (₹250 per customer).

## ⚠️ Limitations
*   **Synthetic Dataset**: The model is trained on synthetic data for evaluation.
*   **Test Gateways**: Operates under Razorpay Test Mode constraints.

## 🗺️ Future Roadmap
*   Support multi-channel integrations (WhatsApp/Email/SMS).
*   Merchant-specific policy configurations.
*   Online learning retraining models.

---

## 💡 Hackathon Note
This project is built for the **Razorpay AI Buildathon**. All metrics and recovery parameters in Demo Mode are simulated and clearly labeled.
