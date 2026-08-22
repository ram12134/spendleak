import { useState } from 'react';
import { api } from '../api';

export function ShieldHub({ workspace, onSave }: { workspace: any; onSave?: () => void }) {
  const [autoBlock, setAutoBlock] = useState(workspace?.autoBlockEnabled ?? true);
  const [threshold, setThreshold] = useState(workspace?.autoBlockThreshold ?? 75);
  const [burstLimit, setBurstLimit] = useState(3);
  const [savedMsg, setSavedMsg] = useState('');
  
  // Google Ads state
  const [googleConnected, setGoogleConnected] = useState(
    Boolean(workspace?.googleSyncActive || workspace?.googleRefreshToken || workspace?.googleCustomerId)
  );
  const [googleCustomerId, setGoogleCustomerId] = useState(workspace?.googleCustomerId || '');
  const [googleMsg, setGoogleMsg] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);

  // Meta CAPI state
  const [metaConnected, setMetaConnected] = useState(
    Boolean(workspace?.metaSyncActive || workspace?.metaPixelId)
  );
  const [metaPixelId, setMetaPixelId] = useState(workspace?.metaPixelId || '');
  const [metaAccessToken, setMetaAccessToken] = useState(workspace?.metaAccessToken || '');
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaMsg, setMetaMsg] = useState('');

  const [busy, setBusy] = useState(false);

  const handleSaveRules = async () => {
    if (!workspace?.id) return;
    setBusy(true);
    setSavedMsg('');
    try {
      await api.renameWorkspace(workspace.id, {
        autoBlockEnabled: autoBlock,
        autoBlockThreshold: threshold,
      });
      setSavedMsg('✓ Auto-Pilot rules saved & active');
      setTimeout(() => setSavedMsg(''), 3500);
      if (onSave) onSave();
    } catch (err: any) {
      setSavedMsg(err.message || 'Could not save rules');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGoogle = async () => {
    if (!workspace?.id) return;
    setGoogleBusy(true);
    setGoogleMsg('');
    try {
      const cleanId = googleCustomerId.trim();
      const isActive = Boolean(cleanId || workspace?.googleRefreshToken);
      await api.renameWorkspace(workspace.id, {
        googleCustomerId: cleanId || undefined,
        googleSyncActive: isActive,
      });
      setGoogleConnected(isActive);
      setGoogleMsg(cleanId ? '✓ Google Ads Customer ID Saved & Connected' : 'Google Ads Config Updated');
      setTimeout(() => setGoogleMsg(''), 4000);
      if (onSave) onSave();
    } catch (err: any) {
      setGoogleMsg(err.message || 'Could not save Google Ads ID');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!workspace?.id) return;
    setMetaBusy(true);
    setMetaMsg('');
    try {
      const cleanPixel = metaPixelId.trim();
      const cleanToken = metaAccessToken.trim();
      const isActive = Boolean(cleanPixel);
      await api.renameWorkspace(workspace.id, {
        metaPixelId: cleanPixel || undefined,
        metaAccessToken: cleanToken || undefined,
        metaSyncActive: isActive,
      });
      setMetaConnected(isActive);
      setMetaMsg(cleanPixel ? '✓ Meta Pixel Saved & Shield Connected' : 'Meta Config Cleared');
      setTimeout(() => setMetaMsg(''), 4000);
      if (onSave) onSave();
    } catch (err: any) {
      setMetaMsg(err.message || 'Could not save Meta Pixel');
    } finally {
      setMetaBusy(false);
    }
  };

  const handleVerifyMeta = async () => {
    if (!workspace?.id || !metaPixelId.trim() || !metaAccessToken.trim()) {
      setMetaMsg('Please enter both Meta Pixel ID and Access Token');
      return;
    }
    setMetaBusy(true);
    setMetaMsg('');
    try {
      const res = await api.testMetaConnection({
        workspaceId: workspace.id,
        pixelId: metaPixelId.trim(),
        accessToken: metaAccessToken.trim(),
      });
      setMetaConnected(true);
      setMetaMsg(`✓ Verified: ${res.name || 'Pixel ' + res.id}`);
      setTimeout(() => setMetaMsg(''), 4000);
      if (onSave) onSave();
    } catch (e: any) {
      setMetaMsg(e.message || 'Meta CAPI Verification failed');
    } finally {
      setMetaBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Status Banner */}
      <div className="card" style={{
        background: 'linear-gradient(135deg, rgba(61, 255, 154, 0.08) 0%, rgba(14, 20, 32, 0.95) 100%)',
        border: '1px solid rgba(61, 255, 154, 0.25)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 16,
      }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: 'rgba(61, 255, 154, 0.15)',
            color: 'var(--organic)',
            display: 'grid',
            placeItems: 'center',
            fontSize: 22,
          }}>
            🛡️
          </div>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: 18, letterSpacing: '-0.02em' }}>
              Auto-Pilot Ad Fraud Shield: {autoBlock ? 'ACTIVE' : 'PAUSED'}
            </h2>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
              Automatically detects and pushes fraud exclusions to Google Ads and Meta CAPI in real time.
            </p>
          </div>
        </div>
        <button
          className={autoBlock ? 'primary' : 'ghost'}
          onClick={() => setAutoBlock(!autoBlock)}
          style={{ minWidth: 130 }}
        >
          {autoBlock ? '✓ Shield Active' : 'Enable Shield'}
        </button>
      </div>

      {/* Auto-Pilot Rules Configuration */}
      <div className="card">
        <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Auto-Pilot Threat Defense Rules</h3>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: '0 0 20px' }}>
          Configure real-time triggers for automatic bot exclusion and ad budget protection.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
          <div className="field">
            <label style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Auto-Block Risk Score Threshold</span>
              <strong className="mono" style={{ color: 'var(--leak)' }}>Score ≥ {threshold} / 100</strong>
            </label>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--leak)', marginTop: 8 }}
            />
            <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, display: 'block' }}>
              Clicks scoring at or above {threshold} (e.g. Headless GPU, Webdriver) are blocked immediately.
            </span>
          </div>

          <div className="field">
            <label style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Click Velocity Burst Limit</span>
              <strong className="mono" style={{ color: 'var(--warn)' }}>{burstLimit} clicks / 5 min</strong>
            </label>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={burstLimit}
              onChange={(e) => setBurstLimit(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--warn)', marginTop: 8 }}
            />
            <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, display: 'block' }}>
              Any single IP generating more than {burstLimit} clicks in 5 minutes is flagged as a click farm.
            </span>
          </div>
        </div>

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', gap: 12, alignItems: 'center' }}>
          <button className="primary" onClick={handleSaveRules} disabled={busy}>
            {busy ? 'Saving…' : 'Save Defense Rules'}
          </button>
          {savedMsg && <span style={{ color: 'var(--organic)', fontSize: 13, fontWeight: 600 }}>{savedMsg}</span>}
        </div>
      </div>

      {/* Ad Platform Integrations Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {/* Google Ads */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 24 }}>🔍</span>
              <div>
                <strong style={{ fontSize: 15, display: 'block' }}>Google Ads Auto-Exclusion</strong>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Search, Display & PMax Campaigns</span>
              </div>
            </div>
            <span className="badge" style={{
              background: googleConnected || Boolean(googleCustomerId.trim()) ? 'rgba(61, 255, 154, 0.15)' : 'rgba(255, 255, 255, 0.08)',
              color: googleConnected || Boolean(googleCustomerId.trim()) ? 'var(--organic)' : 'var(--muted)',
            }}>
              {googleConnected || Boolean(googleCustomerId.trim()) ? 'CONNECTED' : 'PENDING'}
            </span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
            Automatically syncs flagged fraud IPs directly into your Google Ads Campaign IP Exclusion List (<code style={{ color: 'var(--paid)' }}>campaign.ip_exclusions</code>).
          </p>

          <div className="field" style={{ margin: 0 }}>
            <label style={{ fontSize: 12 }}>Google Ads Customer ID (10 digits)</label>
            <input
              placeholder="e.g. 123-456-7890"
              value={googleCustomerId}
              onChange={(e) => setGoogleCustomerId(e.target.value)}
              className="mono"
              style={{ fontSize: 13 }}
            />
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <button
              className="primary"
              style={{ fontSize: 12, padding: '6px 12px' }}
              onClick={async () => {
                try {
                  const { url } = await api.getGoogleAdsAuthUrl(workspace.id);
                  if (url) window.location.href = url;
                } catch (e: any) {
                  alert(e.message || 'Google Ads OAuth credentials not configured on server.');
                }
              }}
            >
              ⚡ Link Google Ads Account
            </button>
            <button className="ghost" style={{ fontSize: 12, padding: '6px 10px' }} onClick={handleSaveGoogle} disabled={googleBusy}>
              {googleBusy ? 'Saving…' : 'Save ID'}
            </button>
          </div>
          {googleMsg && (
            <span style={{ fontSize: 12, color: googleMsg.startsWith('✓') ? 'var(--organic)' : 'var(--leak)', fontWeight: 600 }}>
              {googleMsg}
            </span>
          )}
        </div>

        {/* Meta Ads (Facebook & Instagram) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 24 }}>♾️</span>
              <div>
                <strong style={{ fontSize: 15, display: 'block' }}>Meta Ads Algorithm Shield</strong>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Meta Conversions API (CAPI) Disavowal</span>
              </div>
            </div>
            <span className="badge" style={{
              background: metaConnected || Boolean(metaPixelId.trim()) ? 'rgba(61, 255, 154, 0.15)' : 'rgba(255, 255, 255, 0.08)',
              color: metaConnected || Boolean(metaPixelId.trim()) ? 'var(--organic)' : 'var(--muted)',
            }}>
              {metaConnected || Boolean(metaPixelId.trim()) ? 'CONNECTED' : 'PENDING'}
            </span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
            Automatically dispatches server-side negative quality signals to Meta CAPI to stop Meta from targeting bot lookalikes.
          </p>

          <div className="field" style={{ margin: 0 }}>
            <label style={{ fontSize: 12 }}>Meta Pixel ID</label>
            <input
              placeholder="e.g. 987654321012345"
              value={metaPixelId}
              onChange={(e) => setMetaPixelId(e.target.value)}
              className="mono"
              style={{ fontSize: 13 }}
            />
          </div>

          <div className="field" style={{ margin: 0 }}>
            <label style={{ fontSize: 12 }}>Conversions API Access Token (Optional for CAPI test)</label>
            <input
              type="password"
              placeholder="e.g. EAAG... (Conversions API Token)"
              value={metaAccessToken}
              onChange={(e) => setMetaAccessToken(e.target.value)}
              className="mono"
              style={{ fontSize: 13 }}
            />
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            {metaAccessToken.trim() ? (
              <button
                className="primary"
                style={{ fontSize: 12, padding: '6px 12px' }}
                onClick={handleVerifyMeta}
                disabled={metaBusy}
              >
                {metaBusy ? 'Verifying…' : '⚡ Connect & Verify Meta CAPI'}
              </button>
            ) : (
              <button className="primary" style={{ fontSize: 12, padding: '6px 12px' }} onClick={handleSaveMeta} disabled={metaBusy}>
                {metaBusy ? 'Saving…' : 'Save Meta Pixel'}
              </button>
            )}
            <button className="ghost" style={{ fontSize: 12, padding: '6px 10px' }} onClick={handleSaveMeta} disabled={metaBusy}>
              Save
            </button>
          </div>
          {metaMsg && (
            <span style={{ fontSize: 12, color: metaMsg.startsWith('✓') ? 'var(--organic)' : 'var(--leak)', fontWeight: 600 }}>
              {metaMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
