import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineConnection} from '../lib/timeline.ts';
const r=at=>({at});
const day=r=>r.at.slice(0,10);
// モック確定形（2026-10-28）: 表示順で隣り合う記録はすべて実線でつなぐ。
// 時刻差・日またぎ・日付の妥当性で線種を変えず、引けるかどうかは
// 描画側が丸の幾何で判定する。
test('every displayed neighbour pair gets a solid connector',()=>{
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T10:00:00+09:00'),r('2026-10-19T10:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T01:00:00+09:00'),r('2026-10-19T07:00:01+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:01+09:00'),day),'solid');
});
test('the rule ignores elapsed time, day boundaries and date validity',()=>{
 assert.equal(timelineConnection(r('invalid'),r('2026-10-19T01:00:00Z'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-20T01:00:00Z'),r('2026-10-19T01:00:00Z'),day),'solid');
 const a=r('2026-10-19T14:00:00Z'),b=r('2026-10-19T23:00:00Z');
 assert.equal(timelineConnection(a,b,x=>new Date(Date.parse(x.at)+9*3600000).toISOString().slice(0,10)),'solid');
});
