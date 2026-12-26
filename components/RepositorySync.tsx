'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { synchronize, SyncClientError } from '../lib/sync-client';
import { readSyncState, writeSyncState } from '../lib/storage';
import { ArchiveConflict, type ConflictChoice } from '../lib/sync-merge';
import { validateArchive, type Archive } from '../lib/model';
type Status = { configured: boolean; repository?: string };
export default function RepositorySync({ visible, demo, ready, revision, onArchive, onStatus }: {
  visible: boolean; demo: boolean; ready: boolean; revision: number;
  onArchive: (archive: Archive) => void; onStatus: (message: string) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [lastSynced, setLastSynced] = useState(''), [conflict, setConflict] = useState(false), [authRequired, setAuthRequired] = useState(false);
  const [restore, setRestore] = useState<{ name: string; archive: Archive } | null>(null), [restoring, setRestoring] = useState(false);
  const restoreInput = useRef<HTMLInputElement>(null);
  const active = useRef(false), attemptedRevision = useRef(-1), latestRevision = useRef(revision);
  latestRevision.current = revision;
  const callbacks = useRef({ onArchive, onStatus });
  callbacks.current = { onArchive, onStatus };
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/sync', { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(15000) });
      if (response.type === 'opaqueredirect' || response.redirected || response.status === 401) { setAuthRequired(true); return; }
      if (!response.ok && response.status !== 503) throw Error();
      setStatus(await response.json()); setAuthRequired(false);
    } catch { setError('同期設定を確認できません。接続を確認してください。'); }
  }, []);
  useEffect(() => {
    void refresh();
    readSyncState().then(s => setLastSynced(s.lastSynced ?? '')).catch(() => {});
  }, [refresh]);
  const sync = useCallback(async (choice?: ConflictChoice) => {
    if (active.current || demo || !ready || !status?.configured || authRequired) return;
    active.current = true; setBusy(true); setError(''); setConflict(false);
    const startedRevision = latestRevision.current;
    try {
      const result = await synchronize(setMessage, archive => callbacks.current.onArchive(archive), choice);
      setLastSynced(result.lastSynced); setMessage('非公開リポジトリに保存しました。');
    } catch (e) {
      setError((e as Error).message); setMessage('');
      setConflict(e instanceof ArchiveConflict);
      if (e instanceof SyncClientError && e.code === 'platform_auth') setAuthRequired(true);
    } finally {
      active.current = false; attemptedRevision.current = startedRevision; setBusy(false);
    }
  }, [demo, ready, status?.configured, authRequired]);
  const chooseRestoreFile = async (file: File | undefined) => {
    if (restoreInput.current) restoreInput.current.value = '';
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw Error('16MB以下のファイルを選んでください。');
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as Archive).records)) throw Error('sizukuの書き出しファイルではないようです。');
      setError(''); setRestore({ name: file.name, archive: validateArchive(parsed) });
    } catch (e) { setRestore(null); setError(e instanceof SyntaxError ? 'ファイルを読み込めませんでした。JSONファイルを選んでください。' : (e as Error).message); }
  };
  const runRestore = async () => {
    if (!restore || restoring || active.current || demo || !ready) return;
    const post = async (action: Record<string, unknown>): Promise<{ headSha?: string } | null> => {
      let response: Response;
      try {
        response = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action), credentials: 'same-origin', redirect: 'manual', signal: AbortSignal.timeout(120000) });
      } catch { throw new SyncClientError('transport_unknown', '通信できません。端末内の記録は保持しています。'); }
      if (response.type === 'opaqueredirect' || response.redirected || response.status === 401) throw new SyncClientError('platform_auth', 'Vercelの認証を更新してください。端末内の記録は保持しています。');
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new SyncClientError(data.status ?? 'sync_failed', data.status === 'conflict' ? '保存先が更新されていたため、作り直しを中止しました。もう一度ファイルを選んでください。' : '作り直しに失敗しました。端末内の記録は保持しています。');
      return data;
    };
    const execute = async () => {
      const info = await post({ action: 'snapshot' });
      const result = await post({ action: 'publish', archive: restore.archive, expectedHeadSha: info?.headSha ?? null });
      const lastSynced = new Date().toISOString();
      if (result?.headSha) {
        await writeSyncState({ version: 2, headSha: result.headSha, base: restore.archive, lastSynced });
        setLastSynced(lastSynced);
      }
      setConflict(false);
    };
    active.current = true; setRestoring(true); setError(''); setMessage('');
    try {
      if (navigator.locks) await navigator.locks.request('sizuku-sync', execute);
      else await execute();
      setRestore(null); setMessage('保存先を書き出しファイルの内容で作り直しました。');
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof SyncClientError && e.code === 'platform_auth') setAuthRequired(true);
      if (e instanceof SyncClientError && e.code === 'conflict') setRestore(null);
    } finally { active.current = false; setRestoring(false); }
  };
  // -1 makes every fresh mount check pending/local changes, even after reload.
  // Failed unchanged revisions wait for an explicit retry or a reconnect event.
  useEffect(() => {
    if (revision === attemptedRevision.current || !ready || !status?.configured || demo || busy || authRequired || conflict) return;
    const timer = setTimeout(() => void sync(), attemptedRevision.current < 0 ? 0 : 1800);
    return () => clearTimeout(timer);
  }, [revision, ready, status?.configured, demo, busy, authRequired, conflict, sync]);
  useEffect(() => {
    const resume = () => { void refresh(); if (navigator.onLine && !conflict) void sync(); };
    window.addEventListener('online', resume); window.addEventListener('focus', resume);
    return () => { window.removeEventListener('online', resume); window.removeEventListener('focus', resume); };
  }, [sync, refresh, conflict]);
  useEffect(() => {
    callbacks.current.onStatus(busy ? '同期中…' : error || authRequired ? '同期を確認してください（設定）' : '');
  }, [busy, error, authRequired]);
  return <section className="surface-card repository-sync" hidden={!visible} aria-label="非公開リポジトリとの同期">
    <h3>保存と同期</h3>
    <p className="footnote">記録はまずこの端末に保存し、非公開リポジトリへ自動同期します。アプリを開いたときや通信が戻ったときにも確認します。</p>
    {authRequired ? <><p>Vercelの認証が必要です。端末内の記録は残っています。</p><button className="pill" onClick={() => location.reload()}>Vercelで認証し直す</button></>
      : !status ? <><p>接続設定を確認しています…</p><button className="quiet" onClick={() => void refresh()}>再確認</button></>
      : !status.configured ? <p>サーバー側の同期設定がまだ完了していません。端末内への保存は利用できます。</p>
      : <><p className="sync-destination">保存先：{status.repository} <span>非公開</span></p>
        <button className="pill" disabled={busy || demo || !ready} onClick={() => void sync()}>{busy ? '同期中…' : '今すぐ同期'}</button>
        {lastSynced && <p className="footnote">最終同期：{new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tokyo' }).format(new Date(lastSynced))}</p>}
        <p><button className="quiet" disabled={busy || restoring || demo || !ready} onClick={() => restoreInput.current?.click()}>書き出しファイルから保存先を作り直す</button></p>
        <input ref={restoreInput} type="file" accept="application/json,.json" hidden onChange={e => void chooseRestoreFile(e.target.files?.[0])} />
        {restore && <div><p>保存先の内容がこのファイル（{restore.name}）の内容で作り直されます。いま保存先にある内容は、このファイルの内容に置き換わります。</p>
          <div className="sync-actions"><button className="pill" disabled={restoring || demo || !ready} onClick={() => void runRestore()}>{restoring ? '作り直しています…' : 'この内容で作り直す'}</button><button className="quiet" disabled={restoring} onClick={() => setRestore(null)}>やめる</button></div></div>}
      </>}
    {demo && <p className="footnote">デモの架空データは同期しません。</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {conflict && <div className="sync-conflict"><p>競合した記録とタグ設定について、採用する側を選びます。タグ設定は全体を選択します。競合しない記録は両方保持します。必要なら先に「自分の記録を書き出す」で控えを保存できます。</p>
      <div className="sync-actions"><button className="pill" disabled={busy || demo} onClick={() => void sync('local')}>端末側の変更を使う</button><button className="pill" disabled={busy || demo} onClick={() => void sync('remote')}>保存先の変更を使う</button></div></div>}
  </section>;
}
