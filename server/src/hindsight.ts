import fs from 'node:fs';
import path from 'node:path';

export interface MemoryTraceEntry {
  id: string;
  verb: 'retain' | 'recall' | 'reflect';
  endpoint: string;
  durationMs: number;
  status: number;
  mode: 'hindsight-cloud' | 'local-fallback';
  summary: string;
  timestamp: string;
}

export interface RecalledMemory {
  type?: string;
  text: string;
  score?: number;
}

export interface IncidentRecord {
  id: string;
  service: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  symptom: string;
  rootCause: string;
  fix: string;
  resolvedBy: string;
  createdAt: string;
}

export class HindsightBridge {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  public readonly bankId: string;
  private readonly localPath: string;
  public readonly traces: MemoryTraceEntry[] = [];

  constructor(options?: {
    baseUrl?: string;
    apiKey?: string;
    bankId?: string;
    dataDir?: string;
  }) {
    this.baseUrl = (options?.baseUrl || process.env.HINDSIGHT_API_URL || 'https://api.hindsight.vectorize.io').replace(/\/+$/, '');
    this.apiKey = (options?.apiKey ?? process.env.HINDSIGHT_API_KEY ?? '').trim();
    this.bankId = (options?.bankId || process.env.HINDSIGHT_BANK_ID || 'recallops-prod').trim();
    const dir = options?.dataDir || path.resolve(process.cwd(), 'data');
    this.localPath = path.join(dir, 'local-memories.json');
  }

  get isCloudConfigured(): boolean {
    return Boolean(this.apiKey && !this.apiKey.startsWith('your_'));
  }

  private addTrace(entry: Omit<MemoryTraceEntry, 'id' | 'timestamp'>): void {
    this.traces.unshift({
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.traces.length > 40) this.traces.pop();
  }

  private readLocal(): string[] {
    try {
      if (fs.existsSync(this.localPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.localPath, 'utf8'));
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  }

  private writeLocal(items: string[]): void {
    fs.mkdirSync(path.dirname(this.localPath), { recursive: true });
    fs.writeFileSync(this.localPath, JSON.stringify(items, null, 2), 'utf8');
  }

  async retain(content: string): Promise<{ ok: boolean; mode: string }> {
    const endpoint = `/v1/default/banks/${encodeURIComponent(this.bankId)}/memories`;
    const started = Date.now();

    if (this.isCloudConfigured) {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          async: false,
          items: [{ content, context: 'incident-postmortem' }],
        }),
      });
      const durationMs = Date.now() - started;
      if (!res.ok) {
        const errText = await res.text();
        this.addTrace({
          verb: 'retain',
          endpoint,
          durationMs,
          status: res.status,
          mode: 'hindsight-cloud',
          summary: `Retain failed: ${errText.slice(0, 120)}`,
        });
        throw new Error(`Hindsight retain failed (${res.status}): ${errText}`);
      }
      this.addTrace({
        verb: 'retain',
        endpoint,
        durationMs,
        status: res.status,
        mode: 'hindsight-cloud',
        summary: content.slice(0, 110),
      });
      return { ok: true, mode: 'hindsight-cloud' };
    }

    const existing = this.readLocal();
    existing.unshift(content);
    this.writeLocal(existing.slice(0, 100));
    this.addTrace({
      verb: 'retain',
      endpoint,
      durationMs: Date.now() - started,
      status: 200,
      mode: 'local-fallback',
      summary: content.slice(0, 110),
    });
    return { ok: true, mode: 'local-fallback' };
  }

  async recall(query: string): Promise<{ results: RecalledMemory[]; mode: string }> {
    const endpoint = `/v1/default/banks/${encodeURIComponent(this.bankId)}/memories/recall`;
    const started = Date.now();

    if (this.isCloudConfigured) {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });
      const data = (await res.json().catch(() => ({}))) as { results?: RecalledMemory[] };
      const durationMs = Date.now() - started;
      if (res.status === 404) {
        this.addTrace({
          verb: 'recall',
          endpoint,
          durationMs,
          status: 404,
          mode: 'hindsight-cloud',
          summary: `Bank "${this.bankId}" has no memories yet`,
        });
        return { results: [], mode: 'hindsight-cloud' };
      }
      if (!res.ok) {
        const errText = JSON.stringify(data);
        this.addTrace({
          verb: 'recall',
          endpoint,
          durationMs,
          status: res.status,
          mode: 'hindsight-cloud',
          summary: `Recall failed: ${errText.slice(0, 120)}`,
        });
        throw new Error(`Hindsight recall failed (${res.status}): ${errText}`);
      }
      const results = Array.isArray(data.results) ? data.results : [];
      this.addTrace({
        verb: 'recall',
        endpoint,
        durationMs,
        status: res.status,
        mode: 'hindsight-cloud',
        summary: `Retrieved ${results.length} memory item(s) for "${query.slice(0, 60)}"`,
      });
      return { results, mode: 'hindsight-cloud' };
    }

    const tokens = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3);
    const items = this.readLocal();
    const scored = items
      .map((text) => {
        const lower = text.toLowerCase();
        const hits = tokens.reduce((acc, tok) => acc + (lower.includes(tok) ? 1 : 0), 0);
        return { text, type: 'incident', score: hits };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    this.addTrace({
      verb: 'recall',
      endpoint,
      durationMs: Date.now() - started,
      status: 200,
      mode: 'local-fallback',
      summary: `Retrieved ${scored.length} local memory item(s)`,
    });
    return { results: scored, mode: 'local-fallback' };
  }

  async reflect(query: string): Promise<{ answer: string; mode: string }> {
    const endpoint = `/v1/default/banks/${encodeURIComponent(this.bankId)}/reflect`;
    const started = Date.now();

    if (this.isCloudConfigured) {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; answer?: string; response?: string };
      const durationMs = Date.now() - started;
      if (res.status === 404) {
        this.addTrace({
          verb: 'reflect',
          endpoint,
          durationMs,
          status: 404,
          mode: 'hindsight-cloud',
          summary: `Bank "${this.bankId}" has no memories yet`,
        });
        return { answer: 'No memories retained in this bank yet.', mode: 'hindsight-cloud' };
      }
      if (!res.ok) {
        const errText = JSON.stringify(data);
        this.addTrace({
          verb: 'reflect',
          endpoint,
          durationMs,
          status: res.status,
          mode: 'hindsight-cloud',
          summary: `Reflect failed: ${errText.slice(0, 120)}`,
        });
        throw new Error(`Hindsight reflect failed (${res.status}): ${errText}`);
      }
      const answer = data.text || data.answer || data.response || JSON.stringify(data);
      this.addTrace({
        verb: 'reflect',
        endpoint,
        durationMs,
        status: res.status,
        mode: 'hindsight-cloud',
        summary: `Synthesized reflection (${answer.length} chars)`,
      });
      return { answer, mode: 'hindsight-cloud' };
    }

    const { results } = await this.recall(query);
    const answer =
      results.length > 0
        ? `Based on ${results.length} past incident(s): ${results[0].text}`
        : 'No matching past incidents found in memory yet.';
    this.addTrace({
      verb: 'reflect',
      endpoint,
      durationMs: Date.now() - started,
      status: 200,
      mode: 'local-fallback',
      summary: `Synthesized local reflection (${results.length} sources)`,
    });
    return { answer, mode: 'local-fallback' };
  }
}
