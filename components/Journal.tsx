'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import {
  addRecord,
  deleteRecord,
  importArchive,
  readArchive,
  saveCatalog,
  updateRecord,
} from '../lib/storage';
import {
  catalogFor,
  dateOf,
  demoArchive,
  emptyArchive,
  localDateOf,
  replaceCatalog,
  sortedTags,
  todayKey,
  type Archive,
  type RecordItem,
} from '../lib/model';
import {
  darkBubbleColors,
  darkRatingColors,
  lightBubbleColors,
  lightRatingColors,
  type Theme,
} from '../lib/appearance';
import { syncBrowserTheme } from '../lib/browser-theme';
import { localTodayKey } from '../lib/demo';
import { visibleRecordWindow } from '../lib/journal-view';
import type { Catalog } from '../lib/tags';
import { useSidebarSwipe } from './useSidebarSwipe';
import { useJournalScroll } from './useJournalScroll';
import { useTagPickerModal } from './useTagPickerModal';
import { useTagCharts } from './TagCharts';
import { TagManager } from './TagControls';
import SidebarDrawer, { type Screen } from './SidebarDrawer';
import JournalFeed from './JournalFeed';
import JournalComposer from './JournalComposer';
import JournalEditor from './JournalEditor';
import JournalSearch from './JournalSearch';
import TagPickerSheet from './TagPickerSheet';
import CalendarScreen from './CalendarScreen';
import SettingsScreen from './SettingsScreen';
import Statistics from './Statistics';
import RepositorySync from './RepositorySync';

const SCREEN_TO_QUERY: Record<Screen, string | null> = {
  記録: null,
  検索: 'search',
  カレンダー: 'calendar',
  統計: 'stats',
  タグ: 'tags',
  設定: 'settings',
};

const QUERY_TO_SCREEN: Record<string, Screen> = {
  search: '検索',
  calendar: 'カレンダー',
  stats: '統計',
  tags: 'タグ',
  settings: '設定',
};

function screenFromLocation(): Screen {
  if (typeof window === 'undefined') return '記録';
  const param = new URLSearchParams(window.location.search).get('screen');
  return (param && QUERY_TO_SCREEN[param]) || '記録';
}

