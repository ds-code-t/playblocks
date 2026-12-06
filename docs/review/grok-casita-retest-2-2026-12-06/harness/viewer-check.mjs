// Open a failure viewer in Playwright's own Chromium (not Dan's Chrome) and read the boxes.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const require = createRequire(pathToFileURL('C:/pb/gcc/retest2/repo/package.json'));
const { chromium } = require('@playwright/test');

const htmlPath = process.argv[2];
const pngPath = process.argv[3];
const jsonPath = process.argv[4];
if (!htmlPath || !pngPath || !jsonPath) {
  console.error('usage: viewer-check.mjs <html> <png> <json>');
  process.exit(2);
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(pathToFileURL(htmlPath).href);
  await page.waitForSelector('#stage');
  const info = await page.evaluate(() => {
    const stage = document.querySelector('#stage');
    const img = document.querySelector('#stage img');
    const boxes = [...document.querySelectorAll('#stage .b')].map((b) => {
      const i = JSON.parse(b.dataset.i);
      return {
        ref: i.ref,
        role: i.role,
        name: i.name,
        level: i.level,
        states: i.states,
        left: b.style.left,
        top: b.style.top,
        width: b.style.width,
        height: b.style.height,
      };
    });
    return {
      title: document.title,
      stage: { w: stage.style.width, h: stage.style.height },
      image: img
        ? { complete: img.complete, w: img.naturalWidth, h: img.naturalHeight }
        : null,
      boxes,
    };
  });
  const fileBox = info.boxes.find((b) => b.role === 'menuitem' && b.name === 'File');
  let panel = '';
  if (fileBox) {
    panel = await page.evaluate((ref) => {
      const b = [...document.querySelectorAll('#stage .b')].find((el) => {
        const i = JSON.parse(el.dataset.i);
        return i.ref === ref;
      });
      b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return document.querySelector('#panel').textContent;
    }, fileBox.ref);
  } else {
    panel = await page.locator('#panel').innerText();
  }
  await page.screenshot({ path: pngPath, fullPage: true });
  const negative = info.boxes.filter((b) => b.left.startsWith('-') || b.top.startsWith('-'));
  const grafted = info.boxes.filter((b) => /^w\d/.test(b.ref));
  const out = {
    ...info,
    boxCount: info.boxes.length,
    graftedCount: grafted.length,
    negativeCount: negative.length,
    negative: negative.map((b) => ({ ref: b.ref, role: b.role, name: b.name, left: b.left, top: b.top })),
    fileBox: fileBox ?? null,
    panel,
  };
  writeFileSync(jsonPath, JSON.stringify(out, null, 1));
  console.log(
    `title=${info.title} boxes=${out.boxCount} grafted=${out.graftedCount} negative=${out.negativeCount}`,
  );
  console.log('PANEL');
  console.log(panel);
} finally {
  await browser.close();
}
