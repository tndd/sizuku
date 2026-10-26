import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {tagDotFillOptions,tagDotFillStorageKey,defaultTagDotFill,parseTagDotFill} from '../lib/appearance.ts';
import {themeBootstrap} from '../lib/browser-theme.ts';

test('dot fill strength: default is 0.6 and the options include 原色 (no thinning)',()=>{
 assert.equal(defaultTagDotFill,60);
 assert.deepEqual(tagDotFillOptions.map(o=>[o.value,o.label]),[[100,'原色'],[80,'0.8倍'],[60,'0.6倍'],[40,'0.4倍'],[25,'0.25倍']]);
 assert.ok(tagDotFillOptions.some(o=>o.value===defaultTagDotFill));
});

test('dot fill strength: stored values parse, anything else falls back to the default',()=>{
 for(const option of tagDotFillOptions)assert.equal(parseTagDotFill(String(option.value)),option.value);
 for(const raw of [null,undefined,'','0','0.6','50','abc'])assert.equal(parseTagDotFill(raw),defaultTagDotFill);
 assert.equal(tagDotFillStorageKey,'sizuku-tag-dot-fill');
});

test('dot fill strength: the bootstrap applies the stored strength before hydration',()=>{
 const storage={ 'sizuku-tag-dot-fill':'100' };
 const meta={content:'',setAttribute(name,value){this[name]=value;}};
 const document={documentElement:{dataset:{}},head:{appendChild(){}},createElement(){return meta;},querySelector(){return meta;}};
 const context={document,localStorage:{getItem(key){return storage[key]??null;}},window:{matchMedia(){return {matches:false};}}};
 vm.runInNewContext(themeBootstrap,context);
 assert.equal(context.document.documentElement.dataset.tagDotFill,'100');
 const empty={document:{documentElement:{dataset:{}},head:{appendChild(){}},createElement(){return meta;},querySelector(){return meta;}},localStorage:{getItem(){return null;}},window:{matchMedia(){return {matches:false};}}};
 vm.runInNewContext(themeBootstrap,empty);
 assert.equal(empty.document.documentElement.dataset.tagDotFill,'60');
});

test('dot display CSS: one derivation for both themes, white mix at the chosen strength, fixed dark text',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 // The strength variable is driven by the dataset the bootstrap and
 // the app set, defaulting to 60% (0.6倍).
 assert.ok(css.includes(':root{--tag-dot-fill-pct:60%}'));
 assert.ok(css.includes('html[data-tag-dot-fill="100"]{--tag-dot-fill-pct:100%}'));
 // Both dot fill rules (journal entries and every other surface) mix
 // the accent toward white at that strength and take the fixed dark
 // text color; no dark-theme override remains.
 const fills=css.match(/background:color-mix\(in srgb,var\(--tag-tone-safe,var\(--tag-tone\)\) var\(--tag-dot-fill-pct,60%\),#fff\)/g)??[];
 assert.equal(fills.length,2);
 assert.ok(!css.includes('[data-theme=dark][data-tag-style=dot]'));
 assert.ok(!css.includes('25%,var(--surface)'));
 // The leading dot's ring stays the surface color only, in both themes.
 assert.ok(css.includes('html[data-tag-style=dot] .journal-entry .entry-tags .tag-mark>.tag-group-dot{box-shadow:0 0 0 1.5px var(--surface)}'));
});
