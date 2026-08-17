import { useEffect, useState } from 'react';
import { api, getToken, setToken, getUser, setUser } from './api';
import { Overview } from './components/Overview';
import { IpsTable } from './components/IpsTable';
import { Install } from './components/Install';
import { ShieldHub } from './components/ShieldHub';
import { SpendLeakLogo } from './components/SpendLeakLogo';
import { SuperAdminView } from './components/SuperAdminView';

type Workspace = { id: string; name: string; domain?: string | null; role: string; trackingKey: string; estCpcInr: number };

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

function Login({ onDone }: { onDone: (user?: any) => void }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'otp' | 'forgot' | 'reset'>('login');
  const [f, setF] = useState({ name: '', email: '', password: '', newPassword: '', code: '' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const submitLogin = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.login(f);
      setToken(r.token);
      setUser(r.user);
      onDone(r.user);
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
    try {
      const r = await api.sendSignupOtp({ name: f.name, email: f.email, password: f.password });
      setMode('otp');
      setInfo(`We sent a 6-digit code to ${r.email}. Check inbox and spam.`);
      setF((prev) => ({ ...prev, code: '' }));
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
      setUser(r.user);
      onDone(r.user);
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const sendResetOtp = async () => {
    setBusy(true);
    setErr('');
    setInfo('');
    try {
      await api.sendForgotPasswordOtp({ email: f.email });
      setMode('reset');
      setInfo(`We sent a 6-digit code to ${f.email}. Check inbox and spam.`);
      setF((prev) => ({ ...prev, code: '', newPassword: '' }));
    } catch (e: any) {
      setErr(e.message || 'Could not send reset code');
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.resetPasswordWithOtp({
        email: f.email,
        code: f.code,
        newPassword: f.newPassword,
      });
      setToken(r.token);
      setUser(r.user);
      onDone(r.user);
    } catch (e: any) {
      setErr(e.message || 'Could not reset password');
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'login'
      ? 'Welcome back'
      : mode === 'otp'
        ? 'Verify your email'
        : mode === 'forgot'
          ? 'Reset your password'
          : mode === 'reset'
            ? 'Set new password'
            : 'Create your account';
  const sub =
    mode === 'login'
      ? 'Sign in to your fraud console'
      : mode === 'otp'
        ? `Enter the code we sent to ${f.email}`
        : mode === 'forgot'
          ? 'Enter your email to receive a password reset code'
          : mode === 'reset'
            ? `Enter the 6-digit code sent to ${f.email} and choose a new password`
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

            {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
              <div className="field">
                <label>Email</label>
                <input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@company.com" />
              </div>
            )}

            {(mode === 'login' || mode === 'signup') && (
              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ margin: 0 }}>Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#7C8BFF', fontSize: 12, cursor: 'pointer', padding: 0 }}
                      onClick={() => { setMode('forgot'); setErr(''); setInfo(''); }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="At least 8 characters" />
              </div>
            )}

            {(mode === 'otp' || mode === 'reset') && (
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

            {mode === 'reset' && (
              <div className="field">
                <label>New password</label>
                <input
                  type="password"
                  value={f.newPassword}
                  onChange={(e) => setF({ ...f, newPassword: e.target.value })}
                  placeholder="At least 8 characters"
                />
              </div>
            )}

            {info && <p className="sub" style={{ marginTop: 0, color: '#4ADE9E' }}>{info}</p>}
            {err && <div className="error">{err}</div>}

            <button
              className="primary"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={() => {
                if (mode === 'login') return submitLogin();
                if (mode === 'signup') return sendOtp();
                if (mode === 'forgot') return sendResetOtp();
                if (mode === 'reset') return resetPassword();
                return verifyOtp();
              }}
            >
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'otp'
                    ? 'Verify & create account'
                    : mode === 'forgot'
                      ? 'Send reset code'
                      : mode === 'reset'
                        ? 'Reset password & sign in'
                        : 'Send verification code'}
            </button>

            <div className="auth-switch">
              {mode === 'forgot' || mode === 'reset' ? (
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErr(''); setInfo(''); }}
                >
                  ← Back to Sign in
                </button>
              ) : mode === 'otp' ? (
                <>
                  Wrong email?{' '}
                  <button type="button" onClick={() => { setMode('signup'); setErr(''); setInfo(''); setF({ ...f, code: '' }); }}>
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

function NewWorkspace({
  onCreated,
  onCancel,
}: {
  onCreated: (ws: Workspace) => void;
  onCancel?: () => void;
}) {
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
              const ws = await api.createWorkspace(f);
              onCreated(ws);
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

const WS_KEY = 'sl_workspace_id';
function readSavedWs() {
  try { return localStorage.getItem(WS_KEY) || ''; } catch { return ''; }
}
function saveWs(id: string) {
  try {
    if (id) localStorage.setItem(WS_KEY, id);
    else localStorage.removeItem(WS_KEY);
  } catch { /* ignore */ }
}

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [currentUser, setCurrentUser] = useState(getUser());
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin || currentUser?.email === 'kuchiyaram03@gmail.com');
  const [wss, setWss] = useState<Workspace[] | null>(null);
  const [current, setCurrent] = useState(readSavedWs);
  const [tab, setTab] = useState<'overview' | 'ips' | 'shield' | 'install' | 'settings' | 'superadmin'>('overview');
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [settingsForm, setSettingsForm] = useState({ name: '', domain: '', estCpcInr: 15 });
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');

  const selectWs = (id: string) => {
    setCurrent(id);
    saveWs(id);
    setAdding(false);
    setRenaming(false);
  };

  const load = async (preferId?: string) => {
    const list = await api.workspaces();
    setWss(list);
    const want = preferId || current || readSavedWs();
    if (list.length) {
      const pick = list.find((w: Workspace) => w.id === want)?.id || list[list.length - 1].id;
      selectWs(pick);
    } else {
      selectWs('');
    }
  };
  useEffect(() => { if (authed) load(); }, [authed]);

  if (!authed) return <Login onDone={(u) => { setAuthed(true); if (u) setCurrentUser(u); }} />;
  if (!wss) return <div className="loading">Loading your console…</div>;

  const ws = wss.find((w) => w.id === current);
  const initial = (ws?.name || 'S').slice(0, 1).toUpperCase();
  const canManage = ws?.role === 'OWNER' || ws?.role === 'ADMIN' || isSuperAdmin;

  const titles = {
    overview: { h: 'Dashboard', p: 'Organic vs paid vs fraud for this company.' },
    ips: { h: 'Offending IPs', p: 'Ranked by fraud volume. Block to drop them at ingest.' },
    shield: { h: 'Google & Meta Shield', p: 'Auto-pilot bot protection and campaign exclusion rules.' },
    install: { h: 'Install snippet', p: 'Drop this on every landing page your ads hit.' },
    settings: { h: 'Settings', p: 'Company details, click price, and danger zone.' },
    superadmin: { h: 'Super Admin Control Center', p: 'Platform observability, workspace switching, and super admin access management.' },
  } as const;

  const openSettings = () => {
    if (!ws) return;
    setSettingsForm({
      name: ws.name,
      domain: ws.domain || '',
      estCpcInr: ws.estCpcInr,
    });
    setSettingsMsg('');
    setTab('settings');
    setAdding(false);
    setMenuOpen(false);
    setRenaming(false);
  };

  const doRename = async () => {
    if (!ws || !renameValue.trim() || renameValue.trim() === ws.name) {
      setRenaming(false);
      return;
    }
    await api.renameWorkspace(ws.id, { name: renameValue.trim() });
    setRenaming(false);
    await load(ws.id);
  };

  const saveSettings = async () => {
    if (!ws || !canManage) return;
    setSettingsBusy(true);
    setSettingsMsg('');
    try {
      await api.renameWorkspace(ws.id, {
        name: settingsForm.name.trim(),
        domain: settingsForm.domain.trim(),
        estCpcInr: Number(settingsForm.estCpcInr),
      });
      setSettingsMsg('Saved');
      await load(ws.id);
    } catch (e: any) {
      setSettingsMsg(e.message || 'Could not save');
    } finally {
      setSettingsBusy(false);
    }
  };

  const doDelete = async () => {
    if (!ws || ws.role !== 'OWNER') return;
    const ok = window.confirm(`Delete company "${ws.name}"? This removes its events, blocks, and snippet key. Cannot be undone.`);
    if (!ok) return;
    await api.deleteWorkspace(ws.id);
    setMenuOpen(false);
    setTab('overview');
    await load('');
  };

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
        <button className={`nav-item ${!adding && tab === 'shield' ? 'active' : ''}`} onClick={() => { setTab('shield'); setAdding(false); }}>
          <span>🛡️</span> Google & Meta Shield <span className="chev">›</span>
        </button>
        <button className={`nav-item ${!adding && tab === 'install' ? 'active' : ''}`} onClick={() => { setTab('install'); setAdding(false); }}>
          <span>{'{}'}</span> Install snippet <span className="chev">›</span>
        </button>
        {isSuperAdmin && (
          <button className={`nav-item ${!adding && tab === 'superadmin' ? 'active' : ''}`} onClick={() => { setTab('superadmin'); setAdding(false); }}>
            <span>⚡</span> Super Admin <span className="chev">›</span>
          </button>
        )}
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
            onChange={(e) => selectWs(e.target.value)}
            aria-label="Select company"
          >
            {wss.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
          {ws && <span className="badge role">{ws.role}</span>}
          <span className="badge" style={{ background: 'rgba(61, 255, 154, 0.12)', color: 'var(--organic)', border: '1px solid rgba(61, 255, 154, 0.3)', marginLeft: 6, fontSize: 11, fontWeight: 600 }}>
            🛡️ Auto-Pilot: Active
          </span>
          {isSuperAdmin && (
            <span className="badge" style={{ background: 'rgba(124,139,255,0.2)', color: '#7C8BFF', fontWeight: 700, border: '1px solid rgba(124,139,255,0.4)', marginLeft: 6 }}>
              ⚡ SUPER ADMIN
            </span>
          )}
          <div className="spacer" />
          <button className="avatar-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Account menu">
            {initial}
          </button>
          {menuOpen && (
            <div className="menu" onMouseLeave={() => { if (!renaming) setMenuOpen(false); }}>
              <div className="menu-head">
                <div className="menu-head-row">
                  {renaming && ws ? (
                    <input
                      className="menu-inline-input"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                      aria-label="Company name"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') doRename();
                        if (e.key === 'Escape') setRenaming(false);
                      }}
                      onBlur={() => { void doRename(); }}
                    />
                  ) : (
                    <strong>{ws?.name || 'Workspace'}</strong>
                  )}
                  {ws && canManage && !renaming && (
                    <button
                      type="button"
                      className="menu-edit-icon"
                      title="Rename"
                      aria-label="Rename company"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenameValue(ws.name);
                        setRenaming(true);
                      }}
                    >
                      ✎
                    </button>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => { setAdding(true); setMenuOpen(false); setRenaming(false); }}>
                Add company
              </button>
              <button type="button" onClick={openSettings} disabled={!ws}>
                Settings
              </button>
              {isSuperAdmin && (
                <button type="button" onClick={() => { setTab('superadmin'); setAdding(false); setMenuOpen(false); }}>
                  Super Admin Panel
                </button>
              )}
              <button
                type="button"
                className="danger"
                onClick={() => { setToken(null); setUser(null); setCurrentUser(null); setAuthed(false); setMenuOpen(false); }}
              >
                Sign out
              </button>
            </div>
          )}
        </header>

        <main className="page">
          {adding || (!ws && tab !== 'superadmin') ? (
            <NewWorkspace
              onCreated={(created) => {
                setAdding(false);
                load(created.id);
              }}
              onCancel={wss.length ? () => setAdding(false) : undefined}
            />
          ) : (
            <>
              <div className="page-head">
                <h1>{titles[tab].h}</h1>
                <p>{titles[tab].p}</p>
              </div>
              {tab === 'overview' ? (
                <Overview workspaceId={ws?.id || ''} />
              ) : tab === 'ips' ? (
                <IpsTable workspaceId={ws?.id || ''} />
              ) : tab === 'shield' ? (
                <ShieldHub workspace={ws} onSave={() => load(ws?.id)} />
              ) : tab === 'install' ? (
                <Install trackingKey={ws?.trackingKey || ''} />
              ) : tab === 'superadmin' && isSuperAdmin ? (
                <SuperAdminView />
              ) : (
                <div className="card settings-card">
                  <h2>Company details</h2>
                  <div className="field">
                    <label>Company name</label>
                    <input
                      value={settingsForm.name}
                      disabled={!canManage}
                      onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Website</label>
                    <input
                      value={settingsForm.domain}
                      disabled={!canManage}
                      placeholder="https://company.in"
                      onChange={(e) => setSettingsForm({ ...settingsForm, domain: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Avg cost per click (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={settingsForm.estCpcInr}
                      disabled={!canManage}
                      onChange={(e) => setSettingsForm({ ...settingsForm, estCpcInr: Number(e.target.value) })}
                    />
                  </div>
                  <div className="field">
                    <label>Tracking key</label>
                    <input value={ws?.trackingKey || ''} readOnly className="mono" />
                  </div>
                  <div className="field">
                    <label>Your role</label>
                    <input value={ws?.role || ''} readOnly />
                  </div>
                  {canManage && (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <button className="primary" disabled={settingsBusy || !settingsForm.name.trim()} onClick={saveSettings}>
                        {settingsBusy ? 'Saving…' : 'Save changes'}
                      </button>
                      {settingsMsg && <span className="settings-msg">{settingsMsg}</span>}
                    </div>
                  )}
                  {ws?.role === 'OWNER' && (
                    <div className="danger-zone">
                      <h3>Danger zone</h3>
                      <p>Delete this company and all its events, blocked IPs, and tracking data.</p>
                      <button type="button" className="danger-outline" onClick={doDelete}>
                        Delete company
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

