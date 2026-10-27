import test from 'node:test';
import assert from 'node:assert/strict';
import {keyboardInset,anchoredScroll,hasAppendedRecord} from '../lib/journal-scroll.ts';
test('overlay keyboard inset accounts for offset and ignores chrome, blur and zoom',()=>{
 assert.equal(keyboardInset(800,500,0,1,true),300);
 assert.equal(keyboardInset(800,450,50,1,true),300);
 assert.equal(keyboardInset(800,740,0,1,true),0);
 assert.equal(keyboardInset(800,500,0,1,false),0);
 assert.equal(keyboardInset(800,500,0,2,true),0);
});
test('resize-content keyboard and orientation do not double compensate',()=>{
 assert.equal(keyboardInset(500,500,0,1,true),0);
 assert.equal(keyboardInset(390,390,0,1,true),0);
});
test('reading anchor follows opening and closes back without jumping to bottom',()=>{
 const opened=anchoredScroll(500,700,400,2000);
 assert.equal(opened,800);
 assert.equal(anchoredScroll(opened,400,700,1700),500);
 // User reads 100px further up while the keyboard is open; preserve that change.
 assert.equal(anchoredScroll(opened-100,400,700,1700),400);
});
test('scroll limits and composer growth remain bounded',()=>{
 assert.equal(anchoredScroll(0,700,400,0),0);
 assert.equal(anchoredScroll(1500,700,650,1550),1550);
 assert.equal(anchoredScroll(0,400,700,1000),0);
});

test('only appending a single record follows the start, not controls or loading older records',()=>{
 assert.equal(hasAppendedRecord({count:10,last:'end'},{count:11,last:'new'}),true);
 // count is total stored records, not the capped 100-node display window.
 assert.equal(hasAppendedRecord({count:200,last:'end'},{count:201,last:'new'}),true);
 assert.equal(hasAppendedRecord({count:200,last:'end'},{count:199,last:'previous'}),false);
 assert.equal(hasAppendedRecord({count:10,last:'end'},{count:10,last:'end'}),false);
 assert.equal(hasAppendedRecord({count:10,last:'end'},{count:110,last:'end'}),false);
 assert.equal(hasAppendedRecord({count:10,last:'end'},{count:9,last:'previous'}),false);
});
