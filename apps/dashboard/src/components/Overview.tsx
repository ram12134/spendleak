import { useEffect, useState } from 'react';
import { api } from '../api';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export function Overview({ workspaceId }: { workspaceId: string }) {
  const [o, setO] = useState<any>(null);
  const [series, setSeries] = useState<any[]>([]);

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
      <div className="grid">
        <div className="card">
          <div className="label">Organic · {o.windowDays}d</div>
          <div className="big">{organic.verified.toLocaleString('en-IN')}</div>
          <div className="hint">{organic.flagged} flagged as non-human</div>
        </div>
        <div className="card">
          <div className="label">Paid · verified</div>
          <div className="big" style={{ color: 'var(--organic)' }}>{paid.verified.toLocaleString('en-IN')}</div>
          <div className="hint">real humans your ads brought in</div>
        </div>
        <div className="card">
          <div className="label">Fraud paid clicks</div>
          <div className="big" style={{ color: 'var(--leak)' }}>{leak.fraudClicks.toLocaleString('en-IN')}</div>
          <div className="hint">{leak.leakRatePct}% of paid traffic</div>
        </div>
        <div className="card">
          <div className="label">Estimated leak</div>
          <div className="big leak-amount">₹{leak.estLossInr.toLocaleString('en-IN')}</div>
          <div className="hint">at ₹{leak.estCpcInr}/click</div>
        </div>
      </div>

      <div className="card leak-strip" style={{ marginTop: 16 }}>
        <div className="label">Where your paid traffic goes</div>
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
          <span><span className="dot" style={{ background: 'var(--organic)' }} />Verified · {paid.verified}</span>
          <span><span className="dot" style={{ background: 'var(--warn)' }} />Suspicious · {paid.suspicious}</span>
          <span><span className="dot" style={{ background: 'var(--leak)' }} />Fraud · {paid.fraud}</span>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16, height: 320 }}>
        <div className="label">Daily traffic · last 14 days</div>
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
            <Line dataKey="organic" name="Organic" stroke="#3dff9a" strokeWidth={2.5} dot={false} />
            <Line dataKey="paidVerified" name="Paid (verified)" stroke="#6ec8ff" strokeWidth={2.5} dot={false} />
            <Line dataKey="fraud" name="Fraud" stroke="#ff6b7a" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
