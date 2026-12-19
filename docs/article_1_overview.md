# RecallOps: Building an Incident & Bug Memory Copilot with Hindsight

Every engineering team has solved the same production bug twice—not because the team lacks skill, but because the verified fix lives in someone's head or a buried Slack thread while AI assistants start every session with complete amnesia.

For **Hack With Hyderabad 4.0**, **Team Tech Champs** built **RecallOps**: an AI Site Reliability Engineering (SRE) copilot powered by **Hindsight** (`retain`, `recall`, `reflect`) that turns resolved production outages into permanent, queryable engineering memory.

---

## The Problem With Stateless Incident Triage

When an alert fires in production—such as a sudden `502 Bad Gateway` on `/api/health` or a `400 InvalidSignature` from Stripe webhooks—pasting the error into a stateless LLM usually produces generic troubleshooting advice:

- *"Check your network configuration"*
- *"Verify your environment variables"*
- *"Inspect server logs and restart the service"*

Generic checklists waste critical Mean Time to Resolution (MTTR) when your team already discovered the exact infrastructure quirk weeks ago.

---

## How RecallOps Solves It

RecallOps pairs a TypeScript/Express backend (`server/`) and a React/Vite SRE dashboard (`web/`) with **Hindsight Cloud** (`https://api.hindsight.vectorize.io`) using a dedicated memory bank (`recallops-prod`).

Inside the 5-tab dashboard, engineers get:

1. **Incident Triage Copilot:** Paste any stack trace or select a live alert, then toggle between **Stateless Mode** (`Confidence: LOW`) and **Hindsight Memory ON** (`Confidence: HIGH`) side-by-side—complete with a live API trace panel.
2. **Live Crash Webhook Stream:** Monitor incoming crash payloads in real time and triage them with one click.
3. **Hindsight Incident Memory Bank:** Browse, search, and retain structured incident records (`service`, `severity`, `symptom`, `rootCause`, `fix`).
4. **MTTR & Hindsight API Telemetry:** Track `retain`, `recall`, and `reflect` execution latency, status codes, and resolution confidence.
5. **Webhook & SDK Integrations:** Connect backend services and alert pipelines directly into RecallOps.

---

## Real-World Outages RecallOps Remembers

Instead of toy placeholders, RecallOps ships with realistic production failure patterns:

- **`checkout-api` (SEV-1):** Stripe webhook `400 InvalidSignature` caused by `express.json()` mutating the raw request body before HMAC verification → fixed by capturing `req.rawBody` via `express.json({ verify })`.
- **`auth-gateway` (SEV-1):** Nightly `02:00 UTC` Redis `OOMKilled` storm caused by un-expiring `analytics:export:*` keys → fixed by adding `EX 3600` TTL and isolating to Redis DB 2.
- **`media-ingest` (SEV-2):** PostgreSQL `remaining connection slots are reserved` → fixed by routing serverless workers through PgBouncer port `6543`.

---

## Try RecallOps

- **GitHub Repository:** https://github.com/oggy-and-the-cockroaches/RecallAI
- **Built by:** Team Tech Champs for Hack With Hyderabad 4.0
