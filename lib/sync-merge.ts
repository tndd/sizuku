import {mergeSitesArchives} from './sites-archive.ts';
import { catalogFor, validateArchive, type Archive, type RecordItem } from './model.ts';
export type ConflictChoice = 'local' | 'remote';
export class ArchiveConflict extends Error {
  constructor() { super('端末と保存先で同じ記録・タグ設定が変更されています。どちらの変更を使うか選んでください。'); this.name = 'ArchiveConflict'; }
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + stable(v)).join(',') + '}';
  return JSON.stringify(value) ?? 'undefined';
}
function select<T>(base: T, local: T, remote: T, choice?: ConflictChoice, uncertain = false): T {
  if (stable(local) === stable(remote)) return local;
  if (uncertain && local !== undefined && remote !== undefined) {
    if (choice) return choice === 'local' ? local : remote;
    throw new ArchiveConflict();
  }
  if (stable(remote) === stable(base)) return local;
  if (stable(local) === stable(base)) return remote;
  if (choice) return choice === 'local' ? local : remote;
  throw new ArchiveConflict();
}
/** Three-way merge: unchanged historical copies are not concurrent edits. */
export function mergeSyncedArchive(base: Archive, local: Archive, remote: Archive, choice?: ConflictChoice, uncertain = false): Archive {
  const index = (a: Archive) => new Map(a.records.map(r => [r.id, r]));
  const before = index(base), left = index(local), right = index(remote);
  const records: RecordItem[] = [];
  for (const id of new Set([...before.keys(), ...left.keys(), ...right.keys()])) {
    const record = select(before.get(id), left.get(id), right.get(id), choice, uncertain);
    if (record) records.push(record);
  }
  const original = catalogFor(base), ours = catalogFor(local), theirs = catalogFor(remote);
  const content = ({ revision: _revision, ...rest }: typeof ours) => rest;
  const selected = select(content(original), content(ours), content(theirs), choice, uncertain);
  const catalog = { ...selected, revision: Math.max(ours.revision, theirs.revision) };
  const sitesArchives = mergeSitesArchives(base.sitesArchives, local.sitesArchives, remote.sitesArchives);
  return validateArchive({
    format: 'sizuku-v1',
    records: records.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id)),
    tags: [...new Set([...catalog.tags.map(t => t.name), ...records.flatMap(r => r.tags)])],
    catalog,
    ...(sitesArchives.length ? {sitesArchives} : {})
  });
}
