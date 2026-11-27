// Render the v16 master SVG (public/icons/logo-master-v16.svg) to a large
// transparent PNG for scripts/generate-v16-icons.py.
// Usage: node scripts/render-v16-master.mjs <output.png> [size=2048]
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join, resolve} from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/render-v16-master.mjs <output.png> [size]');
const size = Number(process.argv[3] ?? 2048);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(join(root, 'public/icons/logo-master-v16.svg'), 'utf8');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport: {width: size, height: size}});
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">` +
    `<div id="m" style="width:${size}px;height:${size}px">` +
    svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`) +
    `</div></body></html>`);
  const el = await page.locator('#m svg');
  await el.screenshot({path: resolve(out), omitBackground: true});
} finally {
  await browser.close();
}
console.log(`rendered ${size}x${size} -> ${out}`);
