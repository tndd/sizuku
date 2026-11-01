import {test,expect,type Page} from '@playwright/test';

// The tag panel shows the same "tags matching your input" suggestions as
// the main composer. The chips only ever lived in JournalComposer, so
// once PR #128 moved the primary input path into the panel, typing in
// the panel offered nothing. The panel now reuses lib/tag-suggestions
// (computation, consumption, quantity stepping) and the composer's
// .composer-suggestions markup, driven by the panel textarea's own
// selection range.

async function openPanel(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 return dialog;
}
const panelNote=(dialog:ReturnType<Page['getByRole']>)=>dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true});

test('panel suggestions consume the matched mention, keep the stepped quantity and send with it',async({page})=>{
 const dialog=await openPanel(page),note=panelNote(dialog);
 const suggestions=dialog.getByRole('group',{name:'入力に一致するタグ'});
 await note.fill('今日は散歩した');await expect(suggestions).toBeVisible();
 const plus=dialog.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true}),count=dialog.getByLabel('散歩の候補数量',{exact:true});
 await plus.click();await plus.click();
 await dialog.getByRole('button',{name:'散歩の候補数量を1減らす',exact:true}).click();
 await expect(count).toHaveText('2');await expect(note).toHaveValue('今日は散歩した');await expect(note).toBeFocused();
 await suggestions.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await expect(note).toHaveValue('今日はした');await expect(note).toBeFocused();
 await expect(dialog.getByRole('button',{name:'散歩',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('2');
 await expect(suggestions.getByRole('button',{name:'散歩を追加',exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.journal-entry').last()).toContainText('今日はした');
 await expect(page.locator('.journal-entry .tag-mark').last()).toContainText('×2');
 await page.reload();await expect(page.locator('.journal-entry .tag-mark').last()).toContainText('×2');
});

test('panel suggestions hide while composing, Escape dismisses them without closing the panel, and editing re-offers them',async({page})=>{
 const dialog=await openPanel(page),note=panelNote(dialog);
 const suggestions=dialog.getByRole('group',{name:'入力に一致するタグ'});
 await note.fill('散');await expect(suggestions).toBeVisible();
 await note.dispatchEvent('compositionstart');await expect(suggestions).toHaveCount(0);
 await note.dispatchEvent('keydown',{key:'Escape',isComposing:true,keyCode:229,bubbles:true});
 await expect(dialog).toBeVisible();
 await note.dispatchEvent('compositionend');await expect(suggestions).toBeVisible();
 await note.press('Escape');await expect(suggestions).toHaveCount(0);
 await expect(dialog).toBeVisible();await expect(note).toBeFocused();
 await note.fill('読書');await expect(suggestions).toBeVisible();
 await dialog.getByRole('button',{name:'タグ候補を閉じる',exact:true}).click();
 await expect(suggestions).toHaveCount(0);await expect(dialog).toBeVisible();
});

test('panel suggestions fit a 320px sheet without clipping their controls',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 const dialog=await openPanel(page),note=panelNote(dialog);
 await note.fill('散');await expect(dialog.getByRole('group',{name:'入力に一致するタグ'})).toBeVisible();
 for(const button of await dialog.locator('.suggestion-option>button').all()){
  const box=await button.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(320);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
