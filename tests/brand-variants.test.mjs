import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The browser test checks actual pixels. These guard the full-color v17 inline sources.
test('sidebar and favicon use full-color inline v17 PNG data URLs', async () => {
  const feed = await readFile(new URL('../components/JournalFeed.tsx', import.meta.url), 'utf8');
  const drawer = await readFile(new URL('../components/SidebarDrawer.tsx', import.meta.url), 'utf8');
  const layout = await readFile(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  const variants = await readFile(new URL('../lib/brand-variants.ts', import.meta.url), 'utf8');
  const brandIcon = await readFile(new URL('../lib/brand-icon.ts', import.meta.url), 'utf8');
  assert.match(feed, /className="drop" src=\{brandIconLargeUrl\}/);
  assert.match(drawer, /className="brand-mark" src=\{sidebarIconDataUrl\}/);
  assert.match(layout, /url:faviconDataUrl,sizes:'32x32',type:'image\/png'/);
  assert.match(variants, /export const sidebarIconDataUrl = brandIconDataUrl;/);
  assert.doesNotMatch(variants, /feFlood/);
  const sidebar = await readFile(new URL('../public/icons/brand-icon-128-v17.png', import.meta.url));
  const favicon = await readFile(new URL('../public/icons/favicon-32-v17.png', import.meta.url));
  assert.ok(
    brandIcon.includes(
      `export const brandIconDataUrl = 'data:image/png;base64,${sidebar.toString('base64')}';`,
    ),
  );
  assert.ok(
    variants.includes(
      `export const faviconDataUrl = 'data:image/png;base64,${favicon.toString('base64')}';`,
    ),
  );
});
