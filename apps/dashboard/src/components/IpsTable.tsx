import { useEffect, useState } from 'react';
import { api } from '../api';

export function IpsTable({ workspaceId }: { workspaceId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api.offendingIps(workspaceId).then(setRows);
  useEffect(() => { load(); }, [workspaceId]);

  const toggle = async (r: any) => {
    if (r.blocked) await api.unblockIp(workspaceId, r.ip);
    else await api.blockIp(workspaceId, r.ip, `avg score ${r.avgScore}, ${r.fraudEvents} fraud events`);
    load();
  };

  return (
    <div className="card">
      {rows.length === 0 ? (
        <p style={{ color: 'var(--muted)', margin: 0 }}>
          No offending IPs yet. Once the snippet is live, repeat offenders show up here.
        </p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>IP</th>
                <th>Events</th>
                <th>Fraud</th>
                <th>Avg score</th>
                <th>Last seen</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.ip}>
                  <td className="mono">{r.ip}</td>
                  <td>{r.events}</td>
                  <td style={{ color: 'var(--leak)', fontWeight: 700 }}>{r.fraudEvents}</td>
                  <td className="mono">{r.avgScore}</td>
                  <td style={{ color: 'var(--muted)' }}>{new Date(r.lastSeen).toLocaleString('en-IN')}</td>
                  <td>
                    <button className={r.blocked ? 'ghost' : 'danger-outline'} onClick={() => toggle(r)}>
                      {r.blocked ? 'Unblock' : 'Block IP'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