export default function Journal() {
  const [screen, setScreen] = useState<Screen>('記録');
  const [archive, setArchive] = useState<Archive>(emptyArchive);
  const [ready, setReady] = useState(false);
  const [demo, setDemo] = useState(false);
  const [theme, setTheme] = useState<Theme>('system');
  const [themeReady, setThemeReady] = useState(false);
  const [systemDark, setSystemDark] = useState(false);

  const [sidebar, setSidebar] = useState(false);
  const [sidebarPresent, setSidebarPresent] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pickerPresent, setPickerPresent] = useState(false);

  const [rating, setRating] = useState(3);
  const [note, setNote] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [pickerAt, setPickerAt] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const [filter, setFilter] = useState('');
  const [editingRecord, setEditingRecord] = useState<RecordItem | null>(null);
  const [sendFx, setSendFx] = useState<{ id: string; nonce: number } | null>(null);
  const [demoSession, setDemoSession] = useState<{ day: string; archive: Archive } | null>(null);

  const [syncRevision, setSyncRevision] = useState(0);
  const [syncMessage, setSyncMessage] = useState('');
  const [deviceToday, setDeviceToday] = useState(localTodayKey);
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [query, setQuery] = useState('');
  const [searchTag, setSearchTag] = useState('');
  const [returnToSearch, setReturnToSearch] = useState(false);
  const [focusedRecord, setFocusedRecord] = useState('');

  const menuTrigger = useRef<HTMLButtonElement>(null);
  const saving = useRef(false);
  const realDraft = useRef({
    note: '',
    chosen: [] as string[],
    quantities: {} as Record<string, number>,
    rating: 3,
    pickerAt: null as string | null,
  });

  const tagCharts = useTagCharts(demo);
  const openSidebar = useCallback(() => setSidebar(true), []);
  useSidebarSwipe(sidebar || picker || !!editingRecord, openSidebar);

  useEffect(() => {
    if (sidebar) {
      setSidebarPresent(true);
      return;
    }
    const timer = setTimeout(() => setSidebarPresent(false), 380);
    return () => clearTimeout(timer);
  }, [sidebar]);

  useEffect(() => {
    if (picker) {
      setPickerPresent(true);
      return;
    }
    const timer = setTimeout(() => setPickerPresent(false), 340);
    return () => clearTimeout(timer);
  }, [picker]);

  // Sync initial screen from URL and respond to browser Back/Forward.
  useEffect(() => {
    const initial = screenFromLocation();
    if (initial !== '記録') setScreen(initial);
    const onPop = () => {
      setScreen(screenFromLocation());
      setSidebar(false);
      setPicker(false);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const today = demo ? deviceToday : todayKey();
  const recordDay = useCallback((r: RecordItem) => (demo ? localDateOf(r) : dateOf(r)), [demo]);

  const data = useMemo(
    () =>
      demo
        ? demoSession && demoSession.day === today
          ? demoSession.archive
          : demoArchive(today, true)
        : archive,
    [demo, demoSession, today, archive],
  );

  useEffect(() => {
    if (!demo) setDemoSession(null);
  }, [demo]);

  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  const colors = dark ? darkRatingColors : lightRatingColors;
  const bubbleColors = dark ? darkBubbleColors : lightBubbleColors;
  const catalog = useMemo(() => catalogFor(data), [data]);

  const byDay = useMemo(() => {
    const map = new Map<string, RecordItem[]>();
    for (const record of data.records) {
      const day = recordDay(record);
      const rows = map.get(day);
      if (rows) rows.push(record);
      else map.set(day, [record]);
    }
    return map;
  }, [data.records, recordDay]);

  const rowsFor = useCallback((day: string) => byDay.get(day) ?? [], [byDay]);

  const usage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tag of data.tags) counts[tag] = 0;
    for (const record of data.records) {
      for (const tag of record.tags) counts[tag] = (counts[tag] ?? 0) + 1;
    }
    return counts;
  }, [data.tags, data.records]);

  const tags = useMemo(() => sortedTags(data.tags, data.records), [data.tags, data.records]);
  const days = useMemo(() => [...byDay.keys()].sort().reverse(), [byDay]);

  useEffect(() => {
    const refresh = () =>
      setDeviceToday((old) => {
        const next = localTodayKey();
        if (old !== next) setMonth((m) => (m === old.slice(0, 7) ? next.slice(0, 7) : m));
        return next;
      });
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SIZUKU_PREVIEW === 'true') {
      setDemo(true);
      setMonth(localTodayKey().slice(0, 7));
    }
    let live = true;
    readArchive()
      .then((a) => {
        if (live) {
          setArchive(a);
          setReady(true);
        }
      })
      .catch((e) => setError(e.message));

    let savedTheme: string | null = null;
    try {
      savedTheme = localStorage.getItem('sizuku-theme');
    } catch {}
    setTheme(savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : 'system');

    const media = matchMedia('(prefers-color-scheme: dark)');
    const onTheme = () => setSystemDark(media.matches);
    onTheme();
    setThemeReady(true);
    media.addEventListener('change', onTheme);

    const refresh = () =>
      readArchive()
        .then((a) => live && setArchive(a))
        .catch(() => {});
    window.addEventListener('focus', refresh);

    return () => {
      live = false;
      media.removeEventListener('change', onTheme);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  useEffect(() => {
    if (themeReady) syncBrowserTheme(dark);
  }, [dark, themeReady]);

  const journalScroll = useJournalScroll(
    screen === '記録',
    `${ready}:${demo}:${selectedDay}`,
    data.records.length,
  );
  const closeDialog = useCallback(() => setPicker(false), []);
  const pickerModal = useTagPickerModal(picker, closeDialog);
  const pickerOpen = useRef(picker);
  pickerOpen.current = picker;

  useLayoutEffect(() => {
    if (!picker) journalScroll.current?.release();
  }, [picker, journalScroll]);

  const openPicker = (button: HTMLButtonElement) => {
    pickerModal.prepare(button);
    journalScroll.current?.hold();
    setPicker(true);
  };

  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        !pickerOpen.current
      ) {
        setSidebar(false);
      }
    }
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  async function send(atOverride?: string | null) {
    if (saving.current || !ready || demo) return false;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const at = atOverride ?? new Date().toISOString();
      const entry = {
        id: crypto.randomUUID(),
        at,
        rating,
        ratingExplicit: true,
        note: note.trim(),
        tags: chosen,
        quantities: Object.fromEntries(
          chosen.filter((t) => Object.hasOwn(quantities, t)).map((t) => [t, quantities[t]]),
        ),
      };
      setArchive(await addRecord(entry));
      setSyncRevision((n) => n + 1);
      setNote('');
      setChosen([]);
      setQuantities({});
      setRating(3);
      setSelectedDay('');
      setFocusedRecord('');
      setNotice('この端末に保存しました');
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setSendFx({ id: entry.id, nonce: Date.now() });
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!sendFx) return;
    const timer = setTimeout(() => setSendFx(null), 1600);
    return () => clearTimeout(timer);
  }, [sendFx]);

  function sendFromPicker() {
    if (!ready || busy || demo) return;
    const at = pickerAt;
    void send(at).then((ok) => {
      if (ok) setPickerAt(null);
    });
    closeDialog();
  }

  const savePickerCatalog = async (c: Catalog) => {
    if (demo) {
      setDemoSession({ day: today, archive: replaceCatalog(data, c) });
      return;
    }
    const next = await saveCatalog(c);
    setArchive(next);
    setSyncRevision((n) => n + 1);
  };

  function navigate(next: Screen) {
    if (next !== screen && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const q = SCREEN_TO_QUERY[next];
      if (q) url.searchParams.set('screen', q);
      else url.searchParams.delete('screen');
      window.history.pushState({ screen: next }, '', url.toString());
    }
    setScreen(next);
    setError('');
    setNotice('');
    setSidebar(false);
    setPicker(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function goDay(day: string, focus = '') {
    setSelectedDay(day);
    setFocusedRecord(focus);
    setVisibleLimit(100);
    navigate('記録');
  }

  function toggleDemo() {
    if (saving.current || busy) return;
    if (!demo) {
      realDraft.current = {
        note,
        chosen: [...chosen],
        quantities: { ...quantities },
        rating,
        pickerAt,
      };
      setNote('');
      setChosen([]);
      setQuantities({});
      setRating(3);
      setPickerAt(null);
    } else {
      const draft = realDraft.current;
      setNote(draft.note);
      setChosen([...draft.chosen]);
      setQuantities({ ...draft.quantities });
      setRating(draft.rating);
      setPickerAt(draft.pickerAt);
    }
    setPicker(false);
    setReturnToSearch(false);
    setFocusedRecord('');
    setDemo(!demo);
    setDeviceToday(localTodayKey());
    setMonth((!demo ? localTodayKey() : todayKey()).slice(0, 7));
    setSelectedDay('');
    setNotice(!demo ? 'デモ表示中。実際の記録は変更しません。' : '自分の記録に戻りました');
  }

  function changeMonth(delta: number) {
    const d = new Date(`${month}-15T12:00:00+09:00`);
    d.setUTCMonth(d.getUTCMonth() + delta);
    setMonth(d.toISOString().slice(0, 7));
  }

  const allVisible = useMemo(
    () =>
      (selectedDay ? (byDay.get(selectedDay) ?? []) : data.records)
        .slice()
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [selectedDay, byDay, data.records],
  );

  const visible = useMemo(
    () => visibleRecordWindow(allVisible, visibleLimit, focusedRecord),
    [allVisible, visibleLimit, focusedRecord],
  );

  return (
    <div
      className={`app${screen === '記録' ? ' is-journal' : ''}`}
      style={{ '--rating': colors[rating - 1], '--rating-text': '#222825' } as React.CSSProperties}
    >
      <header inert={sidebar || picker}>
        <button
          ref={menuTrigger}
          type="button"
          className="icon"
          aria-label="メニューを開く"
          aria-expanded={sidebar}
          onClick={() => setSidebar(true)}
        >
          <Menu size={19} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <h1>{screen}</h1>
      </header>

      {demo && (
        <div className="demo-banner">
          <span>デモ · 架空データ · 730日間・{data.records.length}件</span>
          <button type="button" onClick={toggleDemo} disabled={busy}>
            自分の記録へ
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}

      <main className={screen === '記録' ? 'journal-main' : undefined} inert={sidebar || picker}>
        {screen === '記録' && (
          <JournalFeed
            visible={visible}
            totalCount={allVisible.length}
            visibleLimit={visibleLimit}
            ready={ready}
            demo={demo}
            busy={busy}
            dark={dark}
            selectedDay={selectedDay}
            focusedRecord={focusedRecord}
            returnToSearch={returnToSearch}
            catalog={catalog}
            colors={colors}
            bubbleColors={bubbleColors}
            sendFx={sendFx}
            recordDay={recordDay}
            rowsFor={rowsFor}
            onReturnToSearch={() => {
              setReturnToSearch(false);
              navigate('検索');
            }}
            onClearDay={() => {
              setSelectedDay('');
              setFocusedRecord('');
            }}
            onShowMore={() => setVisibleLimit((n) => n + 100)}
            onEdit={setEditingRecord}
          />
        )}

        {screen === 'カレンダー' && (
          <CalendarScreen
            data={data}
            catalog={catalog}
            tags={tags}
            today={today}
            month={month}
            filter={filter}
            demo={demo}
            dark={dark}
            colors={colors}
            bubbleColors={bubbleColors}
            tagCharts={tagCharts}
            recordDay={recordDay}
            rowsFor={rowsFor}
            onChangeMonth={changeMonth}
            onFilter={setFilter}
            onSelectDay={goDay}
          />
        )}

        {screen === '統計' && <Statistics archive={data} demo={demo} colors={colors} />}

        {screen === '設定' && (
          <SettingsScreen
            archive={archive}
            theme={theme}
            bubbleColors={bubbleColors}
            today={today}
            demo={demo}
            ready={ready}
            busy={busy}
            onChooseTheme={(next) => {
              try {
                localStorage.setItem('sizuku-theme', next);
              } catch {}
              setTheme(next);
            }}
            onToggleDemo={toggleDemo}
            onImportFile={async (file) => {
              try {
                if (file.size > 16 * 1024 * 1024) {
                  throw Error('16MB以下のファイルを選んでください。');
                }
                setArchive(await importArchive(JSON.parse(await file.text())));
                setSyncRevision((n) => n + 1);
                setNotice('重複を除いて追加しました。');
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        )}

        {screen === 'タグ' && (
          <section className="tags-screen">
            <TagManager
              catalog={catalog}
              disabled={demo || !ready || busy}
              onSave={async (c, rename) => {
                setBusy(true);
                try {
                  const next = await saveCatalog(c, rename);
                  setArchive(next);
                  setSyncRevision((n) => n + 1);
                  if (rename) {
                    setChosen((prev) => prev.map((t) => (t === rename.from ? rename.to : t)));
                    setQuantities((q) =>
                      Object.fromEntries(
                        Object.entries(q).map(([t, v]) => [t === rename.from ? rename.to : t, v]),
                      ),
                    );
                    if (filter === rename.from) setFilter(rename.to);
                    setSearchTag((s) => (s === rename.from ? rename.to : s));
                    tagCharts.rename(rename.from, rename.to);
                  }
                  setNotice('タグ設定を保存しました');
                } finally {
                  setBusy(false);
                }
              }}
            />
          </section>
        )}

        {screen === '検索' && (
          <JournalSearch
            records={data.records}
            catalog={catalog}
            usage={usage}
            query={query}
            onQuery={setQuery}
            tag={searchTag}
            onTag={setSearchTag}
            local={demo}
            colors={colors}
            onOpen={(r) => {
              setReturnToSearch(true);
              goDay(recordDay(r), r.id);
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  document
                    .querySelector(`[data-record-id="${r.id}"]`)
                    ?.scrollIntoView({ block: 'center', behavior: 'instant' }),
                ),
              );
            }}
          />
        )}

        <RepositorySync
          visible={screen === '設定'}
          demo={demo}
          ready={ready}
          revision={syncRevision}
          onArchive={setArchive}
          onStatus={setSyncMessage}
        />
      </main>

      {screen === '記録' && (
        <div inert={sidebar || picker}>
          <JournalComposer
            note={note}
            onNote={setNote}
            chosen={chosen}
            onChosen={setChosen}
            quantities={quantities}
            onQuantities={setQuantities}
            catalog={catalog}
            rating={rating}
            onRating={setRating}
            colors={colors}
            bubbleColors={bubbleColors}
            onSend={() => void send()}
            onPicker={openPicker}
            disabled={!ready || busy}
            canSend={ready && !busy && !demo}
            demo={demo}
            status={syncMessage}
          />
        </div>
      )}

      <SidebarDrawer
        open={sidebar}
        present={sidebarPresent}
        screen={screen}
        days={days}
        today={today}
        demo={demo}
        colors={colors}
        rowsFor={rowsFor}
        menuTrigger={menuTrigger}
        onClose={() => setSidebar(false)}
        onNavigate={navigate}
        onSelectDay={goDay}
      />

      <TagPickerSheet
        open={picker}
        present={pickerPresent}
        modal={pickerModal}
        catalog={catalog}
        usage={usage}
        chosen={chosen}
        quantities={quantities}
        note={note}
        rating={rating}
        pickerAt={pickerAt}
        colors={colors}
        ready={ready}
        busy={busy}
        demo={demo}
        onChosen={setChosen}
        onQuantities={setQuantities}
        onNote={setNote}
        onRating={setRating}
        onPickerAt={setPickerAt}
        onSaveCatalog={!ready ? undefined : savePickerCatalog}
        onClose={closeDialog}
        onSend={sendFromPicker}
      />

      {editingRecord && (
        <JournalEditor
          record={editingRecord}
          catalog={catalog}
          usage={usage}
          colors={colors}
          onSaveCatalog={!ready ? undefined : savePickerCatalog}
          onClose={() => setEditingRecord(null)}
          onDelete={async () => {
            setArchive(await deleteRecord(editingRecord));
            setSyncRevision((n) => n + 1);
            setEditingRecord(null);
            setNotice('記録を削除しました');
          }}
          onSave={async (next) => {
            try {
              setArchive(await updateRecord(editingRecord, next));
              setSyncRevision((n) => n + 1);
              setEditingRecord(null);
              setNotice('記録の変更を保存しました');
            } catch (e) {
              setArchive(await readArchive());
              throw e;
            }
          }}
        />
      )}
    </div>
  );
}
