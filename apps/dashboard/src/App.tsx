import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { Overview } from './components/Overview';
import { IpsTable } from './components/IpsTable';
import { Install } from './components/Install';

type Workspace = { id: string; name: string; role: string; trackingKey: string; estCpcInr: number };

function Brand({ size = 'default' }: { size?: 'default' | 'hero' }) {
  return (
    <div className={`brand-row ${size === 'hero' ? 'brand-hero' : ''}`}>
      <div className="brand-mark" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path d="M9 1.5L16.5 9L9 16.5L1.5 9L9 1.5Z" fill="currentColor" />
        </svg>
      </div>
      <div className="brand-text">
        <strong>SpendLeak</strong>
        {size !== 'hero' && <span>Ad fraud console</span>}
      </div>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async () => {
    try {
      const r = mode === 'login' ? await api.login(f) : await api.signup(f);
      setToken(r.token);
      onDone();
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    }
  };
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <Brand size="hero" />
      </header>
      <div className="auth-body">
        <section className="auth-marketing">
          <div className="auth-badge">Ad spend protection</div>
          <h1>Stop the <span>silent leak</span> in your ads.</h1>
          <p className="lead">
            Multi-tenant fraud detection for SMB advertisers. See organic vs verified-paid vs fraud —
            and block the IPs draining your budget.
          </p>
          <div className="auth-stats">
            <div><strong>0–100</strong><span>fraud score</span></div>
            <div><strong>&lt;2KB</strong><span>tracking snippet</span></div>
            <div><strong>1-click</strong><span>IP blocking</span></div>
          </div>
          <div className="auth-connects">Works with</div>
          <div className="auth-connects-row">
            <span>Google Ads</span>
            <span>Meta</span>
            <span>Microsoft Ads</span>
            <span>TikTok</span>
          </div>
        </section>
        <section className="auth-panel">
          <div className="auth-card">
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="sub">
              {mode === 'login'
                ? 'Sign in to your fraud console'
                : 'Add companies, drop the snippet, catch the leak'}
            </p>
            {mode === 'signup' && (
              <div className="field">
                <label>Full name</label>
                <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Your name" />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@company.com" />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="••••••••" />
            </div>
            {err && <div className="error">{err}</div>}
            <button className="primary" style={{ width: '100%' }} onClick={submit}>
              {mode === 'login' ? 'Sign in' : 'Get started'}
            </button>
            <div className="auth-switch">
              {mode === 'login' ? 'No account? ' : 'Have an account? '}
              <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }}>
                {mode === 'login' ? 'Sign up' : 'Sign in'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function NewWorkspace({ onCreated, onCancel }: { onCreated: () => void; onCancel?: () => void }) {
  const [f, setF] = useState({ name: '', domain: '', estCpcInr: 15 });
  const [busy, setBusy] = useState(false);
  return (
    <div className="card panel-form">
      <div className="page-head">
        <h1 style={{ fontSize: 22 }}>Add a company</h1>
        <p>Each company gets its own workspace, snippet, and fraud dashboard.</p>
      </div>
      <div className="field">
        <label>Company name</label>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Acme Ads" />
      </div>
      <div className="field">
        <label>Website (optional)</label>
        <input value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="https://acme.in" />
      </div>
      <div className="field">
        <label>Avg cost per click (₹)</label>
        <input type="number" value={f.estCpcInr} onChange={(e) => setF({ ...f, estCpcInr: Number(e.target.value) })} />
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button
          className="primary"
          disabled={busy || !f.name.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await api.createWorkspace(f);
              onCreated();
            } finally {
              setBusy(false);
            }
          }}
        >
          Create workspace
        </button>
        {onCancel && <button className="ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [wss, setWss] = useState<Workspace[] | null>(null);
  const [current, setCurrent] = useState('');
  const [tab, setTab] = useState<'overview' | 'ips' | 'install'>('overview');
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = async () => {
    const list = await api.workspaces();
    setWss(list);
    if (list.length && !list.find((w: Workspace) => w.id === current)) setCurrent(list[0].id);
  };
  useEffect(() => { if (authed) load(); }, [authed]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  if (!wss) return <div className="loading">Loading your console…</div>;

  const ws = wss.find((w) => w.id === current);
  const initial = (ws?.name || 'S').slice(0, 1).toUpperCase();

  const titles = {
    overview: { h: 'Dashboard', p: 'Organic vs paid vs fraud for this company.' },
    ips: { h: 'Offending IPs', p: 'Ranked by fraud volume. Block to drop them at ingest.' },
    install: { h: 'Install snippet', p: 'Drop this on every landing page your ads hit.' },
  } as const;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <button className={`nav-item ${!adding && tab === 'overview' ? 'active' : ''}`} onClick={() => { setTab('overview'); setAdding(false); }}>
          <span>▣</span> Dashboard <span className="chev">›</span>
        </button>
        <button className={`nav-item ${!adding && tab === 'ips' ? 'active' : ''}`} onClick={() => { setTab('ips'); setAdding(false); }}>
          <span>◎</span> Offending IPs <span className="chev">›</span>
        </button>
        <button className={`nav-item ${!adding && tab === 'install' ? 'active' : ''}`} onClick={() => { setTab('install'); setAdding(false); }}>
          <span>{'{}'}</span> Install snippet <span className="chev">›</span>
        </button>
        <div className="sidebar-foot">
          <button className="nav-item" onClick={() => setAdding(true)}>
            <span>＋</span> Add company
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <select
            className="top-select"
            value={current}
            onChange={(e) => { setCurrent(e.target.value); setAdding(false); }}
            aria-label="Select company"
          >
            {wss.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
          {ws && <span className="badge role">{ws.role}</span>}
          <div className="spacer" />
          <button className="avatar-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Account menu">
            {initial}
          </button>
          {menuOpen && (
            <div className="menu" onMouseLeave={() => setMenuOpen(false)}>
              <div className="menu-head">
                <strong>{ws?.name || 'Workspace'}</strong>
                <span>{ws ? `${ws.role} · ₹${ws.estCpcInr}/click` : 'No company yet'}</span>
              </div>
              <button type="button" onClick={() => { setAdding(true); setMenuOpen(false); }}>Add company</button>
              <button
                type="button"
                className="danger"
                onClick={() => { setToken(null); setAuthed(false); setMenuOpen(false); }}
              >
                Sign out
              </button>
            </div>
          )}
        </header>

        <main className="page">
          {adding || !ws ? (
            <NewWorkspace onCreated={() => { setAdding(false); load(); }} onCancel={wss.length ? () => setAdding(false) : undefined} />
          ) : (
            <>
              <div className="page-head">
                <h1>{titles[tab].h}</h1>
                <p>{titles[tab].p}</p>
              </div>
              {tab === 'overview' ? (
                <Overview workspaceId={ws.id} />
              ) : tab === 'ips' ? (
                <IpsTable workspaceId={ws.id} />
              ) : (
                <Install trackingKey={ws.trackingKey} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
