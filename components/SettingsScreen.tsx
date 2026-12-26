'use client';
import { useRef } from 'react';
import { Download, Upload, ArrowLeft } from 'lucide-react';
import { ratingLabels, type Archive } from '../lib/model';
import { themes, type Theme } from '../lib/appearance';

export default function SettingsScreen({
  archive,
  theme,
  bubbleColors,
  today,
  demo,
  ready,
  busy,
  onChooseTheme,
  onToggleDemo,
  onImportFile,
}: {
  archive: Archive;
  theme: Theme;
  bubbleColors: readonly string[];
  today: string;
  demo: boolean;
  ready: boolean;
  busy: boolean;
  onChooseTheme: (next: Theme) => void;
  onToggleDemo: () => void;
  onImportFile: (file: File) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  function exportArchive() {
    const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sizuku-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="settings">
      <div className="surface-card settings-card">
        <h3>外観テーマ</h3>
        <div className="theme-options" role="group" aria-label="明暗のテーマ">
          {themes.map((t) => (
            <button
              type="button"
              key={t.value}
              aria-pressed={theme === t.value}
              onClick={() => onChooseTheme(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="settings-hint">
          体調の5段階は全画面で同じ色体系を使います。
        </p>
        <div className="appearance-swatches" aria-label="体調5段階の配色">
          {bubbleColors.map((c, i) => (
            <span key={i} style={{ background: c }}>
              <b>{i + 1}</b>
              <small>{ratingLabels[i]}</small>
            </span>
          ))}
        </div>
      </div>

      <div className="surface-card settings-card">
        <h3>データの書き出し・読み込み</h3>
        <p className="settings-hint">
          記録はこのブラウザーに保存され、非公開リポジトリへ自動同期します。バックアップのJSON書き出し・追加読み込みもできます。
        </p>

        <div className="settings-list">
          {demo && (
            <button
              type="button"
              className="setting-row"
              onClick={onToggleDemo}
              disabled={busy}
            >
              <span>自分の記録へ戻る</span>
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="setting-row" onClick={exportArchive}>
            <span>自分の記録を書き出す</span>
            <Download size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="setting-row"
            disabled={demo || !ready || busy}
            onClick={() => fileRef.current?.click()}
          >
            <span>sizukuバックアップを追加読み込み</span>
            <Upload size={16} aria-hidden="true" />
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              await onImportFile(f);
            } finally {
              if (fileRef.current) fileRef.current.value = '';
            }
          }}
        />
      </div>
    </section>
  );
}
