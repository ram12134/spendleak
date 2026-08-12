import { useState } from 'react';
import { apiOrigin } from '../api';

export function Install({ trackingKey }: { trackingKey: string }) {
  const tag = `<script async src="${apiOrigin}/s/${trackingKey}.js"></script>`;
  const [copied, setCopied] = useState(false);

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <p style={{ color: 'var(--muted)', marginTop: 0 }}>
        Paste this before the closing <span className="mono">&lt;/head&gt;</span> on every page
        your ads land on. It classifies visits, scores fraud, and reports to this workspace.
      </p>
      <pre className="snippet">{tag}</pre>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 14 }}>
        <button
          className="primary"
          onClick={async () => {
            await navigator.clipboard.writeText(tag);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? 'Copied' : 'Copy snippet'}
        </button>
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>
          Key <span className="mono">{trackingKey}</span>
        </span>
      </div>
    </div>
  );
}
