// A secret just where a text is cut: what is read off a page is said short in a failure's message, a log's
// line, a record, and a cut inside a secret would leave its first letters where no mask finds them. A page
// shows a key at each such place, a line that quotes what is round it fails, and no file of the run holds a
// piece of the key: one the test knew before, one that only a later line says is a secret, and one of
// several words, known before or only later.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }]] });
`;
const KEYS = {
  known: 'Quokka-99-wombat-77',
  late: 'Numbat+31+dingo+58',
  words: 'Zebra quilt 48 marble',
  'late words': '4929 Walrus 5528 quince 3071',
};

/** The key is put together there from its letters, so that no piece of it stands in a file of the project. */
const HEAD = `import { data, flow, pb, profile, repeat, step, test } from 'playblocks';
flow('Echo', { inputs: { it: { kind: 'text' } } }, async ({ it }) => it);
const KEYS = ${JSON.stringify(Object.fromEntries(Object.entries(KEYS).map(([way, key]) => [way, [...key]])))};
const pad = (n) => 'word '.repeat(n).slice(0, n);
const T = { timeout: 200 };
const section = (text) => '<section aria-label="S"><p>' + text + ' end</p></section>';
const open = async (page, body) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html',
    body: '<!doctype html><title>Shop</title><body style="font:16px sans-serif">' + body }));
  await page.goto('https://shop.test/');
};
/** Each way a test comes to know its key: from its first line on, or at its end alone. */
const each = (name, act) => {
  for (const [way, letters] of Object.entries(KEYS))
    test(way + ' ' + name, async ({ page }) => {
      const key = letters.join('');
      const keep = () => pb('save "' + key + '" kept secret as "key"');
      const late = way.startsWith('late');
      if (!late) await keep();
      try {
        await act(page, key);
      } finally {
        if (late) await keep();
      }
    });
};
`;

test('no piece of a secret is left where a text is cut', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD}
each('checked', async (page, key) => {
  await open(page, section(pad(70) + key) + '<label>T <input value="' + pad(70) + key + '"></label>' +
    '<label>D <select><option>' + pad(70) + key + '</option><option>b</option></select></label>' +
    '<table><tr><th>A</th></tr><tr><td>' + pad(66) + key + '</td></tr><tr><td>' + pad(72) + key + '</td></tr><tr><td>' + pad(74) + key + '</td></tr></table>');
  await pb('verify the "S" Section text is "x"', T);
  await pb('verify the "S" Section contains "zzz"', T);
  await pb('verify the "T" Textbox value is 5', T);
  await pb("verify the \\"D\\" Dropdown's options are \\"x\\"", T);
  await pb('ensure every Cell is "x"', T);
});
each('in a word', async (page, key) => {
  await open(page, section('y'.repeat(70) + key + 'y'.repeat(60)));
  await pb('verify the first /yy.+yy/ Match in the "S" Section is "x"', T);
  await pb('ensure the "S" Section contains "zzz"', T);
});
// A name is cut where it is read, before anything is said of it.
each('named', async (page, key) => {
  await open(page, [185, 190, 195].map((n) => '<button>' + pad(n) + key + '</button>').join(''));
  await pb('click the "Nope" Button', T);
});
each('covered', async (page, key) => {
  await open(page, '<button>Go</button><div style="position:fixed;inset:0;background:#eee"><p>' + 'y'.repeat(52) + key + '</p></div>');
  await pb('click the "Go" Button', T);
});
each('given', async (page, key) => {
  await open(page, section(pad(290) + key));
  await step('Pay', async () => { await pb('save the "S" Section text as "note"'); }, { name: 'pay' });
  await repeat({ forEveryRow: { a: pad(66) + key } }, async () => {});
});
// What a record keeps of a value, of a line before and after it is filled, and of what a reference is made of.
each('kept', async (page, key) => {
  await open(page, section('a'));
  for (const n of [1985, 1995]) {
    data.set('note' + n, pad(n) + key + ' end');
    data.set('map' + n, { note: pad(n - 10) + key + ' end' });
  }
  await pb('save {{note1985}} as "again"');
  for (const n of [485, 495]) await pb('log "' + pad(n) + key + '"');
  data.set('part', pad(285) + key + ' end');
  await pb('log "{{(part & part)}}"');
  await pb('run "Echo" passing "it" set to "' + pad(290) + key + '"');
  await pb('verify "{{part}}" is "x"', T);
});
// Beside a line break, which a message writes as two signs.
each('in lines', async (page, key) => {
  data.set('lines', 'then\\n' + key + '\\nword');
  await pb('verify "{{lines}}" is "x"', T);
  throw new Error(JSON.stringify('then\\n' + key + '\\nword'));
});
// What the page itself says, in its console, in an error and in what it sends.
each('logged', async (page, key) => {
  profile({ timeline: 'dense' });
  await open(page, '<button id=b>Go</button><script>b.onclick = () => {' +
    'console.error("' + pad(1990) + key + '"); console.warn("' + pad(190) + key + '");' +
    'fetch("/api", { method: "POST", body: JSON.stringify({ note: "' + pad(4080) + key + '" }) });' +
    'throw new Error("' + pad(1990) + key + '"); }</script>');
  await pb('click the "Go" Button');
  await page.waitForTimeout(300);
  throw new Error(pad(285) + key);
});
`,
    // A page is kept with the first letters of what a field and an attribute hold, whoever tells of the key: a
    // line before it, one after it, and a test after it alone.
    'page.spec.ts': `${HEAD}
const held = async (page, key) => {
  const at = (n) => pad(n) + key + ' ' + pad(90);
  await open(page, '<button>Go</button>' + [475, 485, 495].map((n) => '<textarea aria-label="A' + n + '">' + at(n) + '</textarea><b data-note="' + at(n) +
    '">b</b><input type="hidden" value="' + at(n) + '">').join(''));
  await pb('click the "Go" Button');
};
each('held', held);
for (const way of ['late', 'late words'])
  test(way + ' held and told by another', ({ page }) => held(page, KEYS[way].join('') + '7'));
test('late told', async () => {
  for (const way of ['late', 'late words']) await pb('save "' + KEYS[way].join('') + '7" kept secret as "key"');
});
`,
    // Playwright's own calls, as the record tells them, with what each waited for from its trace.
    'called.spec.ts': `${HEAD}
test.use({ trace: 'on' });
each('called', async (page, key) => {
  await open(page, '<input aria-label=T>');
  for (const n of [145, 180]) await page.getByLabel('T').fill(pad(n) + key);
  await page.getByText(pad(135) + key).click({ timeout: 200 });
});
`,
  });
  const said = await runTests(dir, {}).then(
    () => 'passed',
    (e: Error) => e.message,
  );
  assert.match(said, /^36 failed, 7 passed/);
  // Playwright's trace is its own, and holds what the test did as it was done.
  const files = filesLeft(dir).filter(([p]) => !p.includes('trace.zip!'));
  // Five letters of a key in a row, wherever they stand: a word of it is a piece of one of several words.
  const pieces = Object.values(KEYS).flatMap((key) =>
    Array.from({ length: key.length - 4 }, (_, i) => key.slice(i, i + 5)),
  );
  const told = files.flatMap(([p, text]) =>
    pieces.flatMap((piece) => {
      const at = text.indexOf(piece);
      return at < 0 ? [] : [`${p}: …${text.slice(Math.max(0, at - 60), at + 30)}…`];
    }),
  );
  assert.deepEqual(told.slice(0, 20), []);
  // Each test of what a record keeps came to its last line.
  const kept = files.filter(([p]) => /-(?:kept|in-lines)-.*record\.json$/.test(p)).map(([, text]) => text);
  assert.equal(kept.length, 8);
  for (const text of kept) assert.match(text, /"title": "verify \\"\{\{(?:part|lines)\}\}/);
  // The messages still say what was read, up to where the key stood.
  const log = files.filter(([p]) => /known-checked-.*log\.jsonl$/.test(p)).map(([, text]) => text);
  assert.match(log.join(), /it is \\"(?:word ){14}\*{6} end\\"/);
});
