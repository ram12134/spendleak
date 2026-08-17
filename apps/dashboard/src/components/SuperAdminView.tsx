import { useEffect, useState } from 'react';
import { api } from '../api';

type UserItem = {
  id: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  createdAt: string;
  workspaceCount: number;
};

type OverviewData = {
  totalUsers: number;
  totalWorkspaces: number;
  totalEvents: number;
  fraudEvents: number;
};

export function SuperAdminView() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const [uList, ov] = await Promise.all([
        api.superAdminUsers(),
        api.superAdminOverview(),
      ]);
      setUsers(uList);
      setOverview(ov);
    } catch (e: any) {
      setErr(e.message || 'Failed to load Super Admin panel data');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleGrant = async () => {
    if (!newEmail.trim()) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await api.grantSuperAdmin(newEmail.trim());
      setMsg(`Granted Super Admin status to ${newEmail.trim()}`);
      setNewEmail('');
      await load();
    } catch (e: any) {
      setErr(e.message || 'Could not grant Super Admin status');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (email: string) => {
    if (!window.confirm(`Revoke Super Admin status from ${email}?`)) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await api.revokeSuperAdmin(email);
      setMsg(`Revoked Super Admin status from ${email}`);
      await load();
    } catch (e: any) {
      setErr(e.message || 'Could not revoke Super Admin status');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="super-admin-view" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {overview && (
        <div className="grid-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <div className="card metric-card">
            <span className="metric-label">TOTAL PLATFORM USERS</span>
            <strong className="metric-value">{overview.totalUsers}</strong>
          </div>
          <div className="card metric-card">
            <span className="metric-label">TOTAL WORKSPACES</span>
            <strong className="metric-value">{overview.totalWorkspaces}</strong>
          </div>
          <div className="card metric-card">
            <span className="metric-label">TOTAL TRAFFIC EVENTS</span>
            <strong className="metric-value">{overview.totalEvents}</strong>
          </div>
          <div className="card metric-card">
            <span className="metric-label">FRAUD EVENTS DETECTED</span>
            <strong className="metric-value" style={{ color: '#F26D6D' }}>{overview.fraudEvents}</strong>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Grant Super Admin Access</h3>
        <p className="sub" style={{ fontSize: 13, color: '#939AA8', marginBottom: 16 }}>
          Super Admins can view any workspace, inspect telemetry operations, and manage platform permissions.
        </p>

        <div style={{ display: 'flex', gap: 12, maxWidth: 500 }}>
          <input
            type="email"
            placeholder="Enter user email (e.g. user@company.com)"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            style={{ flex: 1, padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.15)', background: '#0A0B0F', color: '#fff' }}
          />
          <button
            className="primary"
            disabled={busy || !newEmail.trim()}
            onClick={handleGrant}
            style={{ padding: '10px 18px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}
          >
            {busy ? 'Granting…' : 'Add Super Admin'}
          </button>
        </div>

        {msg && <div style={{ color: '#4ADE9E', fontSize: 13, marginTop: 12 }}>{msg}</div>}
        {err && <div style={{ color: '#F26D6D', fontSize: 13, marginTop: 12 }}>{err}</div>}
      </div>

      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Registered Users & Access Roles</h3>
        
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left', color: '#6A7180' }}>
                <th style={{ padding: '10px 12px' }}>USER</th>
                <th style={{ padding: '10px 12px' }}>EMAIL</th>
                <th style={{ padding: '10px 12px' }}>WORKSPACES</th>
                <th style={{ padding: '10px 12px' }}>ROLE</th>
                <th style={{ padding: '10px 12px' }}>REGISTERED</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '12px', fontWeight: 600 }}>{u.name}</td>
                  <td style={{ padding: '12px', color: '#939AA8' }}>{u.email}</td>
                  <td style={{ padding: '12px', color: '#939AA8' }}>{u.workspaceCount}</td>
                  <td style={{ padding: '12px' }}>
                    {u.isSuperAdmin ? (
                      <span style={{ padding: '4px 10px', borderRadius: 20, background: 'rgba(124, 139, 255, 0.2)', color: '#7C8BFF', fontWeight: 700, fontSize: 11 }}>
                        SUPER ADMIN
                      </span>
                    ) : (
                      <span style={{ padding: '4px 10px', borderRadius: 20, background: 'rgba(255, 255, 255, 0.08)', color: '#939AA8', fontSize: 11 }}>
                        STANDARD USER
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px', color: '#6A7180', fontSize: 12 }}>
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td style={{ padding: '12px', textAlign: 'right' }}>
                    {u.isSuperAdmin ? (
                      u.email === 'kuchiyaram03@gmail.com' ? (
                        <span style={{ fontSize: 12, color: '#6A7180' }}>Primary Admin</span>
                      ) : (
                        <button
                          onClick={() => handleRevoke(u.email)}
                          style={{ background: 'transparent', border: '1px solid rgba(242,109,109,0.3)', color: '#F26D6D', padding: '5px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
                        >
                          Revoke Access
                        </button>
                      )
                    ) : (
                      <button
                        onClick={() => { setNewEmail(u.email); handleGrant(); }}
                        style={{ background: 'transparent', border: '1px solid rgba(124,139,255,0.3)', color: '#7C8BFF', padding: '5px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
                      >
                        Make Super Admin
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
