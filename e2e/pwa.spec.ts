import {test,expect} from '@playwright/test';

test('PWAマニフェストのアイコンは独立した新しいURLを持つ',async({page,request})=>{
 await page.goto('/');
 const href=await page.locator('link[rel=manifest]').getAttribute('href');
 expect(href).toBe('/manifest.webmanifest');
 const response=await request.get(href!);
 expect(response.ok()).toBe(true);
 const manifest=await response.json();
 expect(manifest.name).toBe('しずく');
 expect(manifest.display).toBe('standalone');
 expect(manifest.id).toBe('/');
 expect(manifest.start_url).toBe('/');
 expect(manifest.icons.map((i:{src:string})=>i.src)).toEqual([
  '/icons/icon-192-v16.png','/icons/icon-512-v16.png','/icons/icon-1024-v16.png','/icons/maskable-512-v16.png'
 ]);
 for(const icon of manifest.icons){
  const dims=await page.evaluate(async(src)=>{
   const image=new Image();image.src=src;await image.decode();
   return [image.naturalWidth,image.naturalHeight];
  },icon.src);
  expect(dims.join('x')).toBe(icon.sizes);
 }
 const mask=manifest.icons.find((i:{purpose:string})=>i.purpose==='maskable');
 const pixels=await page.evaluate(async(src)=>{
  const image=new Image();image.src=src;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
  const data=ctx.getImageData(0,0,512,512).data;
  let opaque=true,maxRadius=0;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const p=(y*512+x)*4;
   if(data[p+3]!==255)opaque=false;
   if(data[p]<245||data[p+1]<245||data[p+2]<245)
    maxRadius=Math.max(maxRadius,Math.hypot(x-255.5,y-255.5));
  }
  return {opaque,maxRadius,corner:Array.from(data.slice(0,4))};
 },mask.src);
 expect(pixels.opaque).toBe(true);
 expect(pixels.corner).toEqual([255,255,255,255]);
 expect(pixels.maxRadius).toBeLessThan(512*.4);
 await expect(page.locator('link[rel="apple-touch-icon"]'))
  .toHaveAttribute('href','/icons/apple-touch-icon-v16.png');
});

test('PWAマニフェストは認証付きで認識される',async({page,context,baseURL})=>{
 await context.addCookies([{name:'manifest-check',value:'allow',url:baseURL!}]);
 let authenticated=false;
 await page.route('**/manifest.webmanifest',async route=>{
  authenticated=(await route.request().allHeaders()).cookie?.includes('manifest-check=allow')??false;
  if(!authenticated){await route.fulfill({status:401,body:'Authentication required'});return;}
  await route.continue();
 });
 await page.goto('/');
 await expect(page.locator('link[rel=manifest]')).toHaveCount(1);
 await expect(page.locator('link[rel=manifest]')).toHaveAttribute('crossorigin','use-credentials');
 const cdp=await context.newCDPSession(page);
 const manifest=await cdp.send('Page.getAppManifest');
 expect(manifest.errors).toEqual([]);
 expect(JSON.parse(manifest.data!).icons).toHaveLength(4);
 expect(authenticated).toBe(true);
 await cdp.detach();
});

test('採用透過ロゴを54.15%に調整しfaviconとサイドバーを即時表示する',async({page})=>{
 await page.goto('/');
 const srcs=[
  '/icons/icon-512-v16.png',
  '/icons/icon-192-v16.png',
  '/icons/apple-touch-icon-v16.png',
  '/icons/favicon-32-v16.png'
 ];
 const metrics=await page.evaluate(async urls=>Promise.all(urls.map(async url=>{
  const image=new Image();image.src=url;await image.decode();
  const width=image.naturalWidth;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=width;
  const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
  const data=context.getImageData(0,0,width,width).data;
  let min=width,max=-1,minY=width,maxY=-1;
  let mass=0,sumX=0,sumY=0;
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   const a=data[(y*width+x)*4+3];
   if(a>128){min=Math.min(min,x);max=Math.max(max,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
   if(a){mass+=a;sumX+=a*(x+.5);sumY+=a*(y+.5);}
  }
  // 配置は外形中心ではなくインク重心をキャンバス中心に合わせる（Issue #168）。
  return {width,contentWidth:max-min+1,corner:data[3],offsetX:sumX/mass-width/2,offsetY:sumY/mass-width/2};
 })),srcs);
 expect(metrics.map(x=>x.corner)).toEqual([0,0,0,0]);
 for(const metric of metrics){
  expect(Math.abs(metric.offsetX)).toBeLessThanOrEqual(1);
  expect(Math.abs(metric.offsetY)).toBeLessThanOrEqual(1);
 }
 expect(metrics[0].contentWidth).toBeGreaterThanOrEqual(274);
 expect(metrics[0].contentWidth).toBeLessThanOrEqual(280);
 expect(metrics[1].contentWidth).toBeGreaterThanOrEqual(101);
 expect(metrics[1].contentWidth).toBeLessThanOrEqual(107);
 expect(metrics[3].contentWidth).toBeGreaterThanOrEqual(24);
 // faviconは小さな既存32px画像を内包した青単色SVG。追加通信なし。
 const headFavicon=page.locator('link[rel="icon"][sizes="32x32"]');
 await expect(headFavicon).toHaveAttribute('href',/^data:image\/svg\+xml,/);
 await expect(page.locator('link[rel="icon"]')).toHaveCount(1);

 // アイコン配信用のリクエストが失敗しても、サイドバーだけは必ず描画できる。
 await page.route('**/icons/**',route=>route.abort());
 await page.getByRole('button',{name:'メニューを開く'}).click();
 const logo=page.locator('.sidebar .brand-mark');
 await expect(logo).toHaveAttribute('src',/^data:image\/svg\+xml,/);
 await expect(logo).toHaveCSS('width','32px');
 const loaded=await logo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth===128);
 expect(loaded).toBe(true);
});
