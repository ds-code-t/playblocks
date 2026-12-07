// Research probe for docs/research/platform-element-patterns.md (2026-12-07). Not product code; run by hand.
// Uses the repo's @playwright/test and the installed Chrome (add a proxy option to launch() if your network needs one).
// Usage: node probe.mjs <url> <cssSelector> [waitMs] [actionJs]
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const [url, sel, waitMs = '3000', action = ''] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ ignoreHTTPSErrors: false, viewport: { width: 1400, height: 1000 } });
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(+waitMs);
  if (action) { await eval(`(async()=>{${action}})()`); await page.waitForTimeout(1500); }
  let out='';
  for (const fr of page.frames()) { let o; try { o = await fr.evaluate((sel) => {
    const keep = (e) => {
      const a = [];
      for (const at of e.attributes) {
        if (/^(class|role|id|type|name|for|tabindex|disabled|readonly|required|checked|selected|open|hidden|href|placeholder|title|scope|slot|value|variant|state|checked|selected|invalid|aria)$/.test(at.name) || at.name.startsWith('aria-') || at.name.startsWith('data-')) {
          let v = at.value; if (at.name==='class') v = v.split(/\s+/).filter(Boolean).slice(0,10).join(' ');
          if (at.name==='href') v = v.slice(0,30);
          a.push(at.name + (v === '' ? '' : '=' + JSON.stringify(v.slice(0,140))));
        }
      }
      const ps = [];
      for (const p of ['::before','::after']) { const c = getComputedStyle(e,p).content; if (c && c!=='none' && c!=='normal') ps.push(p+':'+c.slice(0,20)); }
      return `<${e.tagName.toLowerCase()} ${a.join(' ')}>${ps.length?' {'+ps.join(' ')+'}':''}`;
    };
    const walk = (e, d, lines, max) => {
      if (lines.length > max || d > 9) return;
      const txt = [...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').slice(0,40);
      lines.push('  '.repeat(d) + keep(e) + (txt ? ' "' + txt + '"' : ''));
      const kids = e.shadowRoot ? [...e.shadowRoot.children] : [];
      if (e.shadowRoot) lines.push('  '.repeat(d+1) + '#shadow-root');
      for (const k of [...kids, ...e.children]) if (!['SCRIPT','STYLE','PATH','svg'.toUpperCase()].includes(k.tagName) || k.tagName==='SVG') walk(k, d+1, lines, max);
    };
    const res = [];
    const els = [...document.querySelectorAll(sel)].slice(0, 2);
    for (const e of els) { const lines=[]; walk(e,0,lines,90); res.push(lines.join('\n')); }
    return res.join('\n-----\n');
  }, sel); } catch { o=''; } if (o) { out += (fr===page.mainFrame()?'':'[frame '+fr.url().slice(0,80)+']\n') + o + '\n=====\n'; if (out.length>12000) break; } }
  console.log(out || 'NO MATCH');
} catch (e) { console.log('ERR', e.message); }
await browser.close();
