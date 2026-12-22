// A page's DevTools sessions are opened in one place and never closed: closing any session on a page
// takes its virtual passkey devices with it. The test reads the source of every module, the agent's
// and the Workbench's too: a live session has the same page.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';

/** The one place a session of PlayBlocks' own reading is opened. */
const OPENS = 'src/driver-browser/session.ts';
/** A session closed. */
const CLOSE = /\.detach\s*\(/;
/** A session opened (`npm run check:boundaries` refuses `newCDPSession` outside src/own/session.ts). */
const OPEN = /\bopenSession\s*\(/;
/**
 * Files that still close a session, each with why it is left. The test fails once a file here closes
 * none, so the list only shrinks.
 */
const CLOSE_LEFT: Record<string, string> = {
  'src/steps/auditblock.ts':
    "a Lighthouse audit finds its tab through Puppeteer's own sessions, which Puppeteer opens",
};

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name === 'fixtures') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.ts$/.test(e.name) && !/\.(test|e2e)\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Each line of a file that closes a session, or opens one where only the kept sessions may. */
function stray(file: string, text: string, opens: boolean): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    if (CLOSE.test(line) || (opens && OPEN.test(line)))
      out.push(`${file}:${i + 1}: ${line.trim().slice(0, 80)}`);
  });
  return out;
}

test('no code closes a DevTools session, and the browser driver opens one only as the kept session', () => {
  const root = join(import.meta.dirname, '..', '..');
  const modules = JSON.parse(readFileSync(join(root, 'src', 'modules.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const found: string[] = [];
  const left = new Set<string>();
  for (const name of Object.keys(modules)) {
    if (name.startsWith('$')) continue;
    for (const p of sourceFiles(join(root, 'src', name))) {
      const file = relative(root, p).split(sep).join('/');
      const lines = stray(file, readFileSync(p, 'utf8'), name === 'driver-browser' && file !== OPENS);
      if (file in CLOSE_LEFT) {
        if (lines.length) left.add(file);
      } else found.push(...lines);
    }
  }
  assert.deepEqual(
    found,
    [],
    "read and act through the page's kept session: outside or kept (src/driver-browser/session.ts)",
  );
  assert.deepEqual(
    [...left].sort(),
    Object.keys(CLOSE_LEFT).sort(),
    'a file in CLOSE_LEFT that closes no session leaves the list',
  );
});

test('the source check sees a session closed or opened by hand', () => {
  const sample = [
    'await cdp.detach().catch(() => {});',
    'const cdp = await openSession(page);',
    '// cdp.detach() in a comment',
    'const cdp = await outside(page);',
  ].join('\n');
  assert.deepEqual(
    stray('src/x.ts', sample, true).map((l) => Number(l.split(':')[1])),
    [1, 2],
  );
  assert.deepEqual(
    stray('src/x.ts', sample, false).map((l) => Number(l.split(':')[1])),
    [1],
  );
});
