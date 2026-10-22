import test from 'node:test';
import assert from 'node:assert/strict';
import {modalViewport,heldJournalSpace} from '../lib/tag-modal-layout.ts';

test('tag sheet viewport clamps rotation and keyboard coordinates to current bounds',()=>{
 assert.deepEqual(modalViewport(390,844,{height:544,width:390,offsetTop:0,offsetLeft:0,scale:1}),{left:0,top:0,width:390,height:544,scale:1});
 assert.deepEqual(modalViewport(844,390,{height:844,width:390,offsetTop:20,offsetLeft:0,scale:1}),{left:0,top:20,width:390,height:370,scale:1});
 assert.deepEqual(modalViewport(390,844),{left:0,top:0,width:390,height:844,scale:1});
 assert.deepEqual(modalViewport(390,844,{height:NaN,width:Infinity,offsetTop:-10}),{left:0,top:0,width:390,height:844,scale:1});
});

test('resize-content hold grows padding and minimum height together, but never shrinks them',()=>{
 assert.deepEqual(heldJournalSpace(120,480,544,844),{padding:420,minHeight:780});
 assert.deepEqual(heldJournalSpace(120,480,844,544),{padding:120,minHeight:480});
 assert.deepEqual(heldJournalSpace(120,480,844,844),{padding:120,minHeight:480});
 // Remaining flex-before space is unchanged, so short histories do not move upward.
 const grown=heldJournalSpace(120,480,544,844);
 assert.equal(grown.minHeight-grown.padding,480-120);
});
