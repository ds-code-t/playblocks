// What a run keeps of a secret in part. A text typed in plain that only a later line keeps secret stood in the
// page, and in all that the page did meanwhile, a letter longer at each key: no file has one of its beginnings.
// How a secret begins that a page repeats is masked in its own test alone: keys of one service begin alike, so
// another key would stand there but for that, and a test with no secret would lose its words. And what a test
// showed, said, attached or was told by a message cut short, and only a later try or test says is a secret, is
// in no file of the run, Chrome's performance trace of the failure included.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const config = (use: string) => `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, ${use}, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['html', { open: 'never' }], ['blob', { outputDir: 'blob' }]] });
`;
/** What a run left but the project's library, which keeps in its history what each record held first. */
const left = (dir: string) => filesLeft(dir).filter(([p]) => p !== '.playblocks/library.db');

/** A value put together from its letters, so that no piece of it stands in a file of the project. */
const apart = (value: string) => `${JSON.stringify([...value])}.join('')`;
const HEAD = `import { writeFileSync } from 'node:fs';
import { data, entity, log, pb, test } from 'playblocks';
const open = async (page, body) => {
  await page.route('https://shop.test/**', (r) =>
    r.fulfill(r.request().resourceType() === 'document'
      ? { contentType: 'text/html', body: '<!doctype html><title>Shop</title><body>' + body }
      : { body: 'ok' }));
  await page.goto('https://shop.test/');
};
`;

/** Fields that a page writes in while one types, and pages that repeat what is typed. */
const FIELDS = {
  field: '<label>Note <input></label>',
  text: '<label>Note <textarea></textarea></label>',
  counted: `<label>Note <input oninput="n.textContent = this.value.length + ' of 40'"></label><b id="n">0</b>`,
  classes: `<label>Note <input oninput="this.className = 'n' + this.value.length"></label>`,
  places: `<label>Note <input oninput="const v = this.value.replace(/_/g, ''); this.value = v.padEnd(16, '_');
    this.setSelectionRange(v.length, v.length)"></label>`,
  page: '<div role="textbox" aria-label="Note" contenteditable style="min-height:20px"></div>',
  said: `<label>Note <input oninput="p.textContent = 'You typed ' + this.value"></label><p id="p">-</p>`,
  console: `<label>Note <input oninput="console.log('typed ' + this.value)"></label>`,
  address: `<label>Note <input oninput="document.title = 'for ' + this.value;
    history.replaceState(null, '', '#q=' + this.value); fetch('/find?q=' + this.value)"></label>`,
};

