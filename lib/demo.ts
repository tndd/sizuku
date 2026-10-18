import type { Archive, RecordItem } from './model.ts';
import { defaultCatalog } from './tags.ts';
import { shiftDay } from './journal.ts';

export const DEMO_DAYS = 730;
export const DEMO_SEED = 20261018;
export const DEMO_REFERENCE_DATE = '2026-10-18';
// Entirely synthetic observations. These scenarios exercise aggregation, not
// treatment efficacy. No real person's notes or health data are used.
export const localTodayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function demoArchive(today = localTodayKey(), local = false): Archive {
  let state = DEMO_SEED;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const records: RecordItem[] = [];
  const notes = ['朝はゆっくり支度した。', '買い物は近所で済ませた。', '会議の合間に窓を開けた。', '読みかけの本を少し進めた。', '洗濯をして、午後は家で過ごした。', '夕食のあとに短く歩いた。', '予定を減らして休むことにした。', '作業が一区切りついた。', '雨なので外出を明日にした。', '早めに画面を閉じた。', '昼ごはんはいつもより遅め。', '友人と電話で話した。'];
  const add = (day: number, time: string, rating: number | null, tags: string[], note = '', quantities?: Record<string, number>) => {
    const date = shiftDay(today, day - DEMO_DAYS + 1);
    tags = [...tags];
    if (time === '06:45' && [104, 519].includes(day)) tags.push('旅行');
    if (time === '06:45' && day >= 709 && day % 3 === 0) tags.push('ストレッチ');
    if (time === '06:45' && day >= 300 && day <= 330 && day % 7 === 0) tags.push('通院');
    // Independent deterministic assignment; no term for this tag in ratings.
    if (((Math.imul(day * 7 + records.length, 1103515245) + 12345) >>> 0) % 11 < 3) tags.push('音楽');
    // A local patch of low-state missing ratings, not a neutral observation.
    if (day >= 280 && day <= 310 && rating !== null && rating <= 2 && time !== '07:35') rating = null;
    records.push({ id: `d3e00000-0000-4000-8000-${String(records.length).padStart(12, '0')}`, at: local ? new Date(`${date}T${time}:00`).toISOString() : `${date}T${time}:00+09:00`, rating: rating ?? 3, ratingExplicit: rating !== null, note, tags, ...(quantities ? { quantities } : {}) });
  };
  for (let day = 0; day < DEMO_DAYS; day++) {
    const cycle = day % 37;
    const last = day === DEMO_DAYS - 1;
    // Missing observations, including multi-day gaps; never fill with neutral.
    if (!last && day !== 0 && (day % 83 >= 79 || day % 19 === 8)) continue;
    const tagOnly = last || day % 11 === 4;
    const wave = Math.sin(day / 27) * .7 + Math.sin(day / 91) * .45;
    const baseline = Math.max(1, Math.min(5, Math.round(3.3 + wave + (random() - .5) * 1.8)));
    // Worsening precedes the medication event. Later recovery varies and is
    // not attributable to medication: rest, time and baseline all also vary.
    if (cycle >= 12 && cycle <= 15 && !tagOnly) {
      add(day, '07:35', cycle === 12 ? 2 : 1, ['頭痛', '睡眠'], '朝から重く、予定を減らした。', { 睡眠: 5.5 });
      add(day, '12:10', null, ['服薬', '食事'], '', { 服薬: day % 2 ? .5 : 2 });
      add(day, '21:20', cycle === 15 ? 3 : 2, ['休憩'], cycle === 15 ? '夕方は少し落ち着いた。' : '今日は休む時間を多めにした。');
      continue;
    }
    const count = last ? 2 : 1 + Math.floor(random() * 5);
    const times = last ? ['00:00', '00:00'] : ['06:45', '10:15', '13:40', '18:25', '23:55'];
    for (let j = 0; j < count; j++) {
      const weekday = (day + 6) % 7;
      const tag = j === 0 ? '睡眠' : j === 1 ? (weekday === 0 || weekday === 6 ? '散歩' : '仕事') : j === 2 ? '食事' : j === 3 ? '読書' : '休憩';
      const tags = [tag, ...(day % 3 === 0 ? ['日常'] : []), ...(baseline <= 2 && j > 0 ? ['疲れ'] : [])];
      const quantities: Record<string, number> | undefined = tag === '睡眠' ? { 睡眠: 5 + Math.floor(random() * 8) / 2 } : tag === '散歩' ? { 散歩: day % 2 ? .5 : 2 } : undefined;
      const score = tagOnly || (day + j) % 9 === 0 ? null : Math.max(1, Math.min(5, baseline + (j === 4 ? -1 : 0)));
      add(day, times[j], score, tags, tagOnly || (day + j) % 3 !== 0 ? '' : notes[(day + j * 5) % notes.length], quantities);
    }
  }
  const catalog = defaultCatalog();
  catalog.tags = catalog.tags.map(t => t.name === '服薬' ? { ...t, quantified: true, unit: '錠' } : t.name === '睡眠' ? { ...t, quantified: true, unit: '時間' } : t.name === '散歩' ? { ...t, group: '薬・運動', quantified: true, unit: 'km' } : t);
  catalog.tags.push(...['旅行','ストレッチ','通院','音楽'].map(name => ({ name, group: name === 'ストレッチ' ? '薬・運動' : '生活', quantified: false, unit: '', archived: false })));
  catalog.tags.push(...['頭痛', '疲れ'].map(name => ({ name, group: '症状', quantified: false, unit: '', archived: false })));
  return { format: 'sizuku-v1', records, tags: catalog.tags.map(t => t.name), catalog };
}
