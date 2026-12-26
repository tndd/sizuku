import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRecords } from '../lib/statistics/records.ts';
import { analyzeOverview } from '../lib/statistics/overview.ts';

function rec(id, at, rating, tags = [], quantities, ratingExplicit = true) {
  return { id, at, rating, ratingExplicit, tags, ...(quantities ? { quantities } : {}) };
}

test('normalizeRecords deduplicates identical IDs, rejects conflicting IDs, and handles JST date boundaries', () => {
  const r1 = rec('a', '2026-10-18T15:30:00Z', 4, ['散歩']); // 2026-10-19 00:30 JST
  const r2 = rec('b', '2026-10-18T14:30:00Z', 2, ['服薬'], { 服薬: 2 }, false); // legacy explicit=false -> 3
  const dup = rec('a', '2026-10-18T15:30:00Z', 4, ['散歩']);
  const bad = rec('c', '2026-02-30T10:00:00+09:00', 3, []);

  const ds = normalizeRecords([r1, r2, dup, bad], 'Asia/Tokyo');
  assert.equal(ds.records.length, 2);
  assert.equal(ds.duplicates, 1);
  assert.equal(ds.invalidRecords, 1);
  assert.equal(ds.days.map((d) => d.day).join(','), '2026-10-18,2026-10-19');
  assert.equal(ds.byDay.get('2026-10-18').mean, 3); // legacy ratingExplicit=false -> 3
  assert.equal(ds.byDay.get('2026-10-18').tagQuantities['服薬'], 2);

  assert.throws(
    () => normalizeRecords([r1, rec('a', '2026-10-18T15:30:00Z', 5, ['散歩'])], 'Asia/Tokyo'),
    /同じID/,
  );
});

test('analyzeOverview scopes all metrics, bins, rhythms, and tag summaries to the selected period', () => {
  const records = [];
  // 40 days of records: first 20 days rating=2 (tag: 旧習慣), last 20 days rating=4 (tag: 散歩)
  for (let i = 0; i < 40; i++) {
    const day = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
    const isRecent = i >= 20;
    records.push(
      rec(
        `id-${i}`,
        `${day}T09:00:00+09:00`,
        isRecent ? 4 : 2,
        [isRecent ? '散歩' : '旧習慣'],
        isRecent ? { 散歩: 2 } : undefined,
      ),
    );
  }

  const all = analyzeOverview(records, ['散歩', '旧習慣'], { timeZone: 'Asia/Tokyo', period: 'all' });
  assert.equal(all.recordedDays, 40);
  assert.equal(all.dailyMean, 3);
  assert.equal(all.lowDayShare, 0.5);
  assert.equal(all.highDayShare, 0.5);
  assert.deepEqual(all.bins, [0, 20, 0, 20, 0]);

  const d14 = analyzeOverview(records, ['散歩', '旧習慣'], { timeZone: 'Asia/Tokyo', period: '14d' });
  assert.equal(d14.recordedDays, 14);
  assert.equal(d14.dailyMean, 4);
  assert.equal(d14.lowDayShare, 0);
  assert.equal(d14.highDayShare, 1);
  assert.equal(d14.tags.length, 1);
  assert.equal(d14.tags[0].tag, '散歩');
  assert.equal(d14.tags[0].quantity, 28);
  assert.equal(d14.series.length, 14);
  assert.equal(d14.series.at(-1).ma7, 4);

  const morning = d14.timeBands.find((b) => b.id === 'morning');
  assert.equal(morning.count, 14);
  assert.equal(morning.mean, 4);
});