test('a text typed in plain that a later line keeps secret leaves none of its beginnings', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config('retries: 0'),
    't.spec.ts': `${HEAD}const key = ${apart('Kv7-typed-qZ9x')};
const cell = '<table><tr><th>Name</th><th>Key</th></tr><tr><td>Ada</td><td>' + key + '</td></tr></table>';
for (const [name, field] of Object.entries(${JSON.stringify(FIELDS)}))
  test(name, async ({ page }) => {
    await open(page, field + cell);
    await pb('enter "' + key + '" into the "Note" Textbox');
    await pb('save the "Key" Cell kept secret as "key"');
    if (name === 'address') await pb('click the "Gone" Button', { timeout: 300 });
  });
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const files = left(dir);
  assert.deepEqual(standsIn(files, /Kv7-/g), []);
  // What the page showed once the text was whole is there.
  const logs = files.filter(([p]) => p.endsWith('log.jsonl')).map(([, text]) => text);
  assert.equal(logs.length, Object.keys(FIELDS).length);
  assert.ok(
    logs.some((l) => l.includes('"text":"You typed ******"')),
    'the text that repeats it',
  );
  assert.ok(files.some(([p]) => p.endsWith('perf-trace.json.gz')));
  // What went in letter by letter is one entry of the field, whatever else changed meanwhile, or two where
  // the log was read in between.
  for (const name of ['field', 'text', 'counted', 'classes', 'places']) {
    const log = files.find(([p]) => new RegExp(`/${name}-[0-9a-f]+-r0/log\\.jsonl$`).test(p))![1];
    const values = [...log.matchAll(/"value":"([^"]*)","kind":"change"/g)].map((m) => m[1]);
    assert.match(values.join(), /^\*{6}_*(?:,\*{6}_*)?$/, name);
  }
});

/** Two keys of one service, which begin alike, and two of another. */
const [ONE, TWO] = ['sec_live_Kx9QzTr4', 'sec_live_Wm5RvHj7'];
const [THREE, FOUR] = ['pk_test_Jb3NcLd8', 'pk_test_Vg6YtFs2'];
const SAYS = `<label>Key <input id="key"></label><p id="said">-</p>
<script>key.oninput = () => { said.textContent = 'You typed ' + key.value; }</script>`;
/** Its words, and the names its styles go by, begin as the first two do. */
const SHOP = `${SAYS}<style>.btn-secondary { color: rgb(1, 2, 3) }</style><button class="btn-secondary">Next section</button>`;

test('how a secret begins that a page repeats is masked in its own test alone', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config("use: { trace: 'on' }"),
    't.spec.ts': `${HEAD}const [one, two, three, four] = [${[ONE, TWO, THREE, FOUR].map(apart).join(', ')}];
const typed = async (page, key) => {
  await open(page, ${JSON.stringify(SAYS)});
  data.set('k', key);
  await pb('enter {{$mask(k)}} into the "Key" Textbox');
};
test('one', async ({ page }) => typed(page, one));
test('another', async ({ page }) => {
  await open(page, ${JSON.stringify(SHOP)});
  await page.fill('#key', two);
  await pb('click the "Next section" Button');
});
test('tells', async () => {
  data.set('other', two);
  await pb('save {{other}} kept secret as "key"');
});
test('none', async ({ page }) => {
  await open(page, ${JSON.stringify(SHOP)});
  await pb('click the "Next section" Button');
});
// What was kept of the second lost how the first begins before anybody knew that it is a secret.
test('both', async ({ page }) => {
  await typed(page, three);
  await page.fill('#key', four);
  await pb('click the "Key" Textbox');
  await pb('save the "Key" Textbox kept secret as "key"');
});
`,
  });
  await runTests(dir, {});
  const files = left(dir);
  const rest = [ONE, TWO, THREE, FOUR].map((key) => key.slice(-8));
  assert.deepEqual(standsIn(files, new RegExp(`${rest.join('|')}|sec_live_[KW]|pk_test_[JV]`, 'g')), []);
  // The first page did repeat it, letter by letter.
  const record = (name: string) =>
    files.find(([p]) => new RegExp(`playblocks-results/.*/${name}-.*/record.json$`).test(p))![1];
  assert.match(record('one'), /"You typed \*{6}"/);
  assert.doesNotMatch(record('one'), /"You typed sec/);
  // The test that has none keeps its words, its styles and its pictures.
  assert.match(record('none'), /click the \\"Next section\\" Button/);
  // What the trace has of the page and the calls, beside the code that ran.
  const trace = files.filter(([p]) => /^test-results\/t-none\/trace\.zip!(?!src\/)/.test(p));
  assert.ok(trace.some(([, text]) => text.includes('btn-secondary')));
  assert.deepEqual(standsIn(trace, /\*{6}/g), []);
});

const KEYS = {
  file: 'Kv7-file-quokka-1',
  body: 'Kv7-body-quokka-2',
  page: 'Kv7-page-quokka-3',
  entity: 'Kv7-entity-quokka-4',
  log: 'Kv7-log-quokka-5',
};
/** So many letters in front of a key in a message that a record cuts short, each cut inside it. */
const AT = [30, 65, 85, 105, 145];

test('what only a later try or test says is a secret is in nothing that the ones before it kept', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': config('retries: 1'),
    't.spec.ts': `${HEAD}const keys = { ${Object.entries(KEYS)
      .map(([name, key]) => `${name}: ${apart(key)}`)
      .join(', ')} };
const keep = async (key) => {
  data.set('k', key);
  await pb('save {{k}} kept secret as "key"');
};
const asks = async (page, key) => {
  await open(page, '<button onclick="fetch(\\'/find?q=' + key + '\\')">Ask</button>');
  await pb('click the "Ask" Button');
};
const ways = {
  file: async (info, key) => {
    writeFileSync(info.outputPath('order.txt'), 'order ' + key);
    await info.attach('order', { path: info.outputPath('order.txt') });
  },
  body: (info, key) => info.attach('note', { body: 'order ' + key, contentType: 'text/plain' }),
  entity: (_info, key) => entity('order', key),
  log: (_info, key) => log('order ' + key),
};
for (const [name, way] of Object.entries(ways)) {
  test(name, async ({}, info) => {
    if (info.retry) return;
    await way(info, keys[name]);
    throw new Error('over');
  });
  test(name + ' told', () => keep(keys[name]));
}
test('page', async ({ page }, info) => {
  if (info.retry) return;
  await asks(page, keys.page);
  throw new Error('over');
});
test('page told', () => keep(keys.page));
// A picture written as a text: no page kept, nor anything else of the test but Chrome's trace, has what it says.
const drawn = ${apart('Kv7-drawn-quokka-6')};
test('drawn', async ({ page }, info) => {
  if (info.retry) return;
  await open(page, '<button>Go</button>');
  await page.evaluate((key) => {
    const img = document.createElement('img');
    img.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><text y="20">' + key + '</text></svg>';
    document.body.append(img);
  }, drawn);
  await pb('click the "Go" Button');
  throw new Error('over');
});
test('drawn told', () => keep(drawn));
for (const n of ${JSON.stringify(AT)}) {
  const key = ${apart('Kv7-long-')} + n + ${apart('-quokka')};
  test('long ' + n, async ({}, info) => {
    if (info.retry) return keep(key);
    // Its words are cut between two, and this one is a word that begins there.
    throw new Error('word '.repeat(n / 5) + key + ' stood there');
  });
}
test('again', async ({ page }, info) => {
  const key = ${apart('Kv7-again-quokka-7')};
  if (info.retry) return keep(key);
  await asks(page, key);
  throw new Error('over');
});
// The failure is kept, its trace too, before a cleanup tells.
test.describe(() => {
  const key = ${apart('Kv7-after-quokka-8')};
  test('after', async ({ page }) => {
    await asks(page, key);
    await pb('click the "Gone" Button', { timeout: 300 });
  });
  test.afterEach(() => keep(key));
});
// One that another test told before is no secret to the worker whose page shows it.
test('known', () => keep(${apart('Kv7-known-quokka-9')}));
test('shows it', async ({ page }) => {
  const key = ${apart('Kv7-known-quokka-9')};
  await open(page, '<p data-key="' + key + '">' + key + '</p><button>Go</button>');
  await pb('click the "Go" Button');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const files = left(dir);
  assert.deepEqual(standsIn(files, /Kv7-/g), []);
  const traces = files.filter(([p]) => p.endsWith('perf-trace.json.gz'));
  for (const [p, text] of traces) assert.ok(JSON.parse(text).traceEvents.length > 100, p);
  assert.ok(traces.filter(([, text]) => text.includes('/find?q=******')).length > 2, `${traces.length}`);
  // The run's own summary cuts each message between two words.
  const launch = JSON.parse(files.find(([p]) => p.endsWith('launch.json'))![1]);
  assert.ok(launch.overview.groups.length > 0);
});

test('a secret of the environment that no step used is in nothing that a test prints, notes or attaches', async (t) => {
  const KEY = 'Kv7-env-quokka';
  const dir = freshProject(t, {
    'playwright.config.ts': config('retries: 0'),
    't.spec.ts': `${HEAD}test('prints', async ({}, info) => {
  const key = process.env.PLAYBLOCKS_SECRET_CARD;
  console.log('card ' + key);
  info.annotations.push({ type: 'why', description: 'for ' + key });
  await info.attach('note', { body: 'note ' + key, contentType: 'text/plain' });
});
`,
  });
  await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: KEY });
  assert.deepEqual(standsIn(filesLeft(dir), /Kv7-/g), []);
});
