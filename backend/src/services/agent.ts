import { getDb } from '../db';
import { TOOL_REGISTRY, ToolExecutor } from './tools';
import { v4 as uuidv4 } from 'uuid';

// AI Agent Decision interface schema
export interface AgentDecision {
  decision: 'SMART_RETRY' | 'PAYMENT_LINK' | 'RECOVERY_MESSAGE' | 'ALTERNATIVE_PAYMENT' | 'HUMAN_ESCALATION' | 'STOP';
  reason: string;
  confidence: number;
  expected_recovery_value: number;
  evidence: string[];
  tool: string;
  requires_human_approval: boolean;
}

export interface AgentContext {
  payment: any;
  customer: any;
  payment_history: { success_count: number; failure_count: number };
  recovery_case: any;
  ml_prediction: {
    recovery_probability: number;
    risk_score: number;
    expected_recovery_value: number;
    model_version: string;
    prediction_source: string;
  };
  previous_recovery_actions: any[];
  policy_limits: {
    max_retries: number;
    max_messages: number;
    high_value_threshold: number;
  };
  available_tools: string[];
}

// AIProvider Abstraction Interface
export interface AIProvider {
  generateDecision(context: AgentContext): Promise<AgentDecision>;
}

// 1. Fallback Deterministic Agent Provider
export class FallbackAgentProvider implements AIProvider {
  async generateDecision(context: AgentContext): Promise<AgentDecision> {
    const prob = context.ml_prediction.recovery_probability;
    const amount = context.payment.amount;
    const reason = context.payment.failure_reason;
    const previousAttempts = context.previous_recovery_actions.length;

    let decision: AgentDecision['decision'] = 'SMART_RETRY';
    let tool = 'schedule_retry';
    let narrativeReason = 'Temporary transaction issue flagged. Auto smart retry recommended.';
    let evidence = [
      `ML recovery probability: ${(prob * 100).toFixed(0)}%`,
      `Customer CLV: ₹${context.customer.customer_lifetime_value.toLocaleString()}`
    ];

    // High Value guardrail check (₹50,000 threshold)
    const requiresApproval = amount >= context.policy_limits.high_value_threshold;

    if (previousAttempts >= context.policy_limits.max_retries || prob < 0.20) {
      decision = 'STOP';
      tool = 'stop_recovery';
      narrativeReason = previousAttempts >= context.policy_limits.max_retries 
        ? 'Maximum retry limit reached. Stopped recovery efforts.'
        : 'Low recovery probability score calculated. Ceasing recovery attempts.';
    } else if (requiresApproval) {
      decision = 'HUMAN_ESCALATION';
      tool = 'record_action';
      narrativeReason = `Transaction amount (₹${amount.toLocaleString()}) meets or exceeds high-value threshold. Manual admin approval required.`;
    } else if (reason === 'expired_card') {
      decision = 'PAYMENT_LINK';
      tool = 'create_payment_link';
      narrativeReason = 'Failed attempt due to expired card. Generated checkout payment link.';
    } else if (reason === 'incorrect_pin' || reason === 'bad_credentials') {
      decision = 'RECOVERY_MESSAGE';
      tool = 'send_recovery_message';
      narrativeReason = 'Billing credentials error. Dispatched sms/email payment link instruction.';
    }

    return {
      decision,
      reason: narrativeReason,
      confidence: Math.round(prob * 100) / 100,
      expected_recovery_value: context.ml_prediction.expected_recovery_value,
      evidence,
      tool,
      requires_human_approval: requiresApproval
    };
  }
}

// 2. Ollama Local AI Provider
export class LocalAIProvider implements AIProvider {
  private model: string;
  private host: string;

  constructor(model = 'llama3', host = 'http://localhost:11434') {
    this.model = model;
    this.host = host;
  }

