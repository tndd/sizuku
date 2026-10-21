import {test,expect} from '@playwright/test';
test('PWA manifest serves sized icons with an opaque white maskable safe area',async({page,request})=>{
 await page.goto('/');const href=await page.locator('link[rel=manifest]').getAttribute('href');const response=await request.get(href!);expect(response.ok()).toBe(true);const manifest=await response.json();expect(manifest.name).toBe('しずく');expect(manifest.display).toBe('standalone');expect(manifest.start_url).toBe('/');expect(manifest.icons.map((i:{sizes:string})=>i.sizes)).toEqual(['192x192','512x512','512x512']);
 for(const icon of manifest.icons){const image=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},icon.src);expect(image.join('x')).toBe(icon.sizes);}
 const mask=manifest.icons.find((i:{purpose:string})=>i.purpose==='maskable');const pixels=await page.evaluate(async(src)=>{const img=new Image();img.src=src;await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,512,512).data;let opaque=true,maxRadius=0;for(let y=0;y<512;y++)for(let x=0;x<512;x++){const p=(y*512+x)*4;if(data[p+3]!==255)opaque=false;if(data[p]<250||data[p+1]<250||data[p+2]<250)maxRadius=Math.max(maxRadius,Math.hypot(x-255.5,y-255.5));}return {opaque,maxRadius,corner:Array.from(data.slice(0,4))};},mask.src);expect(pixels.opaque).toBe(true);expect(pixels.corner).toEqual([255,255,255,255]);expect(pixels.maxRadius).toBeLessThan(512*.4);
 expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('/icons/apple-touch-icon.png?v=5');
});

test('browser manifest discovery carries credentials and recognizes the app icons',async({page,context,baseURL})=>{
 await context.addCookies([{name:'manifest-check',value:'allow',url:baseURL!}]);let authenticated=false;
 await page.route('**/manifest.webmanifest',async route=>{authenticated=(await route.request().allHeaders()).cookie?.includes('manifest-check=allow')??false;if(!authenticated){await route.fulfill({status:401,body:'Authentication required'});return;}await route.continue();});
 await page.goto('/');await expect(page.locator('link[rel=manifest]')).toHaveCount(1);await expect(page.locator('link[rel=manifest]')).toHaveAttribute('crossorigin','use-credentials');
 const cdp=await context.newCDPSession(page);const manifest=await cdp.send('Page.getAppManifest');expect(manifest.errors).toEqual([]);expect(JSON.parse(manifest.data!).icons).toHaveLength(3);expect(authenticated).toBe(true);await cdp.detach();
 await expect(page.locator('link[rel=icon][sizes="192x192"]')).toHaveAttribute('href','/icons/icon-192.png?v=5');await expect(page.locator('link[rel=icon][sizes="512x512"]')).toHaveAttribute('href','/icons/icon-512.png?v=5');
});



test('拡大ロゴは透過背景とGoogle風の図柄占有率を保持する',async({page})=>{
 await page.goto('/');
 const urls=['/icons/icon-512.png?v=5','/icons/icon-192.png?v=5',
  '/icons/apple-touch-icon.png?v=5','/icons/favicon-32.png?v=5','/icons/shizuku.svg?v=5'];
 const icons=await page.evaluate(async inputs=>Promise.all(inputs.map(async url=>{
   const image=new Image();image.src=url;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
   const rgba=context.getImageData(0,0,canvas.width,canvas.height).data;
   let minX=canvas.width,maxX=-1,minY=canvas.height,maxY=-1;
   for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
    if(rgba[(y*canvas.width+x)*4+3]>128){
     minX=Math.min(minX,x);maxX=Math.max(maxX,x);
     minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
   }
   return {url,size:canvas.width,corner:rgba[3],width:maxX-minX+1,height:maxY-minY+1};
 })),urls);
 expect(icons.map(i=>i.corner)).toEqual([0,0,0,0,0]);
 const regular=icons[0];
 expect(regular.width).toBeGreaterThanOrEqual(235);
 expect(regular.width).toBeLessThanOrEqual(251);
 expect(regular.height).toBeGreaterThanOrEqual(250);
 expect(regular.height).toBeLessThanOrEqual(266);
 // 旧版faviconの約12pxではなく、小サイズでも20px以上の図柄を表示する。
 expect(icons[3].width).toBeGreaterThanOrEqual(20);
 const colors=await page.evaluate(async()=>{
  const image=new Image();image.src='/icons/icon-512.png?v=5';await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
  const data=context.getImageData(0,0,512,512).data;
  const at=(x:number,y:number)=>Array.from(data.slice((y*512+x)*4,(y*512+x)*4+4));
  return {left:at(164,226),right:at(353,258),center:at(256,256)};
 });
 expect(colors.center[3]).toBe(0);
 expect(colors.left[3]).toBeGreaterThan(240);
 expect(colors.right[3]).toBeGreaterThan(240);
 expect(colors.left[0]-colors.right[0]).toBeGreaterThan(65);
 expect(colors.right[1]-colors.left[1]).toBeGreaterThan(12);
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await expect(page.locator('.sidebar .brand-mark')).toHaveAttribute('src','/icons/icon-192.png?v=5');
 await expect(page.locator('.sidebar .brand-mark')).toHaveCSS('width','52px');
});
