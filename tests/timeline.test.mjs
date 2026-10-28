import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineConnection} from '../lib/timeline.ts';
const r=at=>({at});
const day=r=>r.at.slice(0,10);
// 旧仕様（2026-10-28 に復帰）: 時系列で前→後の間隔が6時間以内（ちょうど6時間を
// 含む）なら日をまたいでも実線。6時間を超えたら同日は点線、日をまたぐ場合は
// 線を引かない。間隔が不正・負のときも線を引かない。
test('six hours or less is solid, including across a day boundary',()=>{
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T10:00:00+09:00'),r('2026-10-19T10:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T01:00:00+09:00'),r('2026-10-19T07:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T23:30:00+09:00'),r('2026-10-20T01:15:00+09:00'),day),'solid');
});
test('over six hours is dotted on the same day and nothing across days',()=>{
 assert.equal(timelineConnection(r('2026-10-19T01:00:00+09:00'),r('2026-10-19T07:00:01+09:00'),day),'dotted');
 assert.equal(timelineConnection(r('2026-10-19T01:00:00+09:00'),r('2026-10-19T09:00:00+09:00'),day),'dotted');
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:01+09:00'),day),null);
 assert.equal(timelineConnection(r('2026-10-19T10:00:00+09:00'),r('2026-10-20T10:00:00+09:00'),day),null);
});
test('invalid or negative spans draw nothing',()=>{
 assert.equal(timelineConnection(r('invalid'),r('2026-10-19T01:00:00Z'),day),null);
 assert.equal(timelineConnection(r('2026-10-20T01:00:00Z'),r('2026-10-19T01:00:00Z'),day),null);
});
test('the day comparison uses the supplied day function',()=>{
 const a=r('2026-10-19T14:00:00Z'),b=r('2026-10-19T23:00:00Z');
 assert.equal(timelineConnection(a,b,day),'dotted');
 assert.equal(timelineConnection(a,b,x=>new Date(Date.parse(x.at)+9*3600000).toISOString().slice(0,10)),null);
});
