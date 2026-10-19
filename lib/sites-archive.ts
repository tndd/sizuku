import {z} from 'zod';
import {catalogSchema} from './tags.ts';

const stamp = z.string().datetime({offset: true});
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value =>
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value);
const entry = z.object({
  id: z.string().uuid(), date: day, recordedAt: stamp, updatedAt: stamp,
  score: z.number().int().min(1).max(5).nullable(), note: z.string().max(4000),
  tags: z.array(z.string().min(1).max(30)).max(20),
  quantities: z.record(z.string().min(1).max(30), z.number().finite().positive().max(1000000)).optional(),
  pain: z.number().finite().nullable().optional()
}).strict();
const summary = z.object({date: day, score: z.number().int().min(1).max(5), note: z.string().max(4000), createdAt: stamp, updatedAt: stamp}).strict();
export const sitesArchiveSchema = z.object({
  format: z.literal('shizuku-local-v1'), environment: z.literal('production'), exportedAt: stamp,
  entries: z.array(entry).max(50000), summaries: z.array(summary).max(20000), catalog: catalogSchema,
  trash: z.array(z.object({key: z.string(), kind: z.enum(['entry', 'summary']), deletedAt: stamp, value: z.union([entry, summary])}).strict()
    .refine(t => t.kind === 'entry' ? 'id' in t.value && t.key === `entry:${t.value.id}` : !('id' in t.value) && t.key === `summary:${t.value.date}`)).max(50000),
  // Old synchronization history is retained as source evidence, never executed.
  sync: z.record(z.unknown()).optional()
}).strict().refine(a => new Set(a.entries.map(e => e.id)).size === a.entries.length && new Set(a.summaries.map(s => s.date)).size === a.summaries.length, '旧しずくの記録に重複があります');
export type SitesArchive = z.infer<typeof sitesArchiveSchema>;

function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + stable(v)).join(',') + '}';
  return JSON.stringify(value) ?? 'undefined';
}
/** Source snapshots are immutable: retain both when separate imports differ. */
export function mergeSitesArchives(...archives: (SitesArchive[] | undefined)[]): SitesArchive[] {
  return [...new Map(archives.flatMap(a => a ?? []).map(a => [stable(a), a])).values()];
}
