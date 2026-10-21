import {test,expect} from '@playwright/test';
test('PWA manifest serves sized icons with an opaque white maskable safe area',async({page,request})=>{
 await page.goto('/');const href=await page.locator('link[rel=manifest]').getAttribute('href');const response=await request.get(href!);expect(response.ok()).toBe(true);const manifest=await response.json();expect(manifest.name).toBe('しずく');expect(manifest.display).toBe('standalone');expect(manifest.start_url).toBe('/');expect(manifest.icons.map((i:{sizes:string})=>i.sizes)).toEqual(['192x192','512x512','512x512']);
 for(const icon of manifest.icons){const image=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},icon.src);expect(image.join('x')).toBe(icon.sizes);}
 const mask=manifest.icons.find((i:{purpose:string})=>i.purpose==='maskable');const pixels=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,512,512).data;let opaque=true,maxRadius=0;for(let y=0;y<512;y++)for(let x=0;x<512;x++){const p=(y*512+x)*4;if(data[p+3]!==255)opaque=false;if(data[p]<250||data[p+1]<250||data[p+2]<250)maxRadius=Math.max(maxRadius,Math.hypot(x-255.5,y-255.5));}return {opaque,maxRadius,corner:Array.from(data.slice(0,4))};},mask.src);expect(pixels.opaque).toBe(true);expect(pixels.corner).toEqual([255,255,255,255]);expect(pixels.maxRadius).toBeLessThan(512*.4);
 expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('/icons/apple-touch-icon.png?v=3');
});

test('browser manifest discovery carries credentials and recognizes the app icons',async({page,context,baseURL})=>{
 await context.addCookies([{name:'manifest-check',value:'allow',url:baseURL!}]);let authenticated=false;
 await page.route('**/manifest.webmanifest',async route=>{authenticated=(await route.request().allHeaders()).cookie?.includes('manifest-check=allow')??false;if(!authenticated){await route.fulfill({status:401,body:'Authentication required'});return;}await route.continue();});
 await page.goto('/');await expect(page.locator('link[rel=manifest]')).toHaveCount(1);await expect(page.locator('link[rel=manifest]')).toHaveAttribute('crossorigin','use-credentials');
 const cdp=await context.newCDPSession(page);const manifest=await cdp.send('Page.getAppManifest');expect(manifest.errors).toEqual([]);expect(JSON.parse(manifest.data!).icons).toHaveLength(3);expect(authenticated).toBe(true);await cdp.detach();
 await expect(page.locator('link[rel=icon][sizes="192x192"]')).toHaveAttribute('href','/icons/icon-192.png?v=3');await expect(page.locator('link[rel=icon][sizes="512x512"]')).toHaveAttribute('href','/icons/icon-512.png?v=3');
});


test('採用ロゴは白背景に水色と青紫のグラデーションを持つ',async({page})=>{
 await page.goto('/');
 const colors=await page.evaluate(async()=>{
  const image=new Image();image.src='/icons/icon-512.png?v=3';await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
  const get=(x:number,y:number)=>Array.from(ctx.getImageData(x,y,1,1).data);
  return {corner:get(0,0),cyan:get(160,200),purple:get(360,340)};
 });
 expect(colors.corner).toEqual([255,255,255,255]);
 expect(colors.cyan[2]-colors.cyan[0]).toBeGreaterThan(40);
 expect(colors.cyan[1]-colors.purple[1]).toBeGreaterThan(50);
 expect(colors.purple[2]-colors.purple[0]).toBeGreaterThan(70);
 // 3番の図柄はキャンバス幅の約41%。旧版の約55%から縮小した余白を検証する。
 const brandWidth=await page.evaluate(async()=>{
  const image=new Image();image.src='/icons/icon-512.png?v=3';await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
  const data=ctx.getImageData(0,0,512,512).data;
  let first=512,last=-1;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const pixel=(y*512+x)*4;
   if(Math.max(data[pixel+2]-data[pixel],data[pixel+2]-data[pixel+1])>20){
    first=Math.min(first,x);last=Math.max(last,x);
   }
  }
  return last-first+1;
 });
 expect(brandWidth).toBeGreaterThanOrEqual(202);
 expect(brandWidth).toBeLessThanOrEqual(218);
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await expect(page.locator('.sidebar .brand-mark')).toHaveAttribute('src','/icons/icon-192.png?v=3');
});
