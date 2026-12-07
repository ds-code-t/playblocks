// Research probe for docs/research/platform-element-patterns.md (2026-12-07). Not product code; run by hand.
// Uses the repo's @playwright/test and the installed Chrome (add a proxy option to launch() if your network needs one).
// node markers.mjs <url> [waitMs]: class-prefix, custom-tag, data-attr and frame census incl. open shadow roots
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const [url, waitMs='6000'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(+waitMs);
  for (const fr of page.frames()) {
    const r = await fr.evaluate(() => {
      const t0 = performance.now();
      const cls = {}, tags = {}, data = {}, ids = {}; let n = 0, shadows = 0, closedGuess = 0, light = document.querySelectorAll('*').length;
      const visit = (root) => { for (const e of root.querySelectorAll('*')) { n++;
        const tn = e.tagName.toLowerCase(); if (tn.includes('-')) tags[tn.split('-')[0]+'-'] = (tags[tn.split('-')[0]+'-']||0)+1;
        const c = e.getAttribute('class'); if (c) for (const x of c.split(/\s+/)) { const m = x.match(/^([A-Za-z]+[-_]{1,2}|[a-z]+(?=[A-Z])|[A-Z][a-z]+(?=[A-Z-]))/); if (m) cls[m[1]] = (cls[m[1]]||0)+1; }
        for (const a of e.getAttributeNames()) if (a.startsWith('data-')) data[a] = (data[a]||0)+1;
        const id = e.id; if (id) { const m = id.match(/^([a-z]{2,3})(?=[A-Z])/); if (m) ids[m[1]] = (ids[m[1]]||0)+1; }
        if (e.shadowRoot) { shadows++; visit(e.shadowRoot); } } };
      visit(document);
      const top = (o, k=14) => Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k).map(([a,b])=>a+':'+b).join(' ');
      return `elements(light)=${light} elements(all)=${n} openShadowRoots=${shadows} ms=${(performance.now()-t0).toFixed(1)} title=${document.title.slice(0,50)}\n  class: ${top(cls,22)}\n  tags: ${top(tags)}\n  data: ${top(data,16)}\n  idprefix: ${top(ids,8)}\n  meta: ${[...document.querySelectorAll('meta[name=generator],meta[name=application-name]')].map(m=>m.content).join(';')} iframes=${document.querySelectorAll('iframe').length}`;
    }).catch(e => 'ERR '+e.message.slice(0,80));
    console.log(`[${fr === page.mainFrame() ? 'main' : 'frame'}] ${fr.url().slice(0,90)}\n  ${r}`);
  }
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
await browser.close();
