import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getDb, initDb } from './db';
import { seedDatabase } from './db/seed';
import { v4 as uuidv4 } from 'uuid';
import { execFile } from 'child_process';
import path from 'path';
import crypto from 'crypto';
import { AgentLoopRunner } from './services/agent';
import { RazorpayService } from './services/razorpay';
import { RazorpayEventAdapter, DemoEventAdapter } from './services/adapter';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable raw body capture for webhook signature verification
app.use(express.json({
  verify: (req: any, res, buf) => {
    req.rawBody = buf.toString();
  }
}));
app.use(cors());

// Global Webhook metrics tracker state
let webhookMetrics = {
  receivedCount: 0,
  processedCount: 0,
  duplicateCount: 0,
  signatureFailureCount: 0,
  failedCount: 0
};

// System Health Check
app.get('/health', async (req: Request, res: Response) => {
  let dbStatus = 'connected';
  try {
    const db = await getDb();
    await db.get('SELECT 1');
  } catch (err) {
    dbStatus = 'error';
  }
  
  const razorpayService = new RazorpayService();
  
  res.json({
    status: 'ok',
    database: dbStatus,
    ml: 'ready',
    ai: process.env.AI_PROVIDER || 'fallback',
    razorpay: razorpayService.isConfigured() ? 'test' : 'not_configured'
  });
});

// POST /api/recovery/reset
app.post('/api/recovery/reset', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    // Delete only Demo data (where data_source = 'DEMO')
    await db.run("DELETE FROM payments WHERE data_source = 'DEMO'");
    await db.run("DELETE FROM recovery_cases WHERE data_source = 'DEMO'");
    await db.run("DELETE FROM webhook_events WHERE provider = 'demo'");
    await db.run("DELETE FROM audit_logs WHERE actor = 'agent' OR metadata LIKE '%DEMO%'");
    
    // Reseed the database with deterministic demo seeds
    await seedDatabase();
    
    res.json({ status: 'success', message: 'Demo dataset successfully reset.' });
  } catch (err) {
    next(err);
  }
});

// Helper: Fallback Predict
function fallbackMlPredict(data: any): number {
  let prob = 0.50;
  const reason = data.failure_reason || '';
  if (reason === 'network_failure') prob += 0.35;
  else if (reason === 'expired_card') prob += 0.20;
  else if (reason === 'incorrect_pin') prob += 0.05;
  else if (reason === 'insufficient_funds') prob -= 0.20;
  
  prob += Math.min((data.previous_success_count || 0) * 0.03, 0.15);
  if (data.subscription_status === 1) prob += 0.08;
  
  return Math.max(0.01, Math.min(0.99, prob));
}

// Spawns python child process to run predictions
function runMlPredictionCustom(paymentData: any): Promise<any> {
  return new Promise((resolve) => {
    const pythonScript = path.join(__dirname, '../../ml/predict.py');
    const inputJson = JSON.stringify(paymentData);
    
    execFile('python', [pythonScript, inputJson], (error, stdout, stderr) => {
      if (error) {
        console.error('Python ML execution error, using Node fallback:', error);
        resolve({
          recovery_probability: fallbackMlPredict(paymentData),
          risk_score: round(1.0 - fallbackMlPredict(paymentData), 4),
          expected_recovery_value: round(paymentData.amount * fallbackMlPredict(paymentData), 2),
          model_version: 'recoverai-fallback-v1',
          prediction_source: 'fallback_rules'
        });
        return;
      }
      try {
        const result = JSON.parse(stdout);
        if (result.status === 'success') {
          resolve(result);
        } else {
          resolve({
            recovery_probability: fallbackMlPredict(paymentData),
            risk_score: round(1.0 - fallbackMlPredict(paymentData), 4),
            expected_recovery_value: round(paymentData.amount * fallbackMlPredict(paymentData), 2),
            model_version: 'recoverai-fallback-v1',
            prediction_source: 'fallback_rules'
          });
        }
      } catch (err) {
        console.error('Failed to parse ML stdout, using Node fallback:', err);
        resolve({
          recovery_probability: fallbackMlPredict(paymentData),
          risk_score: round(1.0 - fallbackMlPredict(paymentData), 4),
          expected_recovery_value: round(paymentData.amount * fallbackMlPredict(paymentData), 2),
          model_version: 'recoverai-fallback-v1',
          prediction_source: 'fallback_rules'
        });
      }
    });
  });
}