  async generateDecision(context: AgentContext): Promise<AgentDecision> {
    try {
      const prompt = `You are RecoverAI recovery agent. Make a recovery strategy decision in JSON format.
Context:
- Payment Amount: ${context.payment.amount}
- Failure Reason: ${context.payment.failure_reason}
- ML Recovery Probability: ${context.ml_prediction.recovery_probability}
- Customer Successes: ${context.payment_history.success_count}
- Customer Failures: ${context.payment_history.failure_count}
- Previous Attempts: ${context.previous_recovery_actions.length}

Allowed Decisions: SMART_RETRY, PAYMENT_LINK, RECOVERY_MESSAGE, ALTERNATIVE_PAYMENT, HUMAN_ESCALATION, STOP
Allowed Tools: ${context.available_tools.join(', ')}

Output exactly this JSON format:
{
  "decision": "SMART_RETRY" | "PAYMENT_LINK" | "RECOVERY_MESSAGE" | "STOP" | "HUMAN_ESCALATION",
  "reason": "explanation string",
  "confidence": float (0-1),
  "expected_recovery_value": float,
  "evidence": ["string1", "string2"],
  "tool": "tool_name",
  "requires_human_approval": boolean
}`;

      const response = await fetch(`${this.host}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt,
          format: 'json',
          stream: false
        })
      });

      if (!response.ok) throw new Error('Ollama connection failed');
      const data: any = await response.json();
      const decisionObj = JSON.parse(data.response);
      
      // Validation of LLM output properties
      if (
        ['SMART_RETRY', 'PAYMENT_LINK', 'RECOVERY_MESSAGE', 'ALTERNATIVE_PAYMENT', 'HUMAN_ESCALATION', 'STOP'].includes(decisionObj.decision) &&
        typeof decisionObj.confidence === 'number' &&
        context.available_tools.includes(decisionObj.tool)
      ) {
        return decisionObj;
      }
      throw new Error('LLM JSON output did not match schema rules.');
    } catch (err) {
      console.warn('Ollama execution failed or returned invalid schema, using fallback provider:', err);
      return new FallbackAgentProvider().generateDecision(context);
    }
  }
}

// Guardrail Engine
export const GuardrailEngine = {
  validate(decision: AgentDecision, context: AgentContext): { allowed: boolean; reason: string } {
    const amount = context.payment.amount;
    const previousAttempts = context.previous_recovery_actions.length;
    
    // 1. Unauthorized Tool Request
    if (!TOOL_REGISTRY[decision.tool]) {
      return { allowed: false, reason: `Guardrail Violation: Unauthorized tool request '${decision.tool}'` };
    }

    // 2. Limit retries
    if (decision.decision === 'SMART_RETRY' && previousAttempts >= context.policy_limits.max_retries) {
      return { allowed: false, reason: `Guardrail Limit: Attempt limit exceeded. Max: ${context.policy_limits.max_retries}, current: ${previousAttempts}` };
    }

    // 3. High Value Escapes
    if (amount >= context.policy_limits.high_value_threshold && !decision.requires_human_approval && decision.decision !== 'STOP') {
      return { allowed: false, reason: `Guardrail Block: High value transactions (>= ₹${context.policy_limits.high_value_threshold}) require manual human override approval.` };
    }

    // 4. Case already resolved
    if (context.recovery_case.status === 'completed') {
      return { allowed: false, reason: 'Guardrail Block: Recovery case already resolved successfully.' };
    }

    return { allowed: true, reason: 'Passed all guardrail validation checks.' };
  }
};

// Main Agent Loop Runner
export class AgentLoopRunner {
  private provider: AIProvider;
  
  constructor() {
    const aiProviderSetting = process.env.AI_PROVIDER || 'fallback';
    if (aiProviderSetting === 'ollama') {
      this.provider = new LocalAIProvider(process.env.OLLAMA_MODEL, process.env.OLLAMA_HOST);
    } else {
      this.provider = new FallbackAgentProvider();
    }
  }

  async run(recoveryCaseId: string): Promise<any> {
    const db = await getDb();
    const agentRunId = 'run_' + uuidv4().substring(0, 12);
    
    // Log Agent Started
    await db.run(
      'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [uuidv4(), 'AGENT_STARTED', recoveryCaseId, 'AI Recovery Agent started execution', 'system', 'Initialized loop workflow.', agentRunId, JSON.stringify({ recoveryCaseId })]
    );

    // Controlled Loop (max 5 steps)
    const MAX_STEPS = 5;
    let stepCount = 0;
    let keepRunning = true;
    let finalResult = 'active';

    while (keepRunning && stepCount < MAX_STEPS) {
      stepCount++;
      
      // 1. Load context
      const recoveryCase = await db.get('SELECT * FROM recovery_cases WHERE id = ?', recoveryCaseId);
      if (!recoveryCase) {
        throw new Error(`Recovery case ${recoveryCaseId} not found.`);
      }
      
      const payment = await db.get('SELECT * FROM payments WHERE id = ?', recoveryCase.payment_id);
      const customer = await db.get('SELECT * FROM customers WHERE id = ?', payment.customer_id);
      
      const history = await ToolExecutor.execute('get_payment_history', { customer_id: customer.id }, agentRunId);
      const previousActions = await db.all('SELECT * FROM recovery_actions WHERE recovery_case_id = ?', recoveryCaseId);

      const context: AgentContext = {
        payment,
        customer,
        payment_history: history,
        recovery_case: recoveryCase,
        ml_prediction: {
          recovery_probability: recoveryCase.recovery_probability,
          risk_score: recoveryCase.risk_score,
          expected_recovery_value: recoveryCase.expected_recovery_value,
          model_version: recoveryCase.model_version,
          prediction_source: recoveryCase.prediction_source
        },
        previous_recovery_actions: previousActions,
        policy_limits: {
          max_retries: 3,
          max_messages: 2,
          high_value_threshold: 50000
        },
        available_tools: Object.keys(TOOL_REGISTRY)
      };

      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'CONTEXT_LOADED', recoveryCaseId, `Step ${stepCount}: Context variables loaded`, 'system', `Loaded history counts for ${customer.name}.`, agentRunId, JSON.stringify({ stepCount })]
      );

      // 2. Ask provider for decision
      const decision = await this.provider.generateDecision(context);
      
      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'AGENT_DECISION_CREATED', recoveryCaseId, `Decision: ${decision.decision}`, 'agent', decision.reason, agentRunId, JSON.stringify(decision)]
      );

      // Save agent decision
      await db.run(
        'INSERT INTO agent_decisions (id, recovery_case_id, decision, reasoning, confidence, evidence, created_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)',
        [uuidv4(), recoveryCaseId, decision.decision, decision.reason, decision.confidence, JSON.stringify(decision.evidence)]
      );

      // 3. Run Guardrails
      const guardrail = GuardrailEngine.validate(decision, context);
      
      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'GUARDRAIL_CHECKED', recoveryCaseId, guardrail.allowed ? 'Guardrails validation successful' : 'Guardrail limit flagged', 'system', guardrail.reason, agentRunId, JSON.stringify(guardrail)]
      );

      if (!guardrail.allowed) {
        await db.run(
          'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), 'GUARDRAIL_REJECTED', recoveryCaseId, 'Agent execution halted by safety policy', 'system', guardrail.reason, agentRunId, JSON.stringify({ decision: decision.decision })]
        );
        
        // Save action as failed
        await db.run(
          'INSERT INTO recovery_actions (id, recovery_case_id, action_type, reason, confidence, status, agent_run_id, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), recoveryCaseId, decision.decision, guardrail.reason, decision.confidence, 'failed', agentRunId, 'failed']
        );

        finalResult = 'failed';
        keepRunning = false;
        break;
      }

      // 4. Check for high-value human approval need
      if (decision.requires_human_approval) {
        await db.run(
          "UPDATE recovery_cases SET status = 'needs_approval', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          recoveryCaseId
        );
        await db.run(
          'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), 'HUMAN_APPROVAL_REQUESTED', recoveryCaseId, 'Manual override verification required', 'system', 'Awaiting administrative override confirmation.', agentRunId, JSON.stringify({ amount: payment.amount })]
        );
        
        await db.run(
          'INSERT INTO recovery_actions (id, recovery_case_id, action_type, reason, confidence, status, agent_run_id, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), recoveryCaseId, decision.decision, 'Locked awaiting human approval.', decision.confidence, 'pending_approval', agentRunId, null]
        );

        finalResult = 'needs_approval';
        keepRunning = false;
        break;
      }

      // 5. Execute approved Tool
      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'TOOL_REQUESTED', recoveryCaseId, `Invoking tool: ${decision.tool}`, 'agent', `Tool arguments: payment_id: ${payment.id}`, agentRunId, JSON.stringify({ tool: decision.tool })]
      );

      const toolArgs: any = {};
      if (decision.tool === 'schedule_retry' || decision.tool === 'create_payment_link' || decision.tool === 'check_payment_status') {
        toolArgs.payment_id = payment.id;
      } else if (decision.tool === 'send_recovery_message') {
        toolArgs.customer_id = customer.id;
        toolArgs.message_type = 'payment_link';
      } else if (decision.tool === 'stop_recovery') {
        toolArgs.case_id = recoveryCaseId;
        toolArgs.reason = decision.reason;
      }

      try {
        const toolResult = await ToolExecutor.execute(decision.tool, toolArgs, agentRunId);
        
        await db.run(
          'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), 'TOOL_EXECUTED', recoveryCaseId, `Tool execution complete: ${decision.tool}`, 'system', `Tool returned status success.`, agentRunId, JSON.stringify(toolResult)]
        );

        // Record action outcome in recovery_actions table
        await db.run(
          'INSERT INTO recovery_actions (id, recovery_case_id, action_type, reason, confidence, status, agent_run_id, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), recoveryCaseId, decision.decision, decision.reason, decision.confidence, 'executed', agentRunId, toolResult.success ? 'success' : 'failed']
        );

        // 6. Observe result state updates
        if (decision.tool === 'schedule_retry') {
          // Smart retry resolves immediately in Demo Mode
          await db.run("UPDATE payments SET status = 'recovered', updated_at = CURRENT_TIMESTAMP WHERE id = ?", payment.id);
          await db.run("UPDATE recovery_cases SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", recoveryCaseId);
          
          await db.run(
            'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [uuidv4(), 'RECOVERY_SUCCEEDED', payment.id, 'Transaction successfully recovered', 'system', 'Smart retry processed captured funds.', agentRunId, JSON.stringify({ amount: payment.amount })]
          );
          
          finalResult = 'completed';
          keepRunning = false;
        } else if (decision.tool === 'stop_recovery') {
          finalResult = 'failed';
          keepRunning = false;
        } else if (decision.tool === 'create_payment_link' || decision.tool === 'send_recovery_message') {
          // Link remains active in queue waiting for customer completion
          await db.run("UPDATE recovery_cases SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?", recoveryCaseId);
          finalResult = 'active';
          keepRunning = false;
        }
      } catch (toolErr: any) {
        await db.run(
          'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), 'TOOL_VALIDATION_FAILED', recoveryCaseId, `Tool execution failed: ${decision.tool}`, 'system', toolErr.message || 'Error occurred.', agentRunId, JSON.stringify({ error: toolErr.message })]
        );
        finalResult = 'failed';
        keepRunning = false;
      }
    }

    // Force loop termination check
    if (stepCount >= MAX_STEPS && keepRunning) {
      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'AGENT_STOPPED', recoveryCaseId, 'AI loop execution limits reached', 'system', 'Terminated loop to prevent stack overflow.', agentRunId, JSON.stringify({ stepCount })]
      );
      finalResult = 'failed';
    } else {
      await db.run(
        'INSERT INTO audit_logs (id, event_type, entity_id, action, actor, reasoning, agent_run_id, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), 'AGENT_STOPPED', recoveryCaseId, 'AI loop completed execution cycle', 'system', 'Loop stopped.', agentRunId, JSON.stringify({ stepCount })]
      );
    }

    return {
      agent_run_id: agentRunId,
      status: finalResult,
      steps: stepCount
    };
  }
}
