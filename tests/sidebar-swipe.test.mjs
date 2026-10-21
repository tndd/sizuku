import test from 'node:test';
import assert from 'node:assert/strict';
import {createSidebarSwipe} from '../lib/sidebar-swipe.ts';
const p=(x,y=100,at=0)=>({x,y,at});
test('right swipe opens once, only from inner left-edge area',()=>{
 for(const x of [24,48,72]) { const g=createSidebarSwipe();g.start(p(x),true);assert.equal(g.end(p(x+80,105,300)),true);assert.equal(g.end(p(x+90,105,350)),false); }
 for(const x of [0,23,73,200]) { const g=createSidebarSwipe();g.start(p(x),true);assert.equal(g.end(p(x+80,100,300)),false); }
});
test('vertical intent, leftward intent, long press and cancel cannot become opening',()=>{
 for(const path of [[p(46,120,100),p(130,100,300)],[p(30,100,100),p(130,100,300)],[p(130,100,701)]]) {
  const g=createSidebarSwipe();g.start(p(48),true);for(const pt of path.slice(0,-1))g.move(pt);assert.equal(g.end(path.at(-1)),false);
 }
 const g=createSidebarSwipe();g.start(p(48),true);g.cancel();assert.equal(g.end(p(130,100,300)),false);
});
test('disabled gestures and short motion do not open',()=>{
 const g=createSidebarSwipe();g.start(p(48),false);assert.equal(g.end(p(130,100,300)),false);
 g.start(p(48),true);assert.equal(g.end(p(110,100,300)),false);
});
