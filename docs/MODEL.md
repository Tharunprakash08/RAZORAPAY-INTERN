# Machine Learning Risk Model Specification

RecoverAI utilizes a Scikit-Learn Random Forest model to compute recovery probabilities for payment failures.

> [!IMPORTANT]
> **Synthetic Dataset Warning**: This model is trained on a synthetic dataset of 5,000 transaction logs for hackathon simulation evaluation. It does not represent real-world live merchant data.

---

## 1. Feature Variables Matrix

*   **Numerical Features**:
    *   `amount`: Transaction value in INR.
    *   `previous_success_count` / `previous_failure_count`: Indication of customer billing history loyalty.
    *   `customer_lifetime_value`: Total historical value.
    *   `days_since_last_payment`: Recency of user activity.
    *   `recovery_attempts`: Number of retry tasks.
*   **Categorical Features**:
    *   `payment_method`: card, upi, netbanking, wallet.
    *   `failure_reason`: insufficient_funds, network_failure, expired_card, incorrect_pin, bad_credentials.

---

## 2. Model Performance Summary
*   **Selected Model**: Random Forest Classifier
*   **Metrics**:
    *   Accuracy: **76.60%**
    *   F1-Score: **0.7845**
    *   ROC-AUC: **83.72%**
*   **Deterministic Fallback**: If the Python environment is unavailable, the server falls back to a Node-native logic to evaluate variables and assign scores.
