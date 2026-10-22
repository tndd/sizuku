import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {themeBackground,themeBootstrap,syncBrowserTheme} from '../lib/browser-theme.ts';

function environment(saved,osDark,blocked=false){
 const meta={content:'',setAttribute(name,value){this[name]=value;}};
 const nodes=[];
 const document={documentElement:{dataset:{}},head:{appendChild(node){nodes.push(node);}},createElement(){return meta;},querySelector(){return nodes.find(node=>node.name==='theme-color')||null;}};
 return {document,meta,nodes,localStorage:{getItem(){if(blocked)throw Error('blocked');return saved;}},window:{matchMedia(){return {matches:osDark};}}};
}
for(const [saved,osDark,expected] of [['dark',false,'dark'],['light',true,'light'],['system',true,'dark'],['system',false,'light'],[null,true,'dark'],['bad',false,'light']]){
 test(`startup and restart: saved ${saved}, OS ${osDark}`,()=>{
  for(let restart=0;restart<2;restart++){
   const context=environment(saved,osDark);vm.runInNewContext(themeBootstrap,context);
   assert.equal(context.document.documentElement.dataset.theme,expected);
   assert.equal(context.meta.content,themeBackground[expected]);
  }
 });
}
test('storage failure still applies OS dark before hydration',()=>{
 const context=environment(null,true,true);vm.runInNewContext(themeBootstrap,context);
 assert.equal(context.meta.content,themeBackground.dark);
});
test('live light/dark changes update the same meta using actual CSS token',()=>{
 const context=environment(null,false);const previousDocument=globalThis.document,previousComputed=globalThis.getComputedStyle;
 globalThis.document=context.document;
 globalThis.getComputedStyle=()=>({getPropertyValue:()=>themeBackground[context.document.documentElement.dataset.theme]});
 try{for(const dark of [true,false,true]){syncBrowserTheme(dark);assert.equal(context.meta.content,themeBackground[dark?'dark':'light']);assert.equal(context.nodes.length,1);}}
 finally{globalThis.document=previousDocument;globalThis.getComputedStyle=previousComputed;}
});
test('launch colors match existing CSS background tokens and root/body already inherit them',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.ok(css.includes(`:root{--bg:${themeBackground.light};`));
 assert.ok(css.includes(`html[data-theme=dark]{--bg:${themeBackground.dark};`));
 assert.match(css,/html,body\{[^}]*background:var\(--bg\)/);
 assert.match(css,/html\[data-theme=dark\]\{[^}]*color-scheme:dark/);
});
test('startup is in head and initial React effect does not reset persisted dark to light',()=>{
 const layout=readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
 const journal=readFileSync(new URL('../components/Journal.tsx',import.meta.url),'utf8');
 assert.ok(layout.indexOf('__html:themeBootstrap')<layout.indexOf('<body>'));
 assert.match(layout,/<html lang="ja" suppressHydrationWarning>/);
 assert.match(journal,/if\(themeReady\)syncBrowserTheme\(dark\)/);
 assert.match(journal,/onTheme\(\);setThemeReady\(true\)/);
});

test('bootstrap owns exactly one meta on repeated execution',()=>{
 const context=environment('dark',false);
 vm.runInNewContext(themeBootstrap,context);vm.runInNewContext(themeBootstrap,context);
 assert.equal(context.nodes.length,1);assert.equal(context.meta.content,themeBackground.dark);
 const layout=readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(layout,/<meta[^>]*name=["']theme-color["']/);
 assert.doesNotMatch(layout,/themeColor\s*:/);
});
