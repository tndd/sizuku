import {test,expect} from '@playwright/test';

// The tag panel is a shortcut (2026-10-31): choose tags, write the note and
// send without returning to the composer. The note box edits the very same
// draft as the composer's input, 閉じる keeps the whole draft untouched,
// and 送信 posts through the same path as the composer's send button.
test('panel shares the composer draft, keeps state on close and sends in place',async({page})=>{
 await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('本体で書いた下書き');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 const panelNote=dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true});
 // The text written before opening is already in the panel's box.
 await expect(panelNote).toHaveValue('本体で書いた下書き');
 await panelNote.fill('パネルで直した下書き');
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();
 await dialog.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('3');
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 // 閉じる reset nothing: the edited note and the choice live on in the composer.
 await expect(input).toHaveValue('パネルで直した下書き');
 await expect(page.locator('.chosen-tags')).toContainText('散歩');
 await expect(page.locator('.chosen-tags')).toContainText('×3');
 // Reopening continues exactly where the panel left off.
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(panelNote).toHaveValue('パネルで直した下書き');
 await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('3');
 // 送信 posts the record from inside the panel and clears the draft.
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const entry=page.locator('.journal-entry').last();
 await expect(entry).toContainText('パネルで直した下書き');
 await expect(entry).toContainText('散歩');
 await expect(entry).toContainText('×3');
 await expect(input).toHaveValue('');
 await expect(page.locator('.chosen-tags')).toHaveCount(0);
 await page.screenshot({path:'test-results/tag-panel-sent.png',fullPage:true});
});

test('panel send is unavailable in demo, like the composer send button',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();
 await expect(page.locator('.demo-banner')).toContainText('デモ');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog.getByRole('button',{name:'送信',exact:true})).toBeDisabled();
 await expect(dialog.getByRole('button',{name:'閉じる',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await expect(dialog).toHaveCount(0);
});
