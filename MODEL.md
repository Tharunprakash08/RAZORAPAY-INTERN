# RecoverAI ML Model Specification

RecoverAI uses an offline-trained Random Forest classifier pipeline to predict recovery probabilities for failed payment attempts.

---

## 1. Synthetic Dataset Characteristics

The model is trained on a synthetic dataset of **5,000 payment logs** generated via `/ml/generate_dataset.py` with reproducible seed `42`.

### Features
*   **Numerical features**:
    *   `amount`: Transaction value in INR. Larger values are mathematically biased lower due to card limits or higher customer verification friction.
    *   `previous_success_count` / `previous_failure_count`: Indication of customer billing loyalty.
    *   `customer_lifetime_value`: Total historical value in INR.
    *   `days_since_last_payment`: Recency of activity.
    *   `recovery_attempts`: Number of retries. Greater attempts imply customer fatigue and lower probability of recovery.
*   **Categorical features**:
    *   `payment_method`: card, upi, netbanking, wallet.
    *   `failure_reason`: insufficient_funds, network_failure, expired_card, incorrect_pin, bad_credentials.

---

## 2. Model Performance

The script `/ml/train_model.py` compares two pipelines:
1.  **Random Forest Classifier** (Selected Model) — **F1-Score: 0.7845**
2.  **Logistic Regression** (Baseline) — **F1-Score: 0.7834**

### Key Metrics
*   **Accuracy**: 76.60%
*   **F1-Score**: 78.45%
*   **ROC-AUC**: 83.72%

---

## 3. Configurable Business Cost Model

In payment recovery, misclassification costs are highly asymmetrical:
*   **False Positive (FP)**: Predicting a payment will recover when it fails. We spend contact resources unnecessarily. Unit cost = **₹250**.
*   **False Negative (FN)**: Predicting a payment won't recover when it actually could. We skip recovery efforts, losing the entire transaction amount.
*   **Expected Revenue Impact (Net Value)**: RecoverAI optimizes cost vs yield by selecting interventions only when expected yield outweighs contact costs:
    $$\text{Net Yield} = \text{True Positives Amount} - (\text{True Positives} + \text{False Positives}) \times 250$$

RecoverAI captures **INR 3,015,737.59** in Net Revenue from the test subset.

---

## 4. Fallback risk scoring calculation

If the python ML model or python installation is unavailable, the system transparently falls back to a deterministic rule scoring engine:
*   Start with baseline probability of `0.50`.
*   Add `0.35` for `network_failure`.
*   Add `0.20` for `expired_card`.
*   Deduct `0.20` for `insufficient_funds`.
*   Adjust based on customer loyalty ratio (`previous_success_count` vs `previous_failure_count`).
*   Risk score is strictly calculated as `1.0 - recovery_probability`, mapped between `[0.01, 0.99]`.
