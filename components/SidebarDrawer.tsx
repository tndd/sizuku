'use client';
import { useEffect, useRef } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  Search,
  Settings,
  Tags,
  X,
} from 'lucide-react';
import { dailyRating, dayTitle, type RecordItem } from '../lib/model';
import { dayLabel, sidebarGroups } from '../lib/journal-view';
import { sidebarIconDataUrl } from '../lib/brand-variants';

export type Screen = '検索' | '記録' | 'カレンダー' | '統計' | 'タグ' | '設定';

export const NAVIGATION_ITEMS = [
  { label: '記録', Icon: BookOpen },
  { label: '検索', Icon: Search },
  { label: 'カレンダー', Icon: CalendarDays },
  { label: '統計', Icon: ChartNoAxesCombined },
  { label: 'タグ', Icon: Tags },
  { label: '設定', Icon: Settings },
] as const;

export default function SidebarDrawer({
  open,
  present,
  screen,
  days,
  today,
  demo,
  colors,
  rowsFor,
  menuTrigger,
  onClose,
  onNavigate,
  onSelectDay,
}: {
  open: boolean;
  present: boolean;
  screen: Screen;
  days: string[];
  today: string;
  demo: boolean;
  colors: readonly string[];
  rowsFor: (day: string) => RecordItem[];
  menuTrigger: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onNavigate: (screen: Screen) => void;
  onSelectDay: (day: string) => void;
}) {
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && present) {
      drawerRef.current?.querySelector<HTMLButtonElement>('nav button')?.focus();
    }
  }, [open, present]);

  useEffect(() => {
    if (!open && present) {
      menuTrigger.current?.focus({ preventScroll: true });
    }
  }, [open, present, menuTrigger]);

  if (!present) return null;

  function renderSidebarDay(day: string) {
    const rows = rowsFor(day);
    const score = dailyRating(rows, day, new Date(), demo);
    const title = dayTitle(rows, day, demo);
    const preview =
      title === day
        ? '体調の記録'
        : title.startsWith(`${day} · `)
          ? title.slice(day.length + 3)
          : title;

    return (
      <button
        type="button"
        className="sidebar-day"
        key={day}
        aria-label={`${day} ${preview}`}
        onClick={() => onSelectDay(day)}
      >
        <span
          className="sidebar-date"
          style={score ? ({ '--day-rating': colors[score - 1] } as React.CSSProperties) : undefined}
        >
          {dayLabel(day)}
        </span>
        <strong>{preview}</strong>
      </button>
    );
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return;
    const items = [
      ...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),summary'),
    ].filter((el) => el.getClientRects().length);
    const first = items[0];
    const last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  return (
    <div
      ref={drawerRef}
      className={`sidebar-layer ${open ? 'is-open' : 'is-closing'}`}
      inert={!open}
      aria-hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-label="メニュー"
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className="scrim"
        aria-label="メニューを閉じる"
        onClick={() => {
          onClose();
          menuTrigger.current?.focus();
        }}
      />
      <aside className="sidebar">
        <div className="sidebar-top">
          <strong>
            <img className="brand-mark" src={sidebarIconDataUrl} alt="" aria-hidden="true" />
            しずく
          </strong>
          <button
            type="button"
            className="icon"
            aria-label="閉じる"
            onClick={() => {
              onClose();
              menuTrigger.current?.focus();
            }}
          >
            <X size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="画面の切り替え">
          <div className="sidebar-nav-links">
            {NAVIGATION_ITEMS.filter((item) => item.label !== '設定').map(({ label, Icon }) => (
              <button
                type="button"
                className={screen === label ? 'active' : ''}
                aria-current={screen === label ? 'page' : undefined}
                key={label}
                onClick={() => onNavigate(label)}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <div className="sidebar-records">
            {sidebarGroups(days, today).map((month) => (
              <section className="sidebar-month" key={month.key}>
                {month.current ? (
                  <>
                    <h4>{month.label}</h4>
                    {month.groups.map((group) => (
                      <details className="sidebar-period" key={group.key} open>
                        <summary>{group.label}</summary>
                        {group.days.map(renderSidebarDay)}
                      </details>
                    ))}
                  </>
                ) : (
                  <details className="sidebar-period" open>
                    <summary>{month.label}</summary>
                    {month.days.map(renderSidebarDay)}
                  </details>
                )}
              </section>
            ))}
          </div>

          <div className="sidebar-footer">
            <button
              type="button"
              className={`sidebar-settings${screen === '設定' ? ' active' : ''}`}
              aria-label="設定"
              title="設定"
              onClick={() => onNavigate('設定')}
            >
              <Settings size={20} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        </nav>
      </aside>
    </div>
  );
}
