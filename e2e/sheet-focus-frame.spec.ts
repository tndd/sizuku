import {test,expect} from '@playwright/test';

// The sheet takes programmatic focus as the dialog's focus anchor
// (tabIndex={-1}); it is not a control. Browsers that treat that landing
// as focus-visible used to paint their default outline around the whole
// sheet — a hard white (dark theme) / black (light theme) frame tracing
// the sheet. The sheet must keep holding focus (the trap depends on it)
// while never painting an outline, in either theme.
for(const scheme of ['light','dark'] as const){
 test(`tag sheet holds focus with no outline frame (${scheme})`,async({page})=>{
  await page.emulateMedia({colorScheme:scheme});
  await page.goto('/');
  // Reach the composer + button by keyboard and open with Enter: the
  // input modality under which the browser painted the frame.
  let reached=false;
  for(let i=0;i<30&&!reached;i++){
   await page.keyboard.press('Tab');
   reached=await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')==='タグを選択');
  }
  expect(reached).toBe(true);
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
  await expect(dialog).toBeVisible();
  // Focus really is on the sheet itself (not moved elsewhere to hide it)…
  await expect.poll(()=>dialog.evaluate(el=>document.activeElement===el)).toBe(true);
  await expect.poll(()=>dialog.evaluate(el=>el.matches(':focus-visible'))).toBe(true);
  // …and still no outline is painted around it.
  await expect(dialog).toHaveCSS('outline-style','none');
  await expect(dialog).toHaveCSS('outline-width','0px');
 });
}
