import React, { useEffect, useMemo, useState } from 'react';
import { LandingPage } from './LandingPage';

type NavTab = 'overview' | 'alerts' | 'memory' | 'analytics' | 'integrations';

interface MemoryTraceEntry {
  id: string;
  verb: 'retain' | 'recall' | 'reflect';
  endpoint: string;
  durationMs: number;
  status: number;
  mode: string;
  summary: string;
  timestamp: string;
}

interface IncidentRecord {
  id: string;
  service: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  symptom: string;
  rootCause: string;
  fix: string;
  resolvedBy: string;
  createdAt: string;
}

interface TriageResult {
  useMemory: boolean;
  recalledMemories: Array<{ type?: string; text: string; score?: number }>;
  reflection: string;
  diagnosis: {
    rootCause: string;
    recommendedFix: string;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    warning: string;
  };
}

interface LiveAlert {
  id: string;
  service: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  errorLog: string;
  receivedAt: string;
  recalledCount: number;
  reflection: string;
  diagnosis: TriageResult['diagnosis'];
}

interface LogWatcher {
  id: string;
  service: string;
  filePath: string;
  lastSize: number;
  eventsCaught: number;
}

type StepState = 'idle' | 'active' | 'done' | 'skipped' | 'error';

interface WorkflowStep {
  key: 'ingest' | 'recall' | 'reflect' | 'diagnose' | 'verify';
  num: string;
  title: string;
  sub: string;
  status: StepState;
  meta: string;
}

const buildInitialWorkflow = (withMemory: boolean): WorkflowStep[] => [
  { key: 'ingest', num: '01', title: 'Alert Ingest', sub: 'Parse service & error log', status: 'idle', meta: 'Ready' },
  {
    key: 'recall',
    num: '02',
    title: 'Hindsight Recall',
    sub: 'TEMPR memory search',
    status: withMemory ? 'idle' : 'skipped',
    meta: withMemory ? 'Waiting' : 'Bypassed (OFF)',
  },
  {
    key: 'reflect',
    num: '03',
    title: 'Hindsight Reflect',
    sub: 'Synthesize past fixes',
    status: withMemory ? 'idle' : 'skipped',
    meta: withMemory ? 'Waiting' : 'Bypassed (OFF)',
  },
  { key: 'diagnose', num: '04', title: 'Gemini Diagnosis', sub: 'Structured root cause', status: 'idle', meta: 'Waiting' },
  { key: 'verify', num: '05', title: 'Retain / Verify', sub: 'Reinforce team memory', status: 'idle', meta: 'After fix' },
];

const PRESETS = [
  {
    label: 'Stripe 400 InvalidSignature',
    service: 'checkout-api',
    errorLog: 'Webhook handler failing: StripeSignatureVerificationError - No signatures found matching the expected signature for payload',
  },
  {
    label: 'Redis 02:00 UTC OOM',
    service: 'auth-gateway',
    errorLog: 'OOMKilled at 02:04 UTC: Redis memory exhausted, users hitting 401 session expired storms',
  },
  {
    label: 'Postgres Pool Exhausted',
    service: 'media-ingest',
    errorLog: 'FATAL: remaining connection slots are reserved for non-replication superuser connections during traffic spike',
  },
];

