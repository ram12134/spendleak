// Empty = same origin (API serves the built dashboard in hosted mode).
const API = import.meta.env.VITE_API_ORIGIN ?? (import.meta.env.DEV ? 'http://localhost:4000' : '');

let token: string | null = sessionStorage.getItem('sl_token');
export const setToken = (t: string | null) => {
  token = t;
  if (t) sessionStorage.setItem('sl_token', t);
  else sessionStorage.removeItem('sl_token');
};
export const getToken = () => token;

async function req(path: string, opts: RequestInit = {}, workspaceId?: string) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(workspaceId ? { 'x-workspace-id': workspaceId } : {}),
      ...(opts.headers || {}),
    },
  });
  if (res.status === 401) {
    setToken(null);
    location.reload();
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = body?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

let userObj: { id: string; email: string; name?: string; isSuperAdmin?: boolean } | null = (() => {
  try {
    const raw = sessionStorage.getItem('sl_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
})();

export const setUser = (u: any) => {
  userObj = u;
  if (u) sessionStorage.setItem('sl_user', JSON.stringify(u));
  else sessionStorage.removeItem('sl_user');
};
export const getUser = () => userObj;

export const api = {
  sendSignupOtp: (b: { email: string; name: string; password: string }) =>
    req('/auth/signup/send-otp', { method: 'POST', body: JSON.stringify(b) }),
  verifySignup: (b: { email: string; code: string }) =>
    req('/auth/signup/verify', { method: 'POST', body: JSON.stringify(b) }),
  signup: (b: object) => req('/auth/signup', { method: 'POST', body: JSON.stringify(b) }),
  login: (b: object) => req('/auth/login', { method: 'POST', body: JSON.stringify(b) }),
  sendForgotPasswordOtp: (b: { email: string }) =>
    req('/auth/forgot-password/send-otp', { method: 'POST', body: JSON.stringify(b) }),
  resetPasswordWithOtp: (b: { email: string; code: string; newPassword: string }) =>
    req('/auth/forgot-password/reset', { method: 'POST', body: JSON.stringify(b) }),
  workspaces: () => req('/workspaces'),
  createWorkspace: (b: object) => req('/workspaces', { method: 'POST', body: JSON.stringify(b) }),
  renameWorkspace: (ws: string, b: { name?: string; domain?: string; estCpcInr?: number }) =>
    req(`/workspaces/${ws}`, { method: 'PATCH', body: JSON.stringify(b) }, ws),
  deleteWorkspace: (ws: string) => req(`/workspaces/${ws}`, { method: 'DELETE' }, ws),
  overview: (ws: string, days = 7) => req(`/workspaces/${ws}/analytics/overview?days=${days}`),
  timeseries: (ws: string, days = 14) => req(`/workspaces/${ws}/analytics/timeseries?days=${days}`),
  offendingIps: (ws: string) => req(`/workspaces/${ws}/analytics/offending-ips`),
  events: (ws: string) => req(`/workspaces/${ws}/analytics/events`),
  blockIp: (ws: string, ip: string, reason?: string) =>
    req(`/workspaces/${ws}/blocked-ips`, { method: 'POST', body: JSON.stringify({ ip, reason }) }),
  unblockIp: (ws: string, ip: string) =>
    req(`/workspaces/${ws}/blocked-ips/${encodeURIComponent(ip)}`, { method: 'DELETE' }),
  
  // Super Admin Endpoints
  superAdminUsers: () => req('/v1/superadmin/users'),
  grantSuperAdmin: (email: string) => req('/v1/superadmin/grant', { method: 'POST', body: JSON.stringify({ email }) }),
  revokeSuperAdmin: (email: string) => req('/v1/superadmin/revoke', { method: 'POST', body: JSON.stringify({ email }) }),
  superAdminOverview: () => req('/v1/superadmin/overview'),

  // Integrations Endpoints
  getGoogleAdsAuthUrl: (workspaceId: string) => req(`/integrations/google-ads/auth-url?workspaceId=${workspaceId}`),
  updateGoogleAdsConfig: (b: { workspaceId: string; customerId: string; syncActive?: boolean }) =>
    req('/integrations/google-ads/config', { method: 'POST', body: JSON.stringify(b) }, b.workspaceId),
  updateMetaConfig: (b: { workspaceId: string; pixelId: string; accessToken: string; syncActive?: boolean }) =>
    req('/integrations/meta/config', { method: 'POST', body: JSON.stringify(b) }, b.workspaceId),
  testMetaConnection: (b: { workspaceId: string; pixelId: string; accessToken: string }) =>
    req('/integrations/meta/test-connection', { method: 'POST', body: JSON.stringify(b) }, b.workspaceId),
};

export const apiOrigin = API || (typeof window !== 'undefined' ? window.location.origin : '');
