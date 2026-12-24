// What the project's code gives is worked out once for a phrase, whatever the phrase asks of it: whether it is there,
// whether it is a kept thing, in which tab that is. So a number that counts on skips none, and a value of an async
// function, of a definition and of a template's own function alike, stands wherever a plain one does, in a check that
// says no too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { codeText } from '../registry/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { data, defineValue, pb, resolve, resolveAsync, test } from 'playblocks';

const HTML = \`<!doctype html><title>Shop</title>
<button onclick="log.textContent += 'go '">Go</button><button onclick="log.textContent += 'stay '">Stay</button>
<section aria-labelledby="h"><h2 id="h">Go</h2><label>Name <input></label><button onclick="log.textContent += 'in '">Pay</button></section>
<output id="log"></output>\`;
const told = globalThis as unknown as { asked: number };
const later = (v: unknown) => new Promise((r) => setTimeout(r, 5, v));

test.beforeEach(async ({ page }) => {
  told.asked = 0;
  // Made anew for each test, so its first line is the first that asks them.
  defineValue('plain', () => (told.asked++, 'Go'));
  defineValue('late', async () => (told.asked++, later('Go')));
  defineValue('handed', () => (told.asked++, later('Go')));
  defineValue('n', () => ++told.asked);
  defineValue('thing', () => (told.asked++, data.get('k')));
  defineValue('lateThing', async () => (told.asked++, later(data.get('k'))));
  await page.setContent(HTML);
});

for (const v of ['plain', 'late', 'handed', '$word()', '$lateWord()'])
  test('a word: ' + v, async ({ page }) => {
    /** A line that holds, and asked for the value once. */
    const once = async (line: string) => {
      told.asked = 0;
      await pb(line.replaceAll('V', v));
      expect(told.asked, line).toBe(1);
    };
    await once("click 'Button/Link: {{V}}'");
    await once('click the "{{V}}" Button');
    await once("in 'Section: {{V}}', click the \\"Pay\\" Button");
    await expect(page.locator('#log')).toHaveText('go go in');
    await once('ensure {{V}} is "Go"');
    await once('ensure the "Go" Section contains {{V}}');
    await once('enter {{V}} into the "Name" Textbox');
    await expect(page.getByLabel('Name')).toHaveValue('Go');
    await once('if {{V}} is "Go", save "yes" as "x", else save "no" as "x"');
    expect(data.get('x')).toBe('yes');
    for (const no of ['ensure {{V}} is not "Go"', 'ensure {{V}} does not contain "G"'])
      await expect(pb(no.replace('V', v)), no).rejects.toThrow(/expected "Go" not to/);
    await expect(pb(\`ensure no "{{\${v}}}" Section exists or 200 milliseconds\`)).rejects.toThrow();
  });

test('a number that counts on skips none', async () => {
  await pb('ensure {{n}} is 1');
  await pb('ensure 2 is {{n}}');
  await pb('if {{n}} is 3, save {{n}} as "four"');
  expect(data.get('four')).toBe(4);
  await pb('ensure {{n}} plus 1 is 6, then ensure "{{n}} {{n}}" is "6 7"');
  expect(told.asked).toBe(7);
});

for (const v of ['thing', 'lateThing'])
  test('a kept thing: ' + v, async ({ page }) => {
    await pb('save the "Go" Button as "k"');
    // The page writes others in front of it: it is that very one.
    await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button>Go</button>'));
    await pb(\`click 'Button: {{\${v}}}'\`);
    await pb(\`click {{\${v}}}\`);
    await expect(page.locator('#log')).toHaveText('go go');
    await pb(\`ensure {{\${v}}} is visible\`);
    await expect(pb(\`ensure {{\${v}}} is in the "Go" Section\`)).rejects.toThrow(/holds for 0 of 1/);
    expect(told.asked).toBe(4);
  });

test('a function that has to be waited for, in the test\\'s own code', async () => {
  expect(() => resolve('{{$lateWord()}}')).toThrow(/worked out by an async definition/);
  expect(await resolveAsync('{{$lateWord()}} {{$uppercase($lateWord())}} {{$add(1)}} {{$add(2)}}')).toBe('Go GO 2 3');
  // Each call by what it is given, in one phrase.
  await pb('ensure "{{$add(1)}} {{$add(2)}} {{$add(1)}}" is "2 3 2"');
  await expect(pb('ensure "{{$fails()}}" is "x"')).rejects.toThrow(/no rate today/);
});
`;

test('what the project works out is asked for once a phrase, and waited for', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, use: { actionTimeout: 2000 } });\n",
    'asked.spec.ts': SPEC,
  });
  const later = '(v) => new Promise((r) => setTimeout(r, 5, v))';
  const code = {
    word: "() => (globalThis.asked++, 'Go')",
    lateWord: `async () => (globalThis.asked++, (${later})('Go'))`,
    fails: "async () => { throw new Error('no rate today'); }",
  };
  for (const [name, run] of Object.entries(code))
    defineIn(dir, 'template function', name, { about: 'What it gives.', run: codeText(run) });
  defineIn(dir, 'template function', 'add', {
    about: 'One more.',
    inputs: { to: { kind: 'number' } },
    run: codeText(`async ({ to }) => (${later})(Number(to) + 1)`),
  });
  const s = await runTests(dir, {}, process.env);
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.equal(s.passed, 9);
});
