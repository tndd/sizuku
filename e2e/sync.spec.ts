import {chooseRating} from './rating-helpers';
import {test,expect,type BrowserContext,type Page} from '@playwright/test';
import {syncHandlers} from '../lib/sync-http';
import {createSyncServer} from '../lib/sync-server';
import {githubFixture} from '../tests/helpers/sync-fixture.mjs';
const env={SIZUKU_LOCAL_ORIGIN:'http://127.0.0.1:3018',SIZUKU_GITHUB_TOKEN:'synthetic-token'};
type Fixture=ReturnType<typeof githubFixture>;
function published(f:Fixture){
 const head=f.files.get('sync-v1/heads/journal.json');if(!head)return null;
 const manifest=JSON.parse(f.files.get(`sync-v1/manifests/${JSON.parse(head.toString()).manifest}.json`)!.toString());
 return JSON.parse(Buffer.concat(manifest.chunks.map((c:{digest:string})=>f.files.get(`sync-v1/chunks/${c.digest}.bin`)!)).toString());
}
const contains=(f:Fixture,text:string)=>published(f)?.records.some((r:{note:string})=>r.note===text)??false;
async function wire(context:BrowserContext,fixture:Fixture,loseCommit=false,handlerEnv:Record<string,string|undefined>=env){
 const handlers=syncHandlers(handlerEnv,fixture.fetcher);let lose=loseCommit;
 await context.route('**/api/sync',async route=>{
  const r=route.request(),body=r.postData(),req=new Request(r.url(),{method:r.method(),headers:r.headers(),...(body?{body}:{})});
  const response=await(r.method()==='GET'?handlers.status(req):handlers.sync(req));
  if(lose&&body&&JSON.parse(body).action==='commit'&&response.ok){lose=false;await route.abort('failed');return;}
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 return ()=>{lose=true;};
}
async function nav(page:Page,name:string){await page.getByRole('button',{name:'メニューを開く',exact:true}).click();await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();}
async function settled(page:Page){await expect(page.getByText('非公開リポジトリに保存しました。')).toBeVisible();await expect(page.getByRole('button',{name:'今すぐ同期',exact:true})).toBeEnabled();}
async function start(page:Page){await page.goto('/');await nav(page,'設定');await settled(page);}
async function send(page:Page,text:string){await page.getByRole('textbox',{name:'記録するひとこと'}).fill(text);await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();}
async function color(page:Page,value:string){await nav(page,'タグ');await page.getByRole('button',{name:'生活を編集',exact:true}).click();await page.getByLabel('グループの色').selectOption(value);await page.getByRole('button',{name:'グループを保存',exact:true}).click();await expect(page.getByLabel('グループの色')).toHaveCount(0);await nav(page,'設定');}
test('automatic startup, record delivery and second-browser restore without an app login',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await start(page);await expect(page.getByLabel('所有者の接続キー')).toHaveCount(0);await nav(page,'記録');await send(page,'別端末へ同期');await expect.poll(()=>contains(f,'別端末へ同期'),{timeout:15000}).toBe(true);
 const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await start(other);await nav(other,'記録');await expect(other.locator('.bubble')).toContainText('別端末へ同期');await nav(page,'設定');await page.screenshot({path:'test-results/repository-sync-connected.png',fullPage:true});await second.close();
});
test('lost commit response is reconciled automatically after reload',async({page,context})=>{
 const f=githubFixture();await wire(context,f,true);await page.goto('/');await nav(page,'設定');await expect(page.getByRole('alert').filter({hasText:'通信できません'})).toBeVisible();
 expect(await page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('sizuku-local-v1');r.onsuccess=()=>{const t=r.result.transaction('journal').objectStore('journal').get('sync');t.onsuccess=()=>resolve(!!t.result.pending);};}))).toBe(true);
 await page.reload();await nav(page,'設定');await settled(page);expect(JSON.parse(f.files.get('sync-v1/heads/journal.json')!.toString()).generation).toBe(1);
});
test('record saved just before reload is delivered on next startup',async({page,context})=>{
 const f=githubFixture();await wire(context,f);await start(page);await nav(page,'記録');await send(page,'再読み込み前の未送信記録');await expect(page.locator('.bubble')).toContainText('未送信記録');await page.reload();await expect.poll(()=>contains(f,'再読み込み前の未送信記録'),{timeout:15000}).toBe(true);
});
test('recording during a slow sync queues additional records',async({page,context})=>{
 const f=githubFixture();await wire(context,f);await start(page);
 const entered=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();let paused=false;
 await page.route('**/api/sync',async route=>{if(!paused&&route.request().postDataJSON()?.action==='stage'){paused=true;entered.resolve();await release.promise;}await route.fallback();});
 await nav(page,'記録');await send(page,'先に送信');await entered.promise;
 try{await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeEnabled();await send(page,'同期中の追加');await expect(page.locator('.bubble')).toHaveCount(2);}finally{release.resolve();}
 await expect.poll(()=>contains(f,'先に送信')&&contains(f,'同期中の追加'),{timeout:15000}).toBe(true);await expect(page.locator('.bubble')).toHaveCount(2);
});
test('ordinary tag setting changes sync repeatedly and reach a fresh browser',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await start(page);await color(page,'blue');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('blue');await color(page,'rose');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('rose');
 const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await start(other);await nav(other,'タグ');await other.getByRole('button',{name:'生活を編集',exact:true}).click();await expect(other.getByLabel('グループの色')).toHaveValue('rose');await second.close();
});
test('simultaneous device additions retry CAS and preserve both records',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await start(page);const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await start(other);
 const gate=Promise.withResolvers<void>();let count=0;
 for(const p of [page,other])await p.route('**/api/sync',async route=>{if(route.request().postDataJSON()?.action==='commit'&&count<2){count++;if(count===2)gate.resolve();await gate.promise;}await route.fallback();});
 await nav(page,'記録');await nav(other,'記録');await send(page,'端末Aの追加');await send(other,'端末Bの追加');
 await expect.poll(()=>contains(f,'端末Aの追加')&&contains(f,'端末Bの追加'),{timeout:20000}).toBe(true);expect(count).toBe(2);await second.close();
});
test('actual concurrent catalog changes can be resolved from settings',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await start(page);await color(page,'blue');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('blue');
 const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await start(other);
 await color(page,'rose');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('rose');
 await color(other,'green');await expect(other.getByRole('alert').filter({hasText:'同じ記録・タグ設定'})).toBeVisible();await other.screenshot({path:'test-results/repository-sync-conflict.png',fullPage:true});await other.getByRole('button',{name:'保存先の変更を使う',exact:true}).click();await settled(other);await nav(other,'タグ');await other.getByRole('button',{name:'生活を編集',exact:true}).click();await expect(other.getByLabel('グループの色')).toHaveValue('rose');await second.close();
});
test('unchanged sync makes only two upstream calls and no writes',async({page,context})=>{
 const f=githubFixture();await wire(context,f);await start(page);f.calls.length=0;await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await settled(page);expect(f.calls).toHaveLength(2);expect(f.calls.some(c=>c.init.method==='PUT')).toBe(false);
});
for(const status of [401,302])test(`platform auth expiry (${status}) offers a working page reauthentication action`,async({page,context})=>{
 const f=githubFixture();await wire(context,f);await start(page);await page.route('**/api/sync',route=>route.fulfill({status,headers:status===302?{location:'https://vercel.com/login'}:{},body:'Vercel Authentication'}));await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(page.getByRole('button',{name:'Vercelで認証し直す'})).toBeVisible();
});
test('neutral rating can be explicitly recorded without moving the slider',async({page,context})=>{
 const f=githubFixture();await wire(context,f);await page.goto('/');await page.getByRole('button',{name:/体調を選択：/}).click();await page.getByRole('slider',{name:'体調',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.entry-rating-bar')).toHaveAttribute('aria-label','体調：ふつう');await expect.poll(()=>published(f)?.records?.[0]?.ratingExplicit,{timeout:15000}).toBe(true);
});

test('unknown commit followed by another device reverting a setting never silently overwrites the revert',async({page,context,browser})=>{
 const f=githubFixture(),lose=await wire(context,f);await start(page);await color(page,'blue');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('blue');
 lose();await color(page,'rose');await expect(page.getByRole('alert').filter({hasText:'通信できません'})).toBeVisible();
 const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await start(other);await color(other,'blue');await expect.poll(()=>published(f)?.catalog?.groupStyles?.生活?.color,{timeout:15000}).toBe('blue');
 await page.reload();await nav(page,'設定');await expect(page.getByRole('alert').filter({hasText:'同じ記録・タグ設定'})).toBeVisible();expect(published(f).catalog.groupStyles.生活.color).toBe('blue');await page.getByRole('button',{name:'保存先の変更を使う',exact:true}).click();await settled(page);expect(published(f).catalog.groupStyles.生活.color).toBe('blue');await second.close();
});

test('editing an existing record publishes its changes without duplicating it and restores on another browser',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await start(page);await nav(page,'記録');await send(page,'同期する編集前');await expect.poll(()=>contains(f,'同期する編集前'),{timeout:15000}).toBe(true);
 await openEntryEditor(page.locator('.journal-entry'));const dialog=page.getByRole('dialog',{name:'記録を編集'});await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('同期した編集後');await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect.poll(()=>contains(f,'同期した編集後'),{timeout:15000}).toBe(true);expect(published(f).records).toHaveLength(1);
 const second=await browser.newContext();try{await wire(second,f);const other=await second.newPage();await start(other);await nav(other,'記録');await expect(other.locator('.bubble')).toContainText('同期した編集後');}finally{await second.close();}
});

test('restore from an export file rebuilds a remote the current key cannot read, then sync converges',async({page,context})=>{
 const OLD_KEY=Buffer.from('0123456789abcdef0123456789abcdef'),NEW_KEY=Buffer.from('fedcba9876543210fedcba9876543210');
 const serverConfig={owner:'tndd',repo:'sizuku_storage',appOwner:'tndd',appRepo:'sizuku',branch:'main',token:'synthetic-token',ownerSubject:'owner-subject'};
 const verify=async()=>({subject:'owner-subject'}),direct=new Request('https://example.test/api/sync');
 const f=githubFixture();
 // Seed the broken state directly: an archive at head encrypted under a key
 // the serving handlers no longer hold, so the app's sync cannot read it.
 await createSyncServer({...serverConfig,key:OLD_KEY},verify,f.fetcher).publish(direct,'journal',{format:'sizuku-v1',records:[{id:'00000000-0000-4000-8000-000000000001',at:'2026-10-18T09:00:00+09:00',rating:3,ratingExplicit:true,note:'読めない旧記録',tags:[]}],tags:[]},null);
 await wire(context,f,false,{...env,SIZUKU_SYNC_KEY:NEW_KEY.toString('base64')});
 await page.goto('/');await nav(page,'設定');
 await expect(page.getByRole('alert').filter({hasText:'同期できませんでした'})).toBeVisible();
 const restored={format:'sizuku-v1',records:[{id:'00000000-0000-4000-8000-000000000002',at:'2026-10-19T09:00:00+09:00',rating:4,ratingExplicit:true,note:'書き出しから復元',tags:[]}],tags:[]};
 await page.locator('.repository-sync input[type="file"]').setInputFiles({name:'sizuku-export.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(restored))});
 await expect(page.getByText('保存先の内容がこのファイル（sizuku-export.json）の内容で作り直されます')).toBeVisible();
 await page.getByRole('button',{name:'この内容で作り直す',exact:true}).click();
 await expect(page.getByText('保存先を書き出しファイルの内容で作り直しました。')).toBeVisible();
 // The remote now holds exactly the export, readable under the current key.
 const after=await createSyncServer({...serverConfig,key:NEW_KEY},verify,f.fetcher).readDevice(direct,'journal');
 expect(after?.archive.records.map(r=>r.note)).toEqual(['書き出しから復元']);
 // And an ordinary sync converges on the rebuilt remote.
 await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await settled(page);
 await nav(page,'記録');await expect(page.locator('.bubble')).toContainText('書き出しから復元');
});

async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').click({position:{x:8,y:8}});
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').click();
}
