import test from 'node:test';
import assert from 'node:assert/strict';
import {ratingAtPointer} from '../lib/mood-pointer.ts';
test('pointer rating matches all native slider stops and clamps captured drags',()=>{
 assert.deepEqual([-20,0,25,50,75,100,120].map(x=>ratingAtPointer(x+10,10,100)),[1,1,2,3,4,5,5]);
 assert.equal(ratingAtPointer(20,0,0),3);
 assert.equal(ratingAtPointer(NaN,0,100),3);
});