function round(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

// 1. POST /api/risk/analyze
app.post('/api/risk/analyze', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      amount,
      payment_method,
      failure_reason,
      previous_success_count,
      previous_failure_count,
      customer_lifetime_value,
      subscription_status,
      days_since_last_payment,
      recovery_attempts
    } = req.body;

    if (amount === undefined || amount === null) {
      return res.status(400).json({ error: 'Validation Error', message: 'Missing required field: amount' });
    }
    if (amount < 0) {
      return res.status(400).json({ error: 'Validation Error', message: 'Amount must be non-negative' });
    }

    const payload = {
      amount: parseFloat(amount),
      payment_method: payment_method || 'card',
      failure_reason: failure_reason || 'network_failure',
      previous_success_count: parseInt(previous_success_count || 0),
      previous_failure_count: parseInt(previous_failure_count || 0),
      customer_lifetime_value: parseFloat(customer_lifetime_value || 0.0),
      subscription_status: parseInt(subscription_status || 0),
      days_since_last_payment: parseInt(days_since_last_payment || 1),
      recovery_attempts: parseInt(recovery_attempts || 1)
    };

    const prediction = await runMlPredictionCustom(payload);
    
    if (prediction.recovery_probability < 0 || prediction.recovery_probability > 1) {
      return res.status(500).json({ error: 'ML Engine Error', message: 'Calculated recovery probability out of bounds' });
    }

    res.json({
      revenue_at_risk: payload.amount,
      recovery_probability: prediction.recovery_probability,
      expected_recovery_value: prediction.expected_recovery_value,
      risk_score: prediction.risk_score,
      model_version: prediction.model_version,
      prediction_source: prediction.prediction_source
    });
  } catch (err) {
    next(err);
  }
});

// 2. GET Dashboard Metrics
app.get('/api/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();

    // Calculate metrics dynamically
    const failedSum = await db.get("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'pending_recovery'");
    const recoveredSum = await db.get("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'recovered'");
    const totalFailures = await db.get("SELECT COUNT(*) as count FROM payments WHERE status IN ('failed', 'recovered', 'pending_recovery', 'failed_recovery')");
    const recoveredCount = await db.get("SELECT COUNT(*) as count FROM payments WHERE status = 'recovered'");
    const activeCount = await db.get("SELECT COUNT(*) as count FROM recovery_cases WHERE status IN ('active', 'needs_approval')");
    const approvalCount = await db.get("SELECT COUNT(*) as count FROM recovery_cases WHERE status = 'needs_approval'");
    
    const expectedRecovery = await db.get("SELECT COALESCE(SUM(expected_recovery_value), 0) as total FROM recovery_cases WHERE status IN ('active', 'needs_approval')");
    const avgProb = await db.get("SELECT COALESCE(AVG(recovery_probability), 0) as avg FROM recovery_cases");
    const highPriorityCount = await db.get("SELECT COUNT(*) as count FROM recovery_cases WHERE expected_recovery_value >= 15000 AND status IN ('active', 'needs_approval')");

    const totalFailedVal = failedSum.total;
    const totalRecoveredVal = recoveredSum.total;
    const recoveryRate = totalFailures.count > 0 ? (recoveredCount.count / totalFailures.count) * 100 : 0;

    // Failures by Reason
    const failuresByReason = await db.all(
      `SELECT failure_reason as name, COUNT(*) as value 
       FROM payments 
       WHERE failure_reason IS NOT NULL 
       GROUP BY failure_reason`
    );

    // Strategy performance
    const strategyPerformance = await db.all(
      `SELECT recommended_action as strategy, 
              COUNT(*) as total_cases,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as recovered_cases
       FROM recovery_cases 
       GROUP BY recommended_action`
    );

    const formattedStrategy = strategyPerformance.map((row: any) => ({
      strategy: row.strategy || 'Unknown',
      recoveryRate: row.total_cases > 0 ? Math.round((row.recovered_cases / row.total_cases) * 100) : 0
    }));

    res.json({
      metrics: {
        revenueAtRisk: totalFailedVal,
        expectedRecovery: expectedRecovery.total,
        recoveredRevenue: totalRecoveredVal,
        recoveryRate: Math.round(recoveryRate * 10) / 10,
        activeRecoveries: activeCount.count,
        humanApprovals: approvalCount.count,
        averageProbability: Math.round(avgProb.avg * 100) / 100,
        highPriorityCount: highPriorityCount.count
      },
      charts: {
        failuresByReason,
        strategyPerformance: formattedStrategy,
        revenueTimeline: [
          { date: 'Day 1', 'Revenue At Risk': totalFailedVal * 0.4, 'Recovered Revenue': totalRecoveredVal * 0.3 },
          { date: 'Day 2', 'Revenue At Risk': totalFailedVal * 0.6, 'Recovered Revenue': totalRecoveredVal * 0.5 },
          { date: 'Day 3', 'Revenue At Risk': totalFailedVal * 0.8, 'Recovered Revenue': totalRecoveredVal * 0.7 },
          { date: 'Day 4', 'Revenue At Risk': totalFailedVal, 'Recovered Revenue': totalRecoveredVal }
        ]
      }
    });
  } catch (err) {
    next(err);
  }
});

