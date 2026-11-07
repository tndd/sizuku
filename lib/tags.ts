import { z } from 'zod';
const DEFAULT_TAGS = ['日常','散歩','読書','休憩','仕事','食事','睡眠','服薬'];
export const UNGROUPED = '未分類';
export const FREQUENT = 'よく使うタグ';
// The existing groups array is the persisted display order. Names are its
// identities; retain backward compatibility and pin the reserved group last.
export function orderedGroups(groups: readonly string[]): string[] {
    return [...groups.filter(group => group !== UNGROUPED), UNGROUPED];
}
export const GROUP_COLORS = [
    { id: 'gray', name: 'グレー' }, { id: 'blue', name: '青' }, { id: 'teal', name: '青緑' },
    { id: 'green', name: '緑' }, { id: 'amber', name: '黄土' }, { id: 'rose', name: 'ローズ' }, { id: 'violet', name: '紫' },
] as const;
export const GROUP_ICONS = [
    { id: 'folder', name: 'フォルダー' }, { id: 'tag', name: 'タグ' }, { id: 'heart', name: 'ハート' },
    { id: 'pill', name: '薬' }, { id: 'leaf', name: '葉' }, { id: 'moon', name: '月' },
    { id: 'sun', name: '太陽' }, { id: 'coffee', name: 'カップ' }, { id: 'footprints', name: '足あと' },
    { id: 'utensils', name: '食事' }, { id: 'briefcase', name: '仕事' }, { id: 'sparkles', name: 'きらめき' },
] as const;
const appearanceSchema = z.object({
    color: z.enum(['gray', 'blue', 'teal', 'green', 'amber', 'rose', 'violet']),
    icon: z.enum(['folder', 'tag', 'heart', 'pill', 'leaf', 'moon', 'sun', 'coffee', 'footprints', 'utensils', 'briefcase', 'sparkles']),
}).strict();
export type GroupAppearance = z.infer<typeof appearanceSchema>;
const name = z.string().min(1).max(30);
export const catalogSchema = z.object({
    revision: z.number().int().nonnegative(),
    groupStyles: z.record(name, appearanceSchema).optional(),
    deletedNames: z.array(name).max(5000).optional(),
    groups: z.array(name.refine(n => n !== FREQUENT, 'よく使うタグは自動集計用の名前です')).max(50),
    tags: z.array(z.object({ name, group: name, quantified: z.boolean(), unit: z.string().trim().max(10), archived: z.boolean(), color: z.enum(['#cc473d', '#dd7f24', '#e0a80c', '#2e9e77', '#3d7bd0', '#8a54c2', '#de5f92', '#7d8a83', '#74b72e', '#63aed6', '#78a99a', '#8da7cb', '#b49ac3', '#d0a174', '#b59c6b', '#bf8f99', '#87908b', '#b5b5b5']).optional(), colorless: z.boolean().optional() }).strict()).max(1000)
}).strict().refine(c => c.groups.includes(UNGROUPED) && new Set(c.groups).size === c.groups.length, 'グループ名の重複、または未分類の削除はできません').refine(c => new Set(c.tags.map(t => t.name)).size === c.tags.length, '同じ名前のタグは一つまでです').refine(c => c.tags.every(t => c.groups.includes(t.group)), 'タグの所属先を確認してください').transform(c => ({ ...c, groups: orderedGroups(c.groups) }));
export type Catalog = z.infer<typeof catalogSchema>;
export type TagDefinition = Catalog['tags'][number];
export type TagAccentColor = NonNullable<TagDefinition['color']>;
// The fixed palette a tag's accent color is picked from in the tag editor:
// the unified palette fixed by sizuku-tag-color-anchor.md — the basic
// eight colors plus 黄緑 and 水色 (adopted 2026-10-27), ten in all. No
// values outside the anchor are offered here. The catalog schema above
// additionally keeps accepting the previous palette (LEGACY_TAG_ACCENT_
// COLORS below) so tags saved before this palette existed keep loading
// exactly as they were; legacy values are parseable, not pickable.
export const TAG_ACCENT_COLORS: readonly { id: TagAccentColor; name: string }[] = [
    { id: '#cc473d', name: 'あか' }, { id: '#dd7f24', name: 'オレンジ' }, { id: '#e0a80c', name: 'きいろ' },
    { id: '#2e9e77', name: 'みどり' }, { id: '#3d7bd0', name: 'あお' }, { id: '#8a54c2', name: 'むらさき' },
    { id: '#de5f92', name: 'ピンク' }, { id: '#7d8a83', name: 'グレー' },
    { id: '#74b72e', name: '黄緑' }, { id: '#63aed6', name: '水色' },
];
// The pre-unification palette (the six automatic chart colors plus two
// achromatic tones). Retained in the schema only for backward
// compatibility with already-saved catalogs; see the note above. At
// resolution time a saved legacy color is shown as its nearest unified
// palette color (nearestTagAccentColor in lib/tag-charts.ts); the
// stored value itself is never rewritten.
export const LEGACY_TAG_ACCENT_COLORS: readonly { id: TagAccentColor; name: string }[] = [
    { id: '#78a99a', name: 'みどり' }, { id: '#8da7cb', name: 'あお' }, { id: '#b49ac3', name: 'むらさき' },
    { id: '#d0a174', name: 'オレンジ' }, { id: '#b59c6b', name: 'からし' }, { id: '#bf8f99', name: 'ピンク' },
    { id: '#87908b', name: 'グレー' }, { id: '#b5b5b5', name: 'うすグレー' },
];
// Group colors are no longer a separate palette: each group color id
// resolves by name into the same unified palette above (anchor decision
// 2026-10-26). This map is the name resolution; app/globals.css carries
// the same values as the --group-tone custom properties keyed by
// [data-group-color], and a unit test keeps the two in step. 青緑 and 緑
// both resolve to みどり, and 黄土 resolves to きいろ.
export const GROUP_TONE_COLORS: Record<GroupAppearance['color'], TagAccentColor> = {
    gray: '#7d8a83', blue: '#3d7bd0', teal: '#2e9e77', green: '#2e9e77',
    amber: '#e0a80c', rose: '#de5f92', violet: '#8a54c2',
};
export function defaultCatalog(): Catalog { return { revision: 0, groups: ['生活', '症状', '薬・運動', UNGROUPED], tags: DEFAULT_TAGS.map((name, i) => ({ name, group: name === '服薬' ? '薬・運動' : '生活', quantified: true, unit: '', archived: false })) }; }
export function mergeCatalog(c: Catalog, names: string[]): Catalog { const known = new Set([...c.tags.map(t => t.name), ...(c.deletedNames ?? [])]); return { ...c, groups: orderedGroups(c.groups), tags: [...c.tags, ...[...new Set(names)].filter(n => !known.has(n)).map(name => ({ name, group: UNGROUPED, quantified: true, unit: '', archived: false, colorless: true }))] }; }
export function frequentTags(c: Catalog, usage: Record<string, number>) { return c.tags.filter(t => !t.archived && (usage[t.name] ?? 0) > 0).sort((a, b) => (usage[b.name] ?? 0) - (usage[a.name] ?? 0) || a.name.localeCompare(b.name, 'ja')).slice(0, 6); }

