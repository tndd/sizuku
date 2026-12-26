import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

for(const colorScheme of ['light','dark'] as const){
 test(`startup, sidebar and favicon render transparent full-color artwork in ${colorScheme}`,async({page},testInfo)=>{
  await page.emulateMedia({colorScheme,reducedMotion:'reduce'});
  await page.goto('/');
  const startup=page.locator('.welcome .drop');
  await expect(startup).toBeVisible();
  await expect(startup).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(startup).toHaveCSS('box-shadow','none');
  await expect(startup).toHaveCSS('border-top-width','0px');
  await expect(page.locator('.welcome')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await page.screenshot({path:testInfo.outputPath('first-welcome.png')});
  await startup.screenshot({path:testInfo.outputPath('startup-logo.png')});
  const startupSrc=await startup.getAttribute('src');
  const outerAlpha=await page.evaluate(async(src)=>{
   const img=new Image();img.src=src!;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
   const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let maxA=0;
   for(let y=0;y<canvas.width;y++)for(let x=0;x<canvas.width;x++)
    if(x<20||y<20||x>=canvas.width-20||y>=canvas.width-20)maxA=Math.max(maxA,data[(y*canvas.width+x)*4+3]);
   return maxA;
  },startupSrc);
  await page.route('**/icons/**',route=>route.abort());
  await page.getByRole('button',{name:'メニューを開く'}).click();
  const sidebar=page.locator('.sidebar .brand-mark');
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveCSS('width','32px');
  await page.screenshot({path:testInfo.outputPath('sidebar.png')});
  await sidebar.screenshot({path:testInfo.outputPath('sidebar-logo.png')});
  const sidebarSrc=await sidebar.getAttribute('src');
  const faviconSrc=await page.locator('link[rel="icon"]').getAttribute('href');
  const measurements=await page.evaluate(async({outerAlpha,sidebarSrc,faviconSrc})=>{
   async function inspect(src:string){
    const img=new Image();img.src=src;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let opaque=0;const colors=new Set<string>();
    for(let i=0;i<data.length;i+=4){
     if(data[i+3]===255){opaque++;colors.add(`${data[i]},${data[i+1]},${data[i+2]}`);}
    }
    return {width:canvas.width,cornerAlpha:data[3],opaque,uniqueColors:colors.size};
   }
   const sidebar=await inspect(sidebarSrc!);
   const favicon=await inspect(faviconSrc!);
   return {
    outerAlpha,
    results:[
     {width:sidebar.width,cornerAlpha:sidebar.cornerAlpha,opaque:sidebar.opaque,uniqueColors:sidebar.uniqueColors},
     {width:favicon.width,cornerAlpha:favicon.cornerAlpha,opaque:favicon.opaque,uniqueColors:favicon.uniqueColors},
    ],
   };
  },{outerAlpha,sidebarSrc,faviconSrc});
  await writeFile(testInfo.outputPath('pixel-measurements.json'),JSON.stringify(measurements,null,2));
  await testInfo.attach('pixel-measurements',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
  expect(measurements.outerAlpha).toBe(0);
  expect(measurements.results.map(r=>r.width)).toEqual([128,32]);
  for(const result of measurements.results){
   expect(result.cornerAlpha).toBe(0);
   expect(result.opaque).toBeGreaterThan(100);
   // Full-color gradient artwork (not a flat monochrome flood).
   expect(result.uniqueColors).toBeGreaterThan(20);
  }
 });
}
