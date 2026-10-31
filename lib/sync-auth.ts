/** Vercel Deployment Protection is the production access boundary.
 * Keep All Deployments enabled, with no public exceptions. No client header
 * is treated as an identity. Local sync is explicitly loopback-only.
 */
export const PRODUCTION_ORIGIN = 'https://sizuku-six.vercel.app';
export const SHARED_DEVICE = 'journal';
export type SyncConfig = { origin: string; token: string; branch: string; key: Buffer | null };

/** Optional at-rest encryption key for stored snapshot chunks (base64, 32 bytes).
 * Absent means plaintext storage exactly as before. Present but malformed fails
 * closed (sync reports not_configured) instead of silently storing plaintext. */
function syncKey(env: Record<string, string | undefined>): Buffer | null | undefined {
  const raw = env.SIZUKU_SYNC_KEY?.trim();
  if (!raw) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || raw.length % 4 !== 0) return undefined;
  const key = Buffer.from(raw, 'base64');
  return key.length === 32 ? key : undefined;
}

export function syncConfig(env: Record<string, string | undefined> = process.env): SyncConfig | null {
  const token = env.SIZUKU_GITHUB_TOKEN?.trim();
  if (!token) return null;
  const key = syncKey(env);
  if (key === undefined) return null;
  if (env.VERCEL === '1') {
    return env.VERCEL_ENV === 'production' ? { origin: PRODUCTION_ORIGIN, token, branch: 'main', key } : null;
  }
  const origin = env.SIZUKU_LOCAL_ORIGIN;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || url.protocol !== 'http:' || url.hostname !== '127.0.0.1') return null;
    return { origin, token, branch: env.SIZUKU_LOCAL_BRANCH ?? 'main', key };
  } catch { return null; }
}

export function sameOrigin(request: Request, config: SyncConfig, mutation = false) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host') ?? new URL(request.url).host;
  return host === new URL(config.origin).host && (!mutation || origin === config.origin)
    && (!origin || origin === config.origin)
    && !['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '');
}

export async function readJSON(request: Request, max = 800 * 1024) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw Error('invalid_request');
  if (Number(request.headers.get('content-length')) > max) throw Error('request_too_large');
  if (!request.body) throw Error('invalid_request');
  const reader = request.body.getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); throw Error('request_too_large'); }
    parts.push(value);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown; }
  catch { throw Error('invalid_request'); }
}
