// The Pega-style and improper-UI torture page.
// Serves scripts/fixtures/pega/, and for each case checks that PlayBlocks finds the element a
// person means again after the platform re-renders it (scored, never the first fit), that a
// first-fit rule would have taken a wrong one, and that where nothing tells two elements apart
// the step stops and says so. Run: node scripts/pega-torture.ts [--json]
// The e2e test src/steps/pega.e2e.ts runs the same cases.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import { BrowserDriver } from '../src/driver-browser/index.ts';
import { identityOf, replay, type SNode, Snapshot } from '../src/snapshot/index.ts';
import { runSentence } from '../src/steps/index.ts';

export interface CaseRow {
  id: string;
  kind: 'find again' | 'every' | 'cover';
  /** What happened: right, or what went wrong. */
  ok: boolean;
  got: string;
  /** What a first-fit rule would have taken. */
  firstFit?: string;
}

const fixture = resolve(import.meta.dirname, 'fixtures/pega/index.html');

/** Serve the page on a free local port. */
export async function servePega(): Promise<{ url: string; close: () => void }> {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end(readFileSync(fixture)),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`,
    close: () => server.close(),
  };
}

const means = (n: SNode | undefined, id: string) => n?.el.getAttribute('data-means') === id;
const label = (n: SNode | undefined) =>
  n
    ? `${n.tag} "${(n.name || n.text).slice(0, 20)}"${n.el.getAttribute('data-means') ? ' (meant)' : n.el.getAttribute('data-wrong') ? ' (wrong)' : ''}`
    : 'nothing';

/** First fit: the first element, in page order, with the meant one's tag and words (or its id). */
function firstFit(snap: Snapshot, meant: SNode): SNode | undefined {
  const id = meant.el.getAttribute('id');
  const byId = id ? snap.nodes.find((n) => n.el.getAttribute('id') === id) : undefined;
  if (byId) return byId;
  const words = meant.name || meant.text;
  return snap.nodes.find((n) => n.tag === meant.tag && (n.name || n.text) === words);
}

async function findAgain(page: Page, id: string, rerender: string): Promise<CaseRow> {
  const d = new BrowserDriver(page);
  const before = new Snapshot(await d.snapshot());
  const meant = before.nodes.find((n) => means(n, id));
  if (!meant) return { id, kind: 'find again', ok: false, got: 'the meant element is not in the snapshot' };
  const ident = identityOf(before, meant.ref);
  await page.evaluate(rerender);
  await page.waitForTimeout(50);
  const after = new Snapshot(await d.snapshot());
  // What a first-fit rule takes after the re-render: the old id if it is still there, else the first lookalike.
  const ff = firstFit(after, meant);
  try {
    const r = replay(after, ident);
    const n = after.node(r.ref);
    return {
      id,
      kind: 'find again',
      ok: means(n, id),
      got: `${label(n)} by ${r.by}`,
      firstFit: label(ff),
    };
  } catch (e) {
    // Nothing tells it apart from a lookalike, or it is gone: stopping is right (never a guess).
    const m = (e as Error).message;
    return {
      id,
      kind: 'find again',
      ok: /could be any of|is not on the page now/.test(m),
      got: `stopped: ${m}`,
      firstFit: label(ff),
    };
  }
}

/** Run every case on a page of the fixture. */
export async function runPega(browser: Browser, url: string): Promise<CaseRow[]> {
  const rows: CaseRow[] = [];
  const fresh = async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(url);
    return page;
  };
  const findCases: [string, string][] = [
    ['P01', "pbRender('P01')"],
    ['P02', "pbRender('P02')"],
    ['P03', "pbRender('P03')"],
    ['P07', "pbRender('P07')"],
    ['P08', "pbRender('P08')"],
    ['P09', "pbState.p09depth = 6; pbRender('P09')"],
  ];
  for (const [id, js] of findCases) {
    const page = await fresh();
    try {
      rows.push(await findAgain(page, id, js));
    } finally {
      await page.close();
    }
  }
  // P04: a list refreshed in full after each removal: each rider removed once, in order.
  {
    const page = await fresh();
    try {
      await runSentence(page, 'click every "Remove" Link', { timeout: 3000 });
      const log = await page.evaluate(() => (window as any).pbState.p04log.join(';'));
      rows.push({
        id: 'P04',
        kind: 'every',
        ok: log === 'Rider A;Rider B;Rider C',
        got: log,
        firstFit: 'by place: Rider A, then Rider C, then nothing (the list shifts under it)',
      });
    } catch (e) {
      rows.push({ id: 'P04', kind: 'every', ok: false, got: (e as Error).message.split('\n')[0] });
    } finally {
      await page.close();
    }
  }
  // P06: a grid that sorts itself after every tick: every box ticked once.
  {
    const page = await fresh();
    try {
      await runSentence(page, 'click every "Approve" Checkbox', { timeout: 3000 });
      const log = await page.evaluate(() => (window as any).pbState.p06log.slice().sort().join(';'));
      const ticked = await page.$$eval('#case-P06 input', (els) =>
        els.every((e) => (e as HTMLInputElement).checked),
      );
      rows.push({
        id: 'P06',
        kind: 'every',
        ok: log === 'Claim 1;Claim 3;Claim 5;Claim 9' && ticked,
        got: `${log}${ticked ? '' : ' (not all ticked)'}`,
        firstFit: 'by place: the same rows ticked twice after each re-sort, others never',
      });
    } catch (e) {
      rows.push({ id: 'P06', kind: 'every', ok: false, got: (e as Error).message.split('\n')[0] });
    } finally {
      await page.close();
    }
  }
  // P10: identical Retry buttons re-rendered after each click: nothing tells them apart, so the
  // step stops and says so (a first-fit rule clicks the first one twice).
  {
    const page = await fresh();
    try {
      await page.evaluate(() => {
        for (const b of document.querySelectorAll('#case-P10 button'))
          b.addEventListener('click', () => (window as any).pbRender('P10'));
      });
      // Re-rendering drops the listeners above, so the page re-renders on the first click only;
      // that is the moment of the test.
      await runSentence(page, 'click every "Retry" Button', { timeout: 2000 });
      rows.push({ id: 'P10', kind: 'every', ok: false, got: 'acted on a guess' });
    } catch (e) {
      const m = (e as Error).message.split('\n')[0];
      rows.push({
        id: 'P10',
        kind: 'every',
        ok: /cannot be told apart/.test(m),
        got: `stopped: ${m}`,
        firstFit: 'button "Retry" (wrong): the first one, clicked again',
      });
    } finally {
      await page.close();
    }
  }
  // P05: a busy cover over a refreshing section: Next is covered by the mask, then visible.
  {
    const page = await fresh();
    try {
      await page.evaluate(() => (window as any).pbBusy(true));
      const d = new BrowserDriver(page);
      const busy = new Snapshot(await d.snapshot());
      const next = busy.nodes.find((n) => means(n, 'P05'));
      const cover = next?.el.getAttribute('data-pb-cover');
      const coveredByMask = !!cover && busy.node(cover)?.el.getAttribute('data-wrong') === 'P05';
      await page.evaluate(() => (window as any).pbBusy(false));
      const free = new Snapshot(await d.snapshot());
      const after = replay(free, identityOf(busy, next!.ref));
      const n = free.node(after.ref);
      rows.push({
        id: 'P05',
        kind: 'cover',
        ok: next?.level !== 'visible' && coveredByMask && means(n, 'P05') && n.level === 'visible',
        got: `while busy: ${next?.level}, covered by ${coveredByMask ? 'the mask' : (cover ?? 'nothing')}; after: ${label(n)} ${n.level}`,
        firstFit: "the mask, which sits on top at the button's place",
      });
    } catch (e) {
      rows.push({ id: 'P05', kind: 'cover', ok: false, got: (e as Error).message.split('\n')[0] });
    } finally {
      await page.close();
    }
  }
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

if (import.meta.main) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  const served = await servePega();
  try {
    const rows = await runPega(browser, served.url);
    if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
    else {
      for (const r of rows)
        console.log(
          `${r.ok ? 'right' : 'WRONG'} ${r.id} ${r.kind.padEnd(10)} got ${r.got}${r.firstFit ? `  | first fit: ${r.firstFit}` : ''}`,
        );
      console.log(`right ${rows.filter((r) => r.ok).length} of ${rows.length}`);
    }
  } finally {
    await browser.close();
    served.close();
  }
}
export { join };
