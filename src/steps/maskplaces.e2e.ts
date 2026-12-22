// A secret wherever a line may hold one, and wherever a run may tell it: in no file a run leaves,
// Playwright's own HTML, JSON and blob reports opened. Each secret is one of its own, so what is left
// says where it stood.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { holdsValue } from '../template/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({
  workers: 1,
  reporter: [['html', { open: 'never' }], ['playblocks/reporter'], ['json', { outputFile: 'own.json' }], ['blob', { outputDir: 'blob' }]],
});
`;

/** Every secret of a spec left in clear, with the file it stands in. */
const left = (dir: string): string[] => [
  ...new Set(
    filesLeft(dir).flatMap(([p, text]) =>
      [...`${p}\n${text}`.matchAll(/hunter2-[a-z]+/g)].map(
        (m) => `${m[0]} in ${p}: ${`${p}\n${text}`.slice(Math.max(0, m.index - 60), m.index + 30)}`,
      ),
    ),
  ),
];

/** The page and the helper every spec here starts with: its secrets are put together where they are used. */
const HEAD = (page: string) => `import { pb, profile, test, walk } from 'playblocks';
const s = (n) => ['hun', 'ter2-', n].join('');
test.beforeEach(async ({ page }) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(page)} }));
  await page.goto('https://shop.test/');
});
`;

const FIELDS = `<title>Shop</title><label>Pin <input id="p"></label><label>Note <textarea></textarea></label>
<label>Day <input type="date"></label><label>Size <select><option>Small</option><option>Large</option></select></label>
<ul><li>Ada <button>Buy</button></li></ul>`;

/** Secrets whose words are all shorter than three letters, or stand beside such; put together where they are used. */
const ODD = [
  ['pa"', 'ss'],
  ['xK(9q;Z', '=2,m"w'],
  ['12 34 5', '6 78'],
  ['a1,b2;c', '3=d4'],
  ['ab"cd', 'e12'],
];

test("a secret a step gives to a page is in no title of Playwright's own steps", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'data/users/ada.yaml': 'name: Ada\npassword: "{{secret:USER}}"\n',
    't.spec.ts': `${HEAD(FIELDS)}
const ODD = ${JSON.stringify(ODD)};
test('typed', async ({ page }) => {
  await pb('enter "{{secret:CARD}}" into the "Pin" Textbox');
  await pb('enter "' + s('typed') + '" mask into the "Pin" Textbox');
  await pb('paste "' + s('pasted') + '" mask into the "Note" Textbox');
  await pb('set the "Note" Textbox to "' + s('set') + '" mask');
  await pb('save "' + s('kept') + '" kept secret as "k", then enter "{{k}}" into the "Note" Textbox');
  await pb('enter "{{users.ada.password}}" into the "Note" Textbox');
  await pb('ensure the "Note" Textbox is "' + s('set') + s('kept') + '{{users.ada.password}}"');
  await pb('select "' + s('large') + '" mask from the "Size" Dropdown', { timeout: 300, ifItFails: 'ignore' });
  // One long enough to be typed in stretches, and some whose words are all shorter than three letters.
  await pb('enter "' + s('long') + 'x'.repeat(400) + '" mask into the "Pin" Textbox');
  for (const odd of ODD.map((parts) => parts.join(''))) {
    await pb('enter ' + JSON.stringify(odd) + ' mask into the "Pin" Textbox');
    await pb('save ' + JSON.stringify(odd) + ' kept secret as "odd", then set the "Pin" Textbox to "{{odd}}"');
    await pb('navigate to "https://shop.test/?word=' + odd.replaceAll('"', '\\\\"') + '" mask');
  }
  await pb('navigate to "https://shop.test/?token=' + s('address') + '&x=1" mask');
});
test('typed in full access', async ({ page }) => {
  await pb('enter "' + s('full') + '" mask into the "Pin" Textbox', { mode: 'full' });
  await pb('ensure the "Pin" Textbox is "' + s('full') + '" mask');
});
`,
  });
  await runTests(
    dir,
    {},
    { ...process.env, PLAYBLOCKS_SECRET_CARD: 'hunter2-card', PLAYBLOCKS_SECRET_USER: 'hunter2-user' },
  );
  assert.deepEqual(left(dir), []);
  const odd = ODD.map((parts) => ({ value: parts.join(''), anyCase: false }));
  assert.deepEqual(
    filesLeft(dir).flatMap(([p, text]) =>
      odd
        .filter((m) => holdsValue(text, m))
        .map(
          (m) => `${m.value} in ${p}: ${/.{0,90}(?:9q;Z|1,b2|34 56|a\\*"ss|b\\*"cd).{0,40}/.exec(text)?.[0]}`,
        ),
    ),
    [],
  );
});

/** Each line runs (or fails), stands in a branch that is not taken, or comes after a hard failure in `walk`. */
const PLACES = `
test('contexts and loops', async () => {
  await pb('in the List Item containing "' + s('context') + '" mask, click the "Buy" Button', { timeout: 200, ifItFails: 'ignore' });
  await pb('for every List Item containing "' + s('loop') + '" mask, click the "Buy" Button in it', { timeout: 200, ifItFails: 'ignore' });
  await pb('ensure exactly 0 List Items containing "' + s('count') + '" mask are visible');
  await pb('click the "' + s('name') + '" mask Button', { timeout: 200, ifItFails: 'ignore' }).catch(() => {});
});
test('conditions', async () => {
  await pb('if "' + s('resolved') + '" mask is resolved then log "yes"');
  await pb('if the "Buy" Button is visible, and "' + s('both') + '" mask is false then log "yes"');
  await pb('if the "Gone" Button is visible then log "' + s('branch') + '" mask');
  await pb('until the "Note" Textbox is not "' + s('until') + '" mask, log "again"');
});
test('matches and data', async () => {
  await pb('save every /R-[0-9]+/ Match in "R-1 ' + s('match') + '" mask as "ref"');
  await pb('save the first Match of /R-[0-9]+/ in "R-1 ' + s('first') + '" mask as "one"').catch(() => {});
  await pb('given "g" is "' + s('given') + '" mask');
  await pb('log "{{g}}"');
});
test('whenever', async () => {
  await pb('whenever the page loads, log "' + s('whenever') + '" mask');
  await pb('whenever every 1 second, track "O-1" under "' + s('timer') + '" mask');
  await pb('wait for 2 seconds');
});
test('tracked and kept for the run', async () => {
  await pb('track "O-1" under "' + s('under') + '" mask');
  await pb('track "' + s('tracked') + '" mask under "order"');
  await pb('save "' + s('run') + '" kept secret to the run as "r"');
  await pb('save "' + s('runmask') + '" mask to the run as "rm"');
  await pb('ensure "{{r}}" is "' + s('run') + '" mask');
});
test('a setting', async () => {
  await pb('open a new Browser having "Time zone" set to "' + s('zone') + '" mask');
});
test('a hard failure', async () => {
  await walk(async () => {
    await pb('ensure the "Pin" Textbox is "' + s('hard') + '" mask', { timeout: 200 });
    await pb('in the List Item containing "' + s('after') + '" mask, click the "Buy" Button');
    await pb('for every List Item containing "' + s('afterloop') + '" mask, click it');
  });
});
`;

test('a masked value stands in clear in no file, wherever it stands in its line', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': HEAD(FIELDS) + PLACES });
  await assert.rejects(runTests(dir, {}), (e: Error) => {
    assert.doesNotMatch(e.message, /hunter2/);
    return true;
  });
  assert.deepEqual(left(dir), []);
});

test('a secret saved to the run is one in another worker too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD(FIELDS)}
test('saves', async () => {
  await pb('save "' + s('shared') + '" kept secret to the run as "k"');
  await pb('track "' + s('followed') + '" mask under "order"');
  await pb('fail the test with "a new worker comes after this"');
});
test('reads', async () => {
  await pb('log "{{k}}"');
  const { trackedValues } = await import('playblocks');
  await pb('log "' + trackedValues('order')[0].value + '"');
  await pb('ensure "{{k}}" is "x"', { timeout: 200 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), (e: Error) => {
    assert.match(e.message, /2 failed/);
    assert.doesNotMatch(e.message, /hunter2/);
    return true;
  });
  assert.deepEqual(left(dir), []);
});

test('a secret in what a test keeps for its worker is one in every later test there', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD(FIELDS)}
test('keeps', async () => {
  const { data } = await import('playblocks');
  await pb('save "' + s('worker') + '" kept secret as "k"');
  data.worker.set('login', { pin: data.get('k') });
});
test('sees it', async ({ page }) => {
  await page.setContent('<p>' + s('worker') + '</p><button>Go</button>');
  await pb('click the "Go" Button');
  await pb('log "' + s('worker') + '"');
});
`,
  });
  await runTests(dir, {});
  assert.deepEqual(left(dir), []);
});

