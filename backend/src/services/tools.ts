import { getDb } from '../db';
import { v4 as uuidv4 } from 'uuid';

export interface Tool {
  name: string;
  description: string;
  inputSchema: any;
  outputSchema: any;
  permission: 'READ' | 'WRITE' | 'ACTION' | 'DECISION' | 'CONTROL' | 'READ/COMPUTE';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export const TOOL_REGISTRY: Record<string, Tool> = {
  get_payment: {
    name: 'get_payment',
    description: 'Retrieves payment details by ID',
    inputSchema: { payment_id: 'string' },
    outputSchema: { id: 'string', amount: 'number', currency: 'string', status: 'string', failure_reason: 'string' },
    permission: 'READ',
    riskLevel: 'LOW'
  },
  get_customer: {
    name: 'get_customer',
    description: 'Retrieves customer details by ID',
    inputSchema: { customer_id: 'string' },
    outputSchema: { id: 'string', name: 'string', email: 'string', clv: 'number' },
    permission: 'READ',
    riskLevel: 'LOW'
  },
  get_payment_history: {
    name: 'get_payment_history',
    description: 'Retrieves customer payment success and failure historical aggregates',
    inputSchema: { customer_id: 'string' },
    outputSchema: { success_count: 'number', failure_count: 'number' },
    permission: 'READ',
    riskLevel: 'LOW'
  },
  get_recovery_case: {
    name: 'get_recovery_case',
    description: 'Retrieves recovery case details by ID',
    inputSchema: { case_id: 'string' },
    outputSchema: { id: 'string', payment_id: 'string', risk_score: 'number', recovery_probability: 'number', status: 'string' },
    permission: 'READ',
    riskLevel: 'LOW'
  },
  calculate_recovery_prediction: {
    name: 'calculate_recovery_prediction',
    description: 'Spawns ML prediction pipeline on customer payment variables context',
    inputSchema: { amount: 'number', payment_method: 'string', failure_reason: 'string', previous_success_count: 'number', previous_failure_count: 'number' },
    outputSchema: { recovery_probability: 'number', risk_score: 'number', expected_recovery_value: 'number' },
    permission: 'READ/COMPUTE',
    riskLevel: 'LOW'
  },
  recommend_intervention: {
    name: 'recommend_intervention',
    description: 'Calculates the optimal recovery action strategy recommendation based on model features',
    inputSchema: { recovery_probability: 'number', failure_reason: 'string' },
    outputSchema: { recommended_action: 'string' },
    permission: 'DECISION',
    riskLevel: 'LOW'
  },
  create_payment_link: {
    name: 'create_payment_link',
    description: 'Generates a mock smart Razorpay payment link for customer checkout completion',
    inputSchema: { payment_id: 'string' },
    outputSchema: { success: 'boolean', demo_link: 'string', expires_at: 'string' },
    permission: 'ACTION',
    riskLevel: 'MEDIUM'
  },
  schedule_retry: {
    name: 'schedule_retry',
    description: 'Schedules a simulated transaction retry task',
    inputSchema: { payment_id: 'string' },
    outputSchema: { success: 'boolean', scheduled_at: 'string' },
    permission: 'ACTION',
    riskLevel: 'MEDIUM'
  },
  send_recovery_message: {
    name: 'send_recovery_message',
    description: 'Sends a simulated personalized notification (SMS/Email) reminder',
    inputSchema: { customer_id: 'string', message_type: 'string' },
    outputSchema: { success: 'boolean', channel: 'string' },
    permission: 'ACTION',
    riskLevel: 'MEDIUM'
  },
  check_payment_status: {
    name: 'check_payment_status',
    description: 'Queries status of simulated payment outcome',
    inputSchema: { payment_id: 'string' },
    outputSchema: { status: 'string' },
    permission: 'READ',
    riskLevel: 'LOW'
  },
  record_action: {
    name: 'record_action',
    description: 'Saves audit event log record into database',
    inputSchema: { event_type: 'string', case_id: 'string', action: 'string', reasoning: 'string', agent_run_id: 'string' },
    outputSchema: { success: 'boolean', log_id: 'string' },
    permission: 'WRITE',
    riskLevel: 'LOW'
  },
  stop_recovery: {
    name: 'stop_recovery',
    description: 'Fails case and halts all recovery steps',
    inputSchema: { case_id: 'string', reason: 'string' },
    outputSchema: { success: 'boolean', status: 'string' },
    permission: 'CONTROL',
    riskLevel: 'HIGH'
  }
};

// Tool Execution Service Implementations
export const ToolExecutor = {
  async execute(toolName: string, args: any, agentRunId: string): Promise<any> {
    const tool = TOOL_REGISTRY[toolName];
    if (!tool) {
      throw new Error(`Tool ${toolName} not registered.`);
    }

    // Strict schema/argument validation
    for (const key of Object.keys(tool.inputSchema)) {
      if (args[key] === undefined || args[key] === null) {
        throw new Error(`Validation Error: Missing argument '${key}' for tool '${toolName}'`);
      }
      if (typeof args[key] !== tool.inputSchema[key]) {
        throw new Error(`Validation Error: Argument '${key}' must be of type '${tool.inputSchema[key]}'`);
      }
    }

    const db = await getDb();

    switch (toolName) {
      case 'get_payment': {
        const payment = await db.get('SELECT * FROM payments WHERE id = ?', args.payment_id);
        if (!payment) throw new Error(`Payment ${args.payment_id} not found.`);
        return payment;
      }
      case 'get_customer': {
        const customer = await db.get('SELECT * FROM customers WHERE id = ?', args.customer_id);
        if (!customer) throw new Error(`Customer ${args.customer_id} not found.`);
        return customer;
      }
      case 'get_payment_history': {
        const stats = await db.get(
          `SELECT 
             COUNT(CASE WHEN status = 'recovered' THEN 1 END) as success_count,
             COUNT(CASE WHEN status = 'failed_recovery' THEN 1 END) as failure_count
           FROM payments WHERE customer_id = ?`,
          args.customer_id
        );
        return {
          success_count: stats.success_count || 0,
          failure_count: stats.failure_count || 0
        };
      }
      case 'get_recovery_case': {
        const rc = await db.get('SELECT * FROM recovery_cases WHERE id = ?', args.case_id);
        if (!rc) throw new Error(`Recovery case ${args.case_id} not found.`);
        return rc;
      }
      case 'calculate_recovery_prediction': {
        // Fallback calculations for simulation/internal tool testing
        let prob = 0.50;
        if (args.failure_reason === 'network_failure') prob += 0.35;
        else if (args.failure_reason === 'expired_card') prob += 0.20;
        else if (args.failure_reason === 'insufficient_funds') prob -= 0.20;
        
        prob += Math.min((args.previous_success_count || 0) * 0.03, 0.15);
        prob = Math.max(0.01, Math.min(0.99, prob));
        
        return {
          recovery_probability: prob,
          risk_score: 1.0 - prob,
          expected_recovery_value: args.amount * prob
        };
      }
      case 'recommend_intervention': {
        let action = 'SMART_RETRY';
        if (args.recovery_probability < 0.20) action = 'STOP';
        else if (args.failure_reason === 'expired_card') action = 'PAYMENT_LINK';
        else if (args.failure_reason === 'incorrect_pin') action = 'RECOVERY_MESSAGE';
        return { recommended_action: action };
      }
      case 'create_payment_link': {
        const link = `https://rzp.io/i/recover_${args.payment_id.substring(4)}`;
        const expires = new Date();
        expires.setHours(expires.getHours() + 24);
        return {
          success: true,
          demo_link: link,
          expires_at: expires.toISOString()
        };
      }
      case 'schedule_retry': {
        const schedTime = new Date();
        schedTime.setMinutes(schedTime.getMinutes() + 15);
        return {
          success: true,
          scheduled_at: schedTime.toISOString()
        };
      }
      case 'send_recovery_message': {
        return {
          success: true,
          channel: 'sms/email'
        };
      }
      case 'check_payment_status': {
        const payment = await db.get('SELECT status FROM payments WHERE id = ?', args.payment_id);
        return { status: payment?.status || 'failed' };
      }
      case 'record_action': {
        const logId = uuidv4();
        await db.run(
          'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [logId, args.event_type, args.case_id, args.action, 'agent', args.reasoning, agentRunId, JSON.stringify(args)]
        );
        return { success: true, log_id: logId };
      }
      case 'stop_recovery': {
        await db.run(
          "UPDATE recovery_cases SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          args.case_id
        );
        await db.run(
          "UPDATE payments SET status = 'failed_recovery', updated_at = CURRENT_TIMESTAMP WHERE id = (SELECT payment_id FROM recovery_cases WHERE id = ?)",
          args.case_id
        );
        return { success: true, status: 'failed' };
      }
      default:
        throw new Error(`Tool execution handler for '${toolName}' is not defined.`);
    }
  }
};
