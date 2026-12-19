# I Built an Incident Copilot That Remembers Past Outages Using Hindsight

Every engineering team has the same 2 AM nightmare: a production alert fires, you spend 45 minutes grepping logs and restarting containers, and then someone in Slack says, *"Oh yeah, we hit that exact Redis OOM bug two months ago — you just have to add a TTL to the export keys."*

The problem isn't that your team doesn't solve bugs. The problem is that **fixes live in people's heads and buried Slack threads**, while your AI assistant starts every incident with complete amnesia.

To fix this, I built **RecallOps** — an incident triage copilot backed by **Hindsight** (`retain`, `recall`, `reflect`) so every resolved outage becomes permanent, searchable engineering memory.

---

## Why Stateless Incident Assistants Fail

When you paste a stack trace like:

```text
Error: read ECONNRESET during batch upload to Supabase S3 endpoint (payload ~5MB)
```

into a normal LLM, it gives you a generic 8-point checklist:
- Check your internet connection
- Increase request timeouts
- Verify your credentials
- Restart the worker

None of that tells you what your team actually discovered three weeks ago: that Supabase's S3-compatible endpoint rejects virtual-hosted bucket URLs unless `forcePathStyle: true` is set, and drops large single-part uploads unless batched in 2 MB chunks.

A stateless prompt doesn't know your infrastructure quirks. **Memory does.**

---

## Architecture: How RecallOps Uses Hindsight

RecallOps is a TypeScript monorepo (`server/` Express API + `web/` React copilot UI) built around Hindsight's three core verbs in `server/src/hindsight.ts`:

1. **`POST /v1/default/banks/{bankId}/memories`** — Whenever an engineer resolves an incident, RecallOps formats the service name, severity, symptom, root cause, and verified fix and retains it into a dedicated Hindsight memory bank (`recallops-prod`).
2. **`POST /v1/default/banks/{bankId}/memories/recall`** — When a new alert arrives, RecallOps queries Hindsight's multi-strategy retrieval (`TEMPR`) to pull relevant past outages — even when the new error message is worded differently.
3. **`POST /v1/default/banks/{bankId}/reflect`** — Hindsight reasons across the recalled incidents to synthesize the most likely root cause and exact fix, which is then surfaced alongside a confidence score.

Here is the core `HindsightBridge` integration from `server/src/hindsight.ts`:

```typescript
const recallRes = await hindsight.recall(`${service}: ${errorLog}`);
const reflectRes = await hindsight.reflect(
  `Given past incidents for "${service}: ${errorLog}", what is the most likely root cause and exact verified fix?`
);
```

Every `retain`, `recall`, and `reflect` call is also logged into a **Live Hindsight Memory Trace** panel in the UI (`web/src/App.tsx`), showing the exact endpoint, HTTP status, and latency in milliseconds.

---

## Before vs. After: Seeing Memory in Action

To make the difference obvious, I built a **Stateless Mode: OFF vs. Hindsight Memory: ON** toggle directly into the Triage Console:

- **Stateless Mode (`OFF`):** Pasting an `OOMKilled at 02:04 UTC` Redis alert returns `Confidence: LOW` with generic advice (*"Inspect logs and recent deployments"*).
- **Hindsight Memory (`ON`):** After retaining the previous `auth-gateway` post-mortem once, running the same alert calls `recall` + `reflect`, retrieves the exact nightly analytics export key leak, and outputs `Confidence: HIGH` with the verified fix: *Add `EX 3600` TTL to `analytics:export:*` keys and isolate to Redis DB 2.*

---

## What Surprised Me

The biggest surprise was how little prompt engineering you need once memory is structured properly. Instead of stuffing huge runbooks into a system prompt and hoping the model pays attention, retaining short, high-signal incident records (`Symptom | Root Cause | Verified Fix`) lets Hindsight's `recall` and `reflect` surface the exact right precedent in under a second.

---

## Try It Yourself

1. Clone the repo and copy `.env.example` to `.env`.
2. Add your `HINDSIGHT_API_KEY` from Hindsight Cloud (`https://ui.hindsight.vectorize.io`) and `GEMINI_API_KEY`.
3. Run `npm install && npm run build && npm start` and open `http://localhost:4100`.

Your on-call self at 2 AM will thank you.
