# RecallOps — Incident & Bug Memory Copilot

RecallOps is an AI Site Reliability Engineering (SRE) copilot built with **Hindsight** (`retain`, `recall`, `reflect`) so engineering teams never debug the same production outage twice.

## Why RecallOps?

Stateless AI assistants forget every outage the moment a session closes. When a recurring production error hits at 2 AM, they give generic checklists instead of your team's hard-won root cause.

RecallOps pairs **Hindsight** persistent memory with structured triage:
1. **`retain`**: Stores resolved incidents (service, severity, symptom, root cause, verified fix) into a Hindsight memory bank.
2. **`recall`**: Uses Hindsight multi-strategy retrieval when a new alert fires.
3. **`reflect`**: Synthesizes past incidents into an exact root-cause diagnosis and verified fix.
4. **Stateless vs. Hindsight Toggle**: Built-in side-by-side comparison showing generic stateless responses vs. memory-backed root-cause fixes, plus a live API trace panel.

## Quick Start

```powershell
cp .env.example .env
# Add your HINDSIGHT_API_KEY (from https://ui.hindsight.vectorize.io) and GEMINI_API_KEY
npm install
npm run build
npm start
```

Open `http://localhost:4100`.
"# RecallAI" 
