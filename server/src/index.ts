import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { HindsightBridge, type IncidentRecord } from './hindsight.js';
import { diagnoseIncident, type TriageDiagnosis } from './gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
dotenv.config({ path: path.join(rootDir, '.env') });

const PORT = Number(process.env.PORT ?? 4100);
const DATA_DIR = path.join(rootDir, 'data');
const INCIDENTS_PATH = path.join(DATA_DIR, 'incidents.json');

const hindsight = new HindsightBridge({ dataDir: DATA_DIR });

interface LiveAlert {
  id: string;
  service: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  errorLog: string;
  receivedAt: string;
  recalledCount: number;
  reflection: string;
  diagnosis: TriageDiagnosis;
}

interface LogWatcher {
  id: string;
  service: string;
  filePath: string;
  lastSize: number;
  eventsCaught: number;
}

const liveAlerts: LiveAlert[] = [];
const watchers = new Map<string, LogWatcher>();

function readIncidents(): IncidentRecord[] {
  try {
    if (fs.existsSync(INCIDENTS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(INCIDENTS_PATH, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function saveIncidents(list: IncidentRecord[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(INCIDENTS_PATH, JSON.stringify(list, null, 2), 'utf8');
}

const SAMPLE_INCIDENTS: Array<Omit<IncidentRecord, 'id' | 'createdAt'>> = [
  {
    service: 'checkout-api',
    severity: 'SEV-1',
    symptom: 'Stripe webhook 400 InvalidSignature: No signatures found matching the expected signature for payload',
    rootCause: 'express.json() parsed and re-serialized the request body before HMAC verification, altering whitespace/key order.',
    fix: 'Capture raw buffer via express.json({ verify }) and pass req.rawBody directly to stripe.webhooks.constructEvent().',
    resolvedBy: 'ajay',
  },
  {
    service: 'auth-gateway',
    severity: 'SEV-1',
    symptom: 'Redis OOMKilled every day at 02:00 UTC with 401 session storms on checkout',
    rootCause: 'Nightly analytics export job writes un-expiring cache keys without TTL, evicting active JWT refresh sessions.',
    fix: 'Add EX 3600 TTL to analytics:export:* keys and move export cache to dedicated Redis DB 2 with volatile-lru.',
    resolvedBy: 'ajay',
  },
  {
    service: 'media-ingest',
    severity: 'SEV-2',
    symptom: 'PostgreSQL FATAL: remaining connection slots are reserved for non-replication superuser connections',
    rootCause: 'Serverless workers opened direct Postgres pools per invocation without transaction pooling, exhausting max_connections.',
    fix: 'Switch DATABASE_URL to PgBouncer port 6543 with ?pgbouncer=true&connection_limit=1.',
    resolvedBy: 'ajay',
  },
  {
    service: 'edge-router',
    severity: 'SEV-2',
    symptom: '502 Bad Gateway on /api/health after esbuild CJS bundling',
    rootCause: 'fileURLToPath(import.meta.url) throws ERR_INVALID_ARG_VALUE when esbuild bundles ESM module to CJS and import.meta.url becomes undefined.',
    fix: 'Guard import.meta.url with typeof check and fall back to process.cwd() in serverless bundles.',
    resolvedBy: 'ajay',
  },
];

async function runMemoryTriage(service: string, errorLog: string, useMemory: boolean) {
  let recalledMemories: Array<{ type?: string; text: string; score?: number }> = [];
  let reflection = '';

  if (useMemory) {
    const query = `${service}: ${errorLog}`;
    const recallRes = await hindsight.recall(query);
    recalledMemories = recallRes.results;
    const reflectRes = await hindsight.reflect(
      `Given past incidents for "${query}", what is the most likely root cause and exact verified fix?`
    );
    reflection = reflectRes.answer;
  }

  const diagnosis = await diagnoseIncident({
    service,
    errorLog,
    recalledMemories: recalledMemories.map((m) => m.text),
    reflection,
    useMemory,
  });

  return { useMemory, recalledMemories, reflection, diagnosis };
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'recallops',
    hindsightMode: hindsight.isCloudConfigured ? 'hindsight-cloud' : 'local-fallback',
    bankId: hindsight.bankId,
  });
});

app.get('/api/incidents', (_req, res) => {
  res.json({
    incidents: readIncidents(),
    traces: hindsight.traces,
    alerts: liveAlerts,
    watchers: Array.from(watchers.values()),
    hindsightMode: hindsight.isCloudConfigured ? 'hindsight-cloud' : 'local-fallback',
    bankId: hindsight.bankId,
  });
});

app.delete('/api/incidents/:id', (req, res) => {
  const list = readIncidents().filter((i) => i.id !== req.params.id);
  saveIncidents(list);
  res.json({ ok: true, incidents: list });
});

app.post('/api/seed', async (_req, res, next) => {
  try {
    const current = readIncidents();
    let seeded = 0;
    for (const sample of SAMPLE_INCIDENTS) {
      const exists = current.some((i) => i.service === sample.service && i.symptom === sample.symptom);
      if (exists) continue;
      const record: IncidentRecord = {
        ...sample,
        id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      const memoryText = [
        `[${record.severity}] Service: ${record.service}`,
        `Symptom: ${record.symptom}`,
        `Root Cause: ${record.rootCause}`,
        `Verified Fix: ${record.fix}`,
        `Resolved by: ${record.resolvedBy}`,
      ].join(' | ');
      await hindsight.retain(memoryText);
      current.unshift(record);
      seeded++;
    }
    saveIncidents(current);
    res.json({ ok: true, seeded, total: current.length, traces: hindsight.traces });
  } catch (err) {
    next(err);
  }
});

app.post('/api/triage', async (req, res, next) => {
  try {
    const { service = 'unknown-service', errorLog = '', useMemory = true } = req.body as {
      service?: string;
      errorLog?: string;
      useMemory?: boolean;
    };
    if (!errorLog.trim()) {
      res.status(400).json({ error: 'errorLog is required' });
      return;
    }

    const result = await runMemoryTriage(service, errorLog, useMemory);
    res.json({ ...result, traces: hindsight.traces });
  } catch (err) {
    next(err);
  }
});

// Real-time Server-Sent Events (SSE) triage stream: emits each pipeline stage as it executes
app.post('/api/triage/stream', async (req, res) => {
  const { service = 'unknown-service', errorLog = '', useMemory = true } = (req.body ?? {}) as {
    service?: string;
    errorLog?: string;
    useMemory?: boolean;
  };

  if (!errorLog.trim()) {
    res.status(400).json({ error: 'errorLog is required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  const startedAt = Date.now();
  const send = (event: string, data: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify({ ...data, elapsedMs: Date.now() - startedAt })}\n\n`);
  };

  const stepTimings: Record<string, number> = {};

  try {
    // Stage 1: Ingest
    send('stage', {
      step: 'ingest',
      status: 'active',
      meta: 'Parsing alert...',
      message: `Ingesting ${service} alert (${errorLog.trim().length} chars)`,
    });
    const query = `${service}: ${errorLog.trim()}`;
    stepTimings.ingest = Date.now() - startedAt;
    send('stage', {
      step: 'ingest',
      status: 'done',
      durationMs: stepTimings.ingest,
      meta: `${service}`,
      message: `Parsed ${service} alert (${errorLog.trim().length} chars)`,
    });

    let recalledMemories: Array<{ type?: string; text: string; score?: number }> = [];
    let reflection = '';

    // Stage 2 & 3: Recall & Reflect
    if (useMemory) {
      const recallStart = Date.now();
      send('stage', {
        step: 'recall',
        status: 'active',
        meta: 'Searching bank...',
        message: `Calling Hindsight recall on bank "${hindsight.bankId}"`,
      });
      const recallRes = await hindsight.recall(query);
      recalledMemories = recallRes.results;
      stepTimings.recall = Date.now() - recallStart;
      send('stage', {
        step: 'recall',
        status: 'done',
        durationMs: stepTimings.recall,
        meta: `${recalledMemories.length} matched · ${stepTimings.recall}ms`,
        message: `Matched ${recalledMemories.length} memory item(s) via ${recallRes.mode} (${stepTimings.recall}ms)`,
        preview: recalledMemories.slice(0, 2).map((m) => m.text.slice(0, 140)),
      });

      const reflectStart = Date.now();
      send('stage', {
        step: 'reflect',
        status: 'active',
        meta: 'Synthesizing...',
        message: `Calling Hindsight reflect across ${recalledMemories.length} recalled memory item(s)`,
      });
      const reflectRes = await hindsight.reflect(
        `Given past incidents for "${query}", what is the most likely root cause and exact verified fix?`
      );
      reflection = reflectRes.answer;
      stepTimings.reflect = Date.now() - reflectStart;
      send('stage', {
        step: 'reflect',
        status: 'done',
        durationMs: stepTimings.reflect,
        meta: `Done · ${stepTimings.reflect}ms`,
        message: `Synthesized root-cause context via ${reflectRes.mode} (${stepTimings.reflect}ms)`,
        preview: reflection.slice(0, 180),
      });
    } else {
      send('stage', {
        step: 'recall',
        status: 'skipped',
        meta: 'Bypassed (OFF)',
        message: 'Recall bypassed — Stateless mode is active',
      });
      send('stage', {
        step: 'reflect',
        status: 'skipped',
        meta: 'Bypassed (OFF)',
        message: 'Reflect bypassed — Stateless mode is active',
      });
    }

    // Stage 4: Gemini Diagnosis
    const diagStart = Date.now();
    send('stage', {
      step: 'diagnose',
      status: 'active',
      meta: 'Running Gemini...',
      message: useMemory
        ? 'Generating structured diagnosis from Hindsight memory + Gemini'
        : 'Generating stateless diagnosis with Gemini (no memory context)',
    });
    const diagnosis = await diagnoseIncident({
      service,
      errorLog,
      recalledMemories: recalledMemories.map((m) => m.text),
      reflection,
      useMemory,
    });
    stepTimings.diagnose = Date.now() - diagStart;
    send('stage', {
      step: 'diagnose',
      status: 'done',
      durationMs: stepTimings.diagnose,
      meta: `${diagnosis.confidence} · ${stepTimings.diagnose}ms`,
      message: `Diagnosis complete · Confidence: ${diagnosis.confidence} (${stepTimings.diagnose}ms)`,
    });

    // Stage 5: Ready to verify / retain
    send('stage', {
      step: 'verify',
      status: 'active',
      meta: 'Click "Fix Worked"',
      message: 'Ready to verify or correct fix to update Hindsight memory',
    });

    send('complete', {
      useMemory,
      recalledMemories,
      reflection,
      diagnosis,
      traces: hindsight.traces,
      totalDurationMs: Date.now() - startedAt,
      stepTimings,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Streaming triage failed';
    send('error', { message });
  } finally {
    if (!closed && !res.writableEnded) {
      res.end();
    }
  }
});

// Side-by-side comparison: runs Stateless vs. Hindsight in parallel
app.post('/api/compare', async (req, res, next) => {
  try {
    const { service = 'unknown-service', errorLog = '' } = req.body as {
      service?: string;
      errorLog?: string;
    };
    if (!errorLog.trim()) {
      res.status(400).json({ error: 'errorLog is required' });
      return;
    }

    const [stateless, withMemory] = await Promise.all([
      runMemoryTriage(service, errorLog, false),
      runMemoryTriage(service, errorLog, true),
    ]);

    res.json({
      stateless,
      withMemory,
      traces: hindsight.traces,
    });
  } catch (err) {
    next(err);
  }
});

// Live Crash Webhook endpoint for any app, CI pipeline, or curl
app.post('/api/webhook/:service', async (req, res, next) => {
  try {
    const service = req.params.service || 'unknown-service';
    const body = (req.body || {}) as {
      error?: string;
      message?: string;
      stack?: string;
      severity?: 'SEV-1' | 'SEV-2' | 'SEV-3';
    };
    const errorLog = [body.error || body.message || 'Unhandled production exception', body.stack]
      .filter(Boolean)
      .join('\n');

    const result = await runMemoryTriage(service, errorLog, true);
    const alert: LiveAlert = {
      id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      service,
      severity: body.severity || 'SEV-1',
      errorLog,
      receivedAt: new Date().toISOString(),
      recalledCount: result.recalledMemories.length,
      reflection: result.reflection,
      diagnosis: result.diagnosis,
    };
    liveAlerts.unshift(alert);
    if (liveAlerts.length > 20) liveAlerts.pop();

    res.status(201).json({ ok: true, alert, traces: hindsight.traces });
  } catch (err) {
    next(err);
  }
});

// Correction endpoint: teaches Hindsight when an old fix was wrong/outdated
app.post('/api/correct', async (req, res, next) => {
  try {
    const {
      service = 'unknown-service',
      symptom = '',
      wrongFix = '',
      correctedFix = '',
    } = req.body as {
      service?: string;
      symptom?: string;
      wrongFix?: string;
      correctedFix?: string;
    };
    if (!correctedFix.trim()) {
      res.status(400).json({ error: 'correctedFix is required' });
      return;
    }

    const memoryText = [
      `[CORRECTION] Service: ${service}`,
      `For symptom: ${symptom}`,
      wrongFix ? `Outdated/Failed Fix: ${wrongFix}` : '',
      `New Verified Fix (USE THIS): ${correctedFix.trim()}`,
    ]
      .filter(Boolean)
      .join(' | ');

    const retainRes = await hindsight.retain(memoryText);
    const list = readIncidents();
    list.unshift({
      id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      service: service.trim(),
      severity: 'SEV-1',
      symptom: symptom.trim() || 'Corrected diagnosis',
      rootCause: `Superseded previous fix (${wrongFix || 'prior attempt'})`,
      fix: correctedFix.trim(),
      resolvedBy: 'ajay (correction)',
      createdAt: new Date().toISOString(),
    });
    saveIncidents(list);
    res.status(201).json({ ok: true, mode: retainRes.mode, traces: hindsight.traces });
  } catch (err) {
    next(err);
  }
});

// Live Log File Watcher: tails a real .log file and auto-triages new errors
app.post('/api/watchers', (req, res) => {
  const { service = 'app-service', filePath = '' } = req.body as {
    service?: string;
    filePath?: string;
  };
  const resolved = path.resolve(filePath.trim());
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: `Log file not found: ${resolved}` });
    return;
  }

  const id = `wat_${Date.now()}`;
  const stat = fs.statSync(resolved);
  const watcher: LogWatcher = {
    id,
    service: service.trim() || 'app-service',
    filePath: resolved,
    lastSize: stat.size,
    eventsCaught: 0,
  };
  watchers.set(id, watcher);

  fs.watchFile(resolved, { interval: 1500 }, async (curr) => {
    const w = watchers.get(id);
    if (!w) return;
    if (curr.size < w.lastSize) {
      w.lastSize = 0; // file truncated/rotated
    }
    if (curr.size <= w.lastSize) return;

    const fd = fs.openSync(resolved, 'r');
    const len = curr.size - w.lastSize;
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, w.lastSize);
    fs.closeSync(fd);
    w.lastSize = curr.size;

    const chunk = buf.toString('utf8');
    const errorLines = chunk
      .split(/\r?\n/)
      .filter((l) => /error|exception|fatal|econnreset|oomkilled|502|unhandled/i.test(l));
    if (errorLines.length === 0) return;

    w.eventsCaught++;
    const errorLog = errorLines.slice(0, 6).join('\n');
    try {
      const result = await runMemoryTriage(w.service, errorLog, true);
      liveAlerts.unshift({
        id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        service: w.service,
        severity: 'SEV-1',
        errorLog,
        receivedAt: new Date().toISOString(),
        recalledCount: result.recalledMemories.length,
        reflection: result.reflection,
        diagnosis: result.diagnosis,
      });
      if (liveAlerts.length > 20) liveAlerts.pop();
    } catch {
      // ignore transient triage error
    }
  });

  res.status(201).json({ ok: true, watcher });
});

app.delete('/api/watchers/:id', (req, res) => {
  const w = watchers.get(req.params.id);
  if (w) {
    fs.unwatchFile(w.filePath);
    watchers.delete(req.params.id);
  }
  res.json({ ok: true });
});

app.post('/api/retain', async (req, res, next) => {
  try {
    const {
      service = 'unknown-service',
      severity = 'SEV-2',
      symptom = '',
      rootCause = '',
      fix = '',
      resolvedBy = 'ajay',
    } = req.body as Partial<IncidentRecord>;

    if (!symptom.trim() || !rootCause.trim() || !fix.trim()) {
      res.status(400).json({ error: 'symptom, rootCause, and fix are required' });
      return;
    }

    const record: IncidentRecord = {
      id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      service: service.trim(),
      severity,
      symptom: symptom.trim(),
      rootCause: rootCause.trim(),
      fix: fix.trim(),
      resolvedBy: resolvedBy.trim() || 'ajay',
      createdAt: new Date().toISOString(),
    };

    const memoryText = [
      `[${record.severity}] Service: ${record.service}`,
      `Symptom: ${record.symptom}`,
      `Root Cause: ${record.rootCause}`,
      `Verified Fix: ${record.fix}`,
      `Resolved by: ${record.resolvedBy}`,
    ].join(' | ');

    const retainRes = await hindsight.retain(memoryText);
    const list = readIncidents();
    list.unshift(record);
    saveIncidents(list);

    res.status(201).json({
      ok: true,
      mode: retainRes.mode,
      incident: record,
      traces: hindsight.traces,
    });
  } catch (err) {
    next(err);
  }
});

const webDistDir = path.join(rootDir, 'web', 'dist');
if (fs.existsSync(webDistDir)) {
  app.use(express.static(webDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(webDistDir, 'index.html'));
  });
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal error';
  res.status(500).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`[RecallOps] Server running at http://localhost:${PORT}`);
  console.log(`[RecallOps] Hindsight mode: ${hindsight.isCloudConfigured ? 'hindsight-cloud' : 'local-fallback'} (bank: ${hindsight.bankId})`);
});
