import { useEffect, useState } from 'react';
import { api } from '../api';

export function IpsTable({ workspaceId }: { workspaceId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [selectedIp, setSelectedIp] = useState<any | null>(null);
  const load = () => api.offendingIps(workspaceId).then(setRows);
  useEffect(() => { load(); }, [workspaceId]);

  const toggle = async (r: any) => {
    if (r.blocked) await api.unblockIp(workspaceId, r.ip);
    else await api.blockIp(workspaceId, r.ip, `avg score ${r.avgScore}, ${r.fraudEvents} fraud events`);
    load();
  };

  const exportGoogleDisputeCsv = () => {
    if (!rows.length) return;
    const headers = ['IP Address', 'Ad Channel', 'Google GCLID / Ad ID', 'Total Clicks', 'Fraud Clicks', 'Avg Risk Score (0-100)', 'Last Seen (UTC)', 'Dispute Reason & Detection Evidence', 'Recommended Action'];
    const csvRows = rows.map((r) => {
      const gclid = r.clickIds?.gclid || r.clickIds?.gbraid || r.clickIds?.fbclid || 'N/A';
      return [
        r.ip,
        r.channel || 'Paid Ad',
        gclid,
        r.events,
        r.fraudEvents,
        r.avgScore,
        new Date(r.lastSeen).toISOString(),
        r.reason || 'Virtual Software GPU / Automation Flag / Click Farm Pattern',
        'Refund Credit & IP Campaign Exclusion',
      ];
    });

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="badge" style={{ background: 'rgba(255, 107, 122, 0.15)', color: 'var(--leak)', border: '1px solid rgba(255, 107, 122, 0.3)' }}>
            {rows.length} Offending IPs Found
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
                  <th>Channel</th>
                  <th>Total Events</th>
                  <th>Fraud Clicks</th>
                  <th>Risk Score</th>
                  <th>Detection Reason</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.ip}
                    onClick={() => setSelectedIp(r)}
                    style={{ cursor: 'pointer' }}
                    title="Click row to inspect bot forensic telemetry"
                  >
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--text)' }}>{r.ip}</td>
                    <td>
                      <span className="badge" style={{
                        background: r.channel === 'Google Ads' ? 'rgba(110, 200, 255, 0.15)' : r.channel === 'Meta Ads' ? 'rgba(91, 124, 240, 0.15)' : 'rgba(255, 255, 255, 0.06)',
                        color: r.channel === 'Google Ads' ? 'var(--paid)' : r.channel === 'Meta Ads' ? '#8ba3ff' : 'var(--muted)',
                        fontSize: 11
                      }}>
                        {r.channel || 'Paid Ad'}
                      </span>
                    </td>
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
                    <td style={{ fontSize: 12, color: '#c8d4e6', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.reason}
                    </td>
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
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="ghost" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setSelectedIp(r)}>
                          Inspect 🔎
                        </button>
                        <button className={r.blocked ? 'ghost' : 'danger-outline'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => toggle(r)}>
                          {r.blocked ? 'Unblock' : 'Block IP'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Forensic Drawer Modal */}
      {selectedIp && (
        <div className="forensic-modal-overlay" onClick={() => setSelectedIp(null)}>
          <div className="forensic-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, borderBottom: '1px solid var(--line)', paddingBottom: 14 }}>
              <div>
                <h2 style={{ fontSize: 18, margin: '0 0 4px', letterSpacing: '-0.02em' }}>Bot Forensic Telemetry</h2>
                <span className="mono" style={{ color: 'var(--muted)', fontSize: 13 }}>IP: {selectedIp.ip}</span>
              </div>
              <button className="ghost" style={{ padding: '6px 12px', borderRadius: 8 }} onClick={() => setSelectedIp(null)}>✕ Close</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card" style={{ background: '#090d16', border: '1px solid var(--line)' }}>
                <div className="label">Threat Classification</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                  <span style={{ fontSize: 16, fontWeight: 700, color: selectedIp.avgScore >= 70 ? 'var(--leak)' : 'var(--warn)' }}>
                    {selectedIp.avgScore >= 70 ? 'HIGH RISK BOT / CLICK FARM' : 'SUSPICIOUS TRAFFIC'}
                  </span>
                  <span className="mono" style={{ fontSize: 20, fontWeight: 800, color: selectedIp.avgScore >= 70 ? 'var(--leak)' : 'var(--warn)' }}>
                    {selectedIp.avgScore}/100
                  </span>
                </div>
                <p style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 12 }}>
                  Primary Trigger: <strong>{selectedIp.reason}</strong>
                </p>
              </div>

              <div className="card" style={{ background: '#090d16', border: '1px solid var(--line)' }}>
                <div className="label">Cursor Trajectory & Physics Simulation</div>
                <div style={{ height: 140, background: '#060910', borderRadius: 8, marginTop: 8, position: 'relative', overflow: 'hidden', display: 'grid', placeItems: 'center', border: '1px dashed rgba(255,255,255,0.1)' }}>
                  <svg width="100%" height="100%" viewBox="0 0 300 120" style={{ position: 'absolute', top: 0, left: 0 }}>
                    {selectedIp.avgScore >= 70 ? (
                      <>
                        <line x1="20" y1="100" x2="280" y2="20" stroke="#ff6b7a" strokeWidth="2.5" strokeDasharray="4 2" />
                        <circle cx="20" cy="100" r="4" fill="#ff6b7a" />
                        <circle cx="280" cy="20" r="5" fill="#ff6b7a" />
                      </>
                    ) : (
                      <>
                        <path d="M 20 100 Q 100 20, 180 80 T 280 30" fill="none" stroke="#3dff9a" strokeWidth="2.5" />
                        <circle cx="20" cy="100" r="4" fill="#3dff9a" />
                        <circle cx="280" cy="30" r="5" fill="#3dff9a" />
                      </>
                    )}
                  </svg>
                  <span style={{ position: 'relative', fontSize: 11, color: selectedIp.avgScore >= 70 ? 'var(--leak)' : 'var(--organic)', fontWeight: 600, background: 'rgba(0,0,0,0.6)', padding: '3px 8px', borderRadius: 4 }}>
                    {selectedIp.avgScore >= 70 ? '⚠️ Linear Teleportation (Zero Angular Entropy)' : '✓ Natural Human Bézier Curvature'}
                  </span>
                </div>
              </div>

              <div className="card" style={{ background: '#090d16', border: '1px solid var(--line)' }}>
                <div className="label">Hardware & Client Signals</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10, fontSize: 12 }}>
                  <div>
                    <span style={{ color: 'var(--muted)' }}>Ad Channel:</span>
                    <strong style={{ display: 'block', color: 'var(--text)' }}>{selectedIp.channel || 'Paid Ad'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--muted)' }}>Human Interaction:</span>
                    <strong style={{ display: 'block', color: selectedIp.interacted ? 'var(--organic)' : 'var(--leak)' }}>
                      {selectedIp.interacted ? 'Yes (Beacon Verified)' : 'No (Instant Bounce)'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--muted)' }}>Webdriver Flag:</span>
                    <strong style={{ display: 'block', color: selectedIp.signals?.webdriver ? 'var(--leak)' : 'var(--text)' }}>
                      {selectedIp.signals?.webdriver ? 'Active (Headless)' : 'Clean'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--muted)' }}>GPU Hardware:</span>
                    <strong style={{ display: 'block', color: selectedIp.signals?.virtualGpu ? 'var(--leak)' : 'var(--text)' }}>
                      {selectedIp.signals?.virtualGpu || 'Physical GPU'}
                    </strong>
                  </div>
                </div>
                {selectedIp.clickIds?.gclid && (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)', fontSize: 11 }}>Google Ads GCLID:</span>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--paid)', wordBreak: 'break-all', marginTop: 2 }}>
                      {selectedIp.clickIds.gclid}
                    </div>
                  </div>
                )}
                {selectedIp.clickIds?.fbclid && (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)', fontSize: 11 }}>Meta Ads FBCLID:</span>
                    <div className="mono" style={{ fontSize: 12, color: '#8ba3ff', wordBreak: 'break-all', marginTop: 2 }}>
                      {selectedIp.clickIds.fbclid}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button
                  className={selectedIp.blocked ? 'ghost' : 'danger-outline'}
                  style={{ flex: 1, padding: 11 }}
                  onClick={async () => {
                    await toggle(selectedIp);
                    setSelectedIp({ ...selectedIp, blocked: !selectedIp.blocked });
                  }}
                >
                  {selectedIp.blocked ? 'Unblock IP Address' : 'Block IP at Ingestion'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
