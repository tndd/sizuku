import type {RecordItem} from './model.ts';
import type {Catalog} from './tags.ts';

export const searchText = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ja').trim();

export function searchRecords(records: RecordItem[], query: string, tag = '') {
 const text = searchText(query);
 return records.filter(record => (!tag || record.tags.includes(tag)) && (!text || searchText(record.note).includes(text)))
  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export function suggestedTags(catalog: Catalog, query: string, selected = '') {
 const text = searchText(query);
 return text ? catalog.tags.filter(tag => !tag.archived && tag.name !== selected && searchText(tag.name).includes(text)) : [];
}