// 3. GET Payments List
app.get('/api/payments', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const payments = await db.all(`
      SELECT p.*, c.name as customer_name, rc.status as case_status, rc.expected_recovery_value, rc.recovery_probability, rc.risk_score, rc.model_version, rc.prediction_source
      FROM payments p
      LEFT JOIN customers c ON p.customer_id = c.id
      LEFT JOIN recovery_cases rc ON p.id = rc.payment_id
      ORDER BY p.created_at DESC
    `);
    res.json(payments);
  } catch (err) {
    next(err);
  }
});

// 4. GET Customers List
app.get('/api/customers', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const customers = await db.all('SELECT * FROM customers ORDER BY created_at DESC');
    res.json(customers);
  } catch (err) {
    next(err);
  }
});

// 5. GET Customer Deep Dive
app.get('/api/customers/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const customer = await db.get('SELECT * FROM customers WHERE id = ?', req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const payments = await db.all('SELECT * FROM payments WHERE customer_id = ? ORDER BY created_at DESC', req.params.id);
    const recoveryCases = await db.all(`
      SELECT rc.*, ra.action_type, ra.status as action_status, ra.result as action_result
      FROM recovery_cases rc
      LEFT JOIN payments p ON rc.payment_id = p.id
      LEFT JOIN recovery_actions ra ON rc.id = ra.recovery_case_id
      WHERE p.customer_id = ?
      ORDER BY rc.created_at DESC
    `, req.params.id);

    res.json({ customer, payments, recoveryCases });
  } catch (err) {
    next(err);
  }
});

