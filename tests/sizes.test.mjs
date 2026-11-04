import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {sizeSettingsStorageKey,defaultSizeSettings,sizeRanges,parseSizeSettings} from '../lib/appearance.ts';
import {themeBootstrap} from '../lib/browser-theme.ts';

test('size settings: defaults are the decided values (font 16, padding 8/8, chip 3)',()=>{
 assert.deepEqual(defaultSizeSettings,{bubbleFont:16,bubblePadY:8,bubblePadX:8,chipPadY:3});
 assert.equal(sizeSettingsStorageKey,'sizuku-sizes');
 assert.deepEqual(sizeRanges,{bubbleFont:{min:13,max:19},bubblePadY:{min:0,max:16},bubblePadX:{min:0,max:16},chipPadY:{min:1,max:5}});
});

test('size settings: stored values parse per field, anything else falls back or clamps',()=>{
 assert.deepEqual(parseSizeSettings(null),defaultSizeSettings);
 assert.deepEqual(parseSizeSettings(undefined),defaultSizeSettings);
 assert.deepEqual(parseSizeSettings(''),defaultSizeSettings);
 assert.deepEqual(parseSizeSettings('not json'),defaultSizeSettings);
 assert.deepEqual(parseSizeSettings('[1,2]'),defaultSizeSettings);
 assert.deepEqual(parseSizeSettings('{"bubbleFont":18,"bubblePadY":4.5,"bubblePadX":5.5,"chipPadY":2}'),{bubbleFont:18,bubblePadY:4.5,bubblePadX:5.5,chipPadY:2});
 // Out-of-range values clamp to the slider ranges; a bad field falls back alone.
 assert.deepEqual(parseSizeSettings('{"bubbleFont":30,"bubblePadY":-2,"bubblePadX":99,"chipPadY":9}'),{bubbleFont:19,bubblePadY:0,bubblePadX:16,chipPadY:5});
 assert.deepEqual(parseSizeSettings('{"bubbleFont":"abc","chipPadY":2}'),{bubbleFont:16,bubblePadY:8,bubblePadX:8,chipPadY:2});
});

test('size settings: a pre-#161 save carries its bubblePadRight over as the shared horizontal padding',()=>{
 // The old shape stored only the right value (left was always right + 3px).
 // It migrates to the shared bubblePadX, clamped to the new 0..16 range,
 // instead of dropping the reader back to the default.
 assert.deepEqual(parseSizeSettings('{"bubbleFont":17,"bubblePadY":2.35,"bubblePadRight":4,"chipPadY":1}'),{bubbleFont:17,bubblePadY:2.35,bubblePadX:4,chipPadY:1});
 assert.deepEqual(parseSizeSettings('{"bubblePadRight":0}'),{bubbleFont:16,bubblePadY:8,bubblePadX:0,chipPadY:3});
 // When both shapes are present the new field wins.
 assert.deepEqual(parseSizeSettings('{"bubblePadX":7,"bubblePadRight":4}'),{bubbleFont:16,bubblePadY:8,bubblePadX:7,chipPadY:3});
});

function bootstrapContext(storage){
 const meta={content:'',setAttribute(name,value){this[name]=value;}};
 const vars={};
 const document={documentElement:{dataset:{},style:{setProperty(name,value){vars[name]=value;}}},head:{appendChild(){}},createElement(){return meta;},querySelector(){return meta;}};
 const context={document,localStorage:{getItem(key){return storage[key]??null;}},window:{matchMedia(){return {matches:false};}}};
 return {context,vars};
}

test('size settings: the bootstrap applies stored sizes as CSS variables before hydration',()=>{
 const {context,vars}=bootstrapContext({'sizuku-sizes':'{"bubbleFont":18,"bubblePadY":4.5,"bubblePadX":5.5,"chipPadY":2}'});
 vm.runInNewContext(themeBootstrap,context);
 assert.equal(vars['--bubble-font-size'],'18px');
 assert.equal(vars['--bubble-pad-y'],'4.5px');
 assert.equal(vars['--bubble-pad-x'],'5.5px');
 assert.equal(vars['--chip-pad-y'],'2px');
 // A pre-#161 save (bubblePadRight only) feeds the same variable.
 const legacy=bootstrapContext({'sizuku-sizes':'{"bubbleFont":17,"bubblePadY":2.35,"bubblePadRight":4,"chipPadY":1}'});
 vm.runInNewContext(themeBootstrap,legacy.context);
 assert.equal(legacy.vars['--bubble-font-size'],'17px');
 assert.equal(legacy.vars['--bubble-pad-y'],'2.35px');
 assert.equal(legacy.vars['--bubble-pad-x'],'4px');
 assert.equal(legacy.vars['--chip-pad-y'],'1px');
 const empty=bootstrapContext({});
 vm.runInNewContext(themeBootstrap,empty.context);
 assert.equal(empty.vars['--bubble-font-size'],'16px');
 assert.equal(empty.vars['--bubble-pad-y'],'8px');
 assert.equal(empty.vars['--bubble-pad-x'],'8px');
 assert.equal(empty.vars['--chip-pad-y'],'3px');
});

test('size settings: CSS reads the variables with the defaults as fallbacks',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 // The record-list bubble's single padding/font declaration (Issue #149's
 // one place) is variable-driven; both horizontal sides share one value.
 assert.ok(css.includes('padding:var(--bubble-pad-y,8px) var(--bubble-pad-x,8px) var(--bubble-pad-y,8px) var(--bubble-pad-x,8px)'));
 assert.ok(css.includes('font-size:var(--bubble-font-size,16px)'));
 // The record-list chip frame and the sheet/other-surface chip frames all
 // take their vertical padding from the same variable.
 assert.ok(css.includes('.journal-entry .entry-tags .tag-mark{border:1px solid var(--border)!important;border-radius:999px!important;background:var(--surface)!important;padding:var(--chip-pad-y,3px) 9px!important'));
 assert.ok(css.includes('.chat .journal-entry .entry-tags .tag-mark{padding:var(--chip-pad-y,3px) 7px var(--chip-pad-y,3px) 9px!important'));
 assert.ok(!css.includes('padding:2.35px 4px 2.35px 7px'));
});
