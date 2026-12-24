// A key that a page says in groups in one place alone, where a person sees it last or not at all: its address, a
// style, what it asks a server, an element out of sight, its console letter by letter, a line that is cut in its middle. Each test knows
// its key only from its last line, or from its first, and no file of the run holds a group of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 2, reporter: [['playblocks/reporter'], ['json', { outputFile: 'own.json' }],
  ['html', { open: 'never', outputFolder: 'html' }], ['blob', { outputDir: 'blob' }]] });
`;

/** The same with one letter more each time, as a page that types it by itself does, and says it nowhere else. */
const byLetters = (does: string) =>
  `{ let n = 0; const go = setInterval(() => { n++; ${does}; if (n > 11) clearInterval(go) }, 25) }`;

/** What each page does with its key, in groups (`g`), as a script of its own. */
const PLACES: Record<string, string> = {
  path: "history.replaceState(null, '', '/orders/' + encodeURIComponent(g))",
  hash: "history.replaceState(null, '', '#key=' + encodeURIComponent(g))",
  title: "document.title = 'Order ' + g",
  before: "add('<p id=s>yours</p>'); sheet('#s::before { content: \"' + g + ' \" }')",
  after: "add('<p id=e>It</p>'); sheet('#e::after { content: \" is ' + g + '\" }')",
  asked: "fetch('/find?key=' + encodeURIComponent(g)).catch(() => {})",
  answered: "fetch('/headed').catch(() => {})",
  opened: "window.open('/popup?key=' + encodeURIComponent(g))",
  aside: "gone(add('<p style=\"position:absolute;left:-9999px\">Hidden ' + g + '</p>'))",
  hidden: "gone(add('<p style=\"display:none\">Hidden ' + g + '</p>'))",
  flashed: "gone(add('<p>Now ' + g + '</p>'))",
  marked: "performance.mark('order ' + g)",
  listed: "console.log('order', { key: g })",
  failed: "console.error('no ' + g)",
  one: "console.log('word '.repeat(399) + g + ' end')",
  two: "console.log('word '.repeat(398) + g + ' end')",
  three: "console.log('word '.repeat(397) + g + ' end')",
  'one wrong': "console.error('word '.repeat(23) + g + ' end')",
  written:
    "{ const p = add('<p></p>'); let n = 0; const go = setInterval(() => { p.textContent = 'Typing ' + g.slice(0, ++n); if (n > 11) { clearInterval(go); p.remove() } }, 25) }",
  'told so far': byLetters("console.log('Typing ' + g.slice(0, n))"),
  'asked so far': byLetters("fetch('/find?q=' + encodeURIComponent(g.slice(0, n))).catch(() => {})"),
};

const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
/** A key of four groups for each test, the same in every run, each group with a digit in it. */
function keyOf(name: string): string[] {
  let n = 7;
  for (const c of name) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0;
  const next = (of: number) => (n = (Math.imul(n, 1103515245) + 12345) >>> 0) % of;
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, (_, i) => LETTERS[i === 1 ? next(8) : 8 + next(LETTERS.length - 8)]).join(''),
  );
}

/** A test that knows its keys before its page says them, and one that knows them last; each that passes, and that fails. */
const TESTS = ['known', 'late', 'known failed', 'late failed'];
const KEYS = Object.fromEntries(
  TESTS.map((name) => [
    name,
    Object.fromEntries(Object.keys(PLACES).map((place) => [place, keyOf(`${name} ${place}`)])),
  ]),
);

const SPEC = `import { data, pb, profile, test } from 'playblocks';
// Each a list of letters, so that no group stands in a file of the project.
const KEYS = ${JSON.stringify(TESTS.map((name) => [name, Object.entries(KEYS[name]).map(([place, groups]) => [place, [...groups.join(' ')]])]))};
for (const [name, letters] of KEYS)
  test(name, async ({ page }) => {
    const fails = name.endsWith('failed');
    if (fails) profile({ timeline: 'dense' });
    const keys = Object.fromEntries(letters.map(([place, key]) => [place, key.join('')]));
    const keep = async () => {
      for (const [place, key] of Object.entries(keys)) {
        data.set('raw', key.replaceAll(' ', '').toLowerCase());
        await pb('save {{raw}} kept secret as "' + place + '"');
      }
    };
    if (name.startsWith('known')) await keep();
    await page.context().route('https://shop.test/**', (r) => r.fulfill({
      contentType: 'text/html', headers: { 'x-order': r.request().url().endsWith('/headed') ? keys.answered : 'none' },
      body: '<!doctype html><title>Shop</title><button>Go</button><div id=d></div>' }));
    await page.goto('https://shop.test/');
    // A script nobody sees the text of, so that the page says each key in one place alone.
    await page.evaluate(([keys, places]) => {
      window.add = (html) => {
        document.querySelector('#d').insertAdjacentHTML('beforeend', html);
        return document.querySelector('#d').lastChild;
      };
      window.sheet = (rule) => {
        const one = new CSSStyleSheet();
        one.replaceSync(rule);
        document.adoptedStyleSheets.push(one);
      };
      window.gone = (p) => setTimeout(() => p.remove(), 150);
      document.querySelector('button').onclick = () => {
        document.querySelector('#d').textContent = '';
        for (const [place, does] of Object.entries(places)) new Function('g', does)(keys[place]);
      };
    }, [keys, ${JSON.stringify(PLACES)}]);
    await pb('click the "Go" Button');
    await page.waitForTimeout(600);
    await pb('click the "Go" Button');
    await page.waitForTimeout(600);
    if (name.startsWith('late')) await keep();
    if (fails) throw new Error('over');
  });
`;

test('no group of a key stands in a file of the run, wherever its page says it', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': SPEC });
  await assert.rejects(runTests(dir, {}), /2 failed, 2 passed/);
  const files = filesLeft(dir)
    .filter(([p]) => !p.includes('trace.zip!'))
    // Any four letters stand somewhere in bytes written as text.
    .map(([p, text]): [string, string] => [p, text.replace(/[\w+/=]{200,}/g, '')]);
  const told = TESTS.flatMap((name) =>
    Object.entries(KEYS[name]).flatMap(([place, groups]) => {
      const group = new RegExp(groups.map((g) => `(?:\\b|%20)${g}\\b`).join('|'), 'i');
      return files.flatMap(([p, text]) => {
        const at = `${p}\n${text}`.search(group);
        return at < 0
          ? []
          : [`${place}, ${name}: ${p}: …${text.slice(Math.max(0, at - p.length - 60), at - p.length + 40)}…`];
      });
    }),
  );
  assert.deepEqual(told, []);
});