export function App() {
  const [page, setPage] = useState<'landing' | 'dashboard'>(() =>
    window.location.hash === '#dashboard' ? 'dashboard' : 'landing'
  );
  const [tab, setTab] = useState<NavTab>('overview');
  const [hindsightMode, setHindsightMode] = useState<string>('...');
  const [bankId, setBankId] = useState<string>('recallops-prod');
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [traces, setTraces] = useState<MemoryTraceEntry[]>([]);
  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const [watchers, setWatchers] = useState<LogWatcher[]>([]);
  const [watchService, setWatchService] = useState('whatsapp-bridge');
  const [watchPath, setWatchPath] = useState('C:\\Users\\AJAY\\Documents\\whatsapp\\waguri-wa.err.log');

  const [useMemory, setUseMemory] = useState(true);
  const [service, setService] = useState(PRESETS[0].service);
  const [errorLog, setErrorLog] = useState(PRESETS[0].errorLog);
  const [triaging, setTriaging] = useState(false);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [compareResult, setCompareResult] = useState<{
    stateless: TriageResult;
    withMemory: TriageResult;
  } | null>(null);

  const [bankSearch, setBankSearch] = useState('');
  const [sevFilter, setSevFilter] = useState<'ALL' | 'SEV-1' | 'SEV-2' | 'SEV-3'>('ALL');
  const [reflectQuery, setReflectQuery] = useState('');
  const [reflectAnswer, setReflectAnswer] = useState('');
  const [reflecting, setReflecting] = useState(false);
  const [sev, setSev] = useState<'SEV-1' | 'SEV-2' | 'SEV-3'>('SEV-2');
  const [symptom, setSymptom] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [fix, setFix] = useState('');
  const [retaining, setRetaining] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [correctionText, setCorrectionText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [workflow, setWorkflow] = useState<WorkflowStep[]>(() => buildInitialWorkflow(true));
  const [workflowSummary, setWorkflowSummary] = useState<string>('');
  const [workflowMode, setWorkflowMode] = useState<'idle' | 'triage' | 'compare'>('idle');
  const [sseEvents, setSseEvents] = useState<Array<{
    id: string;
    step: string;
    status: StepState;
    elapsedMs: number;
    message: string;
    preview?: string | string[];
  }>>([]);
  const [showFeed, setShowFeed] = useState(true);

  const updateWfStep = (key: WorkflowStep['key'], patch: Partial<WorkflowStep>) => {
    setWorkflow((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };

  const loadState = async () => {
    const res = await fetch('/api/incidents');
    const data = await res.json();
    setIncidents(data.incidents ?? []);
    setTraces(data.traces ?? []);
    setAlerts(data.alerts ?? []);
    setWatchers(data.watchers ?? []);
    setHindsightMode(data.hindsightMode ?? 'local-fallback');
    setBankId(data.bankId ?? 'recallops-prod');
  };

  useEffect(() => {
    loadState().catch(() => {});
    const timer = setInterval(() => {
      loadState().catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const avgRecallMs = useMemo(() => {
    const recalls = traces.filter((t) => t.verb === 'recall');
    if (recalls.length === 0) return '—';
    return `${Math.round(recalls.reduce((s, r) => s + r.durationMs, 0) / recalls.length)}ms`;
  }, [traces]);

  const servicesSummary = useMemo(() => {
    const map = new Map<string, { count: number; lastSev: string }>();
    for (const inc of incidents) {
      const prev = map.get(inc.service) ?? { count: 0, lastSev: inc.severity };
      map.set(inc.service, { count: prev.count + 1, lastSev: prev.lastSev });
    }
    return Array.from(map.entries());
  }, [incidents]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((i) => {
      if (sevFilter !== 'ALL' && i.severity !== sevFilter) return false;
      if (!bankSearch.trim()) return true;
      const q = bankSearch.toLowerCase();
      return (
        i.service.toLowerCase().includes(q) ||
        i.symptom.toLowerCase().includes(q) ||
        i.rootCause.toLowerCase().includes(q) ||
        i.fix.toLowerCase().includes(q)
      );
    });
  }, [incidents, bankSearch, sevFilter]);

  useEffect(() => {
    if (!statusMsg) return;
    const t = setTimeout(() => setStatusMsg(''), 3500);
    return () => clearTimeout(t);
  }, [statusMsg]);

  const handleAskMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflectQuery.trim()) return;
    setReflecting(true);
    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: 'all-services', errorLog: reflectQuery.trim(), useMemory: true }),
      });
      const data = await res.json();
      setReflectAnswer(data.reflection || data.diagnosis?.rootCause || 'No matching memories.');
      setTraces(data.traces ?? []);
    } finally {
      setReflecting(false);
    }
  };

  const handleSeed = async () => {
    setStatusMsg('Syncing post-mortems into Hindsight...');
    const res = await fetch('/api/seed', { method: 'POST' });
    const data = await res.json();
    setTraces(data.traces ?? []);
    await loadState();
    setStatusMsg(`Retained ${data.seeded} post-mortem(s) into Hindsight memory!`);
  };

  const handleSimulateWebhook = async () => {
    setStatusMsg('Dispatching live crash webhook to /api/webhook/auth-gateway...');
    const res = await fetch('/api/webhook/auth-gateway', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        severity: 'SEV-1',
        error: 'OOMKilled at 02:04 UTC: Redis memory exhausted, users hitting 401 session expired storms',
        stack: 'at SessionStore.refresh (auth-gateway/src/redis.ts:48)',
      }),
    });
    const data = await res.json();
    if (data.alert) {
      setAlerts((prev) => [data.alert, ...prev]);
      setTraces(data.traces ?? []);
      setStatusMsg(`Webhook captured & auto-triaged (${data.alert.diagnosis.confidence} confidence)!`);
    }
  };

  const handleTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriaging(true);
    setCompareResult(null);
    setTriageResult(null);
    setStatusMsg('');
    setWorkflowMode('triage');
    setSseEvents([]);
    setShowFeed(true);
    setWorkflow(buildInitialWorkflow(useMemory));
    setWorkflowSummary(`Streaming live ${useMemory ? 'Hindsight-backed' : 'Stateless'} pipeline for ${service}...`);

    try {
      const res = await fetch('/api/triage/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service, errorLog, useMemory }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Stream failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError = '';

      const processBlock = (block: string) => {
        const lines = block.split(/\r?\n/);
        let eventName = 'message';
        let dataLine = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) return;
        const payload = JSON.parse(dataLine);

        if (eventName === 'stage') {
          const stepKey = payload.step as WorkflowStep['key'];
          const status = payload.status as StepState;
          updateWfStep(stepKey, { status, meta: payload.meta ?? status });
          if (status === 'done' || status === 'skipped' || (status === 'active' && stepKey === 'verify')) {
            setSseEvents((prev) => [
              ...prev,
              {
                id: `${stepKey}_${Date.now()}_${prev.length}`,
                step: stepKey,
                status,
                elapsedMs: payload.elapsedMs ?? 0,
                message: payload.message ?? '',
                preview: payload.preview,
              },
            ]);
          }
        } else if (eventName === 'complete') {
          const newTraces: MemoryTraceEntry[] = payload.traces ?? [];
          const timings = (payload.stepTimings ?? {}) as Record<string, number>;
          const recalledCount = (payload.recalledMemories ?? []).length;
          setTriageResult({
            useMemory: payload.useMemory,
            recalledMemories: payload.recalledMemories ?? [],
            reflection: payload.reflection ?? '',
            diagnosis: payload.diagnosis,
          });
          setTraces(newTraces);
          setWorkflowSummary(
            useMemory
              ? `Live SSE complete in ${payload.totalDurationMs ?? 0}ms: Recall (${recalledCount} matched · ${timings.recall ?? 0}ms) → Reflect (${timings.reflect ?? 0}ms) → Diagnose (${timings.diagnose ?? 0}ms).`
              : `Stateless SSE complete in ${payload.totalDurationMs ?? 0}ms: Recall & Reflect bypassed → ${payload.diagnosis?.confidence ?? 'LOW'} confidence.`
          );
        } else if (eventName === 'error') {
          streamError = payload.message || 'Streaming triage failed';
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? '';
        for (const block of parts) {
          if (block.trim()) processBlock(block);
        }
      }
      if (buffer.trim()) processBlock(buffer);
      if (streamError) throw new Error(streamError);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Triage failed';
      updateWfStep('diagnose', { status: 'error', meta: 'Error' });
      setSseEvents((prev) => [
        ...prev,
        { id: `err_${Date.now()}`, step: 'error', status: 'error', elapsedMs: 0, message: msg },
      ]);
      setWorkflowSummary(`Pipeline failed: ${msg}`);
      setStatusMsg(msg);
    } finally {
      setTriaging(false);
    }
  };

  const handleCompare = async (overrideService?: string, overrideError?: string) => {
    const targetSvc = overrideService ?? service;
    const targetErr = overrideError ?? errorLog;
    setTriaging(true);
    setTriageResult(null);
    setCompareResult(null);
    setCorrecting(false);
    setStatusMsg('');
    setWorkflowMode('compare');
    setWorkflowSummary(`Running parallel Stateless vs. Hindsight comparison for ${targetSvc}...`);

    setWorkflow(buildInitialWorkflow(true));
    updateWfStep('ingest', { status: 'done', meta: targetSvc });
    updateWfStep('recall', { status: 'active', meta: 'Searching bank...' });

    const stepTimers: number[] = [
      window.setTimeout(() => {
        updateWfStep('recall', { status: 'done', meta: 'Matches ready' });
        updateWfStep('reflect', { status: 'active', meta: 'Reflecting...' });
      }, 420),
      window.setTimeout(() => {
        updateWfStep('reflect', { status: 'done', meta: 'Synthesized' });
        updateWfStep('diagnose', { status: 'active', meta: 'Comparing both...' });
      }, 900),
    ];

    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: targetSvc, errorLog: targetErr }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Compare failed');
      stepTimers.forEach((id) => clearTimeout(id));

      const newTraces: MemoryTraceEntry[] = data.traces ?? [];
      const lastRecall = newTraces.find((t) => t.verb === 'recall');
      const lastReflect = newTraces.find((t) => t.verb === 'reflect');
      const recalledCount = (data.withMemory?.recalledMemories ?? []).length;

      setWorkflow([
        { key: 'ingest', num: '01', title: 'Alert Ingest', sub: 'Parse service & error log', status: 'done', meta: targetSvc },
        { key: 'recall', num: '02', title: 'Hindsight Recall', sub: 'TEMPR memory search', status: 'done', meta: `${recalledCount} matched · ${lastRecall?.durationMs ?? 0}ms` },
        { key: 'reflect', num: '03', title: 'Hindsight Reflect', sub: 'Synthesize past fixes', status: 'done', meta: `Done · ${lastReflect?.durationMs ?? 0}ms` },
        {
          key: 'diagnose',
          num: '04',
          title: 'Gemini Diagnosis',
          sub: 'Side-by-side compare',
          status: 'done',
          meta: `${data.stateless?.diagnosis?.confidence} vs ${data.withMemory?.diagnosis?.confidence}`,
        },
        { key: 'verify', num: '05', title: 'Retain / Verify', sub: 'Reinforce team memory', status: 'active', meta: 'Ready to verify' },
      ]);
      setWorkflowSummary(
        `Compare complete: Stateless (${data.stateless?.diagnosis?.confidence}) vs. Hindsight (${data.withMemory?.diagnosis?.confidence}, ${recalledCount} memories recalled in ${lastRecall?.durationMs ?? 0}ms).`
      );
      setCompareResult({ stateless: data.stateless, withMemory: data.withMemory });
      setTraces(newTraces);
    } catch (err) {
      stepTimers.forEach((id) => clearTimeout(id));
      const msg = err instanceof Error ? err.message : 'Compare failed';
      updateWfStep('diagnose', { status: 'error', meta: 'Error' });
      setWorkflowSummary(`Compare failed: ${msg}`);
      setStatusMsg(msg);
    } finally {
      setTriaging(false);
    }
  };

  const handleVerifyFix = async (diag: TriageResult['diagnosis']) => {
    setStatusMsg('Reinforcing verified fix in Hindsight memory...');
    updateWfStep('verify', { status: 'active', meta: 'Retaining...' });
    await fetch('/api/retain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service,
        severity: 'SEV-2',
        symptom: errorLog,
        rootCause: diag.rootCause,
        fix: diag.recommendedFix,
        resolvedBy: 'ajay (verified)',
      }),
    });
    await loadState();
    updateWfStep('verify', { status: 'done', meta: 'Retained in bank' });
    setWorkflowSummary(`Verified fix retained in Hindsight bank (${bankId}) — ready for future outages.`);
    setStatusMsg('Fix verified & reinforced in Hindsight memory!');
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setStatusMsg(`Copied ${label} to clipboard!`);
  };

  const handleDeleteIncident = async (id: string) => {
    await fetch(`/api/incidents/${id}`, { method: 'DELETE' });
    await loadState();
    setStatusMsg('Removed incident from local index.');
  };

  const handleCopySlack = (diag: TriageResult['diagnosis']) => {
    const text = [
      `*[RecallOps Incident Summary — ${service}]*`,
      `*Confidence:* ${diag.confidence}`,
      `*Root Cause:* ${diag.rootCause}`,
      `*Verified Fix:* \`${diag.recommendedFix}\``,
    ].join('\n');
    copyText(text, 'Slack post-mortem');
  };

  const submitCorrection = async (wrongFix: string) => {
    if (!correctionText.trim()) return;
    setStatusMsg('Teaching Hindsight the corrected fix...');
    await fetch('/api/correct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service,
        symptom: errorLog,
        wrongFix,
        correctedFix: correctionText.trim(),
      }),
    });
    setCorrectionText('');
    setCorrecting(false);
    await loadState();
    setStatusMsg('Correction retained in Hindsight memory!');
  };

  const handleExportMarkdown = (diag: TriageResult['diagnosis']) => {
    const md = [
      `# Incident Post-Mortem: ${service}`,
      `- **Date:** ${new Date().toISOString()}`,
      `- **Confidence:** ${diag.confidence}`,
      '',
      `## Symptom`,
      '```',
      errorLog,
      '```',
      '',
      `## Root Cause`,
      diag.rootCause,
      '',
      `## Verified Fix`,
      '```',
      diag.recommendedFix,
      '```',
    ].join('\n');
    copyText(md, 'Markdown post-mortem');
  };

  const handleAddWatcher = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    const res = await fetch('/api/watchers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service: watchService, filePath: watchPath }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || 'Failed to add log watcher');
      return;
    }
    await loadState();
    setStatusMsg(`Watching ${data.watcher.filePath} for live errors!`);
  };

  const handleRemoveWatcher = async (id: string) => {
    await fetch(`/api/watchers/${id}`, { method: 'DELETE' });
    await loadState();
  };

  const handleRetain = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetaining(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/retain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service,
          severity: sev,
          symptom: symptom || errorLog,
          rootCause,
          fix,
          resolvedBy: 'ajay',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retain failed');
      setSymptom('');
      setRootCause('');
      setFix('');
      setTraces(data.traces ?? []);
      await loadState();
      setStatusMsg('Retained new incident & verified fix into Hindsight memory!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Retain failed');
    } finally {
      setRetaining(false);
    }
  };

  const openDashboard = () => {
    window.location.hash = 'dashboard';
    setPage('dashboard');
  };

  const openLanding = () => {
    window.location.hash = '';
    setPage('landing');
  };

  if (page === 'landing') {
    return <LandingPage onLaunch={openDashboard} />;
  }

  return (
    <div className="app-shell">
      {/* Left Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <span className="brand-dot" />
            <span>RecallOps</span>
          </div>
          <button className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={openLanding}>
            Home
          </button>
        </div>

        <button className={`nav-item ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          <span>Incident Triage</span>
          <span className="pill cyan">Live</span>
        </button>
        <button className={`nav-item ${tab === 'alerts' ? 'active' : ''}`} onClick={() => setTab('alerts')}>
          <span>Webhook Alerts</span>
          <span className="pill">{alerts.length}</span>
        </button>
        <button className={`nav-item ${tab === 'memory' ? 'active' : ''}`} onClick={() => setTab('memory')}>
          <span>Memory Bank</span>
          <span className="pill green">{incidents.length}</span>
        </button>
        <button className={`nav-item ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
          <span>Analytics & Trace</span>
          <span className="pill">{traces.length}</span>
        </button>
        <button className={`nav-item ${tab === 'integrations' ? 'active' : ''}`} onClick={() => setTab('integrations')}>
          <span>Integrations</span>
          <span className="pill">SDK</span>
        </button>

        <div className="sidebar-footer">
          <div>Hindsight Bank</div>
          <div className="mono" style={{ color: 'var(--accent)', marginTop: 2 }}>{bankId}</div>
          <div style={{ marginTop: 6 }}>
            <span className={`pill ${hindsightMode === 'hindsight-cloud' ? 'cyan' : 'amber'}`}>
              {hindsightMode === 'hindsight-cloud' ? 'Hindsight Cloud' : 'Local Fallback'}
            </span>
          </div>
          <a
            href="https://github.com/oggy-and-the-cockroaches/RecallAI"
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              width: '100%',
              marginTop: 12,
              fontSize: 12,
              textDecoration: 'none',
            }}
          >
            <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
            <span>GitHub Repo ↗</span>
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="row">
            <strong style={{ fontSize: 15 }}>
              {tab === 'overview' && 'Incident Triage Copilot'}
              {tab === 'alerts' && 'Live Crash Webhook Stream'}
              {tab === 'memory' && 'Hindsight Incident Memory Bank'}
              {tab === 'analytics' && 'MTTR & Hindsight API Telemetry'}
              {tab === 'integrations' && 'Webhook & SDK Integrations'}
            </strong>
          </div>
          <div className="row">
            <a
              href="https://github.com/oggy-and-the-cockroaches/RecallAI"
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
            >
              <svg width={15} height={15} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
              <span>GitHub</span>
            </a>
            <button className="btn" onClick={handleSimulateWebhook}>
              Simulate Live Crash Webhook
            </button>
            <button className="btn" onClick={handleSeed}>
              Import Post-Mortems
            </button>
          </div>
        </header>

        <div className="page-content">
          {/* KPI Strip */}
          <section className="kpi-grid">
            <div className="kpi-card">
              <div className="muted">Incidents Retained</div>
              <div className="kpi-val">{incidents.length}</div>
            </div>
            <div className="kpi-card">
              <div className="muted">Live Webhook Alerts</div>
              <div className="kpi-val">{alerts.length}</div>
            </div>
            <div className="kpi-card">
              <div className="muted">Avg Hindsight Recall</div>
              <div className="kpi-val">{avgRecallMs}</div>
            </div>
            <div className="kpi-card">
              <div className="muted">MTTR Reduction</div>
              <div className="kpi-val" style={{ color: '#34d399' }}>42m → 3s</div>
            </div>
          </section>

          {tab === 'overview' && (
            <>
              {/* Live Workflow Pipeline */}
              <section className="workflow-panel">
                <div className="workflow-head">
                  <div className="row" style={{ gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Live Hindsight Workflow Pipeline</strong>
                    <span className={`pill ${triaging ? 'cyan' : workflowMode === 'idle' ? '' : 'green'}`}>
                      {triaging
                        ? 'LIVE SSE · Running'
                        : workflowMode === 'compare'
                        ? 'Compare Complete'
                        : workflowMode === 'triage'
                        ? 'SSE Complete'
                        : 'Live SSE Ready'}
                    </span>
                  </div>
                  <span className="muted" style={{ fontSize: 11.5 }}>
                    {useMemory
                      ? 'Mode: Recall → Reflect → Diagnose → Retain'
                      : 'Mode: Stateless (Recall & Reflect bypassed)'}
                  </span>
                </div>

                <div className="workflow-track">
                  {workflow.map((step, idx) => (
                    <React.Fragment key={step.key}>
                      <div className={`wf-step ${step.status}`}>
                        <div className="wf-top">
                          <span className="wf-num">STEP {step.num}</span>
                          <span className="wf-dot" />
                        </div>
                        <div className="wf-title">{step.title}</div>
                        <div className="wf-sub">{step.sub}</div>
                        <div className="wf-meta">{step.meta}</div>
                      </div>
                      {idx < workflow.length - 1 && (
                        <div
                          className={`wf-arrow ${
                            step.status === 'done'
                              ? 'done'
                              : step.status === 'active'
                              ? 'lit'
                              : ''
                          }`}
                        >
                          →
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {workflowSummary && (
                  <div className="wf-summary">
                    <span>{workflowSummary}</span>
                    <div className="row" style={{ gap: 6 }}>
                      {sseEvents.length > 0 && (
                        <button
                          type="button"
                          className="btn"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => setShowFeed((v) => !v)}
                        >
                          {showFeed ? 'Hide Live Feed' : `Show Live Feed (${sseEvents.length})`}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn"
                        style={{ fontSize: 11, padding: '3px 8px' }}
                        onClick={() => setTab('analytics')}
                      >
                        Inspect Full Trace →
                      </button>
                    </div>
                  </div>
                )}

                {showFeed && sseEvents.length > 0 && (
                  <div className="sse-feed">
                    <div className="sse-feed-list">
                      {sseEvents.map((ev) => (
                        <div key={ev.id} className={`sse-row ${ev.status}`}>
                          <span className="sse-time">+{ev.elapsedMs}ms</span>
                          <span className="sse-badge">{ev.step}</span>
                          <span className="sse-msg">{ev.message}</span>
                          {ev.preview && (Array.isArray(ev.preview) ? ev.preview.length > 0 : Boolean(ev.preview)) && (
                            <div className="sse-preview">
                              {Array.isArray(ev.preview) ? ev.preview.join('  ·  ') : ev.preview}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Service Coverage Strip */}
              {servicesSummary.length > 0 && (
                <section className="service-grid">
                  {servicesSummary.slice(0, 4).map(([svc, info]) => (
                    <div key={svc} className="kpi-card" style={{ padding: '11px 14px' }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>{svc}</span>
                        <span className="pill green">Protected</span>
                      </div>
                      <div className="muted" style={{ marginTop: 4 }}>
                        {info.count} post-mortem(s) · {info.lastSev}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              <div className="layout">
                <div>
                  <div className="card">
                    <div className="card-header">
                      <span>Triage Console</span>
                      <button
                        type="button"
                        className={`btn ${useMemory ? 'btn-green' : ''}`}
                        onClick={() => {
                          setUseMemory((v) => {
                            const next = !v;
                            setWorkflow(buildInitialWorkflow(next));
                            setWorkflowMode('idle');
                            setWorkflowSummary('');
                            setSseEvents([]);
                            return next;
                          });
                        }}
                      >
                        {useMemory ? 'Hindsight Memory: ON' : 'Stateless Mode: OFF'}
                      </button>
                    </div>
                    <form className="card-body" onSubmit={handleTriage}>
                      <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>
                        Paste any production error or pick an example below, then choose <strong>Triage</strong> or <strong>Compare</strong> to see how Hindsight memory changes the diagnosis.
                      </p>
                      <div className="row" style={{ marginBottom: 12 }}>
                        <span className="muted">Load example:</span>
                        {PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            className="btn"
                            style={{ fontSize: 11.5, padding: '4px 9px' }}
                            onClick={() => {
                              setService(p.service);
                              setErrorLog(p.errorLog);
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ marginBottom: 10 }}>
                        <label className="label">Service Name</label>
                        <input className="input mono" value={service} onChange={(e) => setService(e.target.value)} />
                      </div>

                      <div style={{ marginBottom: 12 }}>
                        <label className="label">Error / Stack Trace / Alert</label>
                        <textarea className="textarea" rows={3} value={errorLog} onChange={(e) => setErrorLog(e.target.value)} />
                      </div>

                      <div className="row">
                        <button className="btn btn-primary" type="submit" disabled={triaging}>
                          {triaging ? 'Analyzing...' : useMemory ? 'Triage with Hindsight' : 'Triage Stateless'}
                        </button>
                        <button className="btn" type="button" disabled={triaging} onClick={() => handleCompare()}>
                          Compare Stateless vs. Hindsight
                        </button>
                      </div>

                      {compareResult && (
                        <div className="compare-grid">
                          <div className="compare-col stateless">
                            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                              <strong>Stateless (No Memory)</strong>
                              <span className="pill red">{compareResult.stateless.diagnosis.confidence}</span>
                            </div>
                            <div className="label">Root Cause</div>
                            <div style={{ fontSize: 12.5, marginBottom: 8 }}>{compareResult.stateless.diagnosis.rootCause}</div>
                            <div className="label">Suggestion</div>
                            <div className="muted" style={{ fontSize: 12 }}>{compareResult.stateless.diagnosis.recommendedFix}</div>
                          </div>

                          <div className="compare-col memory">
                            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                              <strong>Hindsight Memory ON</strong>
                              <span className="pill green">{compareResult.withMemory.diagnosis.confidence}</span>
                            </div>
                            <div className="label">Root Cause ({compareResult.withMemory.recalledMemories.length} recalled)</div>
                            <div style={{ fontSize: 12.5, marginBottom: 8 }}>{compareResult.withMemory.diagnosis.rootCause}</div>
                            <div className="label">Verified Fix</div>
                            <div className="mono" style={{ fontSize: 12, color: '#34d399', marginBottom: 10 }}>
                              {compareResult.withMemory.diagnosis.recommendedFix}
                            </div>
                            <div className="row">
                              <button type="button" className="btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => handleVerifyFix(compareResult.withMemory.diagnosis)}>
                                Fix Worked (Reinforce)
                              </button>
                              <button type="button" className="btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => handleCopySlack(compareResult.withMemory.diagnosis)}>
                                Copy Slack Summary
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {triageResult && (
                        <div className="result-box">
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                            <strong>Diagnosis</strong>
                            <span className={`pill ${triageResult.diagnosis.confidence === 'HIGH' ? 'green' : triageResult.diagnosis.confidence === 'MEDIUM' ? 'amber' : 'red'}`}>
                              Confidence: {triageResult.diagnosis.confidence}
                            </span>
                          </div>
                          <div style={{ marginBottom: 8 }}>
                            <div className="label">Root Cause</div>
                            <div style={{ fontSize: 13.5 }}>{triageResult.diagnosis.rootCause}</div>
                          </div>
                          <div style={{ marginBottom: 10 }}>
                            <div className="label">Recommended Fix</div>
                            <div className="mono" style={{ fontSize: 12.5, color: '#34d399' }}>
                              {triageResult.diagnosis.recommendedFix}
                            </div>
                          </div>
                          <div className="row" style={{ marginBottom: 8 }}>
                            <button type="button" className="btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => handleVerifyFix(triageResult.diagnosis)}>
                              Fix Worked (Reinforce)
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ fontSize: 11.5, padding: '4px 9px' }}
                              onClick={() => {
                                setCorrectionText(triageResult.diagnosis.recommendedFix);
                                setCorrecting((v) => !v);
                              }}
                            >
                              Correct Fix
                            </button>
                            <button type="button" className="btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => handleCopySlack(triageResult.diagnosis)}>
                              Copy Slack
                            </button>
                            <button type="button" className="btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => handleExportMarkdown(triageResult.diagnosis)}>
                              Export .md
                            </button>
                          </div>
                          {correcting && (
                            <div className="row" style={{ marginBottom: 8 }}>
                              <input
                                className="input mono"
                                style={{ flex: 1, fontSize: 12 }}
                                placeholder="Enter the fix that actually worked..."
                                value={correctionText}
                                onChange={(e) => setCorrectionText(e.target.value)}
                              />
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ fontSize: 11.5, padding: '6px 10px' }}
                                onClick={() => submitCorrection(triageResult.diagnosis.recommendedFix)}
                              >
                                Save Correction
                              </button>
                            </div>
                          )}
                          {triageResult.useMemory && (
                            <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                              <div className="label">Hindsight Recalled Facts ({triageResult.recalledMemories.length})</div>
                              {triageResult.recalledMemories.slice(0, 4).map((m, i) => (
                                <div key={i} className="muted mono" style={{ marginBottom: 4, fontSize: 11.5 }}>
                                  • {m.text}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </form>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <span>Resolve & Retain Incident to Hindsight</span>
                      <span className="pill green">POST /memories</span>
                    </div>
                    <form className="card-body" onSubmit={handleRetain}>
                      <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>
                        Save a resolved outage and its verified fix into Hindsight (<code>retain</code>) so future alerts match it automatically.
                      </p>
                      <div className="row" style={{ marginBottom: 10 }}>
                        <div style={{ flex: 1 }}>
                          <label className="label">Service</label>
                          <input className="input mono" value={service} onChange={(e) => setService(e.target.value)} />
                        </div>
                        <div style={{ width: 120 }}>
                          <label className="label">Severity</label>
                          <select className="select" value={sev} onChange={(e) => setSev(e.target.value as 'SEV-1' | 'SEV-2' | 'SEV-3')}>
                            <option value="SEV-1">SEV-1</option>
                            <option value="SEV-2">SEV-2</option>
                            <option value="SEV-3">SEV-3</option>
                          </select>
                        </div>
                      </div>
                      <div style={{ marginBottom: 10 }}>
                        <label className="label">Symptom (leave blank to use current alert)</label>
                        <input className="input" placeholder={errorLog} value={symptom} onChange={(e) => setSymptom(e.target.value)} />
                      </div>
                      <div style={{ marginBottom: 10 }}>
                        <label className="label">Actual Root Cause</label>
                        <input className="input" placeholder="e.g. Missing TTL on nightly analytics export keys" value={rootCause} onChange={(e) => setRootCause(e.target.value)} required />
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label className="label">Verified Fix</label>
                        <input className="input mono" placeholder="e.g. Add EX 3600 TTL and isolate to Redis DB 2" value={fix} onChange={(e) => setFix(e.target.value)} required />
                      </div>
                      <button className="btn btn-green" type="submit" disabled={retaining}>
                        {retaining ? 'Retaining...' : 'Resolve & Retain to Hindsight'}
                      </button>
                    </form>
                  </div>
                </div>

                <div>
                  <div className="card">
                    <div className="card-header">
                      <span>Live Crash Webhook Inbox</span>
                      <span className="pill">{alerts.length} alert(s)</span>
                    </div>
                    <div className="card-body" style={{ paddingBottom: 10 }}>
                      <p className="muted" style={{ marginTop: 0, marginBottom: 8 }}>
                        External apps can POST crash JSON here to auto-triage with Hindsight in the background.
                      </p>
                      <div className="row">
                        <div className="code-bar" style={{ flex: 1 }}>POST http://localhost:4100/api/webhook/&lt;service&gt;</div>
                      </div>
                    </div>
                    {alerts.length === 0 ? (
                      <div className="card-body muted" style={{ paddingTop: 0 }}>
                        Send any app crash JSON to the webhook URL above (or click "Simulate Live Crash Webhook").
                      </div>
                    ) : (
                      alerts.slice(0, 4).map((a) => (
                        <div
                          key={a.id}
                          className="trace-item clickable"
                          onClick={() => {
                            setService(a.service);
                            setErrorLog(a.errorLog);
                            setTriageResult({
                              useMemory: true,
                              recalledMemories: [],
                              reflection: a.reflection,
                              diagnosis: a.diagnosis,
                            });
                          }}
                        >
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                            <strong className="mono">{a.service}</strong>
                            <span className="pill green">{a.diagnosis.confidence} · {a.recalledCount} recalled</span>
                          </div>
                          <div className="muted" style={{ marginBottom: 4 }}>{a.errorLog.slice(0, 100)}</div>
                          <div className="mono" style={{ fontSize: 11.5, color: '#34d399' }}>Fix: {a.diagnosis.recommendedFix}</div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <span>Live Hindsight Memory Trace</span>
                      <span className="muted">{traces.length} ops</span>
                    </div>
                    {traces.length === 0 ? (
                      <div className="card-body muted">Run Triage or Import Post-Mortems to watch live Hindsight ops.</div>
                    ) : (
                      traces.slice(0, 6).map((t) => (
                        <div key={t.id} className="trace-item">
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                            <div className="row">
                              <span className={`verb ${t.verb}`}>{t.verb}</span>
                              <span className="muted">{t.durationMs}ms</span>
                            </div>
                            <span className="muted">HTTP {t.status}</span>
                          </div>
                          <div className="muted" style={{ color: '#e2e8f0' }}>{t.summary}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'alerts' && (
            <>
              <div className="card">
                <div className="card-header">
                  <span>Live Log File Watchers ({watchers.length})</span>
                  <span className="pill cyan">Real-time Tail</span>
                </div>
                <form className="card-body" onSubmit={handleAddWatcher}>
                  <div className="row">
                    <input
                      className="input mono"
                      style={{ width: 170 }}
                      placeholder="service-name"
                      value={watchService}
                      onChange={(e) => setWatchService(e.target.value)}
                      required
                    />
                    <input
                      className="input mono"
                      style={{ flex: 1 }}
                      placeholder="C:\path\to\app.log"
                      value={watchPath}
                      onChange={(e) => setWatchPath(e.target.value)}
                      required
                    />
                    <button className="btn btn-primary" type="submit">
                      Watch File
                    </button>
                  </div>
                </form>
                {watchers.map((w) => (
                  <div key={w.id} className="trace-item">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <strong className="mono">{w.service}</strong>{' '}
                        <span className="muted mono">{w.filePath}</span>
                      </div>
                      <div className="row">
                        <span className="pill green">{w.eventsCaught} caught</span>
                        <button className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => handleRemoveWatcher(w.id)}>
                          Stop
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="card">
              <div className="card-header">
                <span>Incoming Webhook Alerts ({alerts.length})</span>
                <button className="btn btn-primary" onClick={handleSimulateWebhook}>+ Trigger Test Webhook</button>
              </div>
              {alerts.length === 0 ? (
                <div className="card-body muted">No live webhook alerts yet. Trigger one above or POST JSON to /api/webhook/:service.</div>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className="trace-item">
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <div className="row">
                        <strong className="mono">{a.service}</strong>
                        <span className="pill red">{a.severity}</span>
                        <span className="pill green">{a.diagnosis.confidence} · {a.recalledCount} recalled</span>
                      </div>
                      <span className="muted">{new Date(a.receivedAt).toLocaleTimeString()}</span>
                    </div>
                    <div className="mono muted" style={{ marginBottom: 6 }}>{a.errorLog}</div>
                    <div style={{ fontSize: 13, marginBottom: 4 }}><strong>Root Cause:</strong> {a.diagnosis.rootCause}</div>
                    <div className="mono" style={{ fontSize: 12, color: '#34d399' }}><strong>Fix:</strong> {a.diagnosis.recommendedFix}</div>
                  </div>
                ))
              )}
              </div>
            </>
          )}

          {tab === 'memory' && (
            <>
              <div className="card">
                <div className="card-header">
                  <span>Ask Hindsight Memory (Reflect)</span>
                  <span className="pill amber">POST /reflect</span>
                </div>
                <form className="card-body" onSubmit={handleAskMemory}>
                  <div className="row">
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      placeholder="Ask anything across past outages (e.g. What caused our 2 AM Redis outage?)"
                      value={reflectQuery}
                      onChange={(e) => setReflectQuery(e.target.value)}
                    />
                    <button className="btn btn-primary" type="submit" disabled={reflecting}>
                      {reflecting ? 'Reflecting...' : 'Ask Memory'}
                    </button>
                  </div>
                  {reflectAnswer && (
                    <div className="result-box" style={{ marginTop: 12, fontSize: 13 }}>
                      {reflectAnswer}
                    </div>
                  )}
                </form>
              </div>

              <div className="card">
              <div className="card-header">
                <span>Retained Incident Memory Bank ({filteredIncidents.length})</span>
                <div className="row">
                  <input
                    className="input"
                    style={{ width: 240, padding: '5px 10px' }}
                    placeholder="Search service, symptom, fix..."
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                  />
                  <select
                    className="select"
                    style={{ width: 110, padding: '5px 8px' }}
                    value={sevFilter}
                    onChange={(e) => setSevFilter(e.target.value as 'ALL' | 'SEV-1' | 'SEV-2' | 'SEV-3')}
                  >
                    <option value="ALL">All SEV</option>
                    <option value="SEV-1">SEV-1</option>
                    <option value="SEV-2">SEV-2</option>
                    <option value="SEV-3">SEV-3</option>
                  </select>
                </div>
              </div>
              {filteredIncidents.map((inc) => (
                <div key={inc.id} className="trace-item">
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <div className="row">
                      <strong className="mono">{inc.service}</strong>
                      <span className="pill">{inc.severity}</span>
                      <span className="muted">by {inc.resolvedBy}</span>
                    </div>
                    <div className="row">
                      <button
                        className="btn"
                        style={{ fontSize: 11, padding: '3px 8px' }}
                        onClick={() => {
                          setService(inc.service);
                          setErrorLog(inc.symptom);
                          setTab('overview');
                        }}
                      >
                        Load in Triage
                      </button>
                      <button
                        className="btn"
                        style={{ fontSize: 11, padding: '3px 8px', color: 'var(--red)' }}
                        onClick={() => handleDeleteIncident(inc.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="muted" style={{ marginBottom: 4 }}>{inc.symptom}</div>
                  <div style={{ fontSize: 12.5, marginBottom: 4 }}><strong>Root Cause:</strong> {inc.rootCause}</div>
                  <div className="mono" style={{ fontSize: 12, color: '#34d399' }}><strong>Fix:</strong> {inc.fix}</div>
                </div>
              ))}
              </div>
            </>
          )}

          {tab === 'analytics' && (
            <>
              <div className="card">
                <div className="card-header">
                  <span>Hindsight Incident &amp; Entity Graph</span>
                  <span className="pill cyan">Live Knowledge Map</span>
                </div>
                <div className="card-body">
                  <div className="graph-wrap">
                    <svg viewBox="0 0 760 190" width="100%" height="180" style={{ display: 'block' }}>
                      <defs>
                        <marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                          <path d="M0,0 L6,3 L0,6 Z" fill="#64748b" />
                        </marker>
                      </defs>
                      {/* Center Hindsight Node */}
                      <rect x="300" y="70" width="160" height="48" rx="10" fill="#18181b" stroke="#10b981" strokeWidth="1.5" />
                      <text x="380" y="92" fill="#fafafa" fontSize="12" fontWeight="700" textAnchor="middle">Hindsight Bank</text>
                      <text x="380" y="108" fill="#34d399" fontSize="10.5" textAnchor="middle">{bankId} ({incidents.length} retained)</text>

                      {/* Service Nodes */}
                      <line x1="175" y1="38" x2="300" y2="84" stroke="#3f3f46" strokeWidth="1.4" markerEnd="url(#arr)" />
                      <rect x="20" y="18" width="155" height="40" rx="8" fill="#111113" stroke="#27272a" />
                      <text x="97" y="36" fill="#fafafa" fontSize="11.5" fontWeight="600" textAnchor="middle">checkout-api</text>
                      <text x="97" y="50" fill="#a1a1aa" fontSize="10" textAnchor="middle">Stripe rawBody HMAC</text>

                      <line x1="175" y1="148" x2="300" y2="104" stroke="#3f3f46" strokeWidth="1.4" markerEnd="url(#arr)" />
                      <rect x="20" y="128" width="155" height="40" rx="8" fill="#111113" stroke="#27272a" />
                      <text x="97" y="146" fill="#fafafa" fontSize="11.5" fontWeight="600" textAnchor="middle">auth-gateway</text>
                      <text x="97" y="160" fill="#a1a1aa" fontSize="10" textAnchor="middle">Redis OOM · TTL EX 3600</text>

                      <line x1="460" y1="84" x2="585" y2="38" stroke="#3f3f46" strokeWidth="1.4" markerEnd="url(#arr)" />
                      <rect x="585" y="18" width="155" height="40" rx="8" fill="#111113" stroke="#27272a" />
                      <text x="662" y="36" fill="#fafafa" fontSize="11.5" fontWeight="600" textAnchor="middle">media-ingest</text>
                      <text x="662" y="50" fill="#a1a1aa" fontSize="10" textAnchor="middle">Postgres PgBouncer :6543</text>

                      <line x1="460" y1="104" x2="585" y2="148" stroke="#3f3f46" strokeWidth="1.4" markerEnd="url(#arr)" />
                      <rect x="585" y="128" width="155" height="40" rx="8" fill="#111113" stroke="#27272a" />
                      <text x="662" y="146" fill="#fafafa" fontSize="11.5" fontWeight="600" textAnchor="middle">edge-router</text>
                      <text x="662" y="160" fill="#a1a1aa" fontSize="10" textAnchor="middle">esbuild CJS import.meta</text>
                    </svg>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <span>Mean Time To Resolution (MTTR) — Stateless vs. RecallOps</span>
                  <span className="pill green">98% Faster</span>
                </div>
                <div className="card-body">
                  <div className="bar-row">
                    <span className="muted">Stateless On-Call</span>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: '92%', background: 'var(--red)' }} />
                    </div>
                    <span className="mono">42 min</span>
                  </div>
                  <div className="bar-row">
                    <span className="muted">RecallOps + Hindsight</span>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: '6%', background: 'var(--green)' }} />
                    </div>
                    <span className="mono" style={{ color: '#34d399' }}>3 sec</span>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <span>Full Hindsight Cloud API Trace ({traces.length})</span>
                </div>
                {traces.map((t) => (
                  <div key={t.id} className="trace-item">
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                      <div className="row">
                        <span className={`verb ${t.verb}`}>{t.verb}</span>
                        <span className="mono muted">{t.endpoint}</span>
                      </div>
                      <span className="muted">{t.durationMs}ms · HTTP {t.status}</span>
                    </div>
                    <div style={{ fontSize: 12.5 }}>{t.summary}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'integrations' && (
            <div className="card">
              <div className="card-header">
                <span>Connect Any Service in 30 Seconds</span>
                <span className="pill cyan">REST Webhook</span>
              </div>
              <div className="card-body">
                <div className="label">1. cURL / CI Pipeline Crash Hook</div>
                <div className="code-bar" style={{ marginBottom: 12 }}>
                  {`curl -X POST http://localhost:4100/api/webhook/checkout-api \\\n  -H "Content-Type: application/json" \\\n  -d '{"severity":"SEV-1","error":"StripeSignatureVerificationError"}'`}
                </div>
                <button
                  className="btn"
                  style={{ marginBottom: 18 }}
                  onClick={() =>
                    copyText(
                      `curl -X POST http://localhost:4100/api/webhook/checkout-api -H "Content-Type: application/json" -d '{"severity":"SEV-1","error":"StripeSignatureVerificationError"}'`,
                      'cURL snippet'
                    )
                  }
                >
                  Copy cURL Command
                </button>

                <div className="label">2. Node.js / Express Global Error Middleware</div>
                <div className="code-bar">
                  {`app.use((err, req, res, next) => {\n  fetch('http://localhost:4100/api/webhook/payments-api', {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify({ severity: 'SEV-1', error: err.message, stack: err.stack })\n  }).catch(() => {});\n  res.status(500).json({ error: 'Internal Server Error' });\n});`}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {statusMsg && <div className="toast">{statusMsg}</div>}
    </div>
  );
}
