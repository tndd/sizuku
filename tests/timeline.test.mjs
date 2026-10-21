import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineConnection} from '../lib/timeline.ts';
const r=at=>({at});
const day=r=>r.at.slice(0,10);
test('solid connections retain inclusive six hours, even across dates',()=>{
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:00+09:00'),day),'solid');
 assert.equal(timelineConnection(r('2026-10-19T10:00:00+09:00'),r('2026-10-19T10:00:00+09:00'),day),'solid');
});
test('only same displayed day gaps beyond six hours get dotted connectors',()=>{
 assert.equal(timelineConnection(r('2026-10-19T01:00:00+09:00'),r('2026-10-19T07:00:01+09:00'),day),'dotted');
 assert.equal(timelineConnection(r('2026-10-19T22:00:00+09:00'),r('2026-10-20T04:00:01+09:00'),day),null);
});
test('uses supplied display-day semantics rather than UTC dates',()=>{
 const a=r('2026-10-19T14:00:00Z'),b=r('2026-10-19T23:00:00Z');
 assert.equal(timelineConnection(a,b,day),'dotted');
 assert.equal(timelineConnection(a,b,x=>new Date(Date.parse(x.at)+9*3600000).toISOString().slice(0,10)),null);
});
test('invalid or backwards dates never create a connector',()=>{
 assert.equal(timelineConnection(r('invalid'),r('2026-10-19T01:00:00Z'),day),null);
 assert.equal(timelineConnection(r('2026-10-20T01:00:00Z'),r('2026-10-19T01:00:00Z'),day),null);
});
