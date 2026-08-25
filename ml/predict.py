import os
import sys
import json
import pandas as pd
import joblib

def baseline_predict(data):
    """
    Deterministic rule-based recovery probability baseline model (fallback).
    """
    prob = 0.50  # Center probability
    
    # Failure reason adjustments
    reason = data.get('failure_reason', 'network_failure')
    if reason == 'network_failure':
        prob += 0.35
    elif reason == 'expired_card':
        prob += 0.20
    elif reason == 'incorrect_pin':
        prob += 0.05
    elif reason == 'bad_credentials':
        prob += 0.02
    elif reason == 'insufficient_funds':
        prob -= 0.20
        
    # History adjustments
    successes = data.get('previous_success_count', 0)
    failures = data.get('previous_failure_count', 0)
    prob += min(successes * 0.03, 0.15)
    prob -= min(failures * 0.04, 0.12)
    
    # Subscription status
    if data.get('subscription_status', 0) == 1:
        prob += 0.08
        
    # Amount impact
    amount = data.get('amount', 1000)
    prob -= min(amount / 60000.0 * 0.15, 0.20)
    
    # Attempts fatigue
    attempts = data.get('recovery_attempts', 1)
    prob -= (attempts - 1) * 0.08
    
    # Clip probability
    prob = max(0.01, min(0.99, prob))
    return float(prob)

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"status": "error", "message": "Missing input JSON argument."}))
        sys.exit(1)
        
    input_str = sys.argv[1]
    try:
        data = json.loads(input_str)
    except Exception as e:
        print(json.dumps({"status": "error", "message": f"Failed to parse input JSON: {str(e)}"}))
        sys.exit(1)
        
    current_dir = os.path.dirname(__file__)
    model_path = os.path.join(current_dir, 'models', 'recovery_model.joblib')
    
    amount = float(data.get('amount', 0.0))
    
    # Check if model exists, fallback to baseline if it doesn't
    if not os.path.exists(model_path):
        prob = baseline_predict(data)
        risk_score = round(1.0 - prob, 4)
        ev = round(amount * prob, 2)
        print(json.dumps({
            "status": "success",
            "recovery_probability": round(prob, 4),
            "risk_score": risk_score,
            "expected_recovery_value": ev,
            "model_version": "recoverai-fallback-v1",
            "prediction_source": "fallback_rules"
        }))
        sys.exit(0)
        
    try:
        # Load model pipeline
        model = joblib.load(model_path)
        
        # Structure the input as a DataFrame matching the model training features
        row = pd.DataFrame([{
            'amount': amount,
            'payment_method': str(data.get('payment_method', 'card')),
            'failure_reason': str(data.get('failure_reason', 'network_failure')),
            'previous_success_count': int(data.get('previous_success_count', 0)),
            'previous_failure_count': int(data.get('previous_failure_count', 0)),
            'customer_lifetime_value': float(data.get('customer_lifetime_value', 0.0)),
            'subscription_status': int(data.get('subscription_status', 0)),
            'days_since_last_payment': int(data.get('days_since_last_payment', 1)),
            'recovery_attempts': int(data.get('recovery_attempts', 1))
        }])
        
        # Calculate prediction probability
        prob = model.predict_proba(row)[0][1]
        risk_score = round(1.0 - prob, 4)
        ev = round(amount * prob, 2)
        
        print(json.dumps({
            "status": "success",
            "recovery_probability": round(prob, 4),
            "risk_score": risk_score,
            "expected_recovery_value": ev,
            "model_version": "recoverai-rf-v1",
            "prediction_source": "ml_model"
        }))
        
    except Exception as e:
        # Safe fallback in case of feature errors or execution failure
        prob = baseline_predict(data)
        risk_score = round(1.0 - prob, 4)
        ev = round(amount * prob, 2)
        print(json.dumps({
            "status": "success",
            "recovery_probability": round(prob, 4),
            "risk_score": risk_score,
            "expected_recovery_value": ev,
            "model_version": "recoverai-fallback-v1",
            "prediction_source": "fallback_rules",
            "error": str(e)
        }))

if __name__ == '__main__':
    main()
