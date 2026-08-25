import os
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

def generate_synthetic_data(num_records=5000, seed=42):
    np.random.seed(seed)
    
    # 1. Unique Identifiers
    payment_ids = [f"pay_{np.random.randint(100000, 999999)}_{i}" for i in range(num_records)]
    customer_ids = [f"cust_{np.random.randint(1000, 9999)}" for _ in range(num_records)]
    
    # 2. Amount (INR)
    amount = np.random.lognormal(mean=8.5, sigma=1.0, size=num_records)
    amount = np.clip(amount, 100, 200000).round(2)
    
    # 3. Currency
    currency = ['INR'] * num_records
    
    # 4. Payment Method
    payment_methods = ['card', 'upi', 'netbanking', 'wallet']
    payment_method = np.random.choice(payment_methods, size=num_records, p=[0.4, 0.4, 0.15, 0.05])
    
    # 5. Failure Reason
    failure_reasons = ['insufficient_funds', 'network_failure', 'expired_card', 'incorrect_pin', 'bad_credentials']
    failure_reason = np.random.choice(failure_reasons, size=num_records, p=[0.4, 0.25, 0.15, 0.12, 0.08])
    
    # 6. Previous successful / failed payment counts
    previous_success_count = np.random.poisson(lam=5, size=num_records)
    previous_failure_count = np.random.poisson(lam=1.5, size=num_records)
    
    # 7. Customer Lifetime Value (CLV)
    clv = previous_success_count * amount * np.random.uniform(0.8, 1.2, size=num_records)
    clv = np.clip(clv, 0, 1000000).round(2)
    
    # 8. Subscription Status (0 or 1)
    subscription_status = np.random.choice([0, 1], size=num_records, p=[0.7, 0.3])
    
    # 9. Days since last payment
    days_since_last_payment = np.random.exponential(scale=15, size=num_records).round().astype(int)
    days_since_last_payment = np.clip(days_since_last_payment, 1, 90)
    
    # 10. Recovery Attempts (number of times we try to recover)
    recovery_attempts = np.random.choice([1, 2, 3], size=num_records, p=[0.6, 0.3, 0.1])
    
    # 11. Created at timeline
    start_date = datetime(2026, 1, 1)
    created_at = [start_date + timedelta(minutes=int(np.random.randint(0, 1440 * 60))) for _ in range(num_records)]
    
    # Create temp DataFrame for logical evaluation
    df = pd.DataFrame({
        'payment_method': payment_method,
        'failure_reason': failure_reason,
        'previous_success_count': previous_success_count,
        'previous_failure_count': previous_failure_count,
        'customer_lifetime_value': clv,
        'subscription_status': subscription_status,
        'amount': amount,
        'recovery_attempts': recovery_attempts,
        'days_since_last_payment': days_since_last_payment
      })

    # Probability of recovery
    prob = np.zeros(num_records)
    
    # Add rules
    # 1. Failure reason (temporary errors are easy to recover)
    prob[df['failure_reason'] == 'network_failure'] += 0.40
    prob[df['failure_reason'] == 'expired_card'] += 0.25
    prob[df['failure_reason'] == 'incorrect_pin'] += 0.10
    prob[df['failure_reason'] == 'insufficient_funds'] -= 0.25
    
    # 2. Historical loyal customer metrics
    prob += np.clip(df['previous_success_count'] * 0.04, 0, 0.20)
    prob -= np.clip(df['previous_failure_count'] * 0.05, 0, 0.15)
    prob += df['subscription_status'] * 0.10
    
    # 3. High payment amount is harder to recover (insufficient funds issues)
    prob -= np.clip(df['amount'] / 50000.0 * 0.15, 0, 0.25)
    
    # 4. Old failed payments / high recovery attempts indicate customer fatigue
    prob -= (df['recovery_attempts'] - 1) * 0.10
    prob -= np.clip(df['days_since_last_payment'] / 30.0 * 0.10, 0, 0.20)
    
    # Base probability offset
    prob += 0.50
    
    # Add minor noise
    prob += np.random.normal(0, 0.05, size=num_records)
    prob = np.clip(prob, 0.01, 0.99)
    
    # Assign target binary outcome
    recovered = (np.random.rand(num_records) < prob).astype(int)
    
    # Calculate recovery time in hours (only applicable if recovered)
    recovery_time_hours = []
    for idx, is_rec in enumerate(recovered):
      if is_rec == 1:
        # Network failures resolve quickly, payment links take time
        reason = failure_reason[idx]
        if reason == 'network_failure':
          hours = np.random.uniform(0.1, 2.0)
        elif reason == 'incorrect_pin':
          hours = np.random.uniform(1.0, 12.0)
        else:
          hours = np.random.uniform(6.0, 72.0)
        recovery_time_hours.append(round(hours, 2))
      else:
        recovery_time_hours.append(np.nan)
        
    # Map payment_status based on recovered status
    payment_status = ['recovered' if r == 1 else 'failed_recovery' for r in recovered]
    
    # Create final structured DataFrame
    final_df = pd.DataFrame({
        'payment_id': payment_ids,
        'customer_id': customer_ids,
        'amount': amount,
        'currency': currency,
        'payment_method': payment_method,
        'payment_status': payment_status,
        'failure_reason': failure_reason,
        'previous_success_count': previous_success_count,
        'previous_failure_count': previous_failure_count,
        'customer_lifetime_value': clv,
        'subscription_status': subscription_status,
        'days_since_last_payment': days_since_last_payment,
        'recovery_attempts': recovery_attempts,
        'recovered': recovered,
        'recovery_time_hours': recovery_time_hours,
        'created_at': [dt.strftime('%Y-%m-%d %H:%M:%S') for dt in created_at]
    })
    
    return final_df

if __name__ == '__main__':
    data_dir = os.path.join(os.path.dirname(__file__), 'data')
    os.makedirs(data_dir, exist_ok=True)
    dataset_path = os.path.join(data_dir, 'payment_dataset.csv')
    
    print("Generating expanded synthetic dataset...")
    df = generate_synthetic_data(5000)
    df.to_csv(dataset_path, index=False)
    print(f"Generated {len(df)} records and saved to {dataset_path}")
    print("Columns in dataset:", list(df.columns))
