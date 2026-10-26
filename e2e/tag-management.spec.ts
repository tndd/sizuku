import {test,expect,type Page} from '@playwright/test';

async function openManager(page:Page){
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();
}

test('group editor receives focus, survives an empty name, and saves appearance and membership',async({page})=>{
 await page.goto('/');await openManager(page);
 await page.getByRole('button',{name:'生活を編集',exact:true}).click();
 const form=page.getByRole('form',{name:'グループの編集'}),name=form.getByRole('textbox',{name:'グループ名',exact:true});
 await expect(name).toBeFocused();await expect(name).toBeInViewport();
 await name.fill('');await expect(form).toBeVisible();await expect(name).toHaveValue('');
 await name.fill('暮らし');await form.getByRole('combobox',{name:'グループの色'}).selectOption('rose');
 await form.getByRole('combobox',{name:'グループのアイコン'}).selectOption('heart');
 await form.getByRole('button',{name:'グループを保存'}).click();await expect(form).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('background-color','oklch(0.628239 0.14 357.566)') /* group dot drawn boosted: rose resolves to ピンク #de5f92 in the unified palette, at OKLCH L-0.03, Cx1.8 capped at 0.14 */;
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('width','7px');
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('height','7px');
 const group=page.locator('.tag-manager>section').filter({has:page.getByRole('heading',{name:'暮らし',exact:true})});
 await expect(group.getByRole('button',{name:'散歩',exact:true})).toBeVisible();
 await page.reload();await openManager(page);
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('background-color','oklch(0.628239 0.14 357.566)') /* group dot drawn boosted: rose resolves to ピンク #de5f92 in the unified palette, at OKLCH L-0.03, Cx1.8 capped at 0.14 */;
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('width','7px');
 await expect(page.getByRole('heading',{name:'暮らし',exact:true}).locator('.tag-group-dot')).toHaveCSS('height','7px');
 await expect(page.getByRole('button',{name:'生活を編集',exact:true})).toHaveCount(0);
});

test('tag edit focuses visible input, preserves invalid drafts, and cancel does not save',async({page})=>{
 await page.goto('/');await openManager(page);
 await page.locator('.tag-manager').getByRole('button',{name:'散歩',exact:true}).click();
 const form=page.getByRole('form',{name:'タグの編集'}),name=form.getByRole('textbox',{name:'タグ名',exact:true});
 await expect(name).toBeFocused();await expect(name).toBeInViewport();
 await name.fill('読書');await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(form.getByRole('alert')).toContainText('同じ名前');await expect(name).toHaveValue('読書');
 await form.getByRole('button',{name:'キャンセル'}).click();await expect(form).toHaveCount(0);
 await page.locator('.tag-manager').getByRole('button',{name:'散歩',exact:true}).click();await expect(name).toHaveValue('散歩');
 await name.fill('朝の散歩');await form.getByRole('combobox',{name:'所属グループ'}).selectOption('薬・運動');
 await form.getByRole('checkbox',{name:'数量を数える'}).check();await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(form).toHaveCount(0);await page.reload();await openManager(page);
 await page.locator('.tag-manager').getByRole('button',{name:'朝の散歩',exact:true}).click();
 await expect(form.getByRole('combobox',{name:'所属グループ'})).toHaveValue('薬・運動');await expect(form.getByRole('checkbox',{name:'数量を数える'})).toBeChecked();await expect(form.getByRole('textbox',{name:'タグの単位'})).toHaveCount(0);
});

test('manager matches the mock shape: graded add buttons, round icon actions, framed form card',async({page})=>{
 await page.goto('/');await openManager(page);
 const manager=page.locator('.tag-manager');
 await expect(manager.getByRole('button',{name:'タグを追加'})).toHaveCSS('background-color','rgb(39, 43, 42)');
 await expect(manager.getByRole('button',{name:'グループを追加'})).toHaveCSS('background-color','rgb(237, 241, 236)');
 const upBox=await manager.getByRole('button',{name:'症状を上へ'}).boundingBox();
 expect(upBox?.width).toBe(32);expect(upBox?.height).toBe(32);
 const chip=manager.getByRole('button',{name:'散歩',exact:true});
 await expect(chip).toHaveCSS('border-top-width','0px');
 expect((await chip.boundingBox())?.height).toBe(37);
 await chip.click();
 const form=page.getByRole('form',{name:'タグの編集'});
 await expect(form).toHaveCSS('border-radius','24px');
 const nameField=form.getByRole('textbox',{name:'タグ名'});
 await expect(nameField).toHaveCSS('border-top-width','0px');
 await expect(nameField).toHaveCSS('border-radius','16px');
 const countBox=await form.getByRole('checkbox',{name:'数量を数える'}).boundingBox();
 expect(countBox?.width).toBe(23);expect(countBox?.height).toBe(23);
 await form.getByRole('checkbox',{name:'選択候補から非表示にする'}).check();
 await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(page.getByText('タグ設定を保存しました')).toBeVisible();
 const archived=manager.getByRole('button',{name:/散歩/});
 await expect(archived.locator('.tag-hidden-label')).toHaveText('非表示');
 await expect(archived).toHaveCSS('opacity','0.55');
});

test('group duplicate validation and cancel leave original groups intact',async({page})=>{
 await page.goto('/');await openManager(page);await page.getByRole('button',{name:'生活を編集',exact:true}).click();
 const form=page.getByRole('form',{name:'グループの編集'});
 await form.getByRole('textbox',{name:'グループ名'}).fill('症状');await form.getByRole('button',{name:'グループを保存'}).click();
 await expect(form.getByRole('alert')).toContainText('重複');await expect(form).toBeVisible();
 await form.getByRole('textbox',{name:'グループ名'}).fill('未分類');await form.getByRole('button',{name:'グループを保存'}).click();await expect(form.getByRole('alert')).toContainText('予約');
 await form.getByRole('button',{name:'キャンセル'}).click();await page.reload();await openManager(page);
 await expect(page.getByRole('heading',{name:'生活',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'症状',exact:true})).toBeVisible();
});

test('mobile add controls have icons and usable non-overlapping targets; only one editor opens',async({page})=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');await openManager(page);
 for(const label of ['タグを追加','グループを追加']){
  const button=page.getByRole('button',{name:label,exact:true});await expect(button.locator('svg')).toHaveCount(1);
  await page.keyboard.press('Tab');await button.focus();await expect(button).toHaveCSS('outline-style','solid');const box=await button.boundingBox();expect(box).not.toBeNull();expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(320);
 }
 await page.getByRole('button',{name:'タグを追加',exact:true}).click();await expect(page.getByRole('form',{name:'タグの編集'})).toBeVisible();
 await page.getByRole('button',{name:'グループを追加',exact:true}).click();await expect(page.getByRole('form',{name:'タグの編集'})).toHaveCount(0);await expect(page.getByRole('form',{name:'グループの編集'})).toBeVisible();
 await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.locator('.tag-edit')).toHaveCount(0);
});
