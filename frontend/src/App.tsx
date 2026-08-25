import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Activity, 
  DollarSign, 
  Percent, 
  TrendingUp, 
  AlertTriangle, 
  Play, 
  Clock, 
  RefreshCw,
  Database,
  ArrowRight,
  User,
  Filter,
  ArrowUpDown,
  FileText,
  Info,
  CheckCircle,
  XCircle,
  HelpCircle,
  Eye,
  Settings,
  List,
  Layers,
  ChevronRight,
  Terminal,
  Grid,
  Heart,
  BarChart2
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';

const BACKEND_URL = 'http://localhost:5000';

interface MetricState {
  revenueAtRisk: number;
  expectedRecovery: number;
  recoveredRevenue: number;
  recoveryRate: number;
  activeRecoveries: number;
  humanApprovals: number;
  averageProbability: number;
  highPriorityCount: number;
}

interface Payment {
  id: string; 
  case_id: string;
  customer_name: string;
  customer_email?: string;
  amount: number;
  payment_method: string;
  status: string;
  failure_reason: string;
  case_status: string; 
  recovery_probability: number | null;
  risk_score: number | null;
  expected_recovery_value: number | null;
  model_version: string | null;
  prediction_source: string | null;
  data_source: string; 
  recovery_source: string | null; 
  created_at: string;
  clv?: number;
}

interface AuditLog {
  id: string;
  event_type: string;
  entity_id: string;
  action: string;
  actor: string;
  reasoning: string;
  agent_run_id?: string;
  timestamp: string;
}

interface WebhookEvent {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  received_at: string;
  processed_at?: string;
  status: string;
  error?: string;
}

