import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The browser test checks actual pixels. These guard the unchanged source and scope.
test('only sidebar and favicon select the solid-blue variant',async()=>{
 const journal=await readFile(new URL('../components/Journal.tsx',import.meta.url),'utf8');
 const layout=await readFile(new URL('../app/layout.tsx',import.meta.url),'utf8');
 const variants=await readFile(new URL('../lib/brand-variants.ts',import.meta.url),'utf8');
 assert.match(journal,/className="drop" src=\{brandIconLargeDataUrl\}/);
 assert.match(journal,/className="brand-mark" src=\{sidebarIconDataUrl\}/);
 assert.match(layout,/url:faviconDataUrl,sizes:'32x32',type:'image\/svg\+xml'/);
 assert.match(variants,/<feFlood flood-color="\$\{brandBlue\}"\/><feComposite in2="SourceAlpha" operator="in"\/>/);
 assert.match(variants,/color-interpolation-filters="sRGB"/);
 const favicon=await readFile(new URL('../public/icons/favicon-32-v15.png',import.meta.url));
 assert.ok(variants.includes(`const faviconSource = 'data:image/png;base64,${favicon.toString('base64')}';`));
});
