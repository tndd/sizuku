import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeShortTerm } from '../lib/statistics/short-term.ts';

function rec(id, at, rating, tags = [], quantities) {
  return { id, at, rating, ratingExplicit: true, tags, ...(quantities ? { quantities } : {}) };
}

test('short-term analysis measures PRN medication improvement above natural recovery without blocking 服薬', () => {
  const records = [];
  // 10 days where user starts at rating 1 and takes 服薬 -> 2 hours later recovers to 4 (+3)
  for (let i = 0; i < 10; i++) {
    const day = new Date(Date.UTC(2026, 7, 1 + i)).toISOString().slice(0, 10);
    records.push(rec(`med-0-${i}`, `${day}T10:00:00+09:00`, 1, ['服薬'], { 服薬: 1 }));
    records.push(rec(`med-1-${i}`, `${day}T12:00:00+09:00`, 4, []));
  }
  // 10 days where user starts at rating 1 WITHOUT 服薬 -> 2 hours later recovers only to 2 (+1)
  for (let i = 0; i < 10; i++) {
    const day = new Date(Date.UTC(2026, 7, 15 + i)).toISOString().slice(0, 10);
    records.push(rec(`nat-0-${i}`, `${day}T10:00:00+09:00`, 1, ['休憩']));
    records.push(rec(`nat-1-${i}`, `${day}T12:00:00+09:00`, 2, []));
  }

  const res = analyzeShortTerm(records, ['服薬', '休憩'], {
    timeZone: 'Asia/Tokyo',
    window: 'short',
  });

  const med = res.tags.find((t) => t.tag === '服薬');
  assert.ok(med, '服薬 must be analyzed, never hardcoded as blocked');
  assert.equal(med.tier, 'enough');
  assert.equal(med.matchedCount, 10);
  assert.equal(med.tagMeanDelta, 3);
  assert.equal(med.baselineMeanDelta, 1);
  assert.equal(med.netEffect, 2);
  assert.equal(med.improvedShare, 1);
  assert.ok(med.netInterval && med.netInterval[0] > 0);
  assert.equal(med.episodes.length, 10);
  assert.equal(med.episodes[0].elapsedMinutes, 120);
});

test('short-term analysis identifies placebo-like medication (netEffect ~ 0) honestly', () => {
  const records = [];
  for (let i = 0; i < 10; i++) {
    const dayA = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
    records.push(rec(`p-med-0-${i}`, `${dayA}T09:00:00+09:00`, 2, ['頓服B']));
    records.push(rec(`p-med-1-${i}`, `${dayA}T11:30:00+09:00`, 3, []));

    const dayB = new Date(Date.UTC(2026, 8, 15 + i)).toISOString().slice(0, 10);
    records.push(rec(`p-nat-0-${i}`, `${dayB}T09:00:00+09:00`, 2, []));
    records.push(rec(`p-nat-1-${i}`, `${dayB}T11:30:00+09:00`, 3, []));
  }

  const res = analyzeShortTerm(records, ['頓服B'], {
    timeZone: 'Asia/Tokyo',
    window: 'short',
  });
  const tag = res.tags[0];
  assert.equal(tag.tagMeanDelta, 1);
  assert.equal(tag.baselineMeanDelta, 1);
  assert.equal(tag.netEffect, 0);
});

test('short-term nextDay window stratifies by day start rating and compares carryover cleanly', () => {
  const records = [];
  for (let i = 0; i < 12; i++) {
    const day = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
    const tagged = i % 2 === 0;
    // Day with 運動 is rating 2, next day is 4 (+2); untagged day is rating 4, next day is 2 (-2)
    records.push(rec(`nd-${i}`, `${day}T18:00:00+09:00`, tagged ? 2 : 4, tagged ? ['運動'] : []));
  }
  const res = analyzeShortTerm(records, ['運動'], {
    timeZone: 'Asia/Tokyo',
    window: 'nextDay',
  });
  const tag = res.tags.find((t) => t.tag === '運動');
  assert.ok(tag);
  assert.equal(tag.pairedCount, 6);
  assert.equal(tag.tagMeanDelta, 2);
});
