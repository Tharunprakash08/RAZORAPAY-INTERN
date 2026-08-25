-- RecoverAI Relational Database Schema

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    customer_lifetime_value REAL DEFAULT 0.0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'INR',
    payment_method TEXT,
    status TEXT NOT NULL, -- failed, recovered, pending_recovery, failed_recovery, captured
    failure_reason TEXT,
    data_source TEXT DEFAULT 'DEMO', -- RAZORPAY_TEST, DEMO
    recovery_source TEXT DEFAULT NULL, -- RECOVERAI, ORGANIC, DEMO, MANUAL
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

-- Payment Attempts table
CREATE TABLE IF NOT EXISTS payment_attempts (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    attempt_number INTEGER NOT NULL,
    status TEXT NOT NULL, -- failed, success
    failure_reason TEXT,
    attempted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

-- Recovery Cases table
CREATE TABLE IF NOT EXISTS recovery_cases (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    risk_score REAL DEFAULT 0.0,
    recovery_probability REAL DEFAULT 0.0,
    expected_recovery_value REAL DEFAULT 0.0,
    recommended_action TEXT,
    status TEXT NOT NULL, -- active, completed, failed, needs_approval
    model_version TEXT DEFAULT 'recoverai-rf-v1',
    prediction_source TEXT DEFAULT 'ml_model',
    data_source TEXT DEFAULT 'DEMO', -- RAZORPAY_TEST, DEMO
    recovery_source TEXT DEFAULT NULL, -- RECOVERAI, ORGANIC, DEMO, MANUAL
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

-- Recovery Actions table
CREATE TABLE IF NOT EXISTS recovery_actions (
    id TEXT PRIMARY KEY,
    recovery_case_id TEXT NOT NULL,
    action_type TEXT NOT NULL, -- smart_retry, payment_link, personalized_reminder, stop, human_escalation
    reason TEXT,
    confidence REAL DEFAULT 0.0,
    status TEXT NOT NULL, -- pending_approval, executed, failed
    agent_run_id TEXT,
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    result TEXT,
    FOREIGN KEY (recovery_case_id) REFERENCES recovery_cases(id) ON DELETE CASCADE
);

-- Agent Decisions table
CREATE TABLE IF NOT EXISTS agent_decisions (
    id TEXT PRIMARY KEY,
    recovery_case_id TEXT NOT NULL,
    decision TEXT NOT NULL,
    reasoning TEXT,
    confidence REAL DEFAULT 0.0,
    evidence TEXT, -- JSON string
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (recovery_case_id) REFERENCES recovery_cases(id) ON DELETE CASCADE
);

-- Audit Logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    entity_id TEXT,
    action TEXT NOT NULL,
    actor TEXT NOT NULL, -- system, agent, admin
    reasoning TEXT,
    agent_run_id TEXT,
    metadata TEXT, -- JSON string
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Webhook Events table (Idempotency Tracking)
CREATE TABLE IF NOT EXISTS webhook_events (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    event_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME,
    status TEXT NOT NULL, -- processed, failed, ignored
    payload_hash TEXT,
    error TEXT,
    UNIQUE(provider, event_id)
);
