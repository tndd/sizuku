import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

for(const colorScheme of ['light','dark'] as const){
 test(`startup is transparent and sidebar/favicon keep the silhouette in ${colorScheme}`,async({page},testInfo)=>{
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
  await page.route('**/icons/**',route=>route.abort());
  await page.getByRole('button',{name:'メニューを開く'}).click();
  const sidebar=page.locator('.sidebar .brand-mark');
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveCSS('width','32px');
  await page.screenshot({path:testInfo.outputPath('sidebar.png')});
  await sidebar.screenshot({path:testInfo.outputPath('sidebar-logo.png')});
  const sidebarSrc=await sidebar.getAttribute('src');
  const faviconSrc=await page.locator('link[rel="icon"]').getAttribute('href');
  const measurements=await page.evaluate(async({startupSrc,sidebarSrc,faviconSrc})=>{
   async function pixels(src:string){
    const img=new Image();img.src=src;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
    return {width:canvas.width,data:ctx.getImageData(0,0,canvas.width,canvas.height).data};
   }
   const startup=await pixels(startupSrc!);
   const results=[];
   for(const src of [sidebarSrc!,faviconSrc!]){
    const svg=new DOMParser().parseFromString(decodeURIComponent(src.split(',').slice(1).join(',')),'image/svg+xml');
    const original=await pixels(svg.querySelector('image')!.getAttribute('href')!);
    const solid=await pixels(src);let alphaMismatch=0,colorMismatch=0,opaque=0;const opaqueColors:Record<string,number>={};let maxColorDelta=0;
    for(let i=0;i<solid.data.length;i+=4){
     if(solid.data[i+3]!==original.data[i+3])alphaMismatch++;
     if(solid.data[i+3]===255){opaque++;const color=Array.from(solid.data.slice(i,i+3)).join(',');opaqueColors[color]=(opaqueColors[color]??0)+1;maxColorDelta=Math.max(maxColorDelta,Math.abs(solid.data[i]-100),Math.abs(solid.data[i+1]-159),Math.abs(solid.data[i+2]-236));if(solid.data[i]!==100||solid.data[i+1]!==159||solid.data[i+2]!==236)colorMismatch++;}
    }
    results.push({width:solid.width,alphaMismatch,colorMismatch,opaque,opaqueColors,maxColorDelta});
   }
   let outerAlpha=0;
   for(let y=0;y<startup.width;y++)for(let x=0;x<startup.width;x++)
    if(x<20||y<20||x>=startup.width-20||y>=startup.width-20)outerAlpha=Math.max(outerAlpha,startup.data[(y*startup.width+x)*4+3]);
   const controls=[];
   for(const content of [
    '<rect width="32" height="32" fill="#649fec"/>',
    '<defs><filter id="c" color-interpolation-filters="sRGB"><feFlood flood-color="#649fec"/></filter></defs><rect width="32" height="32" filter="url(#c)"/>',
    '<defs><filter id="c" color-interpolation-filters="sRGB"><feFlood flood-color="#649fec"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs><rect width="32" height="32" fill="white" filter="url(#c)"/>'
   ]){
    const control=await pixels('data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">${content}</svg>`));
    let alphaMismatch=0,maxColorDelta=0;const colors:Record<string,number>={};
    for(let i=0;i<control.data.length;i+=4){
     if(control.data[i+3]!==255)alphaMismatch++;
     maxColorDelta=Math.max(maxColorDelta,Math.abs(control.data[i]-100),Math.abs(control.data[i+1]-159),Math.abs(control.data[i+2]-236));
     const color=Array.from(control.data.slice(i,i+4)).join(',');colors[color]=(colors[color]??0)+1;
    }
    controls.push({alphaMismatch,maxColorDelta,colors,pixels:Array.from(control.data)});
   }
   return {outerAlpha,results,controls};
  },{startupSrc,sidebarSrc,faviconSrc});
  await writeFile(testInfo.outputPath('pixel-measurements.json'),JSON.stringify(measurements,null,2));
  await testInfo.attach('pixel-measurements',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
  expect(measurements.outerAlpha).toBe(0);
  expect(measurements.results.map(r=>r.width)).toEqual([128,32]);
  for(const control of measurements.controls){
   expect(control.alphaMismatch).toBe(0);
   expect(control.maxColorDelta).toBeLessThanOrEqual(1);
   expect(control.pixels).toEqual(measurements.controls[0].pixels);
  }
  for(const result of measurements.results){
   expect(result.alphaMismatch).toBe(0);
   // Canvas readback varies by at most one RGB level, including flat-color controls.
   // Preserve exact alpha and require all independent controls to agree pixel-for-pixel.
   expect(result.maxColorDelta).toBeLessThanOrEqual(1);
   expect(result.opaque).toBeGreaterThan(100);
   expect(Object.values(result.opaqueColors).reduce((sum,count)=>sum+count,0)).toBe(result.opaque);
  }
 });
}
