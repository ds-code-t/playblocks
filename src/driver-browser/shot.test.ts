// Every picture of a browser page comes from the one pixel source (shot.ts for a stored picture,
// live.ts for the live one). These tests read the source: a `.screenshot(` call that is not
// PlayBlocks' own, or a DevTools capture or screencast started anywhere else, fails them.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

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
    'a picture of a page is taken with shot (src/driver-browser/index.ts): from outside, or the whole page with the caret left as it is',
  );
});

test("DevTools' capture and its screencast are called by the pixel source alone", () => {
  const root = join(import.meta.dirname, '..', '..');
  const owners: Record<string, string> = {
    'Page.captureScreenshot': 'src/driver-browser/shot.ts',
    'Page.startScreencast': 'src/driver-browser/live.ts',
  };
  const stray: string[] = [];
  for (const p of [...sourceFiles(join(root, 'src')), ...sourceFiles(join(root, 'scripts'))]) {
    const file = relative(root, p).split(sep).join('/');
    if (/\.(test|e2e)\.ts$/.test(file)) continue;
    const text = readFileSync(p, 'utf8');
    for (const [call, owner] of Object.entries(owners))
      if (file !== owner && text.includes(`'${call}'`)) stray.push(`${file}: ${call}`);
  }
  assert.deepEqual(
    stray,
    [],
    'a picture of a page comes from shot or livePicture (src/driver-browser/index.ts)',
  );
});

test("an app's window is pictured with what must not show in it covered, whoever keeps the picture", () => {
  const root = join(import.meta.dirname, '..', '..');
  // The one way a window is kept, and the session's picture of a page, which is covered as it is taken.
  const keepers = ['src/agent/sessions.ts', 'src/steps/maskshot.ts'];
  const callers = sourceFiles(join(root, 'src'))
    .filter((p) => !/\.(test|e2e)\.ts$/.test(p))
    // One that is only measured is thrown away.
    .filter((p) => /\bdriver\.screenshot\((?!\{ measured: true \}\))/.test(readFileSync(p, 'utf8')))
    .map((p) => relative(root, p).split(sep).join('/'));
  assert.deepEqual(
    callers.sort(),
    keepers,
    'a picture of a window is taken with keptWindow (src/steps/maskshot.ts)',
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
