// Composite corpus, step C1 (docs/plan.md, "Composite rebuild"): saves real captures into
// src/snapshot/corpus/ so the metrics (scripts/composite-metrics.ts) run on real dumps offline.
//   node scripts/composite-dump.ts                      the demo site's pages (Chrome)
//   node scripts/composite-dump.ts --desktop notepad.exe [--name notepad] [--out dir]
//                                                       one desktop app's raw tree (Windows UIA or
//                                                       Linux AT-SPI), with the time the dump took
// CI runs the desktop form on Windows and Linux and uploads the files as an artifact.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({
  options: { desktop: { type: 'string' }, name: { type: 'string' }, out: { type: 'string' } },
});
const out = resolve(values.out ?? join(root, 'src/snapshot/corpus'));
mkdirSync(out, { recursive: true });

if (values.desktop) await desktop(values.desktop, values.name ?? values.desktop.replace(/\.exe$/i, ''));
else await site();

async function site(): Promise<void> {
  const { chromium } = await import('@playwright/test');
  const { detectBrowsers } = await import('../src/config/index.ts');
  const { BrowserDriver } = await import('../src/driver-browser/index.ts');
  const dir = join(root, 'examples/consumer/site');
  const PAGES = ['index', 'login', 'account', 'kitchen', 'closed', 'vocab'];
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    for (const name of PAGES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await page.goto(pathToFileURL(join(dir, `${name}.html`)).href);
      await page.waitForLoadState('load');
      await page.waitForTimeout(300);
      const t = performance.now();
      const file = await new BrowserDriver(page).snapshot();
      const ms = Math.round(performance.now() - t);
      // Machine-specific bits out, so the dump is stable in Git.
      file.meta = { title: file.meta?.title, url: `site/${name}.html` };
      writeFileSync(join(out, `site-${name}.json`), `${JSON.stringify(file)}\n`);
      console.log(`site-${name}.json ${file.html.length} chars, ${ms} ms`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function desktop(app: string, name: string): Promise<void> {
  const backend =
    process.platform === 'linux'
      ? (await import('../src/driver-linux/index.ts')).atspiBackend()
      : (await import('../src/driver-windows/index.ts')).defaultBackend();
  const { root: win } = await backend.attach({ app });
  try {
    await new Promise((r) => setTimeout(r, 1500));
    const t = performance.now();
    const tree = await backend.tree(win);
    const ms = Math.round(performance.now() - t);
    const file = join(out, `desktop-${name}.uia.json`);
    const { bulk, providers } = tree as { bulk?: string; providers?: string };
    // OCR, best effort: how many words the system reads in the window (C10).
    let ocr: string | number | undefined;
    const rect = (tree as { rect?: [number, number, number, number] }).rect;
    const reader = (backend as { ocr?: (r: [number, number, number, number]) => Promise<unknown[]> }).ocr;
    if (reader && rect)
      ocr = await reader
        .call(backend, rect)
        .then((w) => (Array.isArray(w) ? w.length : 'not available here'))
        .catch((e: Error) => `failed: ${e.message}`);
    const meta = {
      real: true,
      os: process.platform,
      app,
      ms,
      bulk,
      providers,
      capturedAt: new Date().toISOString(),
    };
    writeFileSync(file, `${JSON.stringify({ meta, states: [tree] }, null, 1)}\n`);
    // The same reading as a snapshot, ready for evidence(), queries and the viewer.
    const { uiaToMarkup } = await import('../src/driver-windows/index.ts');
    const c = uiaToMarkup(tree as Parameters<typeof uiaToMarkup>[0]);
    const snapFile = join(out, `desktop-${name}.snapshot.json`);
    writeFileSync(
      snapFile,
      `${JSON.stringify({
        v: 1,
        kind: 'desktop',
        viewport: c.viewport,
        html: c.html,
        meta: { title: (tree as { name?: string }).name, app, capturedAt: meta.capturedAt },
        sources: [
          {
            name: process.platform === 'linux' ? 'atspi' : 'uia',
            ms,
            nodes: (c.html.match(/data-pb-id=/g) ?? []).length,
          },
        ],
      })}\n`,
    );
    console.log(
      `${file} ${ms} ms${bulk ? ` (${bulk})` : ''}${providers ? `, providers ${providers}` : ''}${ocr !== undefined ? `, OCR ${ocr}` : ''}`,
    );
  } finally {
    await backend.close(win, { launched: true }).catch(() => {});
  }
}
