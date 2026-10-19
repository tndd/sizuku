import {test,expect,type BrowserContext,type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {syncHandlers} from '../lib/sync-http';
import {githubFixture} from '../tests/helpers/sync-fixture.mjs';
const key='synthetic-owner-connection-key-for-browser-tests';
const env={SIZUKU_ORIGIN:'http://127.0.0.1:3018',SIZUKU_SESSION_SECRET:'synthetic-session-secret-for-browser-tests-123456',SIZUKU_OWNER_KEY_HASH:createHash('sha256').update(key).digest('hex'),SIZUKU_GITHUB_TOKEN:'synthetic-token',SIZUKU_GITHUB_OWNER:'owner',SIZUKU_DATA_REPO:'data'};
function publishedContains(f:ReturnType<typeof githubFixture>,texts:string[]){
 return [...f.files.entries()].filter(([path])=>path.startsWith('sync-v1/heads/')).some(([,head])=>{
  const manifest=f.files.get(`sync-v1/manifests/${JSON.parse(head.toString()).manifest}.json`);if(!manifest)return false;
  const value=JSON.parse(manifest.toString());const bytes=Buffer.concat(value.chunks.map((c:{digest:string})=>f.files.get(`sync-v1/chunks/${c.digest}.bin`)!)).toString();return texts.every(text=>bytes.includes(text));
 });
}
async function wire(context:BrowserContext,fixture:ReturnType<typeof githubFixture>,loseCommit=false){
 const handlers=syncHandlers(env,fixture.fetcher);let lose=loseCommit;
 await context.route('**/api/sync**',async route=>{
  const r=route.request(),body=r.postData(),req=new Request(r.url(),{method:r.method(),headers:r.headers(),...(body?{body}:{})});
  let response:Response;if(new URL(r.url()).pathname.endsWith('/session'))response=await(r.method()==='DELETE'?handlers.logout(req):handlers.session(req));else response=await(r.method()==='GET'?handlers.status(req):handlers.sync(req));
  if(lose&&body&&JSON.parse(body).action==='commit'&&response.ok){lose=false;await route.abort('failed');return;}
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
}
async function settings(page:Page){await page.getByRole('button',{name:'メニューを開く',exact:true}).click();await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();}
async function login(page:Page){await page.getByLabel('所有者の接続キー').fill(key);await page.getByRole('button',{name:'ログイン',exact:true}).click();await expect(page.getByText('所有者としてログイン済み')).toBeVisible();}
test('owner login, real composer autosave and restore into another browser session',async({page,context,browser})=>{
 const f=githubFixture();await wire(context,f);await page.goto('/');await settings(page);await expect(page.getByText('保存先：owner/data')).toBeVisible();await login(page);await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(page.getByText('非公開リポジトリに保存しました。')).toBeVisible();
 await page.getByRole('button',{name:'メニューを開く',exact:true}).click();await page.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();await page.getByRole('textbox',{name:'記録するひとこと'}).fill('合成データ：別端末へ同期');await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.bubble')).toContainText('別端末へ同期');
 await expect.poll(()=>Number(publishedContains(f,['合成データ：別端末へ同期'])),{timeout:15000}).toBeGreaterThan(0);
 const second=await browser.newContext();await wire(second,f);const other=await second.newPage();await other.goto('/');await settings(other);await login(other);await other.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(other.getByText('非公開リポジトリに保存しました。')).toBeVisible();
 await other.getByRole('button',{name:'メニューを開く',exact:true}).click();await other.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();await expect(other.locator('.bubble')).toContainText('合成データ：別端末へ同期');await settings(page);await page.screenshot({path:'test-results/repository-sync-connected.png',fullPage:true});await second.close();
});
test('lost commit response persists pending state across reload and reconciles without duplicate heads',async({page,context})=>{
 const f=githubFixture();await wire(context,f,true);await page.goto('/');await settings(page);await login(page);await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'通信できません'})).toBeVisible();
 const pending=await page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('sizuku-local-v1');r.onsuccess=()=>{const t=r.result.transaction('journal').objectStore('journal').get('sync');t.onsuccess=()=>resolve(!!t.result.pending);};}));expect(pending).toBe(true);
 await page.reload();await settings(page);await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(page.getByText('非公開リポジトリに保存しました。')).toBeVisible();const heads=[...f.files.entries()].filter(([k])=>k.includes('/heads/'));expect(heads).toHaveLength(1);expect(JSON.parse(heads[0][1].toString()).generation).toBe(1);
});

test('recording remains usable during an in-flight sync and queues the new record',async({page,context})=>{
 const f=githubFixture();await wire(context,f);await page.goto('/');await settings(page);await login(page);await page.getByRole('button',{name:'今すぐ同期',exact:true}).click();await expect(page.getByText('非公開リポジトリに保存しました。')).toBeVisible();
 const entered=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();let paused=false;
 await page.route('**/api/sync',async route=>{if(!paused&&route.request().postDataJSON()?.action==='stage'){paused=true;entered.resolve();await release.promise;}await route.fallback();});
 await page.getByRole('button',{name:'メニューを開く',exact:true}).click();await page.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();const input=page.getByRole('textbox',{name:'記録するひとこと'}),send=page.getByRole('button',{name:'記録を送信',exact:true});await input.fill('合成記録A：先に送信');await send.click();await entered.promise;
 try{await expect(input).toBeEnabled();await input.fill('合成記録B：同期中の追加');await expect(send).toBeEnabled();await send.click();await expect(page.locator('.bubble')).toHaveCount(2);}finally{release.resolve();}
 await expect.poll(()=>publishedContains(f,['合成記録A：先に送信','合成記録B：同期中の追加']),{timeout:15000}).toBe(true);await expect(page.locator('.bubble')).toHaveCount(2);
});
