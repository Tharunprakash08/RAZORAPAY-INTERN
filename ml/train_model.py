import os
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
import joblib

def train():
    current_dir = os.path.dirname(__file__)
    dataset_path = os.path.join(current_dir, 'data', 'payment_dataset.csv')
    
    if not os.path.exists(dataset_path):
        raise FileNotFoundError(f"Dataset not found. Run generate_dataset.py first.")
        
    df = pd.read_csv(dataset_path)
    
    # Separate features and target
    # Ignore non-feature identifier columns during training
    X = df.drop(columns=['payment_id', 'customer_id', 'payment_status', 'recovered', 'recovery_time_hours', 'created_at', 'currency'])
    y = df['recovered']
    
    # Define features
    categorical_features = ['payment_method', 'failure_reason']
    numerical_features = [
        'amount', 
        'previous_success_count', 
        'previous_failure_count', 
        'customer_lifetime_value', 
        'subscription_status', 
        'days_since_last_payment', 
        'recovery_attempts'
    ]
    
    # Create preprocessing pipeline
    preprocessor = ColumnTransformer(
        transformers=[
            ('num', StandardScaler(), numerical_features),
            ('cat', OneHotEncoder(handle_unknown='ignore'), categorical_features)
        ])
    
    # 1. Random Forest Pipeline
    rf_pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('classifier', RandomForestClassifier(n_estimators=100, max_depth=10, min_samples_leaf=4, random_state=42))
    ])
    
    # 2. Logistic Regression Pipeline
    lr_pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('classifier', LogisticRegression(max_iter=1000, random_state=42))
    ])
    
    # Train/test split with stratification
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    
    print("Training Random Forest baseline...")
    rf_pipeline.fit(X_train, y_train)
    rf_preds = rf_pipeline.predict(X_test)
    rf_f1 = f1_score(y_test, rf_preds)
    print(f"Random Forest F1-Score: {rf_f1:.4f}")
    
    print("Training Logistic Regression baseline...")
    lr_pipeline.fit(X_train, y_train)
    lr_preds = lr_pipeline.predict(X_test)
    lr_f1 = f1_score(y_test, lr_preds)
    print(f"Logistic Regression F1-Score: {lr_f1:.4f}")
    
    # Pick the best model based on F1-Score
    best_pipeline = rf_pipeline
    best_model_name = "RandomForestClassifier"
    best_f1 = rf_f1
    
    if lr_f1 > rf_f1:
        best_pipeline = lr_pipeline
        best_model_name = "LogisticRegression"
        best_f1 = lr_f1
        
    print(f"\nBest Model Selected: {best_model_name} (F1: {best_f1:.4f})")
    
    # Save the pipeline
    models_dir = os.path.join(current_dir, 'models')
    os.makedirs(models_dir, exist_ok=True)
    model_path = os.path.join(models_dir, 'recovery_model.joblib')
    
    joblib.dump(best_pipeline, model_path)
    print(f"Saved best model pipeline to {model_path}")
    
if __name__ == '__main__':
    train()
