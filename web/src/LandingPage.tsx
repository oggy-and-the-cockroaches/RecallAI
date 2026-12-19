import React from 'react';

const GITHUB_URL = 'https://github.com/oggy-and-the-cockroaches/RecallAI';

function GitHubIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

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
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
          >
            <GitHubIcon size={15} />
            <span>GitHub</span>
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
        <div className="row" style={{ justifyContent: 'center', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ padding: '11px 22px', fontSize: 14 }} onClick={onLaunch}>
            Launch SRE Dashboard →
          </button>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{ padding: '11px 20px', fontSize: 14, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <GitHubIcon size={16} />
            <span>View on GitHub ↗</span>
          </a>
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
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-link"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <GitHubIcon size={14} />
            <span>oggy-and-the-cockroaches/RecallAI</span>
          </a>
          <span className="muted">Built with Hindsight (retain · recall · reflect)</span>
        </div>
      </footer>
    </div>
  );
}
