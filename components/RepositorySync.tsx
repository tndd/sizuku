'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { synchronize, SyncClientError } from '../lib/sync-client';
import { readSyncState } from '../lib/storage';
import { ArchiveConflict, type ConflictChoice } from '../lib/sync-merge';
import type { Archive } from '../lib/model';
type Status = { configured: boolean; repository?: string };
export default function RepositorySync({ visible, demo, ready, revision, onArchive, onStatus }: {
  visible: boolean; demo: boolean; ready: boolean; revision: number;
  onArchive: (archive: Archive) => void; onStatus: (message: string) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [lastSynced, setLastSynced] = useState(''), [conflict, setConflict] = useState(false), [authRequired, setAuthRequired] = useState(false);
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
  return <section className="repository-sync" hidden={!visible} aria-label="非公開リポジトリとの同期">
    <h3>保存と同期</h3>
    <p className="footnote">記録はまずこの端末に保存し、非公開リポジトリへ自動同期します。アプリを開いたときや通信が戻ったときにも確認します。</p>
    {authRequired ? <><p>Vercelの認証が必要です。端末内の記録は残っています。</p><button className="pill" onClick={() => location.reload()}>Vercelで認証し直す</button></>
      : !status ? <><p>接続設定を確認しています…</p><button className="quiet" onClick={() => void refresh()}>再確認</button></>
      : !status.configured ? <p>サーバー側の同期設定がまだ完了していません。端末内への保存は利用できます。</p>
      : <><p className="sync-destination">保存先：{status.repository} <span>非公開</span></p>
        <button className="pill" disabled={busy || demo || !ready} onClick={() => void sync()}>{busy ? '同期中…' : '今すぐ同期'}</button>
        {lastSynced && <p className="footnote">最終同期：{new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tokyo' }).format(new Date(lastSynced))}</p>}
      </>}
    {demo && <p className="footnote">デモの架空データは同期しません。</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {conflict && <div className="sync-conflict"><p>競合した記録とタグ設定について、採用する側を選びます。タグ設定は全体を選択します。競合しない記録は両方保持します。必要なら先に「自分の記録を書き出す」で控えを保存できます。</p>
      <div className="sync-actions"><button className="pill" disabled={busy || demo} onClick={() => void sync('local')}>端末側の変更を使う</button><button className="pill" disabled={busy || demo} onClick={() => void sync('remote')}>保存先の変更を使う</button></div></div>}
  </section>;
}
