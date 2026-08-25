import os
import json
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix
import joblib

def evaluate():
    current_dir = os.path.dirname(__file__)
    dataset_path = os.path.join(current_dir, 'data', 'payment_dataset.csv')
    model_path = os.path.join(current_dir, 'models', 'recovery_model.joblib')
    
    if not os.path.exists(dataset_path):
        raise FileNotFoundError("Dataset not found. Run generate_dataset.py first.")
    if not os.path.exists(model_path):
        raise FileNotFoundError("Model pipeline not found. Run train_model.py first.")
        
    df = pd.read_csv(dataset_path)
    X = df.drop(columns=['payment_id', 'customer_id', 'payment_status', 'recovered', 'recovery_time_hours', 'created_at', 'currency'])
    y = df['recovered']
    
    # Train/test split with stratification
    _, X_test, _, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    
    # Load model pipeline
    model = joblib.load(model_path)
    
    # Run predictions
    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]
    
    # Calculate metrics
    accuracy = accuracy_score(y_test, y_pred)
    precision = precision_score(y_test, y_pred)
    recall = recall_score(y_test, y_pred)
    f1 = f1_score(y_test, y_pred)
    roc_auc = roc_auc_score(y_test, y_prob)
    
    cm = confusion_matrix(y_test, y_pred)
    tn, fp, fn, tp = cm.ravel()
    
    # --- Configurable Business Cost & Revenue Model ---
    FP_CONTACT_COST = 250.0  # Cost of recovery contact (₹250)
    
    # 1. Total Recovered Revenue: Sum of payment amounts where actual=1 and predicted=1 (True Positives)
    tp_indices = (y_test == 1) & (y_pred == 1)
    total_recovered_revenue = float(X_test.loc[tp_indices, 'amount'].sum())
    
    # 2. Total Cost of Recovery Attempts: (TP + FP) * FP_CONTACT_COST
    total_attempts_count = int(tp) + int(fp)
    total_recovery_cost = total_attempts_count * FP_CONTACT_COST
    
    # 3. Net Revenue Recovered: Total Recovered Revenue - Total Recovery Cost
    net_revenue_recovered = total_recovered_revenue - total_recovery_cost
    
    # 4. Naive Strategy Baseline: Try to recover all failures (Standard Naive Retry)
    # Naive Total Recovered = actual positives sum
    total_failed_revenue = float(X_test.loc[y_test == 1, 'amount'].sum())
    naive_recovery_cost = len(y_test) * FP_CONTACT_COST
    naive_net_recovered = total_failed_revenue - naive_recovery_cost
    
    # Expected Revenue Impact (RecoverAI net advantage over Naive Retry)
    # RecoverAI avoids contacting actual negatives (saves TN * 250), but misses FN cases
    # RecoverAI Net = TP_amount - (TP + FP) * 250
    # Naive Net = (TP + FN)_amount - (TP + FP + FN + TN) * 250
    # Difference (RecoverAI Net - Naive Net) = (FN + TN) * 250 - FN_amount
    expected_revenue_impact = net_revenue_recovered - naive_net_recovered
    
    metrics = {
        "model_version": "recoverai-rf-v1",
        "accuracy": float(accuracy),
        "precision": float(precision),
        "recall": float(recall),
        "f1_score": float(f1),
        "roc_auc": float(roc_auc),
        "confusion_matrix": {
            "true_negatives": int(tn),
            "false_positives": int(fp),
            "false_negatives": int(fn),
            "true_positives": int(tp)
        },
        "business_cost_analysis": {
            "false_positive_unit_cost": float(FP_CONTACT_COST),
            "total_recovered_revenue": float(total_recovered_revenue),
            "total_recovery_cost": float(total_recovery_cost),
            "net_revenue_recovered": float(net_revenue_recovered),
            "naive_baseline_net_recovered": float(naive_net_recovered),
            "expected_revenue_impact": float(expected_revenue_impact)
        }
    }
    
    metrics_path = os.path.join(current_dir, 'model_metrics.json')
    with open(metrics_path, 'w') as f:
        json.dump(metrics, f, indent=4)
        
    print("Model Evaluation Complete:")
    print(f"Accuracy:  {accuracy:.4f}")
    print(f"F1 Score:  {f1:.4f}")
    print(f"ROC-AUC:   {roc_auc:.4f}")
    print(f"Net Revenue Recovered: INR {net_revenue_recovered:,.2f}")
    print(f"Saved evaluation metrics to {metrics_path}")

if __name__ == '__main__':
    evaluate()
