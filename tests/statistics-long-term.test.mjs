import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLongTerm } from '../lib/statistics/long-term.ts';

function rec(id, at, rating, tags = [], quantities) {
  return { id, at, rating, ratingExplicit: true, tags, ...(quantities ? { quantities } : {}) };
}

test('long-term analysis compares before/after regular medication start across mean, low days, high days, and stability', () => {
  const records = [];
  // Days 0..19: before regular med -> volatile low ratings (1, 2, 1, 3...)
  const beforeRatings = [1, 2, 1, 2, 3, 1, 2, 2, 1, 3, 2, 1, 2, 2, 1, 3, 2, 1, 2, 2];
  for (let i = 0; i < 20; i++) {
    const day = new Date(Date.UTC(2026, 6, 1 + i)).toISOString().slice(0, 10);
    records.push(rec(`b-${i}`, `${day}T20:00:00+09:00`, beforeRatings[i], []));
  }
  // Days 20..39: after starting 定時薬A -> steady ratings (3..4), dose 1 for first 10d, dose 2 for last 10d
  for (let i = 0; i < 20; i++) {
    const day = new Date(Date.UTC(2026, 6, 21 + i)).toISOString().slice(0, 10);
    const dose = i < 10 ? 1 : 2;
    const rating = i < 10 ? 3 : 4;
    records.push(rec(`a-${i}`, `${day}T20:00:00+09:00`, rating, ['定時薬A'], { 定時薬A: dose }));
  }

  const res = analyzeLongTerm(records, ['定時薬A'], {
    timeZone: 'Asia/Tokyo',
    tag: '定時薬A',
    spanDays: 30,
  });

  assert.equal(res.tag, '定時薬A');
  assert.equal(res.splitDay, '2026-07-21'); // auto-defaults to first tagged day!
  assert.ok(res.beforeAfter);
  assert.equal(res.beforeAfter.before.recordedDays, 20);
  assert.equal(res.beforeAfter.after.recordedDays, 20);
  assert.equal(res.beforeAfter.after.mean, 3.5);
  assert.ok(res.beforeAfter.meanDiff > 1.5);
  assert.ok(res.beforeAfter.lowDayShareDiff < -0.5); // bad days vanished
  assert.ok(res.beforeAfter.meanInterval && res.beforeAfter.meanInterval[0] > 1.0);

  // Dose breakdown shows 1 vs 2 clearly
  assert.equal(res.doseGroups.length, 2);
  assert.equal(res.doseGroups[0].quantity, 1);
  assert.equal(res.doseGroups[0].mean, 3);
  assert.equal(res.doseGroups[1].quantity, 2);
  assert.equal(res.doseGroups[1].mean, 4);

  // Timeline covers all 40 days with tag overlay
  assert.equal(res.timeline.length, 40);
  assert.equal(res.timeline[0].hasTag, false);
  assert.equal(res.timeline[20].hasTag, true);
  assert.equal(res.timeline[20].quantity, 1);
  assert.equal(res.timeline[35].quantity, 2);
});
