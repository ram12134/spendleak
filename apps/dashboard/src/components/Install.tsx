import { apiOrigin } from '../api';

export function Install({ trackingKey }: { trackingKey: string }) {
  const tag = `<script async src="${apiOrigin}/s/${trackingKey}.js"></script>`;
  return (
    <div className="card" style={{ maxWidth: 720 }}>
      <h3>Install the tracking snippet</h3>
      <p style={{ color: 'var(--muted)' }}>
        Paste this before the closing <span className="mono">&lt;/head&gt;</span> tag on every page
        your ads land on. It classifies each visit as organic or paid, scores it for fraud,
        and reports back to this workspace.
      </p>
      <pre className="snippet">{tag}</pre>
      <button onClick={() => navigator.clipboard.writeText(tag)}>Copy snippet</button>
      <p style={{ color: 'var(--muted)', fontSize: 12 }}>
        Workspace key: <span className="mono">{trackingKey}</span> — regenerating the key invalidates old snippets.
      </p>
    </div>
  );
}
