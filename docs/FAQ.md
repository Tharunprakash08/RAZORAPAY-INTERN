# Frequently Asked Questions

### 1. Why AI instead of a traditional rules engine?
Rules engines require manual, complex, and static definitions. They cannot evaluate non-linear features dynamically. RecoverAI adapts its strategy in real-time.

### 2. Is this just a retry system? Where is the actual AI?
No. Standard retry systems try cards blindly. RecoverAI uses a Scikit-Learn Random Forest model to predict recovery probability. An AI Agent loop then evaluates this probability to determine if contacting the customer is economically viable.

### 3. How do you prevent LLM hallucinations or unauthorized actions?
The agent does not write code or run raw text strings. It can only request execution of registered tools mapping to sandboxed backend functions. Arguments must match strict schema definitions or they are rejected immediately.

### 4. What happens if the LLM or Razorpay APIs are unavailable?
The system features dual fallbacks:
*   **Ollama Offline**: Falls back to a deterministic local rule provider.
*   **Razorpay Offline**: Automatically operates in Demo Mode using simulated adapters, ensuring the application never crashes during a presentation.

### 5. How do you prevent duplicate webhooks?
Every webhook notification is indexed in a `webhook_events` de-duplication table with a unique constraint on `(provider, event_id)`. Duplicate webhook requests are ignored immediately.