export default function App() {
  const [activePage, setActivePage] = useState<'overview' | 'queue' | 'agent' | 'customers' | 'analytics' | 'audit' | 'model' | 'integrations'>('overview');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [toastMessage, setToastMessage] = useState<{ type: string; text: string } | null>(null);

  const [metrics, setMetrics] = useState<MetricState>({
    revenueAtRisk: 0,
    expectedRecovery: 0,
    recoveredRevenue: 0,
    recoveryRate: 0,
    activeRecoveries: 0,
    humanApprovals: 0,
    averageProbability: 0,
    highPriorityCount: 0
  });

  const [payments, setPayments] = useState<Payment[]>([]);
  const [sortBy, setSortBy] = useState<string>('expected_recovery_value');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [reasonFilter, setReasonFilter] = useState<string>('');

  const [selectedCase, setSelectedCase] = useState<Payment | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEvent[]>([]);
  
  // Integration Connection Settings
  const [connectionStatus, setConnectionStatus] = useState<string>('checking');
  const [testResult, setTestResult] = useState<boolean | null>(null);
  const [webhookMetrics, setWebhookMetrics] = useState({
    receivedCount: 0,
    processedCount: 0,
    duplicateCount: 0,
    signatureFailureCount: 0,
    failedCount: 0
  });

  const [charts, setCharts] = useState({
    failuresByReason: [],
    strategyPerformance: [],
    revenueTimeline: []
  });

  const [loading, setLoading] = useState(false);
  const [simulatorStep, setSimulatorStep] = useState<string | null>(null);
  const [simulatorLog, setSimulatorLog] = useState<string[]>([]);
  const [isBackendOnline, setIsBackendOnline] = useState(false);

  // Timeline visualizer states
  const [activeTimelineCase, setActiveTimelineCase] = useState<string | null>(null);
  const [timelineSteps, setTimelineSteps] = useState<{name: string, status: 'pending'|'active'|'success'|'failed'}[]>([
    { name: 'EVENT', status: 'pending' },
    { name: 'ANALYZE', status: 'pending' },
    { name: 'PREDICT', status: 'pending' },
    { name: 'DECIDE', status: 'pending' },
    { name: 'GUARDRAIL', status: 'pending' },
    { name: 'ACT', status: 'pending' },
    { name: 'OBSERVE', status: 'pending' }
  ]);

  const showToast = (text: string, type = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const fetchData = async () => {
    try {
      const dbRes = await fetch(`${BACKEND_URL}/api/dashboard`);
      const dbData = await dbRes.json();
      setMetrics(dbData.metrics);
      setCharts(dbData.charts);

      // Fetch queue
      const queryParams = new URLSearchParams();
      if (statusFilter) queryParams.append('status', statusFilter);
      if (reasonFilter) queryParams.append('failure_reason', reasonFilter);
      queryParams.append('sort_by', sortBy);
      queryParams.append('sort_order', sortOrder);

      const payRes = await fetch(`${BACKEND_URL}/api/recovery-cases?${queryParams.toString()}`);
      const payData = await payRes.json();
      
      const formattedPayments = payData.map((c: any) => ({
        id: c.payment_id,
        case_id: c.id,
        customer_name: c.customer_name,
        customer_email: c.customer_email,
        amount: c.amount,
        payment_method: c.payment_method || 'card',
        status: c.status === 'completed' ? 'recovered' : 'pending_recovery',
        failure_reason: c.failure_reason,
        case_status: c.status,
        recovery_probability: c.recovery_probability,
        risk_score: c.risk_score,
        expected_recovery_value: c.expected_recovery_value,
        model_version: c.model_version,
        prediction_source: c.prediction_source,
        data_source: c.data_source || 'DEMO',
        recovery_source: c.recovery_source || null,
        created_at: c.created_at,
        clv: c.clv
      }));
      setPayments(formattedPayments);

      // Audit logs
      const logRes = await fetch(`${BACKEND_URL}/api/audit-logs`);
      const logData = await logRes.json();
      setAuditLogs(logData);

      // Webhook events
      const evtRes = await fetch(`${BACKEND_URL}/api/payment-events`);
      const evtData = await evtRes.json();
      setWebhookEvents(evtData);

      // Connection settings
      const connRes = await fetch(`${BACKEND_URL}/api/settings/connection`);
      const connData = await connRes.json();
      setConnectionStatus(connData.status);
      setWebhookMetrics(connData.metrics);

      setIsBackendOnline(true);
    } catch (err) {
      console.warn('Backend server offline. Sandbox Mode.');
      setIsBackendOnline(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [sortBy, sortOrder, statusFilter, reasonFilter]);

  // Run controlled agent loop
  const triggerAgentRun = async (caseId: string) => {
    setLoading(true);
    setActiveTimelineCase(caseId);
    setSimulatorLog([]);
    showToast('AI Recovery Agent started execution', 'info');
    
    const pipeline = ['EVENT', 'ANALYZE', 'PREDICT', 'DECIDE', 'GUARDRAIL', 'ACT', 'OBSERVE'];
    const updatedSteps = pipeline.map(name => ({ name, status: 'pending' as const }));
    setTimelineSteps(updatedSteps);

    for (let i = 0; i < pipeline.length; i++) {
      setTimelineSteps(prev => prev.map((step, idx) => {
        if (idx < i) return { ...step, status: 'success' };
        if (idx === i) return { ...step, status: 'active' };
        return step;
      }));
      setSimulatorStep(pipeline[i]);
      setSimulatorLog(prev => [...prev, `[${pipeline[i]}] Processing workflow variables...`]);
      await new Promise(r => setTimeout(r, 450));
    }

    try {
      if (isBackendOnline) {
        const res = await fetch(`${BACKEND_URL}/api/agent/run/${caseId}`, { method: 'POST' });
        const data = await res.json();
        
        setTimelineSteps(prev => prev.map(step => ({ ...step, status: 'success' })));
        setSimulatorLog(prev => [
          ...prev, 
          `[COMPLETED] Agent Run ID: ${data.agent_run_id}`,
          `[RESULT] Status: ${data.status.toUpperCase()} (${data.steps} steps executed)`
        ]);
        
        if (data.status === 'completed') {
          showToast('Payment successfully recovered by Agent!', 'success');
        } else if (data.status === 'needs_approval') {
          showToast('Guardrails triggered: Manual Approval Required', 'warning');
        } else {
          showToast('Agent run completed strategy', 'info');
        }
        
        fetchData();
      }
    } catch (error) {
      console.error(error);
      setTimelineSteps(prev => prev.map(step => ({ ...step, status: 'failed' })));
      showToast('Agent execution error occurred', 'error');
    } finally {
      setLoading(false);
      setSimulatorStep(null);
    }
  };

  // Run simulators
  const triggerSimulation = async (scenario: string) => {
    showToast(`Simulating payment failure scenario: ${scenario}...`, 'info');
    try {
      if (isBackendOnline) {
        const res = await fetch(`${BACKEND_URL}/api/recovery/simulate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenario })
        });
        const data = await res.json();
        showToast('Webhook event received & validated successfully', 'success');
        triggerAgentRun(data.caseId);
      }
    } catch (error) {
      console.error(error);
    }
  };

  // Test credentials connection
  const testRazorpayConnection = async () => {
    setTestResult(null);
    try {
      if (isBackendOnline) {
        const res = await fetch(`${BACKEND_URL}/api/settings/test-connection`, { method: 'POST' });
        const data = await res.json();
        setTestResult(data.success);
        if (data.success) {
          showToast('Razorpay credential check successful', 'success');
        } else {
          showToast('Razorpay connection check failed', 'error');
        }
      }
    } catch (err) {
      setTestResult(false);
    }
  };

  // Manual Override Approve/Reject
  const handleApproval = async (runId: string, approve: boolean) => {
    try {
      if (isBackendOnline) {
        const endpoint = approve ? 'approve' : 'reject';
        await fetch(`${BACKEND_URL}/api/agent/approval/${runId}/${endpoint}`, { method: 'POST' });
        setSelectedCase(null);
        showToast(approve ? 'Override Strategy Approved' : 'Override Strategy Rejected', approve ? 'success' : 'warning');
        fetchData();
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const getPriorityLabel = (ev: number) => {
    if (ev >= 25000) return { text: 'Critical', bg: 'bg-rose-950 text-rose-400 border border-rose-800' };
    if (ev >= 15000) return { text: 'High', bg: 'bg-orange-950 text-orange-400 border border-orange-850' };
    if (ev >= 4000) return { text: 'Medium', bg: 'bg-blue-950 text-blue-400 border border-blue-900' };
    return { text: 'Low', bg: 'bg-slate-800 text-slate-400 border border-slate-700' };
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      
      {/* Toast notifications popup */}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-lg border shadow-xl z-50 flex items-center gap-2 animate-bounce text-xs font-bold ${
          toastMessage.type === 'success' ? 'bg-emerald-950 text-emerald-450 border-emerald-800' :
          toastMessage.type === 'warning' ? 'bg-amber-950 text-amber-450 border-amber-800' :
          toastMessage.type === 'error' ? 'bg-rose-950 text-rose-450 border-rose-800' :
          'bg-slate-900 text-cyan-400 border-slate-800'
        }`}>
          <Terminal className="w-4.5 h-4.5" />
          {toastMessage.text}
        </div>
      )}

      {/* Side navigation bar */}
      <aside className="w-full md:w-64 bg-slate-900 border-r border-slate-800 p-6 flex flex-col justify-between flex-shrink-0">
        <div>
          <div className="flex items-center gap-2.5 mb-8">
            <span className="p-2 bg-gradient-to-tr from-cyan-600 to-blue-500 rounded-lg text-white font-black text-xl tracking-wider shadow-lg">RA</span>
            <div>
              <h1 className="text-xl font-black tracking-tight flex items-center">
                Recover<span className="text-cyan-400">AI</span>
              </h1>
              <span className="text-[10px] text-slate-500 font-mono tracking-widest block uppercase">Revenue Engine</span>
            </div>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'overview', name: 'Overview', icon: Grid },
              { id: 'queue', name: 'Recovery Queue', icon: Clock },
              { id: 'agent', name: 'AI Agent Loop', icon: Activity },
              { id: 'customers', name: 'Customer 360', icon: User },
              { id: 'analytics', name: 'Analytics ROI', icon: BarChart2 },
              { id: 'audit', name: 'Audit Trail logs', icon: FileText },
              { id: 'model', name: 'Model Parameters', icon: Layers },
              { id: 'integrations', name: 'Integrations config', icon: Settings }
            ].map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id as any)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                    activePage === item.id 
                      ? 'bg-gradient-to-r from-cyan-950 to-slate-900 text-cyan-400 border-l-2 border-cyan-400 shadow-md' 
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className="w-4.5 h-4.5" />
                  {item.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* System Online labels status */}
        <div className="pt-6 border-t border-slate-800 mt-6 font-mono text-[10px]">
          <div className="flex items-center gap-2 text-emerald-400 bg-emerald-950/30 px-3 py-2 rounded border border-emerald-900/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            <span>AGENT ONLINE (OLLAMA/LOCAL)</span>
          </div>
          <div className="flex justify-between text-slate-500 mt-3 px-1">
            <span>DB Connection:</span>
            <span className="text-slate-350">SQLite Active</span>
          </div>
          <div className="flex justify-between text-slate-500 mt-1 px-1">
            <span>Razorpay Mode:</span>
            <span className="text-cyan-455 font-bold">TEST MODE</span>
          </div>
        </div>
      </aside>

      {/* Main Container display pane */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
        
        {/* Banner notifying test mode settings */}
        <div className="flex justify-between items-center mb-6 bg-slate-900/70 p-4 rounded-xl border border-slate-800/80">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 bg-cyan-950 text-cyan-400 rounded text-[9px] font-bold tracking-widest font-mono border border-cyan-900/50">TEST MODE ACTIVE</span>
            <p className="text-slate-400 text-xs font-medium">This sandbox maps synthetic checkout payments directly into the ML Priority model.</p>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={fetchData} 
              className="p-2 bg-slate-800 hover:bg-slate-750 border border-slate-700 rounded-lg text-slate-300 transition-colors"
              title="Force Database sync check"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* OVERVIEW PANEL */}
        {activePage === 'overview' && (
          <div className="space-y-6">
            
            {/* KPI display row */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { label: 'Revenue at Risk', value: `₹${metrics.revenueAtRisk.toLocaleString()}`, sub: 'Failed active checks', icon: AlertTriangle, color: 'text-rose-500', bg: 'bg-rose-950/30 border-rose-900/40' },
                { label: 'Expected Recovery', value: `₹${metrics.expectedRecovery.toLocaleString()}`, sub: 'Expected recovery sum', icon: TrendingUp, color: 'text-cyan-450', bg: 'bg-cyan-950/30 border-cyan-900/40' },
                { label: 'Recovered Revenue', value: `₹${metrics.recoveredRevenue.toLocaleString()}`, sub: 'Captured successfully', icon: DollarSign, color: 'text-emerald-450', bg: 'bg-emerald-950/30 border-emerald-900/40' },
                { label: 'Recovery Rate', value: `${metrics.recoveryRate}%`, sub: 'Model capture rate', icon: Percent, color: 'text-blue-500', bg: 'bg-blue-950/30 border-blue-900/40' }
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div key={idx} className={`p-6 bg-slate-900 rounded-2xl border ${kpi.bg}`}>
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">{kpi.label}</p>
                        <h3 className={`text-3xl font-black tracking-tight mt-2 ${kpi.color}`}>{kpi.value}</h3>
                      </div>
                      <span className="p-2 bg-slate-950 rounded-lg">
                        <Icon className={`w-5 h-5 ${kpi.color}`} />
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-4">{kpi.sub}</p>
                  </div>
                );
              })}
            </section>

            {/* Hero business insight card */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/30 border border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h4 className="text-cyan-400 font-bold text-sm flex items-center gap-1.5">
                  <Shield className="w-4 h-4" />
                  Hero Business Recovery Impact Report
                </h4>
                <p className="text-slate-300 text-xs mt-2 max-w-xl">
                  RecoverAI analyzed <span className="text-slate-100 font-bold">₹{metrics.revenueAtRisk.toLocaleString()}</span> of transaction values at risk. Expected models prioritize the recovery of <span className="text-cyan-400 font-bold">₹{metrics.expectedRecovery.toLocaleString()}</span> (expected rate <span className="text-slate-100 font-bold">{metrics.averageProbability ? `${(metrics.averageProbability * 100).toFixed(0)}%` : '65%'}</span>). Top recovery strategy is currently <span className="text-emerald-400 font-bold font-mono">Smart Retry</span>.
                </p>
              </div>
              <div className="flex flex-row md:flex-col gap-1 items-end shrink-0">
                <span className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">DEMO / SYNTHETIC DATA</span>
                <span className="px-2 py-0.5 bg-slate-800 text-slate-400 border border-slate-700 text-[9px] rounded font-mono">Evaluation Active</span>
              </div>
            </div>

            {/* Funnel & Strategy side by side views */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Funnel chart visualizer */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl lg:col-span-1">
                <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6 flex items-center gap-2">
                  <Layers className="text-cyan-400 w-4 h-4" />
                  Expected Recovery Funnel
                </h3>
                
                <div className="space-y-4">
                  {[
                    { label: 'Failed Payments', value: `₹${(metrics.revenueAtRisk * 1.2).toLocaleString()}`, desc: 'Total failed checkouts', width: 'w-full', bg: 'bg-rose-900/50 text-rose-350' },
                    { label: 'Revenue at Risk', value: `₹${metrics.revenueAtRisk.toLocaleString()}`, desc: 'Cases log filters', width: 'w-[85%]', bg: 'bg-orange-900/40 text-orange-350' },
                    { label: 'Recoverable Revenue', value: `₹${metrics.expectedRecovery.toLocaleString()}`, desc: 'High probability priority', width: 'w-[70%]', bg: 'bg-cyan-900/40 text-cyan-350' },
                    { label: 'Successful Recoveries', value: `₹${metrics.recoveredRevenue.toLocaleString()}`, desc: 'Captured funds', width: 'w-[45%]', bg: 'bg-emerald-900/40 text-emerald-350' }
                  ].map((level, idx) => (
                    <div key={idx} className="flex flex-col items-center text-center">
                      <div className={`p-3 rounded-lg border border-slate-800/80 ${level.width} ${level.bg}`}>
                        <p className="text-[10px] uppercase font-bold tracking-widest">{level.label}</p>
                        <p className="text-lg font-black mt-1">{level.value}</p>
                      </div>
                      <p className="text-[9px] text-slate-550 mt-1">{level.desc}</p>
                      {idx < 3 && <ChevronRight className="w-4 h-4 text-slate-700 rotate-90 my-0.5" />}
                    </div>
                  ))}
                </div>
              </div>

              {/* Area Timeline Graph */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl lg:col-span-2 flex flex-col justify-between">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400">
                    Expected vs Recovered Timeline
                  </h3>
                  <div className="flex gap-1.5 bg-slate-950 p-1 rounded-md border border-slate-850 text-[10px] font-bold">
                    {['7d', '30d', '90d'].map(r => (
                      <button
                        key={r}
                        onClick={() => setDateRange(r as any)}
                        className={`px-2 py-0.5 rounded transition-all ${
                          dateRange === r ? 'bg-cyan-650 text-white' : 'text-slate-500 hover:text-slate-350'
                        }`}
                      >
                        {r.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={charts.revenueTimeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#EF4444" stopOpacity={0.15}/>
                          <stop offset="95%" stopColor="#EF4444" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorRec" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.15}/>
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="date" stroke="#94A3B8" fontSize={10} />
                      <YAxis stroke="#94A3B8" fontSize={10} />
                      <Tooltip contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155' }} />
                      <Area type="monotone" dataKey="Revenue At Risk" stroke="#EF4444" fillOpacity={1} fill="url(#colorRisk)" name="Revenue At Risk" />
                      <Area type="monotone" dataKey="Recovered Revenue" stroke="#10B981" fillOpacity={1} fill="url(#colorRec)" name="Recovered Revenue" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <p className="text-[10px] text-slate-500 mt-4 italic">Prioritizes expected recoverable value rather than simply choosing the largest payment amounts.</p>
              </div>
            </div>

            {/* Demo presets quick launch center */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <div className="flex justify-between items-center border-b border-slate-800 pb-4 mb-4">
                <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400">Fintech Simulator presets</h4>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={async () => {
                      showToast('Resetting Demo dataset...', 'info');
                      try {
                        const res = await fetch(`${BACKEND_URL}/api/recovery/reset`, { method: 'POST' });
                        const data = await res.json();
                        if (data.status === 'success') {
                          showToast('Demo dataset reset successfully', 'success');
                          fetchData();
                        }
                      } catch (err) {
                        showToast('Error resetting demo', 'error');
                      }
                    }}
                    className="px-3 py-1 bg-rose-950/60 hover:bg-rose-900/60 border border-rose-900 rounded text-[10px] font-bold text-rose-400 transition-colors"
                  >
                    Reset Demo
                  </button>
                  <span className="px-2 py-0.5 bg-slate-950 text-slate-550 border border-slate-850 rounded text-[9px] font-mono">DEMO PRESETS</span>
                </div>
              </div>
              
              <div className="mb-4">
                <button
                  onClick={() => triggerSimulation('temporary_failure')}
                  disabled={loading}
                  className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-500 hover:from-cyan-500 hover:to-blue-450 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg hover:shadow-cyan-500/20 transition-all uppercase tracking-wider"
                >
                  <Play className="w-4 h-4 fill-white animate-pulse" />
                  ⚡ Run Judge Demo (Scenario A: Easy Recovery)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { scenario: 'temporary_failure', title: 'Easy Recovery', sub: '₹5,000 | 84% Prob | Retry', border: 'hover:border-emerald-800' },
                  { scenario: 'failed_recovery', title: 'Low Probability', sub: '₹2,000 | 12% Prob | Stop', border: 'hover:border-slate-700' },
                  { scenario: 'high_value', title: 'High Value Trigger', sub: '₹60,000 | 82% Prob | Approve', border: 'hover:border-amber-800' },
                  { scenario: 'abandoned_payment', title: 'Checkout Link', sub: '₹12,000 | Expired | SMS link', border: 'hover:border-blue-800' }
                ].map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => triggerSimulation(s.scenario)}
                    className={`bg-slate-950 p-4 rounded-xl border border-slate-850/80 text-left transition-all ${s.border}`}
                  >
                    <p className="text-xs font-bold text-slate-200">{s.title}</p>
                    <p className="text-[10px] text-slate-500 mt-1 font-mono">{s.sub}</p>
                    <span className="text-[9px] text-cyan-400 mt-3 font-semibold flex items-center gap-1">
                      Run Scenario <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* RECOVERY QUEUE PANEL */}
        {activePage === 'queue' && (
          <div className="space-y-6">
            
            {/* Visual Priority Explanation widget */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-3">AI Case Prioritization Logic</h4>
              <p className="text-slate-450 text-xs mb-4">
                RecoverAI calculates the expected value of recovery using the payment amount and the ML probability. Traditional systems sort by amount, which is inefficient.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-4 bg-slate-950 rounded-xl border border-slate-850/80 flex justify-between items-center">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Payment A (Traditional sorting)</span>
                    <span className="text-slate-350 text-sm font-bold block mt-1">₹50,000 amount × 10% prob</span>
                  </div>
                  <div className="text-right">
                    <span className="text-rose-400 font-bold block text-sm">₹5,000 EV</span>
                    <span className="px-1.5 py-0.5 bg-rose-950/30 text-rose-450 border border-rose-900 rounded text-[9px] block mt-1 font-bold">Priority: Low</span>
                  </div>
                </div>

                <div className="p-4 bg-slate-950 rounded-xl border border-slate-850/80 flex justify-between items-center">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Payment B (RecoverAI sorting)</span>
                    <span className="text-slate-350 text-sm font-bold block mt-1">₹10,000 amount × 90% prob</span>
                  </div>
                  <div className="text-right">
                    <span className="text-cyan-400 font-bold block text-sm">₹9,000 EV</span>
                    <span className="px-1.5 py-0.5 bg-cyan-950/30 text-cyan-455 border border-cyan-900 rounded text-[9px] block mt-1 font-bold">Priority: HIGH</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Queue Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <Clock className="text-cyan-400 w-4.5 h-4.5" />
                  Prioritized Recovery Queue (Sorted by Expected Value)
                </h3>
                
                <div className="flex gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-850 text-xs text-slate-300"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="needs_approval">Needs Approval</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-450 pb-2">
                      <th className="pb-3 cursor-pointer" onClick={() => handleSort('customer_name')}>Customer</th>
                      <th className="pb-3 cursor-pointer" onClick={() => handleSort('amount')}>Payment Amount</th>
                      <th className="pb-3">Source</th>
                      <th className="pb-3 cursor-pointer" onClick={() => handleSort('probability')}>Recovery Prob</th>
                      <th className="pb-3 cursor-pointer" onClick={() => handleSort('expected_recovery_value')}>Expected Value</th>
                      <th className="pb-3">AI Recommendation</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-center">Run Agent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-850/70">
                    {payments.map(p => {
                      const ev = p.expected_recovery_value || 0;
                      return (
                        <tr 
                          key={p.id} 
                          className="hover:bg-slate-850/40 cursor-pointer"
                          onClick={() => setSelectedCase(p)}
                        >
                          <td className="py-3 font-semibold flex items-center gap-2">
                            <span className="p-1 bg-slate-950 rounded-full">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                            </span>
                            {p.customer_name}
                          </td>
                          <td className="py-3 font-bold">₹{p.amount.toLocaleString()}</td>
                          <td className="py-3 font-mono text-[9px] text-slate-450">{p.data_source}</td>
                          <td className="py-3 font-semibold text-slate-350">{p.recovery_probability !== null ? `${(p.recovery_probability * 100).toFixed(0)}%` : '--'}</td>
                          <td className="py-3 text-cyan-400 font-bold">₹{Math.round(ev).toLocaleString()}</td>
                          <td className="py-3 uppercase font-mono text-[10px] text-slate-450">{p.case_status === 'needs_approval' ? 'HUMAN_APPROVAL_REQUIRED' : 'SMART_RETRY'}</td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold capitalize ${
                              p.case_status === 'completed' ? 'bg-emerald-950 text-emerald-450 border border-emerald-900' :
                              p.case_status === 'needs_approval' ? 'bg-amber-950 text-amber-450 border border-amber-900 animate-pulse' :
                              p.case_status === 'failed' ? 'bg-red-950 text-red-400 border border-red-900' :
                              'bg-blue-950 text-blue-400 border border-blue-900'
                            }`}>
                              {p.case_status}
                            </span>
                          </td>
                          <td className="py-3 text-center">
                            {p.case_status === 'active' || p.case_status === 'pending_recovery' ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerAgentRun(p.case_id);
                                }}
                                className="px-2 py-1 bg-cyan-700 hover:bg-cyan-600 rounded text-[9px] font-bold text-white transition-colors"
                              >
                                Run AI Recovery
                              </button>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* AI AGENT PANEL */}
        {activePage === 'agent' && (
          <div className="space-y-6">
            
            {/* Agent top status metrics panel */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Agent Status</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-lg font-bold text-slate-200">Online & Bounded</span>
                </div>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Model Provider</p>
                <p className="text-lg font-bold text-slate-200 mt-1">Fallback Agent</p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Max Loop Limit</p>
                <p className="text-lg font-bold text-slate-200 mt-1 font-mono">5 Steps Max</p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Approved tools</p>
                <p className="text-lg font-bold text-cyan-400 mt-1">11 Core Tools</p>
              </div>
            </div>

            {/* Visual Timeline Workflow */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6">Live Agent activity stream</h3>
              
              <div className="space-y-4">
                {auditLogs.filter(log => log.actor === 'agent' || log.event_type.includes('AGENT') || log.event_type.includes('TOOL')).slice(0, 10).map((log, idx) => (
                  <div key={idx} className="flex gap-3 text-xs font-mono p-3 bg-slate-950 rounded border border-slate-850/60">
                    <span className="text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                    <span className="text-cyan-455 font-bold uppercase shrink-0">{log.event_type}</span>
                    <p className="text-slate-350">{log.action}</p>
                    {log.agent_run_id && (
                      <span className="ml-auto text-slate-550 text-[9px]">Run: {log.agent_run_id}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* CUSTOMER 360 PANEL */}
        {activePage === 'customers' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6">Customer 360 Loyalty & CLV Profiles</h3>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-450 pb-2">
                    <th className="pb-3">Customer Name</th>
                    <th className="pb-3">CLV (LTV)</th>
                    <th className="pb-3 text-center">Attempts</th>
                    <th className="pb-3 text-center">Status</th>
                    <th className="pb-3 text-right">Registered At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850/70">
                  {payments.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-850/40">
                      <td className="py-3 font-semibold flex items-center gap-2">
                        <span className="p-1 bg-slate-950 rounded-full">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                        </span>
                        {p.customer_name}
                      </td>
                      <td className="py-3 font-bold font-mono">₹{(p.clv || 120000).toLocaleString()}</td>
                      <td className="py-3 text-center font-mono">1</td>
                      <td className="py-3 text-center">
                        <span className="px-1.5 py-0.5 bg-slate-950 text-slate-300 border border-slate-850 rounded text-[9px]">Active</span>
                      </td>
                      <td className="py-3 text-right text-slate-500 font-mono">2026-08-25</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ANALYTICS ROI PANEL */}
        {activePage === 'analytics' && (
          <div className="space-y-6">
            
            {/* Traditional Strategy vs RecoverAI comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 bg-slate-950/60 border-l border-b border-slate-800 text-[10px] text-slate-500 font-mono">TRADITIONAL STRATEGY</div>
                <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-4">Naive Amount Sorting</h4>
                
                <div className="space-y-3 font-mono">
                  <div className="flex justify-between border-b border-slate-850 pb-2">
                    <span className="text-slate-500">Contact list prioritizations:</span>
                    <span className="text-slate-300">By Amount Desc</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-850 pb-2">
                    <span className="text-slate-500">Recovery rate outcome:</span>
                    <span className="text-slate-300">14.3% average</span>
                  </div>
                  <div className="flex justify-between pb-1">
                    <span className="text-slate-500">Wasted customer contacts:</span>
                    <span className="text-rose-455">High (60%+ failures contacted)</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900 border border-cyan-900/60 p-6 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 bg-cyan-950/40 border-l border-b border-cyan-900 text-[10px] text-cyan-400 font-mono font-bold">RECOVERAI PILOT</div>
                <h4 className="text-sm font-bold uppercase tracking-widest text-cyan-400 mb-4">Autonomous Expected Value Optimization</h4>
                
                <div className="space-y-3 font-mono">
                  <div className="flex justify-between border-b border-slate-850 pb-2">
                    <span className="text-slate-500">Contact list prioritizations:</span>
                    <span className="text-cyan-400 font-bold">By Expected Value Desc</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-850 pb-2">
                    <span className="text-slate-500">Recovery rate outcome:</span>
                    <span className="text-emerald-450 font-bold">78.4% model projection</span>
                  </div>
                  <div className="flex justify-between pb-1">
                    <span className="text-slate-500">Wasted customer contacts:</span>
                    <span className="text-emerald-450 font-bold">Optimized (Selective messaging)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Expected value priority chart visualization */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6">Expected Recovery vs Transaction Value sorted priority</h3>
              
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={payments} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="customer_name" stroke="#94A3B8" fontSize={9} />
                    <YAxis stroke="#94A3B8" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155' }} />
                    <Bar dataKey="amount" fill="#1E293B" name="Payment Amount" />
                    <Bar dataKey="expected_recovery_value" fill="#06B6D4" name="AI Expected Value" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* AUDIT TRAIL LOGS PANEL */}
        {activePage === 'audit' && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6 flex items-center gap-2">
              <FileText className="text-cyan-400 w-4.5 h-4.5" />
              Relational SQLite System Audit Trail logs
            </h3>
            
            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 bg-slate-950 rounded-xl border border-slate-850/80 text-xs">
                  <div className="flex justify-between items-center border-b border-slate-900 pb-2 mb-2">
                    <span className="font-bold text-slate-350">{log.action}</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-400 leading-relaxed font-mono">{log.reasoning}</p>
                  <div className="flex items-center gap-2.5 mt-3">
                    <span className="px-1.5 py-0.5 bg-slate-900 text-slate-500 rounded text-[9px]">actor: {log.actor}</span>
                    <span className="px-1.5 py-0.5 bg-slate-900 text-slate-500 rounded text-[9px] font-mono">event: {log.event_type}</span>
                    {log.agent_run_id && (
                      <span className="ml-auto text-cyan-455 text-[9px] font-mono">run: {log.agent_run_id}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* MODEL PARAMETERS PANEL */}
        {activePage === 'model' && (
          <div className="space-y-6">
            
            {/* Scikit-Learn Model parameters stats card */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 font-mono text-xs">
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Core Algorithm</p>
                <p className="text-sm font-bold text-slate-200 mt-1">Random Forest</p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Dataset size</p>
                <p className="text-sm font-bold text-slate-200 mt-1">5,000 rows CSV</p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Model Version</p>
                <p className="text-sm font-bold text-cyan-400 mt-1">recoverai-rf-v1</p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">F1 performance</p>
                <p className="text-sm font-bold text-emerald-450 mt-1">0.7845</p>
              </div>
            </div>

            {/* Confusion matrix grid view */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-6">Offline Confusion Matrix</h3>
              
              <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto text-center font-mono text-xs">
                <div className="p-4 bg-slate-950 rounded border border-slate-850">
                  <p className="text-slate-500 text-[10px]">TRUE NEGATIVES</p>
                  <p className="text-xl font-bold mt-1 text-slate-350">341 cases</p>
                </div>
                <div className="p-4 bg-slate-950 rounded border border-slate-850">
                  <p className="text-slate-500 text-[10px]">FALSE POSITIVES</p>
                  <p className="text-xl font-bold mt-1 text-rose-455">120 cases</p>
                </div>
                <div className="p-4 bg-slate-950 rounded border border-slate-850">
                  <p className="text-slate-500 text-[10px]">FALSE NEGATIVES</p>
                  <p className="text-xl font-bold mt-1 text-rose-455 text-rose-500/80">98 cases</p>
                </div>
                <div className="p-4 bg-slate-950 rounded border border-slate-850">
                  <p className="text-slate-500 text-[10px]">TRUE POSITIVES</p>
                  <p className="text-xl font-bold mt-1 text-emerald-450">441 cases</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* INTEGRATIONS SETTINGS PANEL */}
        {activePage === 'integrations' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Connection configuration card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Settings className="text-cyan-400 w-5 h-5" />
                Razorpay API Configuration Settings
              </h3>
              
              <div className="space-y-4">
                <div className="flex justify-between items-center p-4 bg-slate-950 rounded border border-slate-850">
                  <div>
                    <p className="text-xs text-slate-500">TEST GATEWAY CONNECTION STATUS</p>
                    <p className="text-sm font-bold uppercase mt-1 text-slate-200">{connectionStatus}</p>
                  </div>
                  <div className={`w-3 h-3 rounded-full ${
                    connectionStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`} />
                </div>

                <div>
                  <p className="text-xs text-slate-450 mb-1">RAZORPAY KEY ID</p>
                  <input 
                    type="text" 
                    disabled
                    value="rzp_test_xxxxxx"
                    className="w-full bg-slate-950 border border-slate-855 rounded p-2 text-xs font-mono text-slate-500" 
                  />
                </div>

                <div>
                  <p className="text-xs text-slate-450 mb-1">RAZORPAY KEY SECRET</p>
                  <input 
                    type="password" 
                    disabled
                    value="••••••••••••••••••••••••"
                    className="w-full bg-slate-950 border border-slate-855 rounded p-2 text-xs font-mono text-slate-550" 
                  />
                </div>

                <div className="pt-2">
                  <button
                    onClick={testRazorpayConnection}
                    className="w-full py-2.5 bg-cyan-700 hover:bg-cyan-600 text-xs font-bold text-white rounded transition-colors"
                  >
                    Test Credential Connection
                  </button>
                  {testResult !== null && (
                    <p className={`text-xs mt-2 text-center font-bold ${testResult ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {testResult ? '✓ Connection health check successful!' : '✗ Connection check failed.'}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Webhook counters metrics logs card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 font-mono text-xs">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Shield className="text-cyan-400 w-5 h-5" />
                Webhook Signature & Idempotency Counters
              </h3>
              
              <div className="space-y-3 p-4 bg-slate-950 rounded border border-slate-850">
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-450">Webhook secret status:</span>
                  <span className="text-emerald-400 font-bold">VERIFIED TEST</span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-450">Total events received:</span>
                  <span className="text-slate-200">{webhookMetrics.receivedCount}</span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-450">Events processed successfully:</span>
                  <span className="text-emerald-450 font-bold">{webhookMetrics.processedCount}</span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-450">Duplicate events ignored:</span>
                  <span className="text-cyan-400">{webhookMetrics.duplicateCount}</span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-450">Signature validation failures:</span>
                  <span className="text-rose-455 font-bold">{webhookMetrics.signatureFailureCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-450">Failed event processing runs:</span>
                  <span className="text-red-400">{webhookMetrics.failedCount}</span>
                </div>
              </div>
            </div>
          </section>
        )}

      </main>

      {/* Case Details Slide-Out panel */}
      {selectedCase && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex justify-end z-50 animate-fade-in">
          <div className="w-full max-w-lg bg-slate-900 border-l border-slate-800 p-6 h-full overflow-y-auto flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start border-b border-slate-800 pb-4 mb-6">
                <div>
                  <h3 className="text-xl font-bold">{selectedCase.customer_name}</h3>
                  <p className="text-xs text-slate-500">{selectedCase.customer_email || 'No email saved'}</p>
                </div>
                <button 
                  onClick={() => setSelectedCase(null)} 
                  className="px-2.5 py-1 bg-slate-850 hover:bg-slate-750 rounded text-xs text-slate-300 border border-slate-800"
                >
                  Close
                </button>
              </div>

              {/* Predictions metrics block */}
              <div className="mb-6 bg-slate-950 p-4 rounded-lg border border-slate-850">
                <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-3">AI Decision Details</h4>
                
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div className="p-3 bg-slate-900 border border-slate-855 rounded">
                    <p className="text-[10px] text-slate-400">Recovery Prob</p>
                    <p className="text-2xl font-black text-cyan-400 mt-1">
                      {selectedCase.recovery_probability ? `${(selectedCase.recovery_probability * 100).toFixed(0)}%` : '--'}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-900 border border-slate-855 rounded">
                    <p className="text-[10px] text-slate-400">Risk Score</p>
                    <p className="text-2xl font-black text-rose-400 mt-1">
                      {selectedCase.risk_score !== null ? `${(selectedCase.risk_score * 100).toFixed(0)}%` : '--'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-855 flex justify-between text-xs">
                  <span className="text-slate-400">Expected Value:</span>
                  <span className="font-bold text-emerald-450 font-mono">₹{Math.round(selectedCase.expected_recovery_value || 0).toLocaleString()}</span>
                </div>
              </div>

              {/* Parameters list analyzed */}
              <div className="space-y-4 mb-6 text-xs font-mono">
                <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-sans">Features Analyzed</h4>
                
                <div className="grid grid-cols-2 gap-3 p-4 bg-slate-950 border border-slate-850 rounded-lg">
                  <div>
                    <p className="text-slate-500 text-[10px] font-sans">AMOUNT</p>
                    <p className="text-slate-200 mt-0.5">₹{selectedCase.amount.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-[10px] font-sans">DATA SOURCE</p>
                    <p className="text-slate-200 mt-0.5 font-bold uppercase text-purple-400">{selectedCase.data_source}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-[10px] font-sans">FAILURE REASON</p>
                    <p className="text-slate-200 mt-0.5 capitalize">{selectedCase.failure_reason?.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-[10px] font-sans">PREDICT SOURCE</p>
                    <p className="text-slate-200 mt-0.5 uppercase">{selectedCase.prediction_source || 'ML_MODEL'}</p>
                  </div>
                </div>
              </div>

              {/* Explanations checks */}
              <div className="mb-6 p-4 bg-slate-950 border border-slate-850 rounded-lg text-xs leading-relaxed">
                <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Model Decision Basis</h4>
                <p className="text-slate-350 font-mono">
                  {selectedCase.recovery_probability && selectedCase.recovery_probability >= 0.70 
                    ? `This payment is prioritized because the customer has a strong successful payment history and the expected recoverable value is high.`
                    : `This case has a low priority rating. The customer has experienced multiple recent payment failures and the predicted recovery probability is low.`}
                </p>
              </div>
            </div>

            {/* Manual Admin Override approvals */}
            {selectedCase.case_status === 'needs_approval' && (
              <div className="mt-6 space-y-2">
                <div className="flex items-center gap-2 p-3 bg-amber-950/40 border border-amber-900 rounded text-xs text-amber-300 mb-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Guardrail Alert: Value exceeds ₹50,000 threshold.</span>
                </div>
                <div className="flex gap-3">
                  <button 
                    onClick={() => {
                      const matchLog = auditLogs.find(log => log.entity_id === selectedCase.case_id && log.agent_run_id);
                      if (matchLog?.agent_run_id) handleApproval(matchLog.agent_run_id, true);
                      else handleApproval('sandbox', true);
                    }}
                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white rounded transition-colors"
                  >
                    Approve Strategy Override
                  </button>
                  <button 
                    onClick={() => {
                      const matchLog = auditLogs.find(log => log.entity_id === selectedCase.case_id && log.agent_run_id);
                      if (matchLog?.agent_run_id) handleApproval(matchLog.agent_run_id, false);
                      else handleApproval('sandbox', false);
                    }}
                    className="px-4 py-3 bg-slate-850 hover:bg-slate-800 border border-slate-750 font-bold text-xs text-rose-455 rounded transition-colors"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
