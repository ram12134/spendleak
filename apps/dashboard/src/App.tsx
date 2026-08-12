import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { Overview } from './components/Overview';
import { IpsTable } from './components/IpsTable';
import { Install } from './components/Install';

type Workspace = { id: string; name: string; role: string; trackingKey: string; estCpcInr: number };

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
      setErr(e.message);
    }
  };
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <h2>Spend<em style={{ color: 'var(--leak)', fontStyle: 'normal' }}>Leak</em></h2>
        <p style={{ color: 'var(--muted)' }}>Find where your ad money leaks.</p>
        {mode === 'signup' && (
          <input placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        )}
        <input placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input placeholder="Password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        {err && <div className="error">{err}</div>}
        <button className="primary" style={{ width: '100%' }} onClick={submit}>
          {mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <button style={{ width: '100%', marginTop: 8, border: 'none' }} onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
      </div>
    </div>
  );
}

function NewWorkspace({ onCreated }: { onCreated: () => void }) {
  const [f, setF] = useState({ name: '', domain: '', estCpcInr: 15 });
  return (
    <div className="card" style={{ maxWidth: 420, margin: '40px auto' }}>
      <h3>Add a company</h3>
      <p style={{ color: 'var(--muted)' }}>Each company gets its own workspace, tracking snippet and dashboard.</p>
      <input placeholder="Company name" className="mono" style={{ width: '100%', margin: '6px 0', padding: 9 }}
        value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input placeholder="Website (optional)" style={{ width: '100%', margin: '6px 0', padding: 9 }}
        value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} />
      <input placeholder="Avg cost per click (₹)" type="number" style={{ width: '100%', margin: '6px 0 12px', padding: 9 }}
        value={f.estCpcInr} onChange={(e) => setF({ ...f, estCpcInr: Number(e.target.value) })} />
      <button className="primary" onClick={async () => { await api.createWorkspace(f); onCreated(); }}>
        Create workspace
      </button>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [wss, setWss] = useState<Workspace[] | null>(null);
  const [current, setCurrent] = useState<string>('');
  const [tab, setTab] = useState<'overview' | 'ips' | 'install'>('overview');
  const [adding, setAdding] = useState(false);

  const load = async () => {
    const list = await api.workspaces();
    setWss(list);
    if (list.length && !list.find((w: Workspace) => w.id === current)) setCurrent(list[0].id);
  };
  useEffect(() => { if (authed) load(); }, [authed]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  if (!wss) return <div className="page">Loading…</div>;

  const ws = wss.find((w) => w.id === current);

  return (
    <>
      <div className="topbar">
        <span className="brand">Spend<em>Leak</em></span>
        <div className="ws-switch">
          <select value={current} onChange={(e) => { setCurrent(e.target.value); setAdding(false); }}>
            {wss.map((w) => (
              <option key={w.id} value={w.id}>{w.name} · {w.role.toLowerCase()}</option>
            ))}
          </select>
          <button onClick={() => setAdding(true)}>+ Add company</button>
        </div>
        <div className="spacer" />
        <button onClick={() => { setToken(null); setAuthed(false); }}>Log out</button>
      </div>
      {!adding && ws && (
        <div className="tabs">
          <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button>
          <button className={tab === 'ips' ? 'active' : ''} onClick={() => setTab('ips')}>Offending IPs</button>
          <button className={tab === 'install' ? 'active' : ''} onClick={() => setTab('install')}>Install snippet</button>
        </div>
      )}
      <div className="page">
        {adding || !ws ? (
          <NewWorkspace onCreated={() => { setAdding(false); load(); }} />
        ) : tab === 'overview' ? (
          <Overview workspaceId={ws.id} />
        ) : tab === 'ips' ? (
          <IpsTable workspaceId={ws.id} />
        ) : (
          <Install trackingKey={ws.trackingKey} />
        )}
      </div>
    </>
  );
}
