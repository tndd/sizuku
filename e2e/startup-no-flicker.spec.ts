import {test,expect} from '@playwright/test';

test('保存済み記録の再起動では空状態ロゴを一瞬も描画しない',async({page})=>{
 await page.goto('/');
 const send=page.getByRole('button',{name:'記録を送信',exact:true});
 await expect(send).toBeEnabled();
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('再起動時の表示確認');
 await send.click();
 await expect(page.locator('.bubble')).toContainText('再起動時の表示確認');

 // SSR直後からhydrationとIndexedDB読み込み完了まで、空状態の挿入を記録する。
 await page.addInitScript(()=>{
  const w=window as Window & {__welcomeEverRendered?:boolean};
  w.__welcomeEverRendered=false;
  const watch=()=>{
   if(!document.documentElement)return;
   const check=()=>{if(document.querySelector('.welcome'))w.__welcomeEverRendered=true;};
   check();
   new MutationObserver(check).observe(document.documentElement,{subtree:true,childList:true});
  };
  if(document.documentElement)watch();else document.addEventListener('DOMContentLoaded',watch,{once:true});
 });
 await page.reload();
 await expect(page.locator('.bubble')).toContainText('再起動時の表示確認');
 expect(await page.evaluate(()=>(window as Window & {__welcomeEverRendered?:boolean}).__welcomeEverRendered)).toBe(false);
 await expect(page.locator('.welcome')).toHaveCount(0);
});

test('記録のない新規環境では読み込み後にウェルカム画面を表示する',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('button',{name:'記録を送信',exact:true})).toBeEnabled();
 await expect(page.locator('.welcome')).toBeVisible();
 await expect(page.getByRole('button',{name:'デモを見てみる',exact:true})).toHaveCount(0);
});
