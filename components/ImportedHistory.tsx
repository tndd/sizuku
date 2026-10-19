'use client';
import type {SitesArchive} from '../lib/sites-archive';

function download(source: SitesArchive) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(source, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `shizuku-original-${source.exportedAt.slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ImportedHistory({archives}: {archives?: SitesArchive[]}) {
  if (!archives?.length) return null;
  return <section className="imported-history" aria-label="旧しずくから移植したデータ">
    <h3>旧しずくから移植したデータ</h3>
    <p className="footnote">記録は日々の一覧に追加しています。一日の総括とごみ箱はここで確認できます。元の日時・更新日時・タグ設定・同期履歴を含む原本も、端末と非公開リポジトリに保持します。</p>
    {archives.map((source, index) => <details key={index}>
      <summary>{source.entries.length}件の記録 · 総括{source.summaries.length}件 · ごみ箱{source.trash.length}件（{source.exportedAt.slice(0, 10)}書出し）</summary>
      <button className="setting-row" onClick={() => download(source)}>移植元のJSONを書き出す <span>↓</span></button>
      <h4>一日の総括</h4>
      {source.summaries.length ? source.summaries.map(s => <article key={s.date}>
        <strong>{s.date} · 体調 {s.score}/5</strong><p style={{whiteSpace: 'pre-wrap'}}>{s.note || 'コメントなし'}</p>
      </article>) : <p>総括はありません。</p>}
      <h4>ごみ箱</h4><p className="footnote">削除済みの記録として保持し、日々の一覧や統計には加えていません。</p>
      {source.trash.length ? source.trash.map(t => <article key={t.key}>
        <strong>{t.value.date} · {t.kind === 'entry' ? '記録' : '一日の総括'}</strong>
        <p style={{whiteSpace: 'pre-wrap'}}>{t.value.note || 'コメントなし'}</p>
        <small>削除日時：{t.deletedAt}</small>
      </article>) : <p>ごみ箱は空です。</p>}
    </details>)}
  </section>;
}
