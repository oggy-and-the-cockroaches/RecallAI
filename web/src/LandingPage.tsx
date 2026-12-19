import React from 'react';

export function LandingPage({ onLaunch }: { onLaunch: () => void }) {
  return (
    <div className="landing-wrap">
      {/* Top Navbar */}
      <nav className="landing-nav">
        <div className="brand">
          <span className="brand-dot" />
          <span>RecallOps</span>
        </div>
        <div className="row" style={{ gap: 22 }}>
          <a href="#how-it-works" className="nav-link">How it works</a>
          <a href="#features" className="nav-link">Features</a>
          <a href="#pricing" className="nav-link">Pricing</a>
          <a
            href="https://github.com/oggy-and-the-cockroaches/RecallAI"
            target="_blank"
            rel="noopener noreferrer"
            className="nav-link"
          >
            GitHub ↗
          </a>
          <button className="btn btn-primary" onClick={onLaunch}>
            Open Dashboard →
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="hero">
        <span className="pill green">Powered by Hindsight Persistent Memory</span>
        <h1 className="hero-title">
          Stop debugging the same<br />production outage twice.
        </h1>
        <p className="hero-sub">
          Stateless AI assistants forget every fix the moment a chat closes. RecallOps retains your team&apos;s
          resolved post-mortems in <strong>Hindsight</strong>, recalls exact root causes across services, and
          triages live crashes in seconds.
        </p>
        <div className="row" style={{ justifyContent: 'center', gap: 12, marginTop: 24 }}>
          <button className="btn btn-primary" style={{ padding: '11px 22px', fontSize: 14 }} onClick={onLaunch}>
            Launch SRE Dashboard →
          </button>
          <a href="#how-it-works" className="btn" style={{ padding: '11px 20px', fontSize: 14, textDecoration: 'none' }}>
            See How Memory Works
          </a>
        </div>

        {/* Hero Preview Comparison */}
        <div className="hero-preview">
          <div className="compare-grid" style={{ marginTop: 0 }}>
            <div className="compare-col stateless" style={{ textAlign: 'left' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>Stateless Copilot (Before)</strong>
                <span className="pill red">LOW CONFIDENCE</span>
              </div>
              <div className="mono muted" style={{ fontSize: 12 }}>
                Alert: Redis OOMKilled at 02:04 UTC
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>
                &ldquo;Check your Redis logs, increase maxmemory, or restart the container.&rdquo;
              </div>
            </div>
            <div className="compare-col memory" style={{ textAlign: 'left' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>RecallOps + Hindsight (After)</strong>
                <span className="pill green">HIGH · 14 RECALLED</span>
              </div>
              <div className="mono" style={{ fontSize: 12, color: '#a1a1aa' }}>
                Matched: auth-gateway post-mortem (Oct 14)
              </div>
              <div className="mono" style={{ fontSize: 12.5, color: '#34d399', marginTop: 8 }}>
                Fix: Add EX 3600 TTL to analytics:export:* keys &amp; isolate to Redis DB 2.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="landing-section">
        <div className="section-head">
          <span className="pill">Architecture</span>
          <h2>Three Hindsight verbs. Zero repeated outages.</h2>
        </div>
        <div className="three-col">
          <div className="feature-card">
            <div className="verb retain" style={{ display: 'inline-block', marginBottom: 10 }}>01 · RETAIN</div>
            <h3>Capture every verified fix</h3>
            <p className="muted">
              When an engineer resolves an outage, RecallOps stores the service, symptom, root cause, and exact
              fix into your Hindsight memory bank.
            </p>
          </div>
          <div className="feature-card">
            <div className="verb recall" style={{ display: 'inline-block', marginBottom: 10 }}>02 · RECALL</div>
            <h3>Multi-strategy TEMPR search</h3>
            <p className="muted">
              When a new alert fires—even worded differently—Hindsight retrieves matching historical incidents
              using semantic, keyword, and entity-graph recall.
            </p>
          </div>
          <div className="feature-card">
            <div className="verb reflect" style={{ display: 'inline-block', marginBottom: 10 }}>03 · REFLECT</div>
            <h3>Synthesize root cause &amp; learn</h3>
            <p className="muted">
              Hindsight reasons across past fixes and corrections to output the exact root cause, verified command,
              and confidence score.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="landing-section">
        <div className="section-head">
          <span className="pill">Capabilities</span>
          <h2>Built for real on-call engineering workflows</h2>
        </div>
        <div className="two-col">
          <div className="feature-card">
            <h3>Live Crash Webhooks</h3>
            <p className="muted">
              Point any Node.js, Python, or CI pipeline to <code>POST /api/webhook/:service</code> to auto-triage
              exceptions the moment they happen.
            </p>
          </div>
          <div className="feature-card">
            <h3>Real-Time Log File Watcher</h3>
            <p className="muted">
              Tail any local <code>.log</code> file on your server or laptop and catch <code>FATAL</code>,{' '}
              <code>OOMKilled</code>, and <code>ECONNRESET</code> lines automatically.
            </p>
          </div>
          <div className="feature-card">
            <h3>Stateless vs. Hindsight Diff</h3>
            <p className="muted">
              Compare generic stateless guesses against memory-backed root-cause diagnoses side by side in a single view.
            </p>
          </div>
          <div className="feature-card">
            <h3>Correction Learning Loop</h3>
            <p className="muted">
              If an old fix becomes outdated, submit a correction—RecallOps retains the update so Hindsight never
              suggests the broken fix again.
            </p>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="landing-section">
        <div className="section-head">
          <span className="pill">Pricing</span>
          <h2>Simple, predictable plans</h2>
        </div>
        <div className="three-col">
          <div className="feature-card">
            <div className="muted">Solo Developer</div>
            <div className="price-tag">$0<span>/mo</span></div>
            <p className="muted">1 Hindsight memory bank, unlimited local log watchers, and webhook triage.</p>
            <button className="btn" style={{ width: '100%', marginTop: 12 }} onClick={onLaunch}>
              Start Free
            </button>
          </div>
          <div className="feature-card" style={{ borderColor: 'var(--green)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Engineering Team</span>
              <span className="pill green">Popular</span>
            </div>
            <div className="price-tag">$49<span>/mo</span></div>
            <p className="muted">Shared team memory banks, Slack post-mortem export, and correction learning.</p>
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} onClick={onLaunch}>
              Open Team Dashboard →
            </button>
          </div>
          <div className="feature-card">
            <div className="muted">Enterprise</div>
            <div className="price-tag">Custom</div>
            <p className="muted">Self-hosted Hindsight clusters, SSO, audit trails, and dedicated SRE support.</p>
            <button className="btn" style={{ width: '100%', marginTop: 12 }} onClick={onLaunch}>
              Try Live Console
            </button>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <span>RecallOps — Incident Memory Copilot</span>
        <div className="row" style={{ gap: 16 }}>
          <a
            href="https://github.com/oggy-and-the-cockroaches/RecallAI"
            target="_blank"
            rel="noopener noreferrer"
            className="nav-link"
          >
            GitHub ↗
          </a>
          <span className="muted">Built with Hindsight (retain · recall · reflect)</span>
        </div>
      </footer>
    </div>
  );
}
