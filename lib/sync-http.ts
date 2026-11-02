import { z } from 'zod';
import { createSyncServer, CHUNK_BYTES, SNAPSHOT_BYTES, SyncError, type StagedChunk } from './sync-server.ts';
import { syncConfig, sameOrigin, readJSON, SHARED_DEVICE } from './sync-auth.ts';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const response = (body: unknown, status = 200) => Response.json(body, { status, headers });
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const sha = z.string().regex(/^[a-f0-9]{40}$/).nullable();
const blobSha = z.string().regex(/^[a-f0-9]{40}$/);
const Staged = z.object({ plainDigest: hash, chunkPath: z.string().min(1).max(200), chunkBlob: blobSha, aliasPath: z.string().min(1).max(200).optional(), aliasBlob: blobSha.optional() }).strict();
const Actions = z.discriminatedUnion('action', [
  z.object({ action: z.literal('snapshot'), knownHeadSha: sha.optional() }).strict(),
  z.object({ action: z.literal('chunk'), digest: hash }).strict(),
  z.object({ action: z.literal('stage'), content: z.string().max(Math.ceil(CHUNK_BYTES / 3) * 4).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/) }).strict(),
  z.object({ action: z.literal('commit'), snapshot: z.unknown(), expectedHeadSha: sha, staged: z.array(Staged).max(512).optional() }).strict(),
  z.object({ action: z.literal('check') }).strict(),
  z.object({ action: z.literal('publish'), archive: z.unknown(), expectedHeadSha: sha }).strict()
]);
export function syncHandlers(env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch) {
  function configFor(request: Request, mutation = false) {
    const config = syncConfig(env);
    if (config && !sameOrigin(request, config, mutation)) throw new SyncError('forbidden_origin');
    return config;
  }
  function error(e: unknown) {
    const code = e instanceof Error ? e.message : 'upstream_error';
    // Fixed adapter error codes only: never log credentials, request bodies or upstream responses.
    if (e instanceof SyncError) console.warn('[sizuku-sync]', e.code);
    const statuses: Record<string, number> = { forbidden_origin: 403, access_denied: 403, repository_unavailable: 403, conflict: 409, result_unknown: 502, transport_unknown: 502, request_too_large: 413, invalid_request: 400, invalid_data: 400, invalid_archive: 400 };
    return response({ status: statuses[code] ? code : 'sync_failed', message: '同期できませんでした。端末内の記録は保持しています。' }, statuses[code] ?? 502);
  }
  const unconfigured = () => response({ status: 'not_configured', configured: false }, 503);
  return {
    async status(request: Request) {
      try {
        if (!configFor(request)) return unconfigured();
        return response({ configured: true, repository: 'tndd/sizuku_storage' });
      } catch (e) { return error(e); }
    },
    async sync(request: Request) {
      try {
        const config = configFor(request, true);
        if (!config) return unconfigured();
        // Bodies stay under the usual limit, with one exception: the publish
        // action (the recovery path) carries a whole archive, so the read
        // cap follows the server's own snapshot cap — and a body that turns
        // out oversized for any other action still fails as
        // request_too_large before it is dispatched.
        const sized: { bytes: number } = { bytes: 0 };
        const raw: unknown = await readJSON(request, SNAPSHOT_BYTES + 1024 * 1024, sized);
        if (sized.bytes > 800 * 1024 && (!raw || typeof raw !== 'object' || (raw as { action?: unknown }).action !== 'publish')) throw new SyncError('request_too_large');
        const parsed = Actions.safeParse(raw);
        if (!parsed.success) throw new SyncError('invalid_request');
        // The platform gate (or loopback-only runner), not a caller-supplied
        // identity header, authorizes this server-side adapter.
        const server = createSyncServer({ owner: 'tndd', repo: 'sizuku_storage', appOwner: 'tndd', appRepo: 'sizuku', branch: config.branch, token: config.token, ownerSubject: 'vercel-protected', key: config.key, keys: config.keys }, async () => ({ subject: 'vercel-protected' }), fetcher);
        const a = parsed.data;
        switch (a.action) {
          case 'snapshot': return response(await server.describeDevice(request, SHARED_DEVICE, a.knownHeadSha ?? undefined));
          case 'chunk': return new Response(Uint8Array.from(await server.readChunk(request, a.digest)), { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
          case 'stage': {
            const out: { staged?: StagedChunk | null } = {};
            const staged = await server.stageChunk(request, Buffer.from(a.content, 'base64'), out);
            return response(out.staged ? { ...staged, staged: out.staged } : staged);
          }
          case 'commit': {
            if (!a.snapshot || typeof a.snapshot !== 'object' || !('device' in a.snapshot) || a.snapshot.device !== SHARED_DEVICE) throw new SyncError('invalid_request');
            return response(await server.commitStaged(request, a.snapshot, a.expectedHeadSha, a.staged));
          }
          case 'publish': return response(await server.publish(request, SHARED_DEVICE, a.archive, a.expectedHeadSha));
          case 'check': {
            // Operator self-check: report only the status and chunk counts
            // under a dedicated log wording, so a key or store problem
            // surfaces here instead of inside a client sync.
            const result = await server.checkSync(request, SHARED_DEVICE);
            if (result.status === 'ok') console.warn('[sizuku-sync] self_check_ok', `encrypted=${result.encryptedChunks} plaintext=${result.plaintextChunks}`);
            else console.warn('[sizuku-sync] self_check_failed', result.error);
            return response(result);
          }
        }
      } catch (e) { return error(e); }
    }
  };
}
