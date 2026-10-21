import {test,expect} from '@playwright/test';
test('PWA manifest serves sized icons with an opaque white maskable safe area',async({page,request})=>{
 await page.goto('/');const href=await page.locator('link[rel=manifest]').getAttribute('href');const response=await request.get(href!);expect(response.ok()).toBe(true);const manifest=await response.json();expect(manifest.name).toBe('しずく');expect(manifest.display).toBe('standalone');expect(manifest.start_url).toBe('/');expect(manifest.icons.map((i:{sizes:string})=>i.sizes)).toEqual(['192x192','512x512','512x512']);
 for(const icon of manifest.icons){const image=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},icon.src);expect(image.join('x')).toBe(icon.sizes);}
 const mask=manifest.icons.find((i:{purpose:string})=>i.purpose==='maskable');const pixels=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,512,512).data;let opaque=true,maxRadius=0;for(let y=0;y<512;y++)for(let x=0;x<512;x++){const p=(y*512+x)*4;if(data[p+3]!==255)opaque=false;if(data[p]<250||data[p+1]<250||data[p+2]<250)maxRadius=Math.max(maxRadius,Math.hypot(x-255.5,y-255.5));}return {opaque,maxRadius,corner:Array.from(data.slice(0,4))};},mask.src);expect(pixels.opaque).toBe(true);expect(pixels.corner).toEqual([255,255,255,255]);expect(pixels.maxRadius).toBeLessThan(512*.4);
 expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('/icons/apple-touch-icon.png?v=4');
});

test('browser manifest discovery carries credentials and recognizes the app icons',async({page,context,baseURL})=>{
 await context.addCookies([{name:'manifest-check',value:'allow',url:baseURL!}]);let authenticated=false;
 await page.route('**/manifest.webmanifest',async route=>{authenticated=(await route.request().allHeaders()).cookie?.includes('manifest-check=allow')??false;if(!authenticated){await route.fulfill({status:401,body:'Authentication required'});return;}await route.continue();});
 await page.goto('/');await expect(page.locator('link[rel=manifest]')).toHaveCount(1);await expect(page.locator('link[rel=manifest]')).toHaveAttribute('crossorigin','use-credentials');
 const cdp=await context.newCDPSession(page);const manifest=await cdp.send('Page.getAppManifest');expect(manifest.errors).toEqual([]);expect(JSON.parse(manifest.data!).icons).toHaveLength(3);expect(authenticated).toBe(true);await cdp.detach();
 await expect(page.locator('link[rel=icon][sizes="192x192"]')).toHaveAttribute('href','/icons/icon-192.png?v=4');await expect(page.locator('link[rel=icon][sizes="512x512"]')).toHaveAttribute('href','/icons/icon-512.png?v=4');
});



test('採用した透過ロゴは余白・グラデーション・透明背景を保つ',async({page})=>{
 await page.goto('/');
 // 通常アイコン、Apple、favicon、SVGは四角い背景を持たない。
 const transparentUrls=[
  '/icons/icon-512.png?v=4',
  '/icons/icon-192.png?v=4',
  '/icons/apple-touch-icon.png?v=4',
  '/icons/favicon-32.png?v=4',
  '/icons/shizuku.svg?v=4'
 ];
 const corners=await page.evaluate(async urls=>Promise.all(urls.map(async url=>{
  const image=new Image();image.src=url;await image.decode();
  const canvas=document.createElement('canvas');
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
  return context.getImageData(0,0,1,1).data[3];
 })),transparentUrls);
 expect(corners).toEqual([0,0,0,0,0]);

 const details=await page.evaluate(async()=>{
  const image=new Image();image.src='/icons/icon-512.png?v=4';await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
  const data=context.getImageData(0,0,512,512).data;
  let minX=512,maxX=-1,minY=512,maxY=-1;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   if(data[(y*512+x)*4+3]>128){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  }
  const get=(x:number,y:number)=>Array.from(data.slice((y*512+x)*4,(y*512+x)*4+4));
  return {width:maxX-minX+1,height:maxY-minY+1,center:get(256,256),
   purple:get(190,205),blue:get(255,205),cyan:get(280,220)};
 });
 // 採用画像の図柄幅401/1024を512pxへ正しく縮小する。
 expect(details.width).toBeGreaterThanOrEqual(198);
 expect(details.width).toBeLessThanOrEqual(205);
 expect(details.height).toBeGreaterThanOrEqual(207);
 expect(details.height).toBeLessThanOrEqual(214);
 expect(details.center[3]).toBe(0);
 for(const color of [details.purple,details.blue,details.cyan])expect(color[3]).toBe(255);
 expect(details.purple[0]-details.blue[0]).toBeGreaterThan(55);
 expect(details.cyan[1]-details.blue[1]).toBeGreaterThan(12);
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await expect(page.locator('.sidebar .brand-mark')).toHaveAttribute('src','/icons/icon-192.png?v=4');
});
