/** Vercel Deployment Protection is the production access boundary.
 * Keep All Deployments enabled, with no public exceptions. No client header
 * is treated as an identity. Local sync is explicitly loopback-only.
 */
import type { SyncKeys } from './sync-server.ts';
export const PRODUCTION_ORIGIN = 'https://sizuku-six.vercel.app';
export const SHARED_DEVICE = 'journal';
export type SyncConfig = { origin: string; token: string; branch: string; key: Buffer | null; keys: SyncKeys | null };
export type { SyncKeys };

/** One base64 32-byte key. Absent is null; present but malformed is
 * undefined, which fails closed (sync reports not_configured) instead of
 * silently storing plaintext. */
function keyMaterial(raw: string | undefined): Buffer | null | undefined {
  const value = raw?.trim();
  if (!value) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return undefined;
  const key = Buffer.from(value, 'base64');
  return key.length === 32 ? key : undefined;
}

/** The key set for at-rest chunk encryption. `SIZUKU_SYNC_KEY` is the current
 * key, `SIZUKU_SYNC_KEY_VERSION` its envelope version (1-255, default 1), and
 * `SIZUKU_SYNC_OLD_KEYS` keeps previous keys readable after a rotation as
 * comma-separated `version:base64` pairs (for example `1:<base64>`). Absent
 * current key means plaintext storage exactly as before; version or old-key
 * settings without a current key, duplicates, and anything malformed fail
 * closed. Rotation is: move the current pair into the old-keys list under
 * its version, then set the new key and its (higher) version. */
function syncKeys(env: Record<string, string | undefined>): { key: Buffer | null; keys: SyncKeys | null } | undefined {
  const current = keyMaterial(env.SIZUKU_SYNC_KEY);
  if (current === undefined) return undefined;
  if (current === null) {
    if (env.SIZUKU_SYNC_KEY_VERSION?.trim() || env.SIZUKU_SYNC_OLD_KEYS?.trim()) return undefined;
    return { key: null, keys: null };
  }
  let currentVersion = 1;
  const rawVersion = env.SIZUKU_SYNC_KEY_VERSION?.trim();
  if (rawVersion) {
    if (!/^[1-9][0-9]*$/.test(rawVersion)) return undefined;
    currentVersion = Number(rawVersion);
    if (currentVersion > 255) return undefined;
  }
  const previous: Array<{ version: number; key: Buffer }> = [];
  const rawOld = env.SIZUKU_SYNC_OLD_KEYS?.trim();
  if (rawOld) {
    const seen = new Set<number>();
    for (const entry of rawOld.split(',')) {
      const m = /^([1-9][0-9]*):([A-Za-z0-9+/]+={0,2})$/.exec(entry.trim());
      if (!m) return undefined;
      const version = Number(m[1]);
      if (version > 255 || version === currentVersion || seen.has(version)) return undefined;
      seen.add(version);
      const key = keyMaterial(m[2]);
      if (!key) return undefined;
      previous.push({ version, key });
    }
  }
  return { key: current, keys: { currentVersion, current, previous } };
}

export function syncConfig(env: Record<string, string | undefined> = process.env): SyncConfig | null {
  const token = env.SIZUKU_GITHUB_TOKEN?.trim();
  if (!token) return null;
  const parsed = syncKeys(env);
  if (parsed === undefined) return null;
  const { key, keys } = parsed;
  if (env.VERCEL === '1') {
    return env.VERCEL_ENV === 'production' ? { origin: PRODUCTION_ORIGIN, token, branch: 'main', key, keys } : null;
  }
  const origin = env.SIZUKU_LOCAL_ORIGIN;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || url.protocol !== 'http:' || url.hostname !== '127.0.0.1') return null;
    return { origin, token, branch: env.SIZUKU_LOCAL_BRANCH ?? 'main', key, keys };
  } catch { return null; }
}

export function sameOrigin(request: Request, config: SyncConfig, mutation = false) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host') ?? new URL(request.url).host;
  return host === new URL(config.origin).host && (!mutation || origin === config.origin)
    && (!origin || origin === config.origin)
    && !['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '');
}

export async function readJSON(request: Request, max = 800 * 1024, out?: { bytes: number }) {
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
  if (out) out.bytes = size;
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown; }
  catch { throw Error('invalid_request'); }
}
