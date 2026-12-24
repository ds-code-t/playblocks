// A key that a page writes in parts by itself, in each way a page may: in no picture of the run are more than
// three of its letters to be read, and in no file more than four, whether the test knew it beforehand or keeps it
// secret in its last line. The key is drawn in red and nothing else is, in letters of one width.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject, picturesLeft } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { decodePng } from '../select/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'], ['json', { outputFile: 'own.json' }]],
  use: { screenshot: 'on' } });
`;

/** What each page does with the letters `K` of its key in the root `R`: `each` gives how many have come, over and over. */
const TEXT = `const p = document.createElement('p'); p.className = 'k'; p.setAttribute('role', 'status'); R.append(p);`;
const letter = `const s = document.createElement('span'); s.textContent = K[m++]; p.append(s);`;
const WAYS: Record<string, string> = {
  text: `${TEXT} each((n) => { p.textContent = K.slice(0, n).join('') });`,
  spans: `${TEXT} let m = 0; const go = setInterval(() => { if (m === K.length) return clearInterval(go); ${letter} }, 40);`,
  capitals: `${TEXT} p.style.textTransform = 'uppercase'; let m = 0; const go = setInterval(() => { if (m === K.length) return clearInterval(go); ${letter} }, 40);`,
  field: `const f = document.createElement('input'); f.className = 'k'; R.append(f); each((n) => { f.value = K.slice(0, n).join('') });`,
  styled: `${TEXT} const s = document.createElement('style'); s.textContent = '.k::before { content: attr(data-key) }'; R.append(s);
    each((n) => { p.dataset.key = K.slice(0, n).join('') });`,
  dotted: `${TEXT} each((n) => { p.textContent = K.slice(0, n).join('') + '\\u00b7'.repeat(K.length - n) });`,
  groups: `${TEXT} const L = K.filter((l) => l !== '-'); each((n) => { p.textContent = L.slice(0, n).join('').replace(/(.{4})(?=.)/g, '$1 ') });`,
  round: `${TEXT} let s = K.join('') + ' '; setInterval(() => { s = s.slice(1) + s[0]; p.textContent = s }, 40);`,
  // Whole, and all at once, with the page's words round it: Playwright's own picture has it before anyone hears it.
  once: `${TEXT} p.textContent = 'Key ' + K.filter((l) => l !== '-').join('').replace(/(.{4})(?=.)/g, '$1 ') + ' it is';`,
  // A part alone, which stands there: nobody sees it grow.
  begun: `${TEXT} p.textContent = 'Key ' + K.slice(0, 9).join('');`,
  ended: `${TEXT} p.textContent = K.slice(-8).join('') + ' it is';`,
  boxes: `${TEXT} const parts = K.join('').split('-'); for (const v of parts) { const f = document.createElement('input');
    f.className = 'k'; f.style.width = '90px'; f.value = v; R.append(f) } each((n) => { p.textContent = K.slice(0, n).join('') });`,
};
/** Where it does so. */
const ROOTS: Record<string, string> = {
  page: 'at',
  closed: `(() => { const r = at.attachShadow({ mode: 'closed' }); r.innerHTML = document.querySelector('style').outerHTML; return r })()`,
};
const CASES = [
  ...['spans', 'capitals', 'field', 'styled', 'boxes', 'groups', 'once'].map((way) => [way, 'page', 'late']),
  ...['field', 'styled', 'dotted', 'groups', 'round'].map((way) => [way, 'page', 'first']),
  ...['begun', 'ended'].flatMap((way) => ['first', 'late'].map((when) => [way, 'page', when])),
  ...['text', 'field', 'round'].map((way) => [way, 'closed', 'first']),
  ...['text', 'spans'].map((way) => [way, 'closed', 'late']),
] as [way: string, root: string, when: string][];

/** A key of its own for each: how one begins that is masked in one test hides nothing of another. */
const keyOf = (i: number) => {
  const c = String.fromCharCode(65 + i);
  return `${c}v7-ab${c}1${c.toLowerCase()}d3${c}-9qZ${i % 10}kW5x`;
};

const SPEC = `import { pb, test } from 'playblocks';
const keep = (key) => pb('save "' + key + '" kept secret as "key"');
const cases = ${JSON.stringify(CASES.map(([way, root, when], i) => ({ name: [way, root, when].join(' '), first: when === 'first', key: keyOf(i), does: WAYS[way], root: ROOTS[root] })))};
for (const { name, first, key, does, root } of cases)
  test(name, async ({ page }) => {
    if (first) await keep(key);
    await page.setContent('<!doctype html><title>Shop</title><style>.k { color: #f00; font: bold 20px monospace; margin: 4px 0;' +
      'width: 420px; border: 1px solid #ccc; white-space: pre }</style><button>Go</button><div id="at"></div><script>{ const K = ' +
      JSON.stringify([...key]) + '; const R = ' + root + '; const each = (fn) => { let n = 0; setInterval(() => {' +
      ' n = n > K.length + 3 ? 0 : n + 1; fn(Math.min(n, K.length)) }, 40) }; ' + does + ' }</script>');
    for (let i = 0; i < 6; i++) await pb('click the "Go" Button');
    if (!first) {
      await page.waitForTimeout(900);
      await pb('click the "Go" Button');
      await keep(key);
    }
  });
`;

/** The most letters in a row drawn in red, by the cells of one that something as high as a letter stands in. */
function lettersIn(png: Buffer): number {
  const { data, width, height } = decodePng(png);
  const isRed = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i]! > 180 && data[i + 1]! < 110 && data[i + 2]! < 110;
  };
  let most = 0;
  for (let top = 0; top + 24 <= height; top += 6) {
    let row = 0;
    let gap = 0;
    for (let x = 0; x < width; x += 12) {
      const rows = Array.from({ length: 24 }, (_, y) => y).filter((y) =>
        Array.from({ length: 12 }, (_, dx) => dx).some((dx) => x + dx < width && isRed(x + dx, top + y)),
      );
      // A dash or a space stands between two groups.
      if (rows.length && rows.at(-1)! - rows[0]! >= 8) {
        row += 1;
        gap = 0;
        most = Math.max(most, row);
      } else if (++gap > 1) row = 0;
    }
  }
  return most;
}

test('no picture and no file of a run shows a key that a page writes in parts', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': SPEC });
  await runTests(dir, {});
  const pictures = picturesLeft(dir);
  assert.ok(pictures.length > 6 * CASES.length, `${pictures.length} pictures`);
  assert.deepEqual(
    pictures.map(([p, png]) => [p, lettersIn(png)] as const).filter(([, letters]) => letters > 3),
    [],
  );
  // The spec says the keys, and so does the record's copy of it.
  const files = filesLeft(dir).filter(([p]) => !/(^|[/!])(t\.)?spec\.ts$/.test(p));
  const told = CASES.flatMap(([way, root, when], i) => {
    // In a file a part goes where the page shows that it is one.
    if (way === 'begun' || way === 'ended') return [];
    const key = keyOf(i).toLowerCase();
    return [key, key.replaceAll('-', '')].flatMap((as) =>
      files.flatMap(([p, text]) =>
        text.toLowerCase().includes(as.slice(0, 5)) ? [`${way} ${root} ${when}: ${p}`] : [],
      ),
    );
  });
  assert.deepEqual(told, []);
});