// Remove the definition, not historical observations. A tombstone prevents history scans from recreating it.
export function deleteTagDefinition(c: Catalog, tag: string): Catalog { return {...c, tags: c.tags.filter(t => t.name !== tag), deletedNames: [...new Set([...(c.deletedNames ?? []), tag])]}; }

export function moveGroup(c: Catalog, group: string, direction: -1 | 1): Catalog {
    const groups = orderedGroups(c.groups), from = groups.indexOf(group), to = from + direction;
    if (group !== UNGROUPED && from >= 0 && to >= 0 && to < groups.length - 1) {
        [groups[from], groups[to]] = [groups[to], groups[from]];
    }
    return { ...c, groups };
}

const neutral: GroupAppearance = { color: 'gray', icon: 'tag' };
const defaults: Record<string, GroupAppearance> = {
    '生活': { color: 'teal', icon: 'coffee' }, '症状': { color: 'rose', icon: 'heart' }, '薬・運動': { color: 'violet', icon: 'pill' },
};
export function groupAppearance(catalog: Catalog | undefined, group: string): GroupAppearance {
    if (group === UNGROUPED) return neutral;
    const stored = Object.prototype.hasOwnProperty.call(catalog?.groupStyles ?? {}, group) ? catalog?.groupStyles?.[group] : undefined;
    return stored ?? (Object.prototype.hasOwnProperty.call(defaults, group) ? defaults[group] : { color: 'blue', icon: 'folder' });
}
export function tagAppearance(catalog: Catalog | undefined, tag: string) {
    const group = catalog?.tags.find(t => t.name === tag)?.group ?? UNGROUPED;
    return { group, ...groupAppearance(catalog, group) };
}
// A tag's accent color lives on the tag definition itself (the optional
// `color` field, picked from TAG_ACCENT_COLORS in the tag editor). Tags
// without a saved color keep the automatic name-based color whose single
// source of truth is tagChartColorForTag in lib/tag-charts.ts; the effective
// color resolves through tagColorForTag there, so record accents and
// calendar tag charts always carry the same color for a tag.
// A definition with `colorless: true` is a third state, distinct from both:
// the reader explicitly chose no accent color (Issue #164). New tags are
// created colorless in the 未分類 group — every creation path (the tag
// picker, the tag manager, mergeCatalog's registration of names seen in
// records or imports) starts there, and the tag editor can move a tag
// between 自動・無色・a picked color. The flag lives on the definition, so
// it round-trips through the archive JSON that sync stores verbatim.
// Display surfaces branch on tagColorless below: marks paint no accent at
// all, and chart surfaces fall back to a neutral gray. A definition never
// carries both `color` and `colorless` from the editor; if data ever has
// both, colorless wins at display time.
export function tagColorless(catalog: Catalog | undefined, tag: string): boolean {
    return catalog?.tags.find(t => t.name === tag)?.colorless === true;
}
export function saveGroupAppearance(c: Catalog, oldName: string, name: string, appearance: GroupAppearance): Catalog {
    if (oldName === UNGROUPED) return c;
    const groupStyles = Object.fromEntries(Object.entries(c.groupStyles ?? {}).filter(([key]) => key !== oldName));
    return { ...c, groups: orderedGroups(c.groups.map(g => g === oldName ? name : g)),
        tags: c.tags.map(t => t.group === oldName ? { ...t, group: name } : t), groupStyles: { ...groupStyles, [name]: appearance } };
}
export function removeGroup(c: Catalog, group: string): Catalog {
    if (group === UNGROUPED) return c;
    return { ...c, groups: orderedGroups(c.groups.filter(g => g !== group)),
        tags: c.tags.map(t => t.group === group ? { ...t, group: UNGROUPED } : t),
        groupStyles: Object.fromEntries(Object.entries(c.groupStyles ?? {}).filter(([key]) => key !== group)) };
}
// Omit only the default display value; never rewrite a stored observation.
export function visibleTagQuantity(quantity = 1): number | null { return quantity === 1 ? null : quantity; }

// Prefix values so a real tag named "__all" never collides with a select sentinel.
export const tagSelectValue = (name: string) => name ? `tag:${name}` : '__all';
export const tagFromSelectValue = (value: string) => value.startsWith('tag:') ? value.slice(4) : '';
