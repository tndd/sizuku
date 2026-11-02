import type {Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';

// デモ入口の UI は廃止されたため、大量データが要るスペックは内部機構で
// シードする: アプリが表示するのと同じ生成器 (lib/demo.ts の demoArchive)
// で作ったアーカイブを、端末保存と同じ IndexedDB の 'main' へ直接書く。
// 生成器は実行環境のローカル時間帯で各記録の at を組むため、「今日」と
// 時間帯はブラウザ側 (page.clock のモックと context の timezoneId を含む)
// から取り、同じ時間帯の子プロセスで生成して並びを一致させる。
function generateDemoArchive(today: string, timeZone: string) {
  const script = "import {demoArchive} from './lib/demo.ts';process.stdout.write(JSON.stringify(demoArchive(process.env.SIZUKU_SEED_TODAY,true)));";
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: {...process.env, TZ: timeZone, SIZUKU_SEED_TODAY: today},
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(out.toString('utf8'));
}

export async function seedDemoData(page: Page) {
  const {today, timeZone} = await page.evaluate(() => {
    const d = new Date();
    return {
      today: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  });
  const archive = generateDemoArchive(today, timeZone);
  await page.evaluate(async (a) => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('sizuku-local-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('journal');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('journal', 'readwrite');
        tx.objectStore('journal').put(a, 'main');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, archive);
  await page.reload();
}
