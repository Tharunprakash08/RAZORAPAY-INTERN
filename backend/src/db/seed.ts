import { getDb } from './index';
import { v4 as uuidv4 } from 'uuid';

export async function seedDatabase(): Promise<void> {
  const db = await getDb();

  // Check if customers already exist
  const customerCount = await db.get('SELECT COUNT(*) as count FROM customers');
  if (customerCount && customerCount.count > 0) {
    console.log('Database already has data. Skipping seed.');
    return;
  }

  console.log('Seeding mock data for Demo Mode...');

  // Mock customers
  const customers = [
    { id: 'cust_1', name: 'Arjun Mehta', email: 'arjun.mehta@example.com', phone: '+91 98765 43210', clv: 85000.00 },
    { id: 'cust_2', name: 'Priya Sharma', email: 'priya.sharma@example.com', phone: '+91 91234 56789', clv: 120000.00 },
    { id: 'cust_3', name: 'Rahul Nair', email: 'rahul.nair@example.com', phone: '+91 88888 77777', clv: 35000.00 },
    { id: 'cust_4', name: 'Sneha Patel', email: 'sneha.patel@example.com', phone: '+91 77777 66666', clv: 240000.00 },
    { id: 'cust_5', name: 'Amit Verma', email: 'amit.verma@example.com', phone: '+91 99999 88888', clv: 15000.00 },
    { id: 'cust_6', name: 'Vikram Singh', email: 'vikram.singh@example.com', phone: '+91 95555 44444', clv: 490000.00 }, // High Value
    { id: 'cust_7', name: 'Ananya Iyer', email: 'ananya.iyer@example.com', phone: '+91 91111 22222', clv: 62000.00 },
    { id: 'cust_8', name: 'Rohan Gupta', email: 'rohan.gupta@example.com', phone: '+91 93333 22222', clv: 9500.00 },
    { id: 'cust_9', name: 'Kiran Rao', email: 'kiran.rao@example.com', phone: '+91 94444 33333', clv: 175000.00 },
    { id: 'cust_10', name: 'Meera Deshmukh', email: 'meera.deshmukh@example.com', phone: '+91 96666 55555', clv: 55000.00 }
  ];

  for (const c of customers) {
    await db.run(
      'INSERT INTO customers (id, name, email, phone, customer_lifetime_value) VALUES (?, ?, ?, ?, ?)',
      [c.id, c.name, c.email, c.phone, c.clv]
    );
  }

  // Mock payments & attempts
  const payments = [
    // Recovered case
    { id: 'pay_rev_1', customer_id: 'cust_1', amount: 8500.00, currency: 'INR', method: 'card', status: 'recovered', reason: 'expired_card' },
    // Failed recovery case
    { id: 'pay_rev_2', customer_id: 'cust_3', amount: 4500.00, currency: 'INR', method: 'upi', status: 'failed_recovery', reason: 'incorrect_pin' },
    // Pending recovery cases
    { id: 'pay_rev_3', customer_id: 'cust_2', amount: 15000.00, currency: 'INR', method: 'card', status: 'pending_recovery', reason: 'insufficient_funds' },
    { id: 'pay_rev_4', customer_id: 'cust_4', amount: 25000.00, currency: 'INR', method: 'netbanking', status: 'pending_recovery', reason: 'network_failure' },
    { id: 'pay_rev_5', customer_id: 'cust_5', amount: 1200.00, currency: 'INR', method: 'wallet', status: 'pending_recovery', reason: 'bad_credentials' },
    // High Value case needing approval (amount >= 50,000)
    { id: 'pay_rev_6', customer_id: 'cust_6', amount: 65000.00, currency: 'INR', method: 'card', status: 'pending_recovery', reason: 'insufficient_funds' },
    // Already successful payment (historical baseline)
    { id: 'pay_rev_7', customer_id: 'cust_7', amount: 12000.00, currency: 'INR', method: 'upi', status: 'captured', reason: null },
    { id: 'pay_rev_8', customer_id: 'cust_9', amount: 32000.00, currency: 'INR', method: 'card', status: 'captured', reason: null },
    // Failed payments not yet in recovery process
    { id: 'pay_rev_9', customer_id: 'cust_10', amount: 7500.00, currency: 'INR', method: 'upi', status: 'failed', reason: 'incorrect_pin' }
  ];

  for (const p of payments) {
    await db.run(
      'INSERT INTO payments (id, customer_id, amount, currency, payment_method, status, failure_reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [p.id, p.customer_id, p.amount, p.currency, p.method, p.status, p.reason]
    );

    if (p.reason) {
      // Create a payment attempt
      await db.run(
        'INSERT INTO payment_attempts (id, payment_id, attempt_number, status, failure_reason) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), p.id, 1, 'failed', p.reason]
      );
    }
  }

  // Seed recovery cases for payments in 'pending_recovery', 'recovered', 'failed_recovery'
  const cases = [
    { id: 'case_1', payment_id: 'pay_rev_1', risk: 0.15, prob: 0.85, action: 'payment_link', status: 'completed' },
    { id: 'case_2', payment_id: 'pay_rev_2', risk: 0.80, prob: 0.20, action: 'stop', status: 'failed' },
    { id: 'case_3', payment_id: 'pay_rev_3', risk: 0.45, prob: 0.55, action: 'personalized_reminder', status: 'active' },
    { id: 'case_4', payment_id: 'pay_rev_4', risk: 0.10, prob: 0.90, action: 'smart_retry', status: 'active' },
    { id: 'case_5', payment_id: 'pay_rev_5', risk: 0.60, prob: 0.40, action: 'personalized_reminder', status: 'active' },
    { id: 'case_6', payment_id: 'pay_rev_6', risk: 0.50, prob: 0.70, action: 'human_escalation', status: 'needs_approval' }
  ];

  for (const c of cases) {
    const payment = payments.find(p => p.id === c.payment_id);
    const amount = payment ? payment.amount : 0;
    const ev = amount * c.prob;

    await db.run(
      'INSERT INTO recovery_cases (id, payment_id, risk_score, recovery_probability, expected_recovery_value, recommended_action, status, model_version, prediction_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [c.id, c.payment_id, c.risk, c.prob, ev, c.action, c.status, 'recoverai-rf-v1', 'ml_model']
    );

    // Create a recovery action
    const actionId = uuidv4();
    await db.run(
      'INSERT INTO recovery_actions (id, recovery_case_id, action_type, reason, confidence, status, result) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        actionId,
        c.id,
        c.action,
        `AI recommended ${c.action} strategy based on failure reason and recovery probability.`,
        c.prob,
        c.status === 'needs_approval' ? 'pending_approval' : 'executed',
        c.status === 'completed' ? 'success' : (c.status === 'failed' ? 'failed' : null)
      ]
    );

    // Create agent decision
    await db.run(
      'INSERT INTO agent_decisions (id, recovery_case_id, decision, reasoning, confidence, evidence) VALUES (?, ?, ?, ?, ?, ?)',
      [
        uuidv4(),
        c.id,
        c.action,
        `AI agent selected ${c.action} due to probability score of ${(c.prob * 100).toFixed(0)}%.`,
        c.prob,
        JSON.stringify({ amount, customer_clv: 100000, failure_reason: payment?.reason })
      ]
    );
  }

  // Seed Audit Logs
  const auditLogs = [
    { type: 'payment_failed', ref: 'pay_rev_3', action: 'Payment failure detected', actor: 'system', reason: 'Insufficient funds on credit card' },
    { type: 'risk_evaluated', ref: 'case_3', action: 'Revenue Risk score calculated', actor: 'system', reason: 'Risk calculated as 45% based on previous payment profile' },
    { type: 'model_predicted', ref: 'case_3', action: 'ML model predicted recovery probability', actor: 'system', reason: '55% probability of recovery' },
    { type: 'action_executed', ref: 'case_1', action: 'Recovery payment link sent to customer', actor: 'agent', reason: 'Customer card expired, sent link for manual update' },
    { type: 'payment_recovered', ref: 'pay_rev_1', action: 'Payment successfully recovered', actor: 'system', reason: 'Customer completed payment via link' }
  ];

  for (const log of auditLogs) {
    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uuidv4(), log.type, log.ref, log.action, log.actor, log.reason, JSON.stringify({ amount: 8500 })]
    );
  }

  console.log('Database seeded successfully.');
}
