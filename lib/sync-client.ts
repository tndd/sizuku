import { validateArchive, emptyArchive, type Archive } from './model';
import { prepareSync, readSyncState, writeSyncState, type SyncState } from './storage';
import type { ConflictChoice } from './sync-merge';
import type { SnapshotManifest, StagedChunk } from './sync-server';
import { chunkArchiveBytes } from './sync-chunks';
const DEVICE = 'journal';
type Description = { headSha: string; manifest: string; snapshot: SnapshotManifest };
type Unchanged = { unchanged: true; headSha: string };
export class SyncClientError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
const messages: Record<string, string> = {
  not_configured: 'サーバー側の同期設定がまだ完了していません。',
  access_denied: 'GitHubトークンの有効期限と、sizuku_storageへのContents読み書き権限を確認してください。',
  repository_unavailable: 'GitHubトークンからsizuku_storageを参照できません。トークンの対象リポジトリにsizuku_storageが選ばれているか確認してください。',
  transport_unknown: 'GitHubとの通信を完了できませんでした。端末内の記録は保持しています。',
  conflict: '保存先が同時に更新されました。もう一度同期してください。',
  result_unknown: '送信結果を確認できませんでした。次の同期で保存先を照合します。',
  rate_limited: '少し待ってから同期してください。'
};
async function request(action: Record<string, unknown>, binary = false) {
  let response: Response;
  try {
    response = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action), credentials: 'same-origin', redirect: 'manual', signal: AbortSignal.timeout(120000) });
  } catch { throw new SyncClientError('transport_unknown', '通信できません。端末内の記録は保持しています。'); }
  if (response.type === 'opaqueredirect' || response.redirected || response.status === 401) throw new SyncClientError('platform_auth', 'Vercelの認証を更新してください。端末内の記録は保持しています。');
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new SyncClientError(data.status ?? 'sync_failed', messages[data.status] ?? '同期できませんでした。端末内の記録は保持しています。');
  }
  return binary ? new Uint8Array(await response.arrayBuffer()) : response.json();
}
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
async function digest(bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes)))].map(v => v.toString(16).padStart(2, '0')).join('');
}
async function download(snapshot: SnapshotManifest): Promise<Archive> {
  const m = snapshot;
  if (!m || !Array.isArray(m.chunks) || !Number.isInteger(m.bytes) || m.bytes < 1 || m.chunks.length > 512 || m.bytes > 16 * 1024 * 1024 || m.chunks.reduce((n, c) => n + c.bytes, 0) !== m.bytes) throw Error('同期データの大きさを確認できません。');
  const bytes = new Uint8Array(m.bytes);
  let offset = 0;
  for (const part of m.chunks) {
    const chunk = await request({ action: 'chunk', digest: part.digest }, true) as Uint8Array;
    if (chunk.byteLength !== part.bytes || await digest(chunk) !== part.digest) throw Error('同期データの整合性を確認できません。');
    bytes.set(chunk, offset); offset += chunk.length;
  }
  if (await digest(bytes) !== m.digest) throw Error('同期データの整合性を確認できません。');
  return validateArchive(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
}
async function reconcile(state: SyncState): Promise<SyncState> {
  if (!state.pending) return state;
  const pending = state.pending;
  const info = await request({ action: 'snapshot' }) as Description | null;
  let headSha: string;
  if (info?.manifest === await digest(encode(pending.snapshot))) headSha = info.headSha;
  else if ((info?.headSha ?? null) === pending.expectedHeadSha && pending.staged) {
    const result = await request({ action: 'commit', snapshot: pending.snapshot, expectedHeadSha: pending.expectedHeadSha, staged: Object.values(pending.staged) });
    headSha = result.headSha;
  } else {
    // A newer writer may have edited or reverted our unacknowledged write.
    // Keep this uncertainty across reload and require an explicit choice for
    // divergent existing records/settings, even if remote equals the old base.
    // Preserve the old common base and merge additions conservatively;
    // do not blindly retry a stale pending write or block all future syncs.
    const next = { ...state, pending: undefined, uncertain: true };
    await writeSyncState(next);
    return next;
  }
  const base = await download(pending.snapshot);
  const next: SyncState = { version: 2, headSha, base, lastSynced: state.lastSynced };
  await writeSyncState(next);
  return next;
}
async function perform(progress: (message: string) => void, onArchive: (archive: Archive) => void, choice?: ConflictChoice) {
  let state = await readSyncState();
  if (state.pending) { progress('前回の送信結果を確認しています…'); state = await reconcile(state); }
  for (let attempt = 0; attempt < 3; attempt++) {
    progress('保存先の変更を確認しています…');
    const info = await request({ action: 'snapshot', knownHeadSha: state.headSha }) as Description | Unchanged | null;
    if (!info && state.headSha) throw new SyncClientError('conflict', '保存先の同期情報が見つかりません。端末内の記録は保持しています。');
    const unchanged = info && 'unchanged' in info;
    const remote = unchanged ? state.base : info ? await download((info as Description).snapshot) : emptyArchive();
    const remoteDigest = unchanged ? await digest(encode(state.base)) : info ? (info as Description).snapshot.digest : null;
    const prepared = await prepareSync(state, remote, info?.headSha ?? null, choice);
    state = prepared.state;
    const archive = prepared.archive;
    onArchive(archive);
    const bytes = encode(archive), archiveDigest = await digest(bytes);
    const lastSynced = new Date().toISOString();
    if (archiveDigest === remoteDigest) {
      await writeSyncState({ version: 2, headSha: info!.headSha, base: archive, lastSynced });
      return { archive, lastSynced };
    }
    if (bytes.length > 16 * 1024 * 1024) throw Error('同期できる上限16MBを超えています。');
    // Chunks split at record boundaries (shared with the server), so only
    // groups whose records changed need staging; chunks the current remote
    // snapshot already holds are skipped entirely.
    const parts = chunkArchiveBytes(bytes);
    const snapshot: SnapshotManifest = { version: 1, device: DEVICE, digest: archiveDigest, bytes: bytes.length, chunks: [] };
    const remoteDigests = new Set<string>(info && !unchanged ? (info as Description).snapshot.chunks.map(c => c.digest) : []);
    if (unchanged) for (const part of chunkArchiveBytes(encode(state.base))) remoteDigests.add(await digest(part));
    const stagedRefs: Record<string, StagedChunk> = {};
    for (let i = 0; i < parts.length; i++) {
      const chunk = parts[i], part = { digest: await digest(chunk), bytes: chunk.length };
      snapshot.chunks.push(part);
      if (remoteDigests.has(part.digest)) continue;
      progress(`記録を送信しています… ${i + 1}/${parts.length}`);
      let content = '';
      for (let j = 0; j < chunk.length; j += 8192) content += String.fromCharCode(...chunk.subarray(j, j + 8192));
      const staged = await request({ action: 'stage', content: btoa(content) });
      if (staged.digest !== part.digest || staged.bytes !== part.bytes) throw Error('送信内容を確認できません。');
      if (staged.staged) stagedRefs[part.digest] = staged.staged as StagedChunk;
    }
    const expectedHeadSha = info?.headSha ?? null;
    state = { ...state, pending: { snapshot, expectedHeadSha, staged: stagedRefs } };
    await writeSyncState(state);
    progress('保存結果を確認しています…');
    let result: { headSha: string; manifest: string };
    try { result = await request({ action: 'commit', snapshot, expectedHeadSha, staged: Object.values(stagedRefs) }); }
    catch (error) {
      if (!(error instanceof SyncClientError) || error.code !== 'conflict') throw error;
      state = { ...state, pending: undefined };
      await writeSyncState(state);
      if (attempt === 2) throw error;
      continue;
    }
    if (result.manifest !== await digest(encode(snapshot))) throw new SyncClientError('result_unknown', messages.result_unknown);
    await writeSyncState({ version: 2, headSha: result.headSha, base: archive, lastSynced });
    return { archive, lastSynced };
  }
  throw new SyncClientError('conflict', messages.conflict);
}
let running: ReturnType<typeof perform> | undefined;
export function synchronize(progress: (message: string) => void = () => {}, onArchive: (archive: Archive) => void = () => {}, choice?: ConflictChoice) {
  if (running) return running;
  running = (async () => navigator.locks ? navigator.locks.request('sizuku-sync', () => perform(progress, onArchive, choice)) : perform(progress, onArchive, choice))().finally(() => { running = undefined; });
  return running;
}
