# RecallOps — 5m25s Walkthrough Voiceover Script (Synced to `recallops-walkthrough.mp4`)

## 0:00 – 0:52 | Landing Page Tour
**0:00 – 0:15 (Hero):**
"Hey everyone, I'm Ajay. Every engineering team has solved the same production outage twice—just because the fix was buried in an old Slack thread while stateless AI assistants start every incident from zero. This is **RecallOps**, an incident triage copilot powered by **Hindsight** persistent memory."

**0:15 – 0:52 (How It Works, Features & Pricing):**
"RecallOps is built around Hindsight's three core operations: **Retain** every resolved post-mortem, **Recall** matching incidents across services using multi-strategy search, and **Reflect** to synthesize the exact root cause. It supports live crash webhooks, real-time log file watchers, side-by-side stateless vs. memory comparison, and a correction learning loop."

## 0:52 – 2:22 | SRE Dashboard & Stateless vs. Hindsight Comparison
**0:52 – 1:15 (KPIs & Service Coverage):**
"Let's launch the SRE Dashboard. At the top we see live metrics—retained incidents, webhook alerts, average Hindsight recall latency, and protected services like `checkout-api`, `auth-gateway`, `media-ingest`, and `edge-router`."

**1:15 – 2:22 (Stateless OFF vs. Hindsight ON):**
"First, let's see what happens without memory. I'll load the Redis 2 AM OOM alert, switch to **Stateless Mode: OFF**, and run triage. Without memory, the agent only gives `LOW` confidence and generic guesses.
Now let's flip **Hindsight Memory: ON** and click **Compare Stateless vs. Hindsight**. Side by side, you see the difference immediately: Hindsight recalls the exact past `auth-gateway` post-mortem, jumps to `HIGH` confidence, and surfaces the verified fix—adding an `EX 3600` TTL to the analytics export keys."

## 2:22 – 3:35 | Live Crash Webhooks & Log Watchers
**2:22 – 3:35 (Simulate Webhook + Webhook Alerts Tab):**
"In production, engineers don't want to copy-paste errors manually. Any service can `POST` crashes to `/api/webhook/:service`. When I trigger a live crash webhook, RecallOps captures it in the **Live Crash Webhook Inbox**, runs Hindsight `recall` and `reflect` in the background, and logs the exact latency in the **Live Hindsight Memory Trace**. Under **Webhook Alerts**, you can also attach real-time log file watchers to tail local `.log` files."

## 3:35 – 4:25 | Memory Bank & Ask Hindsight (`reflect`)
**3:35 – 4:25 (Memory Bank Tab):**
"In the **Memory Bank** tab, we can ask natural-language questions directly to Hindsight's `/reflect` endpoint—like *'What caused our 2 AM Redis outage?'*—and search or filter all retained post-mortems by severity."

## 4:25 – 5:25 | Analytics, Entity Graph & Integrations
**4:25 – 5:00 (Analytics & Trace Tab):**
"Under **Analytics & Trace**, RecallOps visualizes the Hindsight knowledge graph connecting services to their verified fixes, alongside MTTR reduction and full Hindsight Cloud API telemetry."

**5:00 – 5:25 (Integrations & Wrap-up):**
"Finally, under **Integrations**, teams get copy-pasteable cURL and Node.js Express error middleware to connect any app in 30 seconds. That's RecallOps—never debug the same outage twice. Thanks for watching!"
