import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { Overview } from './components/Overview';
import { IpsTable } from './components/IpsTable';
import { Install } from './components/Install';
import { SpendLeakLogo } from './components/SpendLeakLogo';

type Workspace = { id: string; name: string; role: string; trackingKey: string; estCpcInr: number };

function Brand({ size = 'default' }: { size?: 'default' | 'hero' }) {
  const mark = size === 'hero' ? 48 : 32;
  return (
    <div className={`brand-row ${size === 'hero' ? 'brand-hero' : ''}`}>
      <div className="brand-mark" aria-hidden>
        <SpendLeakLogo size={mark} />
      </div>
      <div className="brand-text">
        <strong>SpendLeak</strong>
        {size !== 'hero' && <span>Ad fraud console</span>}
      </div>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'otp'>('login');
  const [f, setF] = useState({ name: '', email: '', password: '', code: '' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [devOtp, setDevOtp] = useState('');

  const submitLogin = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.login(f);
      setToken(r.token);
      onDone();
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setBusy(true);
    setErr('');
    setInfo('');
    setDevOtp('');
    try {
      const r = await api.sendSignupOtp({ name: f.name, email: f.email, password: f.password });
      setMode('otp');
      setInfo(r.delivered
        ? `We sent a 6-digit code to ${r.email}`
        : `Couldn’t deliver email yet — use the code shown below (also check spam).`);
      if (r.devOtp) {
        setDevOtp(r.devOtp);
        setF((prev) => ({ ...prev, code: r.devOtp }));
      }
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.verifySignup({ email: f.email, code: f.code });
      setToken(r.token);
      onDone();
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'login' ? 'Welcome back' : mode === 'otp' ? 'Verify your email' : 'Create your account';
  const sub =
    mode === 'login'
      ? 'Sign in to your fraud console'
      : mode === 'otp'
        ? `Enter the code we sent to ${f.email}`
        : 'Add companies, drop the snippet, catch the leak';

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
            <h2>{title}</h2>
            <p className="sub">{sub}</p>
            {mode === 'signup' && (
              <div className="field">
                <label>Full name</label>
                <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Your name" />
              </div>
            )}
            {mode !== 'otp' && (
              <>
                <div className="field">
                  <label>Email</label>
                  <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@company.com" />
                </div>
                <div className="field">
                  <label>Password</label>
                  <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="At least 8 characters" />
                </div>
              </>
            )}
            {mode === 'otp' && (
              <div className="field">
                <label>Verification code</label>
                <input
                  value={f.code}
                  onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  placeholder="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
            )}
            {info && <p className="sub" style={{ marginTop: 0 }}>{info}</p>}
            {devOtp && (
              <p className="sub" style={{ marginTop: 0 }}>
                Preview code: <span className="mono">{devOtp}</span>
              </p>
            )}
            {err && <div className="error">{err}</div>}
            <button
              className="primary"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={() => {
                if (mode === 'login') return submitLogin();
                if (mode === 'signup') return sendOtp();
                return verifyOtp();
              }}
            >
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'otp'
                    ? 'Verify & create account'
                    : 'Send verification code'}
            </button>
            <div className="auth-switch">
              {mode === 'otp' ? (
                <>
                  Wrong email?{' '}
                  <button type="button" onClick={() => { setMode('signup'); setErr(''); setInfo(''); setDevOtp(''); setF({ ...f, code: '' }); }}>
                    Go back
                  </button>
                  {' · '}
                  <button type="button" disabled={busy} onClick={sendOtp}>Resend code</button>
                </>
              ) : (
                <>
                  {mode === 'login' ? 'No account? ' : 'Have an account? '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'signup' : 'login');
                      setErr('');
                      setInfo('');
                      setDevOtp('');
                    }}
                  >
                    {mode === 'login' ? 'Sign up' : 'Sign in'}
                  </button>
                </>
              )}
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