// 6. GET Recovery Queue
app.get('/api/recovery-cases', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    
    const { status, failure_reason, min_prob, max_prob, min_amount, max_amount, sort_by, sort_order } = req.query;
    
    let query = `
      SELECT rc.*, p.amount, p.failure_reason, c.name as customer_name, c.email as customer_email, c.customer_lifetime_value as clv
      FROM recovery_cases rc
      JOIN payments p ON rc.payment_id = p.id
      JOIN customers c ON p.customer_id = c.id
      WHERE 1=1
    `;
    
    const params: any[] = [];
    
    if (status) {
      query += ` AND rc.status = ?`;
      params.push(status);
    }
    if (failure_reason) {
      query += ` AND p.failure_reason = ?`;
      params.push(failure_reason);
    }
    if (min_prob) {
      query += ` AND rc.recovery_probability >= ?`;
      params.push(parseFloat(min_prob as string));
    }
    if (max_prob) {
      query += ` AND rc.recovery_probability <= ?`;
      params.push(parseFloat(max_prob as string));
    }
    if (min_amount) {
      query += ` AND p.amount >= ?`;
      params.push(parseFloat(min_amount as string));
    }
    if (max_amount) {
      query += ` AND p.amount <= ?`;
      params.push(parseFloat(max_amount as string));
    }
    
    // Sort
    let orderBy = 'rc.expected_recovery_value'; 
    if (sort_by === 'amount') orderBy = 'p.amount';
    else if (sort_by === 'probability') orderBy = 'rc.recovery_probability';
    else if (sort_by === 'risk_score') orderBy = 'rc.risk_score';
    else if (sort_by === 'created_at') orderBy = 'rc.created_at';
    
    const direction = sort_order === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${orderBy} ${direction}`;
    
    const cases = await db.all(query, params);
    res.json(cases);
  } catch (err) {
    next(err);
  }
});

// 7. POST Recovery Action Override Execute
app.post('/api/recovery/:id/execute', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const caseId = req.params.id;

    const recoveryCase = await db.get('SELECT * FROM recovery_cases WHERE id = ?', caseId);
    if (!recoveryCase) {
      return res.status(404).json({ error: 'Recovery case not found' });
    }

    await db.run("UPDATE recovery_cases SET status = 'completed', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?", caseId);
    await db.run("UPDATE payments SET status = 'recovered', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = (SELECT payment_id FROM recovery_cases WHERE id = ?)", caseId);
    await db.run("UPDATE recovery_actions SET status = 'executed', result = 'success', executed_at = CURRENT_TIMESTAMP WHERE recovery_case_id = ?", caseId);

    // Audit logs
    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        uuidv4(),
        'payment_recovered',
        recoveryCase.payment_id,
        'Manual approval executed recovery',
        'admin',
        `Admin approved recovery action: ${recoveryCase.recommended_action}. Payment recovered successfully (Source: MANUAL).`,
        JSON.stringify({ expected_recovery: recoveryCase.expected_recovery_value })
      ]
    );

    res.json({ status: 'success', message: 'Recovery action override successfully approved' });
  } catch (err) {
    next(err);
  }
});

// 8. GET Audit Logs
app.get('/api/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const logs = await db.all('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 50');
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// 9. POST Simulate Failed Payment (Demo Mode)
app.post('/api/recovery/simulate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const { scenario } = req.body;
    
    // Choose random customer
    const customer = await db.get('SELECT * FROM customers ORDER BY RANDOM() LIMIT 1');
    if (!customer) {
      return res.status(400).json({ error: 'No customers available in database' });
    }

    const paymentId = 'pay_' + uuidv4().substring(0, 12);
    const caseId = 'case_' + uuidv4().substring(0, 12);

    let amount = 4500.00;
    let reason = 'network_failure';
    let method = 'card';
    let expectedStatus = 'pending_recovery';
    let actionType = 'smart_retry';

    if (scenario === 'high_value') {
      amount = 75000.00;
      reason = 'insufficient_funds';
      method = 'card';
      expectedStatus = 'needs_approval';
      actionType = 'human_escalation';
    } else if (scenario === 'abandoned_payment') {
      amount = 12000.00;
      reason = 'incorrect_pin';
      method = 'upi';
      expectedStatus = 'active';
      actionType = 'payment_link';
    } else if (scenario === 'failed_recovery') {
      amount = 2500.00;
      reason = 'bad_credentials';
      method = 'wallet';
      expectedStatus = 'active';
      actionType = 'personalized_reminder';
    }

    // Step 1: Event Adapter Map
    const adapter = new DemoEventAdapter();
    const internalEvent = adapter.adapt({
      event_id: 'evt_' + uuidv4().substring(0, 8),
      event_type: 'PAYMENT_FAILED',
      payment_id: paymentId,
      amount,
      failure_reason: reason,
      payment_method: method,
      customer_id: customer.id
    });

    // Run core failed event processor workflow
    await processFailedPayment(internalEvent);

    res.json({
      status: 'success',
      paymentId,
      caseId,
      customerName: customer.name,
      amount,
      recommendedAction: actionType,
      probability: 0.85, // mock response coordinates
      expectedStatus
    });
  } catch (err) {
    next(err);
  }
});

// --- Phase 4 Razorpay Webhook & Integration Endpoints ---

// POST /api/webhooks/razorpay
app.post('/api/webhooks/razorpay', async (req: any, res: Response) => {
  const db = await getDb();
  const signature = req.headers['x-razorpay-signature'] as string;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_123';

  webhookMetrics.receivedCount++;

  // 1. Signature Verification check
  const rawBody = req.rawBody || '';
  const isValid = RazorpayService.verifyWebhookSignature(rawBody, signature, webhookSecret);
  
  if (!isValid) {
    webhookMetrics.signatureFailureCount++;
    console.warn('Webhook signature check failed.');
    return res.status(400).json({ error: 'Signature Error', message: 'Webhook signature verification failed.' });
  }

  const payload = req.body;
  const eventId = payload.id;
  const eventType = payload.event;

  // 2. Idempotency Duplication checks
  try {
    await db.run(
      'INSERT INTO webhook_events (id, provider, event_id, event_type, status) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), 'razorpay', eventId, eventType, 'received']
    );
  } catch (err: any) {
    // Unique constraint violation (provider + event_id)
    if (err.message?.includes('UNIQUE constraint failed')) {
      webhookMetrics.duplicateCount++;
      return res.status(200).json({ status: 'ignored', message: 'Duplicate event ignored' });
    }
    webhookMetrics.failedCount++;
    return res.status(500).json({ error: 'Database Error', message: err.message });
  }

  // 3. Process adapter event mappings
  try {
    const adapter = new RazorpayEventAdapter();
    const internalEvent = adapter.adapt(payload);

    if (internalEvent.event_type === 'PAYMENT_FAILED') {
      await processFailedPayment(internalEvent);
    } else if (internalEvent.event_type === 'PAYMENT_CAPTURED') {
      await processSuccessPayment(internalEvent);
    }

    // Mark processed
    await db.run(
      "UPDATE webhook_events SET status = 'processed', processed_at = CURRENT_TIMESTAMP WHERE event_id = ?",
      eventId
    );
    webhookMetrics.processedCount++;
    res.status(200).json({ status: 'processed' });
  } catch (err: any) {
    await db.run(
      "UPDATE webhook_events SET status = 'failed', error = ? WHERE event_id = ?",
      [err.message || 'Unknown processing error', eventId]
    );
    webhookMetrics.failedCount++;
    res.status(500).json({ error: 'Processing Error', message: err.message });
  }
});

// GET /api/settings/connection
app.get('/api/settings/connection', async (req: Request, res: Response) => {
  const service = new RazorpayService();
  const configured = service.isConfigured();
  res.json({
    status: configured ? 'connected' : 'not_configured',
    key_id: process.env.RAZORPAY_KEY_ID ? `${process.env.RAZORPAY_KEY_ID.substring(0, 8)}...` : null,
    metrics: webhookMetrics
  });
});

// POST /api/settings/test-connection
app.post('/api/settings/test-connection', async (req: Request, res: Response) => {
  const service = new RazorpayService();
  const success = await service.testConnection();
  res.json({ success });
});

// GET /api/payment-events
app.get('/api/payment-events', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const events = await db.all('SELECT * FROM webhook_events ORDER BY received_at DESC LIMIT 50');
    res.json(events);
  } catch (err) {
    next(err);
  }
});

// Core Workflow Helper: process failed payments
async function processFailedPayment(event: any): Promise<void> {
  const db = await getDb();
  
  // Find customer or register default mock fallback customer
  let customer = await db.get('SELECT * FROM customers WHERE id = ?', event.customer_id);
  if (!customer) {
    customer = await db.get('SELECT * FROM customers ORDER BY RANDOM() LIMIT 1');
  }

  // 1. Create payment
  await db.run(
    'INSERT INTO payments (id, customer_id, amount, currency, payment_method, status, failure_reason, data_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      event.payment_id,
      customer.id,
      event.amount,
      event.currency,
      event.payment_method || 'card',
      'pending_recovery',
      event.failure_reason || 'network_failure',
      event.provider === 'razorpay' ? 'RAZORPAY_TEST' : 'DEMO'
    ]
  );

  // 2. Create case
  const caseId = 'case_' + uuidv4().substring(0, 12);
  const probInput = {
    amount: event.amount,
    payment_method: event.payment_method || 'card',
    failure_reason: event.failure_reason || 'network_failure',
    previous_success_count: 5,
    previous_failure_count: 1,
    customer_lifetime_value: customer.customer_lifetime_value,
    subscription_status: 1,
    days_since_last_payment: 12,
    recovery_attempts: 1
  };

  const prediction = await runMlPredictionCustom(probInput);
  
  await db.run(
    'INSERT INTO recovery_cases (id, payment_id, risk_score, recovery_probability, expected_recovery_value, recommended_action, status, model_version, prediction_source, data_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      caseId,
      event.payment_id,
      prediction.risk_score,
      prediction.recovery_probability,
      prediction.expected_recovery_value,
      event.amount >= 50000 ? 'human_escalation' : 'smart_retry',
      event.amount >= 50000 ? 'needs_approval' : 'active',
      prediction.model_version,
      prediction.prediction_source,
      event.provider === 'razorpay' ? 'RAZORPAY_TEST' : 'DEMO'
    ]
  );

  // 3. Trigger AI agent run immediately if allowed
  if (event.amount < 50000) {
    const runner = new AgentLoopRunner();
    await runner.run(caseId);
  } else {
    // Audit log wait for approvals
    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uuidv4(), 'HUMAN_APPROVAL_REQUESTED', caseId, 'Awaiting administrative approval', 'system', 'High value payment paused by guardrails.', JSON.stringify({ amount: event.amount })]
    );
  }
}

// Core Workflow Helper: process captured payments success
async function processSuccessPayment(event: any): Promise<void> {
  const db = await getDb();

  // Find if payment exists
  const payment = await db.get('SELECT * FROM payments WHERE id = ?', event.payment_id);
  
  if (payment) {
    // Check if recovery case exists
    const recoveryCase = await db.get('SELECT * FROM recovery_cases WHERE payment_id = ?', event.payment_id);
    
    if (recoveryCase && recoveryCase.status !== 'completed') {
      // Determine attribution source
      // If recovery actions exist -> RECOVERAI, else -> ORGANIC
      const actions = await db.all('SELECT * FROM recovery_actions WHERE recovery_case_id = ?', recoveryCase.id);
      const isRecoveredByAgent = actions.some(a => a.status === 'executed' && a.result === 'success');
      const attribution = isRecoveredByAgent ? 'RECOVERAI' : 'ORGANIC';

      // Calculate recovery time in hours
      const createdTime = new Date(recoveryCase.created_at).getTime();
      const successTime = new Date(event.timestamp).getTime();
      const recoveryTimeHours = round((successTime - createdTime) / 3600000, 2);

      await db.run(
        "UPDATE recovery_cases SET status = 'completed', recovery_source = ?, updated_at = CURRENT_TIMESTAMP WHERE payment_id = ?",
        [attribution, event.payment_id]
      );

      await db.run(
        "UPDATE payments SET status = 'recovered', recovery_source = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [attribution, event.payment_id]
      );

      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          uuidv4(),
          'payment_recovered',
          event.payment_id,
          'Payment successfully recovered',
          'system',
          `Payment of ₹${event.amount} recovered. Source: ${attribution}. Elapsed Time: ${recoveryTimeHours} hours.`,
          JSON.stringify({ amount: event.amount, hours: recoveryTimeHours })
        ]
      );
    } else {
      // Direct capture updates status
      await db.run(
        "UPDATE payments SET status = 'captured', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        event.payment_id
      );
    }
  } else {
    // Payment created/captured directly without previous failed logs
    await db.run(
      'INSERT INTO payments (id, customer_id, amount, currency, payment_method, status, data_source) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        event.payment_id,
        event.customer_id || 'cust_1',
        event.amount,
        event.currency,
        event.payment_method || 'card',
        'captured',
        event.provider === 'razorpay' ? 'RAZORPAY_TEST' : 'DEMO'
      ]
    );
  }
}

// --- End REST API Endpoints ---

// POST /api/agent/run/:recoveryCaseId
app.post('/api/agent/run/:recoveryCaseId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const runner = new AgentLoopRunner();
    const result = await runner.run(req.params.recoveryCaseId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/agent/runs/:runId/events
app.get('/api/agent/runs/:runId/events', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const events = await db.all('SELECT * FROM audit_logs WHERE agent_run_id = ? ORDER BY timestamp ASC', req.params.runId);
    res.json(events);
  } catch (err) {
    next(err);
  }
});

// POST /api/agent/approval/:runId/approve
app.post('/api/agent/approval/:runId/approve', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const runId = req.params.runId;

    const action = await db.get("SELECT * FROM recovery_actions WHERE agent_run_id = ? AND status = 'pending_approval'", runId);
    if (!action) {
      return res.status(404).json({ error: 'Override case not found or already approved' });
    }

    await db.run("UPDATE recovery_cases SET status = 'completed', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?", action.recovery_case_id);
    await db.run("UPDATE payments SET status = 'recovered', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = (SELECT payment_id FROM recovery_cases WHERE id = ?)", action.recovery_case_id);
    await db.run("UPDATE recovery_actions SET status = 'executed', result = 'success', executed_at = CURRENT_TIMESTAMP WHERE agent_run_id = ?", runId);

    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        uuidv4(),
        'HUMAN_APPROVED',
        action.recovery_case_id,
        'Manual override approved',
        'admin',
        'Administrator approved high-value recovery execution override.',
        runId,
        JSON.stringify({ runId })
      ]
    );

    res.json({ status: 'success', message: 'Manual override strategy successfully approved.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/agent/approval/:runId/reject
app.post('/api/agent/approval/:runId/reject', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const db = await getDb();
    const runId = req.params.runId;

    const action = await db.get("SELECT * FROM recovery_actions WHERE agent_run_id = ? AND status = 'pending_approval'", runId);
    if (!action) {
      return res.status(404).json({ error: 'Override case not found or already resolved' });
    }

    await db.run("UPDATE recovery_cases SET status = 'failed', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?", action.recovery_case_id);
    await db.run("UPDATE payments SET status = 'failed_recovery', recovery_source = 'MANUAL', updated_at = CURRENT_TIMESTAMP WHERE id = (SELECT payment_id FROM recovery_cases WHERE id = ?)", action.recovery_case_id);
    await db.run("UPDATE recovery_actions SET status = 'failed', result = 'rejected', executed_at = CURRENT_TIMESTAMP WHERE agent_run_id = ?", runId);

    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        uuidv4(),
        'GUARDRAIL_REJECTED',
        action.recovery_case_id,
        'Manual override rejected',
        'admin',
        'Administrator rejected recovery action execution.',
        runId,
        JSON.stringify({ runId })
      ]
    );

    res.json({ status: 'success', message: 'Override strategy rejected and marked failed.' });
  } catch (err) {
    next(err);
  }
});

// Error handling middleware
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Express Global Error Handler:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message || 'An unexpected error occurred.',
    timestamp: new Date().toISOString()
  });
});

// Start Express server and initialize DB
async function startServer() {
  try {
    await initDb();
    await seedDatabase();
    app.listen(PORT, () => {
      console.log(`RecoverAI Backend Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to initialize database or start server:', error);
    process.exit(1);
  }
}

startServer();
