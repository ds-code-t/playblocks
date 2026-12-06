// Opens each failure copy.html from disk in Chrome. Scripts are not added. The files are read-only.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const root = 'C:\\pb\\gcc\\scratch\\fail\\test-results';
const dirs = readdirSync(root).filter((n) => n.startsWith('explain-'));
const browser = await chromium.launch({ channel: 'chrome' });
const out = [];
try {
  for (const dir of dirs) {
    const copy = join(root, dir, 'diagnosis', 'copy.html');
    const snap = join(root, dir, 'diagnosis', 'snapshot.json');
    const row = {
      dir,
      copy: existsSync(copy),
      snapshot: existsSync(snap),
      copyBytes: existsSync(copy) ? statSync(copy).size : 0,
      snapBytes: existsSync(snap) ? statSync(snap).size : 0,
    };
    if (existsSync(copy)) {
      const html = readFileSync(copy, 'utf8');
      row.fileHasScript = /<script\b/i.test(html);
      row.fileHasHunter = html.includes('hunter22');
      row.fileHasParentSecret = html.includes('parent-secret');
      const page = await browser.newPage();
      await page.goto(`file:///${copy.replace(/\\/g, '/')}`);
      row.scripts = await page.locator('script').count();
      row.text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 240);
      await page.close();
    }
    if (existsSync(snap)) {
      const text = readFileSync(snap, 'utf8');
      row.snapHasHunter = text.includes('hunter22');
      row.snapHasParentSecret = text.includes('parent-secret');
      row.snapHasAdaFrame = text.includes('Ada typed in the frame');
      row.snapHasAdaPage = text.includes('Ada on the page');
    }
    out.push(row);
    console.log(JSON.stringify(row));
  }
} finally {
  await browser.close();
}
writeFileSync(join(import.meta.dirname, 'raw', 'offline-copies.json'), JSON.stringify(out, null, 1));
