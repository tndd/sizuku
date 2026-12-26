'use client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { RecordItem } from '../lib/model';
import type { Catalog } from '../lib/tags';
import { timelineConnection } from '../lib/timeline';
import { brandIconLargeUrl } from '../lib/brand-icon';
import JournalEntry from './JournalEntry';
import JournalTimeline from './JournalTimeline';

function YearBand({ first, text }: { first: boolean; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      const natural = el.scrollWidth;
      const avail = el.clientWidth;
      if (natural > avail) {
        const base = parseFloat(getComputedStyle(el).fontSize);
        el.style.fontSize = `${((base * avail) / natural).toFixed(2)}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    document.fonts?.ready.then(fit, () => {});
    return () => window.removeEventListener('resize', fit);
  }, [text]);
  return (
    <div ref={ref} className={`year-band${first ? ' is-first' : ''}`}>
      {text}
    </div>
  );
}

function dayBands(day: string, first: boolean, prevDay: string | undefined) {
  const showYear = first || prevDay === undefined || prevDay.slice(0, 4) !== day.slice(0, 4);
  const showMonth = first || prevDay === undefined || prevDay.slice(0, 7) !== day.slice(0, 7);
  return {
    showYear,
    showMonth,
    node: (
      <>
        {showYear && <YearBand first={first} text={`${day.slice(0, 4)}年`} />}
        {showMonth && <div className="month-band">{Number(day.slice(5, 7))}月</div>}
      </>
    ),
  };
}

function dayHeading(day: string, count: number) {
  const weekday = '日月火水木金土'[new Date(`${day}T12:00:00Z`).getUTCDay()];
  return (
    <div className={`day-heading${weekday === '日' ? ' is-sunday' : ''}`}>
      <span className="day-num">{Number(day.slice(-2))}日</span>
      <span className="day-weekday">{weekday}曜日</span>
      <span className="day-count">{count}件</span>
    </div>
  );
}

function entryGapPx(elapsedMs: number): number {
  const minutes = elapsedMs / 60000;
  return minutes <= 30
    ? 9
    : minutes <= 60
      ? 14
      : minutes <= 120
        ? 18
        : minutes <= 240
          ? 24
          : minutes <= 480
            ? 30
            : 35;
}

export default function JournalFeed({
  visible,
  totalCount,
  visibleLimit,
  ready,
  demo,
  busy,
  dark,
  selectedDay,
  focusedRecord,
  returnToSearch,
  catalog,
  colors,
  bubbleColors,
  sendFx,
  recordDay,
  rowsFor,
  onReturnToSearch,
  onClearDay,
  onShowMore,
  onEdit,
}: {
  visible: RecordItem[];
  totalCount: number;
  visibleLimit: number;
  ready: boolean;
  demo: boolean;
  busy: boolean;
  dark: boolean;
  selectedDay: string;
  focusedRecord: string;
  returnToSearch: boolean;
  catalog: Catalog;
  colors: string[];
  bubbleColors: string[];
  sendFx: { id: string; nonce: number } | null;
  recordDay: (record: RecordItem) => string;
  rowsFor: (day: string) => RecordItem[];
  onReturnToSearch: () => void;
  onClearDay: () => void;
  onShowMore: () => void;
  onEdit: (record: RecordItem) => void;
}) {
  const timelineRef = useRef<HTMLElement>(null);

  const sendFxKind = useMemo((): 'line' | 'noline' | undefined => {
    if (!sendFx) return undefined;
    const index = visible.findIndex((r) => r.id === sendFx.id);
    if (index < 0) return undefined;
    return index > 0 && timelineConnection(visible[index - 1], visible[index], recordDay)
      ? 'line'
      : 'noline';
  }, [sendFx, visible, recordDay]);

  const dayGroups = useMemo(() => {
    const groups: {
      day: string;
      items: { record: RecordItem; gapStyle?: React.CSSProperties }[];
    }[] = [];
    visible.forEach((r, i) => {
      const prev = i ? visible[i - 1] : undefined;
      const elapsed =
        prev && recordDay(prev) === recordDay(r) ? Date.parse(r.at) - Date.parse(prev.at) : NaN;
      const gapStyle =
        Number.isFinite(elapsed) && elapsed >= 0
          ? ({ '--entry-pad-top': `${entryGapPx(elapsed) - 8}px` } as React.CSSProperties)
          : undefined;
      const day = recordDay(r);
      const group = groups[groups.length - 1];
      if (group && group.day === day) group.items.push({ record: r, gapStyle });
      else groups.push({ day, items: [{ record: r, gapStyle }] });
    });
    return groups;
  }, [visible, recordDay]);

  return (
    <section className="chat" ref={timelineRef}>
      <JournalTimeline
        records={visible}
        container={timelineRef}
        dayOf={recordDay}
        fx={sendFx ? { toId: sendFx.id, nonce: sendFx.nonce } : null}
      />

      {returnToSearch && (
        <button type="button" className="search-back" onClick={onReturnToSearch}>
          ‹ 検索結果に戻る
        </button>
      )}

      {selectedDay && (
        <button type="button" className="pill day-filter-pill" onClick={onClearDay}>
          {selectedDay} ×
        </button>
      )}

      {ready && !visible.length && (
        <div className="welcome">
          <img className="drop" src={brandIconLargeUrl} alt="" aria-hidden="true" />
          <h2>今日のあなたを、ひとしずく。</h2>
          <p>ひとことでも、タグだけでも。</p>
        </div>
      )}

      {totalCount > visibleLimit && (
        <button type="button" className="pill load-more-pill" onClick={onShowMore}>
          {focusedRecord ? '前後の記録' : '以前の記録'}を100件表示（残り
          {totalCount - visibleLimit}件）
        </button>
      )}

      {dayGroups.map((group, gi) => {
        const bands = dayBands(group.day, gi === 0, gi ? dayGroups[gi - 1].day : undefined);
        return (
          <section
            className={`day-section${bands.showYear || bands.showMonth ? ' has-bands' : ''}`}
            key={group.day}
            data-day={group.day}
          >
            {bands.node}
            <div className="day-card-wrap">
              <div className="day-card" aria-hidden="true" />
              {dayHeading(group.day, rowsFor(group.day).length)}
              {group.items.map(({ record: r, gapStyle }) => (
                <div className="entry-wrap" key={r.id} style={gapStyle}>
                  <JournalEntry
                    record={r}
                    catalog={catalog}
                    local={demo}
                    dark={dark}
                    bubbleColors={bubbleColors}
                    colors={colors}
                    fx={sendFxKind && sendFx?.id === r.id ? sendFxKind : undefined}
                    onEdit={!demo && !busy ? () => onEdit(r) : undefined}
                  />
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <div className="journal-tail" />
    </section>
  );
}
