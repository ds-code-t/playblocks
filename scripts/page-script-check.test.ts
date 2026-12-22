// The page-script pattern check: every pattern inside a page script, fed Unicode and escaping.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import {
  checkPageScript,
  cook,
  pageScriptsIn,
  regexLiterals,
  templateLiterals,
} from './page-script-check.ts';

const SRC = join(import.meta.dirname, '..', 'src');
const files = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const f = join(d, n);
    if (statSync(f).isDirectory()) return n === 'node_modules' || n === 'site' ? [] : files(f);
    return /\.ts$/.test(n) && !/\.(test|e2e)\.ts$/.test(n) ? [f] : [];
  });

test('every page script written as a template string: no escape lost or doubled, every pattern runs on the samples', () => {
  const scripts = files(SRC).flatMap(pageScriptsIn);
  const found = new Set(scripts.map((s) => relative(SRC, s.file).replaceAll('\\', '/')));
  for (const f of ['steps/pagequery.ts', 'steps/recording.ts']) assert.ok(found.has(f), f);
  const patterns = scripts.reduce((n, s) => n + regexLiterals(s.cooked).length, 0);
  assert.ok(patterns > 0, `only ${patterns} patterns found`);
  assert.deepEqual(scripts.flatMap(checkPageScript), []);
});

test('the check catches the slip: \\s written once in a template string', () => {
  const src =
    'const S = `(() => { const ids = (document.x || "").split(/\\s+/); window.y = 1; return ids; ' +
    'x'.repeat(200) +
    '})()`;';
  const [t] = templateLiterals(src);
  assert.equal(cook(t.raw).includes('split(/s+/)'), true, 'the page receives /s+/');
  const bad = checkPageScript({ file: 'f.ts', line: 1, raw: t.raw, cooked: cook(t.raw) });
  assert.match(bad.join('\n'), /reaches the page as "s"/);
  const good = src.replace('/\\s+/', '/\\\\s+/');
  const [g] = templateLiterals(good);
  assert.deepEqual(checkPageScript({ file: 'f.ts', line: 1, raw: g.raw, cooked: cook(g.raw) }), []);
  assert.deepEqual('a b c'.split(new RegExp(regexLiterals(cook(g.raw))[0].source)), ['a', 'b', 'c']);
  const doubled = src.replace('/\\s+/', '/\\\\\\\\s+/');
  const [d] = templateLiterals(doubled);
  assert.match(
    checkPageScript({ file: 'f.ts', line: 1, raw: d.raw, cooked: cook(d.raw) }).join('\n'),
    /doubled/,
  );
});

test('the page functions sent as their own source (words-first, capture, the marker count, the change feed observer): every pattern compiles and runs on the samples', async () => {
  const { SAMPLES } = await import('./page-script-check.ts');
  let n = 0;
  for (const f of [
    'snapshot/wordsfirst.ts',
    'driver-browser/inpage.ts',
    'element-types/packs.ts',
    'driver/secret.ts',
    'watch/observer.ts',
    'watch/stood.ts',
  ]) {
    for (const r of regexLiterals(readFileSync(join(SRC, f), 'utf8'))) {
      n++;
      const re = new RegExp(r.source, r.flags);
      for (const s of SAMPLES) {
        re.lastIndex = 0;
        re.test(s);
        s.split(re);
      }
    }
  }
  assert.ok(n > 50, `${n} patterns`);
});
