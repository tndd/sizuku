import {test,expect} from '@playwright/test';
test('picker keeps its accessible name but uses centered reset and done controls',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();await expect(dialog.getByRole('heading',{name:'タグを選択',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'タグ・グループを管理',exact:true})).toHaveCount(0);
 const reset=dialog.getByRole('button',{name:'リセット',exact:true}),done=dialog.getByRole('button',{name:'完了',exact:true});
 await expect(reset).toBeDisabled();
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();await dialog.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('3');
 await expect(dialog.getByRole('button',{name:'散歩',exact:true}).first()).toHaveAttribute('aria-pressed','true');
 const chip=dialog.getByRole('button',{name:'散歩',exact:true}).first().locator('.tag-mark');await expect(chip).toHaveCSS('border-radius','999px');await expect(chip).toHaveCSS('border-top-width','1px');
 await reset.click();await expect(dialog.locator('.quantity-cart')).toHaveCount(0);await expect(reset).toBeDisabled();
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('1');
 const controls=await dialog.locator('.tag-picker-actions').evaluate(el=>{const [a,b]=[...el.children].map(e=>e.getBoundingClientRect()),box=el.getBoundingClientRect();return {left:a.right,right:b.left,center:(a.left+b.right)/2,container:box.left+box.width/2,border:getComputedStyle(el.children[0]).borderTopWidth};});
 expect(controls.left).toBeLessThan(controls.right);expect(controls.center).toBeCloseTo(controls.container,0);expect(controls.border).toBe('1px');
 await done.focus();await page.keyboard.press('Enter');await expect(dialog).toHaveCount(0);await expect(page.locator('.chosen-tags')).toContainText('散歩');await expect(page.locator('.chosen-tags')).not.toContainText('×3');
 await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();await expect(page.locator('.tag-manager')).toBeVisible();
});
