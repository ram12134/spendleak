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

  const exportGoogleDisputeCsv = () => {
    if (!rows.length) return;
    const headers = ['IP Address', 'Total Clicks', 'Fraud Clicks', 'Avg Risk Score (0-100)', 'Last Seen (UTC)', 'Dispute Reason', 'Recommended Action'];
    const csvRows = rows.map((r) => [
      r.ip,
      r.events,
      r.fraudEvents,
      r.avgScore,
      new Date(r.lastSeen).toISOString(),
      r.avgScore >= 70 ? 'High Confidence Bot Farm / Headless Automation' : 'Abnormal Click Velocity & Suspicious Fingerprint',
      'Refund & IP Campaign Exclusion',
    ]);

    const csvContent = [headers.join(','), ...csvRows.map((e) => e.map((val) => `"${val}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `google_ads_invalid_clicks_dispute_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const blockedCount = rows.filter((r) => r.blocked).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="badge" style={{ background: 'rgba(255, 107, 122, 0.15)', color: 'var(--leak)', border: '1px solid rgba(255, 107, 122, 0.3)' }}>
            {rows.length} Offending IPs
          </span>
          <span className="badge" style={{ background: 'rgba(61, 255, 154, 0.12)', color: 'var(--organic)', border: '1px solid rgba(61, 255, 154, 0.3)' }}>
            {blockedCount} Active Blocked
          </span>
        </div>
        {rows.length > 0 && (
          <button
            className="ghost"
            onClick={exportGoogleDisputeCsv}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}
            title="Download formatted dispute CSV to submit to Google Ads Click Quality support"
          >
            <span>📥</span> Download Google Ads Dispute CSV
          </button>
        )}
      </div>

      <div className="card">
        {rows.length === 0 ? (
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            No offending IPs yet. Once the tracking snippet is live, repeat offenders and bot farms will automatically rank here.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>IP Address</th>
                  <th>Total Events</th>
                  <th>Fraud Clicks</th>
                  <th>Avg Risk Score</th>
                  <th>Last Seen</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.ip}>
                    <td className="mono" style={{ fontWeight: 600 }}>{r.ip}</td>
                    <td>{r.events}</td>
                    <td style={{ color: 'var(--leak)', fontWeight: 700 }}>{r.fraudEvents}</td>
                    <td>
                      <span className="mono" style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: r.avgScore >= 70 ? 'rgba(255, 107, 122, 0.15)' : 'rgba(251, 191, 36, 0.15)',
                        color: r.avgScore >= 70 ? 'var(--leak)' : 'var(--warn)',
                        fontWeight: 700,
                      }}>
                        {r.avgScore} / 100
                      </span>
                    </td>
                    <td style={{ color: 'var(--muted)', fontSize: 12 }}>{new Date(r.lastSeen).toLocaleString('en-IN')}</td>
                    <td>
                      {r.blocked ? (
                        <span className="badge" style={{ background: 'rgba(255, 107, 122, 0.15)', color: 'var(--leak)' }}>
                          BLOCKED AT INGEST
                        </span>
                      ) : (
                        <span className="badge" style={{ background: 'rgba(251, 191, 36, 0.12)', color: 'var(--warn)' }}>
                          MONITORING
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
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
    </div>
  );
}
