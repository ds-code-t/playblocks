// Every picture Playwright takes goes through `shot`, which leaves the text caret as it is, so no
// picture writes a style into the page. The second test reads the source: a new `.screenshot(` call
// that is not PlayBlocks' own fails it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
import { shot } from './index.ts';

test("shot passes Playwright's options on and always leaves the caret as it is", async () => {
  const seen: unknown[] = [];
  const target = {
    screenshot: async (o?: { caret?: 'hide' | 'initial'; fullPage?: boolean; scale?: 'css' | 'device' }) => {
      seen.push(o);
      return Buffer.from('png');
    },
  };
  assert.equal((await shot(target, { fullPage: true, scale: 'css' })).toString(), 'png');
  await shot(target);
  // Whatever a caller hands in, the caret option is not theirs to set.
  await shot(target, { caret: 'hide' } as object);
  assert.deepEqual(seen, [
    { fullPage: true, scale: 'css', caret: 'initial' },
    { caret: 'initial' },
    { caret: 'initial' },
  ]);
});

/**
 * PlayBlocks' own `screenshot` methods, by the name their owner is held in: a driver (for a browser
 * it takes its picture with `shot`), a desktop backend (the screen, from outside) and the hook kit
 * (the step picture). They take no caret option.
 */
const OWN = new Set(['driver', 'backend', 'kit']);
/** The same, where a test or a probe holds its driver or backend in a short name. */
const OWN_IN: Record<string, string[]> = {
  'src/driver-windows/window.test.ts': ['d'],
  'src/driver-windows/windows.test.ts': ['d'],
  'scripts/mac-probe.ts': ['b'],
};
/** The one place Playwright's own `screenshot` is called. */
const HELPER = 'src/driver-browser/shot.ts';

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name === 'fixtures') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|mts|js|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** The name a call's owner is held in: `s.driver` and `driver` are "driver"; a call or an index has none. */
function heldIn(e: ts.Expression): string | undefined {
  let x = e;
  while (ts.isNonNullExpression(x) || ts.isParenthesizedExpression(x) || ts.isAsExpression(x))
    x = x.expression;
  if (ts.isIdentifier(x)) return x.text;
  if (ts.isPropertyAccessExpression(x)) return x.name.text;
  return undefined;
}

/** Every `.screenshot(` call of a file that is neither the helper's nor PlayBlocks' own. */
function strayShots(file: string, text: string): string[] {
  const out: string[] = [];
  const own = new Set([...OWN, ...(OWN_IN[file] ?? [])]);
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const callee = n.expression;
      const named =
        (ts.isPropertyAccessExpression(callee) && callee.name.text === 'screenshot') ||
        (ts.isElementAccessExpression(callee) &&
          ts.isStringLiteralLike(callee.argumentExpression) &&
          callee.argumentExpression.text === 'screenshot');
      if (named) {
        const owner = heldIn((callee as ts.PropertyAccessExpression | ts.ElementAccessExpression).expression);
        if (!owner || !own.has(owner)) {
          const { line } = source.getLineAndCharacterOfPosition(n.getStart());
          out.push(`${file}:${line + 1}: ${n.getText().split('\n')[0].slice(0, 80)}`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return out;
}

test('no picture is taken past shot: every .screenshot( call is the helper or a driver, a desktop backend or the hook kit', () => {
  const root = join(import.meta.dirname, '..', '..');
  const stray: string[] = [];
  let helper = 0;
  for (const p of [...sourceFiles(join(root, 'src')), ...sourceFiles(join(root, 'scripts'))]) {
    const text = readFileSync(p, 'utf8');
    // Only a file that calls something named screenshot is parsed.
    if (!/screenshot['"`\]\s]*\(/.test(text)) continue;
    const file = relative(root, p).split(sep).join('/');
    if (file === 'src/driver-browser/shot.test.ts') continue;
    const found = strayShots(file, text);
    if (file === HELPER) helper = found.length;
    else stray.push(...found);
  }
  assert.equal(helper, 1, `${HELPER} holds the one call of Playwright's screenshot`);
  assert.deepEqual(
    stray,
    [],
    'a picture of a page, a locator or an element is taken with shot (src/driver-browser/index.ts), which leaves the caret as it is',
  );
});

test('the source check sees a call that does not go through shot', () => {
  const sample = [
    'await page.screenshot({ path });',
    'const png = await this.page!.screenshot();',
    "await locator['screenshot']();",
    'await one().screenshot(o);',
    'await s.driver.screenshot();',
    'await backend.screenshot(rect);',
  ].join('\n');
  assert.deepEqual(
    strayShots('src/x/y.ts', sample).map((l) => l.replace(/^src\/x\/y\.ts:/, '')),
    [
      '1: page.screenshot({ path })',
      '2: this.page!.screenshot()',
      "3: locator['screenshot']()",
      '4: one().screenshot(o)',
    ],
  );
});
