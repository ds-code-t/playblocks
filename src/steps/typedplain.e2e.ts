// A password typed from a plain value: from a data file, written in the line, pasted, set, typed where
// the focus is, in a frame, in a shadow root, and into a field that a project's own rule names. Nobody
// marked it, and no file a run leaves holds it, the title Playwright gives its own typing among them.
// What goes into any other field is told as it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'], ['json', { outputFile: 'own.json' }]] });
`;
const FORM = '<label>Password <input type="password"></label><label>Note <input></label><button>Go</button>';
const inFrame = (html: string) => `<iframe width="400" height="100" srcdoc='${html}'></iframe>`;
const inRoot = (mode: string) =>
  `<div id="host"></div><button>Go</button><script>host.attachShadow({ mode: '${mode}' }).innerHTML = '<label>Password <input type=password></label>'</script>`;

/** Each way in: the page, and the lines, `$` the reference to the value in its own data file. */
const WAYS: Record<string, { page?: string; lines: string[] }> = {
  entered: { lines: ['enter "$" into the "Password" Textbox'] },
  written: { lines: ['enter "VALUE" into the "Password" Textbox'] },
  setto: { lines: ['set the "Password" Textbox to "$"'] },
  pasted: { lines: ['paste "$" into the "Password" Textbox'] },
  context: { lines: ['in the "Password" Textbox, enter "$"'] },
  focused: { lines: ['click the "Password" Textbox', 'enter "$"'] },
  hood: { lines: ['under the hood, set the "Password" Textbox to "$"'] },
  framed: {
    page: `${inFrame('<label>Password <input type=password></label>')}<button>Go</button>`,
    lines: ['enter "$" into the "Password" Textbox'],
  },
  shadow: { page: inRoot('open'), lines: ['enter "$" into the "Password" Textbox'] },
  closed: { page: inRoot('closed'), lines: ['enter "$" into the "Password" Textbox'] },
  // The page says it again as it is typed: in its title, its console and its text.
  card: {
    page: `<label>Number <input autocomplete="cc-number" oninput="document.title = this.value; console.log(this.value); said.textContent = 'for ' + this.value"></label><p id="said">-</p><button>Go</button>`,
    lines: ['enter "$" into the "Number" Textbox', 'ensure the "for $" Text is visible'],
  },
  own: {
    page: '<label>Member <input data-hush="1"></label><label>Badge <input data-hush="1" value="BADGE"></label><button>Go</button>',
    lines: ['enter "$" into the "Member" Textbox', 'ensure the "Member" Textbox is "$"'],
  },
};
/** Those whose test then fails, so its page is kept and told of. */
const FAILING = ['written', 'framed', 'closed', 'own'];
const typedIn = (way: string) => `${way}qq${way.length}z`;

test('a password typed from a plain value is in no file of the run, and the test uses it as it is', async (t) => {
  const tests = Object.fromEntries(
    Object.entries(WAYS).map(([way, { page, lines }]) => [
      way,
      {
        page: page ?? FORM,
        lines: lines.map((l) => l.replaceAll('$', `{{${way}.it}}`).replace('VALUE', typedIn(way))),
      },
    ]),
  );
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    ...Object.fromEntries(
      Object.keys(WAYS).map((way) => [`data/${way}.json`, JSON.stringify({ it: typedIn(way) })]),
    ),
    'profiles/default/secret-fields/member.ts':
      "import { define } from 'playblocks';\nexport default define('secret field', 'member', { attribute: { 'data-hush': '1' } });\n",
    't.spec.ts': `import { pb, test } from 'playblocks';
const tests = ${JSON.stringify(tests)};
for (const [name, { page: body, lines }] of Object.entries(tests))
  test(name, async ({ page }) => {
    await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Shop</title>' + body.replace('BADGE', ['badge', 'qq77'].join('')) }));
    await page.goto('https://shop.test/');
    for (const line of lines) await pb(line, { timeout: 700 });
    await pb('click the "Go" Button');
    if (${JSON.stringify(FAILING)}.includes(name)) await pb('click the "Gone" Button', { timeout: 300 });
  });
test('an ordinary field', async ({ page }) => {
  await page.setContent(${JSON.stringify(FORM)});
  await pb('enter "a plain note" into the "Note" Textbox');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /4 failed, 9 passed/);
  // A value written in the spec stands there, and in the record's copy of the spec.
  const files = filesLeft(dir).filter(([p]) => !p.endsWith('spec.ts') && !p.startsWith('data/'));
  const holding = (value: string) => files.filter(([, text]) => text.includes(value)).map(([p]) => p);
  for (const way of Object.keys(WAYS)) assert.deepEqual(holding(typedIn(way)), [], way);
  // What the page itself wrote into a field the project's rule names is in no kept page either; the
  // runner's own page of a failure holds what no step read.
  assert.deepEqual(
    holding('badgeqq77').filter((p) => !/^test-results.*error-context\.md$/.test(p)),
    [],
  );
  const log = files.filter(([p]) => p.endsWith('log.jsonl')).map(([, text]) => text);
  assert.ok(log.some((text) => text.includes('Type \\"a plain note\\"')));
  assert.ok(log.some((text) => text.includes('for ******')));
});
