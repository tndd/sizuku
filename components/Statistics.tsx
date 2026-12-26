'use client';
import { useMemo, useState } from 'react';
import type { Archive } from '../lib/model';
import { catalogFor } from '../lib/model';
import { lightRatingColors } from '../lib/appearance';
import { normalizeRecords } from '../lib/statistics/records';
import { analyzeOverviewFromDataset, type OverviewPeriod } from '../lib/statistics/overview';
import { analyzeShortTermFromDataset, type ShortTermWindow } from '../lib/statistics/short-term';
import { analyzeLongTermFromDataset, type LongTermSpan } from '../lib/statistics/long-term';
import OverviewTab from './statistics/OverviewTab';
import ShortTermTab from './statistics/ShortTermTab';
import LongTermTab from './statistics/LongTermTab';

type TabId = 'overview' | 'short' | 'long';

const TABS: readonly { id: TabId; label: string }[] = [
  { id: 'overview', label: '推移・リズム' },
  { id: 'short', label: '短期の反応' },
  { id: 'long', label: '継続・比較' },
];

export default function Statistics({
  archive,
  demo,
  colors = lightRatingColors,
}: {
  archive: Archive;
  demo: boolean;
  colors?: readonly string[];
}) {
  const [tab, setTab] = useState<TabId>('overview');
  const [period, setPeriod] = useState<OverviewPeriod>('90d');
  const [shortWindow, setShortWindow] = useState<ShortTermWindow>('short');
  const [shortFocusTag, setShortFocusTag] = useState<string | null>(null);
  const [longTag, setLongTag] = useState<string | null>(null);
  const [splitDay, setSplitDay] = useState<string | null>(null);
  const [spanDays, setSpanDays] = useState<LongTermSpan>(30);

  const timeZone = demo ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Tokyo';
  const catalog = useMemo(() => catalogFor(archive), [archive]);

  const parsed = useMemo(() => {
    try {
      return { dataset: normalizeRecords(archive.records, timeZone), error: null };
    } catch {
      return {
        dataset: null,
        error:
          '統計を計算できませんでした。記録の形式や重複を確認してください。保存済みの記録は変更していません。',
      };
    }
  }, [archive.records, timeZone]);

  const overview = useMemo(
    () =>
      parsed.dataset && tab === 'overview'
        ? analyzeOverviewFromDataset(parsed.dataset, archive.tags, period)
        : null,
    [parsed.dataset, archive.tags, period, tab],
  );

  const shortTerm = useMemo(
    () =>
      parsed.dataset && tab === 'short'
        ? analyzeShortTermFromDataset(parsed.dataset, archive.tags, shortWindow)
        : null,
    [parsed.dataset, archive.tags, shortWindow, tab],
  );

  const longTerm = useMemo(
    () =>
      parsed.dataset && tab === 'long'
        ? analyzeLongTermFromDataset(parsed.dataset, archive.tags, {
            tag: longTag,
            splitDay,
            spanDays,
          })
        : null,
    [parsed.dataset, archive.tags, longTag, splitDay, spanDays, tab],
  );

  if (parsed.error || !parsed.dataset) {
    return (
      <section className="statistics">
        <div className="stat-card">
          <p role="alert" className="error">
            {parsed.error}
          </p>
        </div>
      </section>
    );
  }

  if (!archive.records.length) {
    return (
      <section className="statistics empty-analysis">
        <div className="stat-card">
          <h2>まだ記録がありません</h2>
          <p>
            日々の体調や服薬を記録すると、体調の推移・頓服の反応・定時薬の前後比較をここで確認できます。
          </p>
        </div>
      </section>
    );
  }

  function handleInspectTag(tag: string, target: 'short' | 'long') {
    if (target === 'short') {
      setShortFocusTag(tag);
      setTab('short');
    } else {
      setLongTag(tag);
      setSplitDay(null);
      setTab('long');
    }
  }

  return (
    <section className="statistics">
      <div className="stat-tabs" role="tablist" aria-label="統計のビュー">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'on' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <OverviewTab
          overview={overview}
          period={period}
          onPeriod={setPeriod}
          catalog={catalog}
          colors={colors}
          onInspectTag={handleInspectTag}
        />
      )}

      {tab === 'short' && shortTerm && (
        <ShortTermTab
          analysis={shortTerm}
          window={shortWindow}
          onWindow={setShortWindow}
          focusedTag={shortFocusTag}
          onClearFocus={() => setShortFocusTag(null)}
          catalog={catalog}
          local={demo}
        />
      )}

      {tab === 'long' && longTerm && (
        <LongTermTab
          analysis={longTerm}
          onSelectTag={setLongTag}
          onSplitDay={setSplitDay}
          onSpanDays={setSpanDays}
          catalog={catalog}
          colors={colors}
        />
      )}
    </section>
  );
}
