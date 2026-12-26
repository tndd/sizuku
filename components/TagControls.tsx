'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  GROUP_COLORS,
  TAG_ACCENT_COLORS,
  UNGROUPED,
  orderedGroups,
  groupAppearance,
  tagAppearance,
  tagColorless,
  moveGroup,
  saveGroupAppearance,
  catalogSchema,
  type Catalog,
  type TagDefinition,
  type GroupAppearance,
} from '../lib/tags';
import {
  tagChartColorForTag,
  tagColorForTag,
  tagAccentTone,
  nearestTagAccentColor,
} from '../lib/tag-charts';
import { TagPlus, FolderPlus, ArrowUp, ArrowDown, Pencil, Tag, Plus } from 'lucide-react';

function GroupDot() {
  return <span className="tag-group-dot" aria-hidden="true" />;
}

function editingTag(t: TagDefinition): TagDefinition {
  return t.color ? { ...t, color: nearestTagAccentColor(t.color) } : { ...t };
}

export const quantityOf = (q: Record<string, number> | undefined, name: string) =>
  q && Object.hasOwn(q, name) ? q[name] : 1;

export function TagMark({
  catalog,
  name,
  quantity = 1,
}: {
  catalog: Catalog;
  name: string;
  quantity?: number;
}) {
  const a = tagAppearance(catalog, name);
  const colorless = tagColorless(catalog, name);
  return (
    <span
      className="tag-mark"
      data-group-color={a.color}
      {...(colorless ? { 'data-colorless': true } : {})}
      style={
        colorless
          ? undefined
          : ({
              '--tag-tone': tagColorForTag(catalog, name),
              '--tag-tone-safe': tagAccentTone(catalog, name),
            } as CSSProperties)
      }
      title={`${a.group}グループ`}
    >
      <GroupDot />
      <span className="tag-label">{name}</span>
      {quantity !== 1 && <b>×{quantity}</b>}
    </span>
  );
}

export function TagBrowser({
  catalog,
  usage,
  expanded,
  onExpanded,
  onSelect,
  heading = 'よく使うタグ',
  chosen = [],
  disabled = false,
  ratingControl,
  addControl,
  headingAction,
}: {
  catalog: Catalog;
  usage: Record<string, number>;
  expanded: boolean;
  onExpanded: (open: boolean) => void;
  onSelect: (tag: string) => void;
  heading?: string;
  chosen?: string[];
  disabled?: boolean;
  ratingControl?: ReactNode;
  addControl?: ReactNode;
  headingAction?: ReactNode;
}) {
  const active = catalog.tags.filter((t) => !t.archived);
  const frequent = active
    .filter((t) => (Object.hasOwn(usage, t.name) ? usage[t.name] : 0) > 0)
    .sort((a, b) => (usage[b.name] ?? 0) - (usage[a.name] ?? 0) || a.name.localeCompare(b.name, 'ja'))
    .slice(0, 6);

  const chips = (names: string[]) => (
    <div className="tag-options">
      {names.map((name) => (
        <button
          type="button"
          key={name}
          aria-label={name}
          aria-pressed={chosen.includes(name)}
          disabled={disabled || (!chosen.includes(name) && chosen.length >= 20)}
          onClick={() => onSelect(name)}
        >
          <TagMark catalog={catalog} name={name} />
        </button>
      ))}
    </div>
  );

  return (
    <div className="tag-browser">
      <section className="frequent-tags">
        <h3>
          {heading}
          {heading !== 'よく使うタグ' && <small>よく使うタグ</small>}
          {headingAction}
        </h3>
        {frequent.length ? (
          chips(frequent.map((t) => t.name))
        ) : (
          <p className="footnote">使ったタグがここに並びます。</p>
        )}
      </section>
      <div className="all-tags-row">
        <details
          className="all-tag-groups"
          open={expanded || !frequent.length}
          onToggle={(e) => onExpanded(e.currentTarget.open)}
        >
          <summary>
            <span className="nav-ic" aria-hidden="true">
              <Tag size={16} aria-hidden="true" />
            </span>
            タグ一覧
          </summary>
          <div className="tag-group-list">
            {orderedGroups(catalog.groups).map((group) => (
              <section key={group}>
                <h3 data-group-color={groupAppearance(catalog, group).color}>
                  <GroupDot /> {group}
                </h3>
                {chips(active.filter((t) => t.group === group).map((t) => t.name))}
              </section>
            ))}
          </div>
        </details>
        {addControl}
        {ratingControl}
      </div>
    </div>
  );
}

