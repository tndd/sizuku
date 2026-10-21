import {expect,type Page} from '@playwright/test';

// 体調を明示操作する必要はない。既に選ばれた評価を補助処理で上書きしない。
export async function chooseRating(page:Page){
 await expect(page.getByRole('button',{name:/体調を選択：/})).toBeVisible();
}
