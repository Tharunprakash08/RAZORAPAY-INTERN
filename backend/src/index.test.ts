import request from 'supertest';
import crypto from 'crypto';
import { getDb, initDb } from './db';
import { seedDatabase } from './db/seed';
import { v4 as uuidv4 } from 'uuid';

describe('RecoverAI Razorpay Webhook & Integration Test Suite', () => {
  const apiServer = 'http://localhost:5000';
  const webhookSecret = 'test_webhook_secret_key_123';

  beforeAll(async () => {
    jest.setTimeout(25000);
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
    await initDb();
    const db = await getDb();
    await db.run('DELETE FROM payments');
    await db.run('DELETE FROM recovery_cases');
    await db.run('DELETE FROM webhook_events');
    await db.run('DELETE FROM audit_logs');
    await seedDatabase();
  });

  // Helper to generate signature and exact raw string body
  const getSignedRequestData = (payload: any, secret: string) => {
    const rawBody = JSON.stringify(payload);
    const signature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    return { rawBody, signature };
  };

  // Test 1: Valid webhook signature
  it('should accept and process valid signed webhooks', async () => {
    const payload = {
      id: 'evt_' + uuidv4().substring(0, 8),
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_' + uuidv4().substring(0, 8),
            amount: 500000, // ₹5,000
            currency: 'INR',
            method: 'card',
            error_code: 'expired_card',
            customer_id: 'cust_1'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    const response = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('processed');
  }, 20000);

  // Test 2: Invalid webhook signature
  it('should reject webhooks with invalid signatures', async () => {
    const payload = { id: 'evt_invalid', event: 'payment.failed' };
    const badSignature = 'invalid_hmac_hex';

    const response = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', badSignature)
      .send(JSON.stringify(payload));

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Signature Error');
  });

  // Test 3: Duplicate webhook (Idempotency)
  it('should ignore duplicate webhooks safely', async () => {
    const eventId = 'evt_duplicate_check_1';
    const payload = {
      id: eventId,
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_dup_1',
            amount: 250000,
            currency: 'INR',
            method: 'card',
            customer_id: 'cust_1'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    // 1st delivery
    const res1 = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);
    expect(res1.status).toBe(200);

    // 2nd delivery
    const res2 = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);
    
    expect(res2.status).toBe(200);
    expect(res2.body.status).toBe('ignored');
    expect(res2.body.message).toContain('Duplicate');
  }, 20000);

  // Test 4: Payment failed event creates recovery case
  it('should create recovery cases dynamically when payment fails', async () => {
    const db = await getDb();
    const paymentId = 'pay_fail_test_case_1';
    const payload = {
      id: 'evt_fail_test_case_1',
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            amount: 800000,
            currency: 'INR',
            method: 'upi',
            error_code: 'incorrect_pin',
            customer_id: 'cust_2'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);

    const payment = await db.get('SELECT * FROM payments WHERE id = ?', paymentId);
    expect(payment).toBeDefined();
    expect(payment.status).toBe('pending_recovery');
    expect(payment.data_source).toBe('RAZORPAY_TEST');

    const recoveryCase = await db.get('SELECT * FROM recovery_cases WHERE payment_id = ?', paymentId);
    expect(recoveryCase).toBeDefined();
    expect(recoveryCase.data_source).toBe('RAZORPAY_TEST');
  }, 20000);

  // Test 5: Payment success event marks recovery case recovered
  it('should mark recovery case completed/recovered upon success event delivery', async () => {
    const db = await getDb();
    
    const paymentId = 'pay_success_test_case_1';
    const caseId = 'case_success_test_case_1';
    
    await db.run(
      'INSERT INTO payments (id, customer_id, amount, status, data_source) VALUES (?, ?, ?, ?, ?)',
      [paymentId, 'cust_2', 15000, 'pending_recovery', 'RAZORPAY_TEST']
    );
    await db.run(
      'INSERT INTO recovery_cases (id, payment_id, status, data_source) VALUES (?, ?, ?, ?)',
      [caseId, paymentId, 'active', 'RAZORPAY_TEST']
    );

    const payload = {
      id: 'evt_captured_test_1',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            amount: 1500000, // ₹15,000
            currency: 'INR',
            method: 'card',
            customer_id: 'cust_2'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    const res = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);
    
    expect(res.status).toBe(200);

    const updatedPayment = await db.get('SELECT * FROM payments WHERE id = ?', paymentId);
    expect(updatedPayment.status).toBe('recovered');
    expect(updatedPayment.recovery_source).toBe('ORGANIC'); 
  }, 20000);

  // Test 6: Successful recovery is attributed to RECOVERAI if agent action was executed
  it('should attribute recovery source to RECOVERAI if actions were executed before success', async () => {
    const db = await getDb();
    const paymentId = 'pay_agent_recovered_1';
    const caseId = 'case_agent_recovered_1';

    await db.run(
      'INSERT INTO payments (id, customer_id, amount, status, data_source) VALUES (?, ?, ?, ?, ?)',
      [paymentId, 'cust_3', 9500, 'pending_recovery', 'RAZORPAY_TEST']
    );
    await db.run(
      'INSERT INTO recovery_cases (id, payment_id, status, data_source) VALUES (?, ?, ?, ?)',
      [caseId, paymentId, 'active', 'RAZORPAY_TEST']
    );
    await db.run(
      'INSERT INTO recovery_actions (id, recovery_case_id, action_type, status, result) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), caseId, 'smart_retry', 'executed', 'success']
    );

    const payload = {
      id: 'evt_captured_test_2',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            amount: 950000,
            currency: 'INR',
            method: 'card',
            customer_id: 'cust_3'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    const res = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);

    expect(res.status).toBe(200);

    const updatedPayment = await db.get('SELECT * FROM payments WHERE id = ?', paymentId);
    expect(updatedPayment.status).toBe('recovered');
    expect(updatedPayment.recovery_source).toBe('RECOVERAI');
  }, 20000);

  // Test 7: Successful payment without actions is attributed to ORGANIC
  it('should attribute recovery source to ORGANIC when no actions exist in DB', async () => {
    const db = await getDb();
    const paymentId = 'pay_organic_recovered_1';
    const caseId = 'case_organic_recovered_1';

    await db.run(
      'INSERT INTO payments (id, customer_id, amount, status, data_source) VALUES (?, ?, ?, ?, ?)',
      [paymentId, 'cust_1', 4000, 'pending_recovery', 'RAZORPAY_TEST']
    );
    await db.run(
      'INSERT INTO recovery_cases (id, payment_id, status, data_source) VALUES (?, ?, ?, ?)',
      [caseId, paymentId, 'active', 'RAZORPAY_TEST']
    );

    const payload = {
      id: 'evt_captured_test_3',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            amount: 400000,
            currency: 'INR',
            method: 'upi',
            customer_id: 'cust_1'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    const res = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);

    expect(res.status).toBe(200);

    const updatedPayment = await db.get('SELECT * FROM payments WHERE id = ?', paymentId);
    expect(updatedPayment.recovery_source).toBe('ORGANIC');
  }, 20000);

  // Test 8: Sandbox continues to work offline (Demo Mode Check)
  it('should continue to respond successfully to health checks and simulators offline', async () => {
    const res = await request(apiServer).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  // Test 9: Webhook Connection details return processed counters
  it('should retrieve status metrics successfully', async () => {
    const response = await request(apiServer).get('/api/settings/connection');
    expect(response.status).toBe(200);
    expect(response.body.metrics).toBeDefined();
    expect(response.body.metrics.receivedCount).toBeGreaterThan(0);
  });

  // Test 10: Repeated webhook does not duplicate event processing
  it('should ignore duplicate webhooks and preserve same original state', async () => {
    const db = await getDb();
    const beforeCount = await db.get('SELECT COUNT(*) as count FROM webhook_events');
    
    const eventId = 'evt_duplicate_check_1';
    const payload = {
      id: eventId,
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_dup_1',
            amount: 250000,
            currency: 'INR',
            method: 'card',
            customer_id: 'cust_1'
          }
        }
      },
      created_at: Math.floor(Date.now() / 1000)
    };

    const { rawBody, signature } = getSignedRequestData(payload, webhookSecret);

    const res = await request(apiServer)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawBody);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ignored');
    
    const afterCount = await db.get('SELECT COUNT(*) as count FROM webhook_events');
    expect(afterCount.count).toBe(beforeCount.count); 
  });
});