export function TagPicker({
  catalog,
  usage,
  chosen,
  quantities,
  onChosen,
  onQuantities,
  disabled,
  ratingControl,
  onSaveCatalog,
  headingAction,
}: {
  catalog: Catalog;
  usage: Record<string, number>;
  chosen: string[];
  quantities: Record<string, number>;
  onChosen: (v: string[]) => void;
  onQuantities: (q: Record<string, number>) => void;
  disabled: boolean;
  ratingControl?: ReactNode;
  onSaveCatalog?: (c: Catalog) => Promise<void>;
  headingAction?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState<TagDefinition | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');
  const addFormRef = useRef<HTMLDivElement>(null);
  const addingOpen = !!adding;

  useEffect(() => {
    if (addingOpen) {
      addFormRef.current?.scrollIntoView({ block: 'nearest' });
      addFormRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    }
  }, [addingOpen]);

  const toggle = (t: string) => {
    if (chosen.includes(t)) {
      onChosen(chosen.filter((x) => x !== t));
      const next = { ...quantities };
      delete next[t];
      onQuantities(next);
    } else if (chosen.length < 20) {
      onChosen([...chosen, t]);
    }
  };

  const openAdd = () => {
    setAddError('');
    setAdding({ name: '', group: UNGROUPED, quantified: true, unit: '', archived: false, colorless: true });
  };

  async function submitAdd() {
    if (!adding || !onSaveCatalog || addBusy) return;
    const name = adding.name.trim();
    if (!name) {
      setAddError('タグ名を入力してください');
      return;
    }
    if (catalog.tags.some((t) => t.name === name)) {
      setAddError(`同じ名前のタグ「${name}」が既にあります`);
      return;
    }
    if (chosen.length >= 20) {
      setAddError('選択できるタグは20件までです。いずれかを外してから追加してください');
      return;
    }
    setAddBusy(true);
    setAddError('');
    try {
      const checked = catalogSchema.safeParse({
        ...catalog,
        tags: [...catalog.tags, { ...adding, name }],
      });
      if (!checked.success) {
        throw new Error(checked.error.issues[0]?.message || '入力内容を確認してください');
      }
      await onSaveCatalog(checked.data);
      setAdding(null);
      onChosen([...chosen, name]);
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setAddBusy(false);
    }
  }

  const addControl = onSaveCatalog ? (
    <button
      type="button"
      className="tag-add-button"
      disabled={disabled || addBusy}
      onClick={openAdd}
    >
      <span className="nav-ic" aria-hidden="true">
        <Plus size={16} aria-hidden="true" />
      </span>
      タグ追加
    </button>
  ) : undefined;

  return (
    <div className="grouped-picker">
      {onSaveCatalog && adding && (
        <div ref={addFormRef} role="form" aria-label="タグ追加" className="tag-edit tag-add-form">
          <h3>タグ追加</h3>
          {addError && <p role="alert">{addError}</p>}
          <label>
            タグ名
            <input
              aria-label="タグ名"
              maxLength={30}
              required
              disabled={disabled || addBusy}
              value={adding.name}
              onChange={(e) => setAdding({ ...adding, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitAdd();
                }
              }}
            />
          </label>
          <label>
            所属グループ
            <select
              aria-label="所属グループ"
              disabled={disabled || addBusy}
              value={adding.group}
              onChange={(e) => setAdding({ ...adding, group: e.target.value })}
            >
              {orderedGroups(catalog.groups).map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <div className="tag-add-actions">
            <button
              type="button"
              className="tag-edit-cancel"
              disabled={addBusy}
              onClick={() => {
                setAdding(null);
                setAddError('');
              }}
            >
              キャンセル
            </button>
            <button
              type="button"
              className="pill tag-edit-save"
              disabled={disabled || addBusy}
              onClick={() => void submitAdd()}
            >
              タグを保存
            </button>
          </div>
        </div>
      )}

      <TagBrowser
        catalog={catalog}
        usage={usage}
        expanded={expanded}
        onExpanded={setExpanded}
        onSelect={toggle}
        chosen={chosen}
        disabled={disabled}
        ratingControl={ratingControl}
        addControl={addControl}
        headingAction={headingAction}
      />

      {!!chosen.length && (
        <section className="quantity-cart">
          <h3>今回のタグ</h3>
          {chosen.map((t) => (
            <div className="quantity-row" key={t}>
              <TagMark catalog={catalog} name={t} />
              <div className="quantity-stepper">
                <button
                  type="button"
                  aria-label={`${t}を1減らす`}
                  disabled={
                    disabled ||
                    !Number.isFinite(quantityOf(quantities, t)) ||
                    quantityOf(quantities, t) <= 1
                  }
                  onClick={() =>
                    onQuantities({ ...quantities, [t]: Math.max(1, quantityOf(quantities, t) - 1) })
                  }
                >
                  −
                </button>
                <input
                  aria-label={`${t}の数量・強度`}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="1000000"
                  step="1"
                  value={Number.isNaN(quantityOf(quantities, t)) ? '' : quantityOf(quantities, t)}
                  disabled={disabled}
                  onChange={(e) => {
                    const next = e.target.valueAsNumber;
                    if (Number.isNaN(next) || Number.isInteger(next)) {
                      onQuantities({ ...quantities, [t]: next });
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label={`${t}を1増やす`}
                  disabled={
                    disabled ||
                    !Number.isFinite(quantityOf(quantities, t)) ||
                    quantityOf(quantities, t) >= 1000000
                  }
                  onClick={() =>
                    onQuantities({
                      ...quantities,
                      [t]: Math.min(1000000, quantityOf(quantities, t) + 1),
                    })
                  }
                >
                  ＋
                </button>
              </div>
              <button
                type="button"
                aria-label={`${t}を外す`}
                disabled={disabled}
                onClick={() => toggle(t)}
              >
                ×
              </button>
            </div>
          ))}
          <p className="footnote">数値は今回だけ。</p>
        </section>
      )}
    </div>
  );
}

export function TagManager({
  catalog,
  onSave,
  disabled,
}: {
  catalog: Catalog;
  onSave: (c: Catalog, rename?: { from: string; to: string }) => Promise<void>;
  disabled: boolean;
}) {
  const [editing, setEditing] = useState<TagDefinition | null>(null);
  const [original, setOriginal] = useState('');
  const [group, setGroup] = useState('');
  const [oldGroup, setOldGroup] = useState('');
  const [groupOpen, setGroupOpen] = useState(false);
  const [appearance, setAppearance] = useState<GroupAppearance>({ color: 'blue', icon: 'folder' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editorRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (editing || groupOpen) {
      editorRef.current?.scrollIntoView({ block: 'nearest' });
      editorRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    }
  }, [original, oldGroup, !!editing, groupOpen]);

  async function save(c: Catalog, rename?: { from: string; to: string }) {
    setBusy(true);
    setError('');
    try {
      const checked = catalogSchema.safeParse(c);
      if (!checked.success) {
        throw new Error(checked.error.issues[0]?.message || '入力内容を確認してください');
      }
      await onSave(checked.data, rename);
      setEditing(null);
      setGroupOpen(false);
      setGroup('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="tag-manager" disabled={disabled || busy}>
      <legend>タグとグループ</legend>
      {error && !editing && !groupOpen && <p role="alert">{error}</p>}

      <div className="manager-actions">
        <button
          type="button"
          className="manager-add manager-add-primary"
          onClick={() => {
            setError('');
            setGroupOpen(false);
            setOriginal('');
            setEditing({
              name: '',
              group: UNGROUPED,
              quantified: true,
              unit: '',
              archived: false,
              colorless: true,
            });
          }}
        >
          <TagPlus size={18} aria-hidden="true" />
          タグを追加
        </button>
        <button
          type="button"
          className="manager-add"
          onClick={() => {
            setError('');
            setEditing(null);
            setGroupOpen(true);
            setOldGroup('');
            setGroup('新しいグループ');
            setAppearance({ color: 'blue', icon: 'folder' });
          }}
        >
          <FolderPlus size={18} aria-hidden="true" />
          グループを追加
        </button>
      </div>

      {orderedGroups(catalog.groups).map((g, i) => (
        <section className="surface-card tag-group-card" key={g}>
          <div className="section-heading">
            <h3 data-group-color={groupAppearance(catalog, g).color}>
              <GroupDot /> {g}
            </h3>
            {g !== UNGROUPED && (
              <div className="manager-group-actions">
                <button
                  type="button"
                  aria-label={`${g}を上へ`}
                  disabled={i === 0 || busy || disabled}
                  onClick={() => void save(moveGroup(catalog, g, -1))}
                >
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`${g}を下へ`}
                  disabled={i === catalog.groups.length - 2 || busy || disabled}
                  onClick={() => void save(moveGroup(catalog, g, 1))}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`${g}を編集`}
                  onClick={() => {
                    setError('');
                    setEditing(null);
                    setGroupOpen(true);
                    setOldGroup(g);
                    setGroup(g);
                    setAppearance(groupAppearance(catalog, g));
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <div className="tag-options">
            {catalog.tags
              .filter((t) => t.group === g)
              .map((t) => (
                <button
                  type="button"
                  key={t.name}
                  className={t.archived ? 'archived' : ''}
                  {...(tagColorless(catalog, t.name) ? { 'data-colorless': true } : {})}
                  style={
                    tagColorless(catalog, t.name)
                      ? undefined
                      : ({ '--tag-tone': tagColorForTag(catalog, t.name) } as CSSProperties)
                  }
                  onClick={() => {
                    setError('');
                    setGroupOpen(false);
                    setOriginal(t.name);
                    setEditing(editingTag(t));
                  }}
                >
                  <TagMark catalog={catalog} name={t.name} />
                  {t.archived && <span className="tag-hidden-label">非表示</span>}
                </button>
              ))}
          </div>
        </section>
      ))}

      {editing && (
        <form
          ref={editorRef}
          aria-label="タグの編集"
          className="tag-edit"
          onSubmit={(e) => {
            e.preventDefault();
            const name = editing.name.trim();
            const tag = { ...editing, name, quantified: true };
            void save(
              {
                ...catalog,
                tags: original
                  ? catalog.tags.map((t) => (t.name === original ? tag : t))
                  : [...catalog.tags, tag],
              },
              original && original !== name ? { from: original, to: name } : undefined,
            );
          }}
        >
          <h3>{original ? 'タグを編集' : 'タグを追加'}</h3>
          {error && <p role="alert">{error}</p>}
          <label>
            タグ名
            <input
              aria-label="タグ名"
              maxLength={30}
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <label>
            所属グループ
            <select
              aria-label="所属グループ"
              value={editing.group}
              onChange={(e) => setEditing({ ...editing, group: e.target.value })}
            >
              {orderedGroups(catalog.groups).map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <div className="tag-accent-field">
            <span>差し色</span>
            <div className="tag-accent-swatches" role="radiogroup" aria-label="差し色">
              <button
                type="button"
                role="radio"
                aria-checked={!editing.color && !editing.colorless}
                className={`tag-accent-auto${!editing.color && !editing.colorless ? ' selected' : ''}`}
                onClick={() => {
                  const next = { ...editing };
                  delete next.color;
                  delete next.colorless;
                  setEditing(next);
                }}
              >
                <span
                  className="tag-accent-dot"
                  style={{ background: tagChartColorForTag(editing.name.trim()) }}
                />
                自動
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!!editing.colorless}
                className={`tag-accent-auto${editing.colorless ? ' selected' : ''}`}
                onClick={() => {
                  const next = { ...editing };
                  delete next.color;
                  next.colorless = true;
                  setEditing(next);
                }}
              >
                <span className="tag-accent-none-dot" aria-hidden="true" />
                無色
              </button>
              {TAG_ACCENT_COLORS.map((c) => (
                <button
                  type="button"
                  role="radio"
                  key={c.id}
                  aria-checked={editing.color === c.id}
                  aria-label={c.name}
                  title={c.name}
                  className={`tag-accent-swatch${editing.color === c.id ? ' selected' : ''}`}
                  style={{ background: c.id }}
                  onClick={() => {
                    const next = { ...editing, color: c.id };
                    delete next.colorless;
                    setEditing(next);
                  }}
                />
              ))}
            </div>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={editing.archived}
              onChange={(e) => setEditing({ ...editing, archived: e.target.checked })}
            />
            選択候補から非表示にする
          </label>
          {original && (
            <p className="footnote">
              名前の変更は過去の記録と入力中のタグにも反映します。数量とメモは残ります。
            </p>
          )}
          <div className="tag-edit-actions">
            <button
              type="button"
              className="tag-edit-cancel"
              onClick={() => {
                setEditing(null);
                setError('');
              }}
            >
              キャンセル
            </button>
            <button type="submit" className="pill tag-edit-save">
              タグを保存
            </button>
          </div>
        </form>
      )}

      {groupOpen && (
        <form
          ref={editorRef}
          aria-label="グループの編集"
          className="tag-edit"
          onSubmit={(e) => {
            e.preventDefault();
            const name = group.trim();
            if (!name) {
              setError('グループ名を入力してください');
              return;
            }
            if (name === UNGROUPED) {
              setError('未分類は予約されたグループ名です');
              return;
            }
            if (catalog.groups.some((g) => g === name && g !== oldGroup)) {
              setError('グループ名の重複はできません');
              return;
            }
            void save(
              oldGroup
                ? saveGroupAppearance(catalog, oldGroup, name, appearance)
                : {
                    ...catalog,
                    groups: [...catalog.groups.filter((g) => g !== UNGROUPED), name, UNGROUPED],
                    groupStyles: { ...catalog.groupStyles, [name]: appearance },
                  },
            );
          }}
        >
          <h3>グループの設定</h3>
          {error && <p role="alert">{error}</p>}
          <label>
            名前
            <input
              aria-label="グループ名"
              maxLength={30}
              required
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            />
          </label>
          <label>
            色
            <select
              aria-label="グループの色"
              value={appearance.color}
              onChange={(e) =>
                setAppearance({
                  ...appearance,
                  color: e.target.value as GroupAppearance['color'],
                })
              }
            >
              {GROUP_COLORS.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="tag-edit-actions">
            <button
              type="button"
              className="tag-edit-cancel"
              onClick={() => {
                setGroupOpen(false);
                setError('');
              }}
            >
              キャンセル
            </button>
            <button type="submit" className="pill tag-edit-save">
              グループを保存
            </button>
          </div>
        </form>
      )}
    </fieldset>
  );
}