test('a secret a style sheet or a drawn picture writes is masked in the page a run keeps, and the rest of it stays', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD(FIELDS)}
test('drawn', async ({ page }) => {
  const [a, b] = [s('styled'), s('drawn')];
  await page.route('https://shop.test/code.svg', (r) => r.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><text y="20">' + b + '</text></svg>',
  }));
  await page.setContent('<style>/******* head *******/ .' + a + ' { color: green } p::after { content: "' + a + '" } p { margin: 7px }</style>'
    + '<p class="' + a + '">Code</p><img alt="Code" src="https://shop.test/code.svg"><button>Go</button>');
  await pb('save "' + a + '" kept secret as "a"');
  await pb('save "' + b + '" kept secret as "b"');
  await pb('click the "Go" Button');
  await pb('click the "Gone" Button', { timeout: 300 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  assert.deepEqual(left(dir), []);
  const kept = filesLeft(dir).filter(([p]) => /\/assets\/[^/]+\.(css|svg)$/.test(p.replaceAll('\\', '/')));
  const sheet = kept.map(([, text]) => text).find((x) => x.includes('margin: 7px'));
  assert.equal(
    sheet,
    String.raw`/******* head *******/ .\*\*\*\*\*\* { color: green } p::after { content: "\*\*\*\*\*\*" } p { margin: 7px }`,
  );
  assert.ok(
    kept.some(([, text]) => text.includes('<text y="20">******</text>')),
    String(kept.map(([p]) => p)),
  );
});

test('a value found to be a secret after the page wrote it right beside another word is in none of its words', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `${HEAD(FIELDS)}
test('masked late', async ({ page }) => {
  await page.setContent('<label>Code <input id="c"></label><button>Pay</button>');
  await page.evaluate((v) => {
    document.querySelector('button').onclick = () => {
      document.getElementById('c').value = v;
      document.body.insertAdjacentHTML('beforeend', '<p>Paid with' + v + 'today</p>');
    };
  }, s('late'));
  await pb('click the "Pay" Button');
  await page.waitForTimeout(700);
  await pb('save the "Code" Textbox mask as "k"');
});
`,
  });
  await runTests(dir, {});
  // What was pictured, kept or told to a report before the value was known to be one is not masked again.
  const words = left(dir).filter((x) =>
    /in \S*(?:log\.jsonl|record\.json|\.ndjson|playblocks-events)/.test(x),
  );
  assert.deepEqual(words, []);
});
