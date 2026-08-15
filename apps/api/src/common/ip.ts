/** Normalize client IPs so blocklist matches collect (strip IPv6-mapped prefix). */
export function normalizeIp(raw: string | null | undefined): string {
  if (!raw) return '';
  let ip = String(raw).trim();
  // Take first hop if someone passed a full X-Forwarded-For chain
  if (ip.includes(',')) ip = ip.split(',')[0].trim();
  ip = ip.replace(/^::ffff:/i, '');
  // Strip surrounding brackets on IPv6 literals: [::1]
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  return ip;
}
