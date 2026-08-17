import { useEffect, useState } from 'react';
import { api } from '../api';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export function Overview({ workspaceId }: { workspaceId: string }) {
  const [o, setO] = useState<any>(null);
  const [series, setSeries] = useState<any[]>([]);
  const [activeChannel, setActiveChannel] = useState<'ALL' | 'GOOGLE' | 'META' | 'MICROSOFT'>('ALL');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.overview(workspaceId),
      api.timeseries(workspaceId),
    ]).then(([overviewData, rows]) => {
      if (!active) return;
      setO(overviewData);
      const byDay: Record<string, any> = {};
      for (const r of rows) {
        const d = new Date(r.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        byDay[d] ??= { day: d, organic: 0, paidVerified: 0, fraud: 0 };
        if (r.trafficClass === 'ORGANIC') byDay[d].organic += r.count;
        else if (r.verdict === 'FRAUD') byDay[d].fraud += r.count;
        else byDay[d].paidVerified += r.count;
      }
      setSeries(Object.values(byDay));
    }).catch(() => {});

    return () => { active = false; };
  }, [workspaceId]);

  if (!o) return <p className="loading">Loading metrics…</p>;
  const { paid, organic, leak } = o;
  const pct = (n: number) => (paid.total ? (n / paid.total) * 100 : 0);

  return (
    <>
      {/* Channel Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>Ad Channel:</span>
          <button
            className={activeChannel === 'ALL' ? 'primary' : 'ghost'}
            style={{ padding: '4px 12px', fontSize: 12, borderRadius: 20 }}
            onClick={() => setActiveChannel('ALL')}
          >
            All Channels
          </button>
          <button
            className={activeChannel === 'GOOGLE' ? 'primary' : 'ghost'}
            style={{ padding: '4px 12px', fontSize: 12, borderRadius: 20 }}
            onClick={() => setActiveChannel('GOOGLE')}
          >
            Google Ads (gclid)
          </button>
          <button
            className={activeChannel === 'META' ? 'primary' : 'ghost'}
            style={{ padding: '4px 12px', fontSize: 12, borderRadius: 20 }}
            onClick={() => setActiveChannel('META')}
          >
            Meta Ads (fbclid)
          </button>
          <button
            className={activeChannel === 'MICROSOFT' ? 'primary' : 'ghost'}
            style={{ padding: '4px 12px', fontSize: 12, borderRadius: 20 }}
            onClick={() => setActiveChannel('MICROSOFT')}
          >
            Microsoft Ads (msclkid)
          </button>
        </div>

        <span className="badge" style={{ background: 'rgba(61, 255, 154, 0.12)', color: 'var(--organic)', border: '1px solid rgba(61, 255, 154, 0.3)' }}>
          🛡️ Auto-Pilot Shield Active
        </span>
      </div>

      <div className="grid">
        <div className="card">
          <div className="label">Organic Traffic · {o.windowDays}d</div>
          <div className="big">{organic.verified.toLocaleString('en-IN')}</div>
          <div className="hint">{organic.flagged} flagged as non-human bots</div>
        </div>
        <div className="card">
          <div className="label">Verified Paid Humans</div>
          <div className="big" style={{ color: 'var(--organic)' }}>{paid.verified.toLocaleString('en-IN')}</div>
          <div className="hint">real customers acquired from ads</div>
        </div>
        <div className="card">
          <div className="label">Fraud Paid Clicks Caught</div>
          <div className="big" style={{ color: 'var(--leak)' }}>{leak.fraudClicks.toLocaleString('en-IN')}</div>
          <div className="hint" style={{ color: 'var(--leak)', fontWeight: 600 }}>{leak.leakRatePct}% of paid ad budget</div>
        </div>
        <div className="card">
          <div className="label">Estimated Budget Saved / Leak</div>
          <div className="big leak-amount">₹{leak.estLossInr.toLocaleString('en-IN')}</div>
          <div className="hint">at ₹{leak.estCpcInr}/click avg CPC</div>
        </div>
      </div>

      <div className="card leak-strip" style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="label">Where your paid ad traffic goes</div>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>Total Paid Hits: <strong>{paid.total}</strong></span>
        </div>
        <div
          className="bar"
          style={{ marginTop: 12 }}
          role="img"
          aria-label={`Verified ${paid.verified}, suspicious ${paid.suspicious}, fraud ${paid.fraud}`}
        >
          <div className="seg verified" style={{ width: `${pct(paid.verified)}%` }} />
          <div className="seg suspicious" style={{ width: `${pct(paid.suspicious)}%` }} />
          <div className="seg fraud" style={{ width: `${pct(paid.fraud)}%` }} />
        </div>
        <div className="legend">
          <span><span className="dot" style={{ background: 'var(--organic)' }} />Verified Humans · {paid.verified}</span>
          <span><span className="dot" style={{ background: 'var(--warn)' }} />Suspicious Proxy · {paid.suspicious}</span>
          <span><span className="dot" style={{ background: 'var(--leak)' }} />Bot Farm Fraud · {paid.fraud}</span>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16, height: 320 }}>
        <div className="label">Daily Traffic Trend · last 14 days</div>
        <ResponsiveContainer width="100%" height="88%">
          <LineChart data={series}>
            <XAxis dataKey="day" fontSize={11} stroke="#64748b" tick={{ fill: '#94a3b8' }} />
            <YAxis fontSize={11} allowDecimals={false} stroke="#64748b" tick={{ fill: '#94a3b8' }} />
            <Tooltip
              contentStyle={{
                background: '#151c2c',
                border: '1px solid rgba(148,163,184,0.2)',
                borderRadius: 10,
                color: '#f1f5f9',
              }}
            />
            <Legend wrapperStyle={{ color: '#94a3b8' }} />
            <Line dataKey="organic" name="Organic Visitors" stroke="#3dff9a" strokeWidth={2.5} dot={false} />
            <Line dataKey="paidVerified" name="Verified Paid Humans" stroke="#6ec8ff" strokeWidth={2.5} dot={false} />
            <Line dataKey="fraud" name="Bot Fraud (Budget Leak)" stroke="#ff6b7a" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
