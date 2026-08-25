# Technical Architecture Blueprint

This document details the flow of events and system components in RecoverAI.

---

## 1. System Data Flow

```text
Razorpay Test Mode
   ↓
Webhook (Express Endpoint: POST /api/webhooks/razorpay)
   ↓
Signature Verification (HMAC-SHA256 comparison)
   ↓
Idempotency Guard (Checks UNIQUE(provider, event_id) inside SQLite)
   ↓
Payment Event Adapter (Converts event payload to InternalPaymentEvent)
   ↓
Revenue Risk Engine (Updates payments status to pending_recovery)
   ↓
ML Model (Spawns Python predict.py, evaluates Random Forest classifier)
   ↓
AI Recovery Agent (Loads Context variables, initiates strategy reasoning)
   ↓
Guardrail Engine (Validates retry limits and ₹50,000 threshold)
   ↓
Tool Registry (Executes schedule_retry() or create_payment_link())
   ↓
Payment Result (Status updates to recovered or needs_approval)
   ↓
Audit + Analytics (Appends system logs & Recharts timeline stats)
   ↓
Dashboard
```

*Note: For the sandbox simulator (Demo Mode), mock failed transactions enter directly through the `DemoEventAdapter` and feed into the identical downstream pipeline.*

---

## 2. Directory Structure

*   `/backend`: Node.js Express server, SQLite models, tools registry, and Jest test files.
*   `/frontend`: Single-page client dashboard utilizing Vite, React, Tailwind CSS, and Recharts.
*   `/ml`: Python dataset generators, training scripts, pipelines, and predictor subprocesses.
*   `/data`: Persistent SQLite store.
