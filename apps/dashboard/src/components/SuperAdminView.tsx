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
    <div className="super-admin-view" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {overview && (
        <div className="grid">
          <div className="card">
            <div className="label">Total Platform Users</div>
            <div className="big">{overview.totalUsers.toLocaleString()}</div>
            <div className="hint">Registered across platform</div>
          </div>
          <div className="card">
            <div className="label">Total Workspaces</div>
            <div className="big">{overview.totalWorkspaces.toLocaleString()}</div>
            <div className="hint">Active company accounts</div>
          </div>
          <div className="card">
            <div className="label">Total Traffic Events</div>
            <div className="big">{overview.totalEvents.toLocaleString()}</div>
            <div className="hint">Telemetry clicks captured</div>
          </div>
          <div className="card">
            <div className="label">Fraud Events Detected</div>
            <div className="big" style={{ color: 'var(--leak)' }}>{overview.fraudEvents.toLocaleString()}</div>
            <div className="hint">Blocked or flagged clicks</div>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 22 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 6px' }}>Grant Super Admin Access</h3>
        <p className="sub" style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 16px' }}>
          Super Admins can view any workspace, inspect telemetry operations, and manage platform permissions.
        </p>

        <div style={{ display: 'flex', gap: 12, maxWidth: 520 }}>
          <input
            type="email"
            placeholder="Enter user email (e.g. user@company.com)"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            style={{ flex: 1 }}
          />
          <button
            className="primary"
            disabled={busy || !newEmail.trim()}
            onClick={handleGrant}
          >
            {busy ? 'Granting…' : 'Add Super Admin'}
          </button>
        </div>

        {msg && <div style={{ color: 'var(--accent)', fontSize: 13, marginTop: 12 }}>{msg}</div>}
        {err && <div className="error" style={{ marginTop: 12 }}>{err}</div>}
      </div>

      <div className="card" style={{ padding: 22 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px' }}>Registered Users & Access Roles</h3>
        
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Workspaces</th>
                <th>Role</th>
                <th>Registered</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 600 }}>{u.name}</td>
                  <td style={{ color: 'var(--muted)' }}>{u.email}</td>
                  <td>{u.workspaceCount}</td>
                  <td>
                    {u.isSuperAdmin ? (
                      <span className="badge" style={{ background: 'rgba(124, 139, 255, 0.2)', color: '#7C8BFF', border: '1px solid rgba(124, 139, 255, 0.4)' }}>
                        SUPER ADMIN
                      </span>
                    ) : (
                      <span className="badge" style={{ background: 'rgba(255, 255, 255, 0.08)', color: 'var(--muted)' }}>
                        STANDARD USER
                      </span>
                    )}
                  </td>
                  <td style={{ color: 'var(--muted)', fontSize: 12 }}>
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {u.isSuperAdmin ? (
                      u.email === 'kuchiyaram03@gmail.com' ? (
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>Primary Admin</span>
                      ) : (
                        <button
                          className="danger-outline"
                          onClick={() => handleRevoke(u.email)}
                        >
                          Revoke Access
                        </button>
                      )
                    ) : (
                      <button
                        className="ghost"
                        onClick={() => { setNewEmail(u.email); handleGrant(); }}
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
