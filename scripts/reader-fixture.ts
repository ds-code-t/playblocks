// The outside reader's kept page (src/driver-browser/fixtures/): one page with everything the markup
// writer handles, kept as DevTools' reply and as the markup written from it, so the writer is
// checked offline (src/driver-browser/domsnap.test.ts: the reply still gives that markup, byte for byte).
//   node scripts/reader-fixture.ts            reader.reply.json: the reply and what is read beside it
//   node scripts/reader-fixture.ts --markup   reader.markup.html too (only when the markup is meant to change)
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import {
  captureDomSnapshot,
  hoverRulesOf,
  prereads,
  serializeDomSnapshot,
  topAndFocus,
  useParser,
} from '../src/driver-browser/domsnap.ts';
import { parseMarkup, RECIPES } from '../src/snapshot/index.ts';

const dir = resolve(import.meta.dirname, '../src/driver-browser/fixtures');
const viewport = { width: 800, height: 600 };
const ch = detectBrowsers()[0];
const browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
try {
  const page = await browser.newPage({ viewport });
  const address = pathToFileURL(join(dir, 'reader.html')).href;
  await page.goto(address);
  await page.waitForSelector('html[data-ready]');
  const cdp = await page.context().newCDPSession(page);
  const reply = await captureDomSnapshot(cdp);
  const { top, focused } = await topAndFocus(cdp);
  const hoverRules = await hoverRulesOf(cdp);
  const values: [number, string][] = [];
  for (const id of prereads(reply).textareas) {
    const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: id });
    const got = (await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId!,
      returnByValue: true,
      functionDeclaration: 'function () { return String(this.value).slice(0, 500); }',
    })) as { result: { value?: string } };
    if (typeof got.result.value === 'string') values.push([id, got.result.value]);
  }
  // The page's address names this computer's folders: out, so the file says nothing about where it was made.
  reply.strings = reply.strings.map((s) => (s === address ? 'fixtures/reader.html' : s));
  writeFileSync(
    join(dir, 'reader.reply.json'),
    `${JSON.stringify({ viewport, top: [...top], focused, hoverRules, values, reply })}\n`,
  );
  if (process.argv.includes('--markup')) {
    useParser(parseMarkup);
    const r = serializeDomSnapshot(reply, {
      maxHits: RECIPES.step.hits,
      closedRoots: true,
      viewport,
      topLayer: top,
      focused,
      hoverRules,
      values: new Map(values),
    });
    writeFileSync(join(dir, 'reader.markup.html'), r.html);
  }
} finally {
  await browser.close();
}
