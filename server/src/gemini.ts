import fs from 'node:fs';
import path from 'node:path';

export function loadGeminiKey(): string {
  if (process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith('your_')) {
    return process.env.GEMINI_API_KEY.trim();
  }
  const fallbackEnv = 'C:/Users/AJAY/Documents/whatsapp/.env';
  if (fs.existsSync(fallbackEnv)) {
    const lines = fs.readFileSync(fallbackEnv, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      if (trimmed.slice(0, eq).trim() === 'GEMINI_API_KEY') {
        return trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      }
    }
  }
  return '';
}

export interface TriageDiagnosis {
  rootCause: string;
  recommendedFix: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  warning: string;
}

export async function diagnoseIncident(params: {
  service: string;
  errorLog: string;
  recalledMemories: string[];
  reflection: string;
  useMemory: boolean;
}): Promise<TriageDiagnosis> {
  const apiKey = loadGeminiKey();
  const hasMemory = params.useMemory && params.recalledMemories.length > 0;

  if (!apiKey) {
    if (hasMemory) {
      return {
        rootCause: `Matched past incident in Hindsight memory: ${params.recalledMemories[0]}`,
        recommendedFix: params.reflection || 'Apply the verified fix from the matched past incident.',
        confidence: 'HIGH',
        warning: 'Gemini key not configured; showing direct Hindsight recall/reflect output.',
      };
    }
    return {
      rootCause: 'Unknown root cause (Stateless mode — no historical incident context available).',
      recommendedFix:
        'Generic checklist: 1) Check service logs, 2) Verify environment variables, 3) Restart the container/process, 4) Check network connectivity.',
      confidence: 'LOW',
      warning: 'Without Hindsight memory, the agent can only guess generic troubleshooting steps.',
    };
  }

  const systemInstruction = params.useMemory
    ? [
        'You are RecallOps, a senior Site Reliability Engineer copilot powered by Hindsight persistent memory.',
        'Use the recalled past incidents and Hindsight reflection to identify the EXACT root cause and exact fix.',
        'Respond ONLY with JSON: {"rootCause":"...","recommendedFix":"...","confidence":"HIGH|MEDIUM|LOW","warning":"..."}',
      ].join('\n')
    : [
        'You are a stateless incident assistant with NO memory of past outages or team fixes.',
        'Give a generic, cautious troubleshooting response since you do not know this team’s history.',
        'Respond ONLY with JSON: {"rootCause":"...","recommendedFix":"...","confidence":"LOW","warning":"No team memory available"}',
      ].join('\n');

  const userPrompt = [
    `Service: ${params.service || 'unknown-service'}`,
    `Error / Stack Trace:\n${params.errorLog}`,
    params.useMemory
      ? `\nHindsight Recalled Past Incidents:\n${params.recalledMemories.length ? params.recalledMemories.map((m, i) => `${i + 1}. ${m}`).join('\n') : 'None found'}\n\nHindsight Reflection:\n${params.reflection}`
      : '\nMemory: DISABLED (Stateless mode)',
  ].join('\n');

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini error (${res.status})`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '{}';
  const parsed = JSON.parse(raw) as Partial<TriageDiagnosis>;

  return {
    rootCause: parsed.rootCause || 'Unable to determine root cause.',
    recommendedFix: parsed.recommendedFix || 'Inspect logs and recent deployments.',
    confidence:
      parsed.confidence === 'HIGH' || parsed.confidence === 'MEDIUM' ? parsed.confidence : 'LOW',
    warning: parsed.warning || '',
  };
}
