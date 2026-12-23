// A custom step of the project's in a plain run: what fills its slots comes as what it is, its code runs in
// the line's own step, what it saves lands where the line's would, and what it gives is `it`. It stands
// wherever an action stands, a nearer profile's takes the place of an outer one's, and what fails in it names
// the step, its file and line, and the step in its code.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<table aria-label="Orders"><tbody>
<tr aria-label="Ada"><td>Ada</td><td class="price">$40.50</td><td><button onclick="mark(this)">Discount</button></td></tr>
<tr aria-label="Bo"><td>Bo</td><td class="price">$12.00</td><td><button onclick="mark(this)">Discount</button></td></tr>
</tbody></table>
<fieldset><legend>Colour</legend><label><input type="radio" name="c"> red</label><label><input type="radio" name="c"> blue</label></fieldset>
<a href="#x">Help</a><p id="out"></p>
<script>function mark(b) { const p = b.closest('tr').querySelector('.price'); p.textContent = '$' + (parseFloat(p.textContent.slice(1)) / 2).toFixed(2); b.dataset.n = +(b.dataset.n ?? 0) + 1; }</script>`;

const step = (words: string, parts: string, more = ''): string =>
  `import { define, pb } from 'playblocks';\n${more}\nexport default define('custom step', ${JSON.stringify(words)}, ${parts});\n`;

const STEPS: Record<string, string> = {
  'apply-discount': step(
    'apply discount to (row: Row) in (colour: red/blue)',
    `{
  about: 'Marks an order down and gives its new price.',
  gives: 'money',
  run: async ({ row, colour }, { is }) => {
    await pb('click the "Discount" Button in {{row}}');
    await pb(\`click the "\${colour}" Radio\`);
    await pb(\`save "\${is(row, 'Row')} \${is(row, 'Button')} \${is(colour, 'red/blue')}" as "kinds"\`);
    return pb('save the 2nd Cell in {{row}} as "price"');
  },
}`,
  ),
  fails: step(
    'break it on (what: data)',
    `{
  run: async () => {
    await pb('ensure the "Help" Link is visible');
    await pb('click the "Nobody" Button', { timeout: 300 });
  },
}`,
  ),
  throws: step('give up', `{ run: () => { throw new Error('given up'); } }`),
  halve: step('halve (row: Row)', `{ run: () => pb('click the "Discount" Button in {{row}}') }`),
  count: step(
    'count one',
    `{ run: async (_none, { page }) => page.evaluate('window.n = (window.n ?? 0) + 1') }`,
  ),
  press: step('press what is here', `{ run: () => pb('click the "Discount" Button') }`),
  look: step(
    'look at (target: Row/Link/number)',
    `{ run: ({ target }, { is }) => (is(target, 'Link') ? 'a link' : is(target, 'Row') ? 'a row' : 'a number') }`,
  ),
  open: step(
    'open (target: Row/Link/Button)',
    `{
  run: async () => {
    await pb('if {{target}} is a Link or a Button then log "pressed", else log "looked into"');
    return pb('if {{target}} is a Row then get the 1st Cell in {{target}}, else get "nothing to look into"');
  },
}`,
  ),
  all: step(
    'halve all (rows: Row)',
    `{
  run: async ({ rows }) => {
    await pb("for every Data in {{rows}}, '(halve (it))'");
    return rows.length;
  },
}`,
  ),
  user: step('say who acts', `{ run: () => pb('get "{{$USER.name}}, {{$USER.role}}"') }`),
  far: step('reach far', `{ level: 'anything', run: () => 'reached' }`),
  whose: step('say who', `{ run: () => 'the project' }`),
};

const SPEC = `import { expect } from '@playwright/test';
import { data, pb, profile, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE)});
});
const refused = (line: string, opts = {}) => pb(line, { timeout: 500, ...opts }).then(() => 'it ran', (e: Error) => e.message);

test('its slots are filled with what the line says, and what it gives is it', async ({ page }) => {
  await pb(\`'(apply discount to (the "Ada" Row) in (red))' as "given", then save it as "after"\`);
  await expect(page.locator('.price').first()).toHaveText('$20.25');
  await expect(page.getByRole('radio').first()).toBeChecked();
  expect(String(data.get('after'))).toBe('$20.25');
  // What it saves goes where the line's own save would, and what fills its slots is gone with it.
  expect(String(data.get('price'))).toBe('$20.25');
  expect(data.get('kinds')).toBe('true false true');
  expect(data.get('row')).toBeUndefined();
  expect(data.get('colour')).toBeUndefined();
  // For the rest of its own line too: the names there are the test's again.
  await pb('save "mine" as "row"');
  await pb(\`'(halve (the "Ada" Row))', then save "{{row}}" as "after"\`);
  expect(data.get('after')).toBe('mine');
});

test('a reference, it, and several things fill a slot', async ({ page }) => {
  await pb('save the "Bo" Row as "bo"');
  await pb(\`'(apply discount to ({{bo}}) in ('blue'))'\`);
  await expect(page.locator('.price').last()).toHaveText('$6.00');
  await pb(\`for every Row in the "Orders" Table, '(halve (it))'\`);
  await expect(page.locator('.price')).toHaveText(['$20.25', '$3.00']);
  // Several things are each asked for the slot's kind, and handed on as a list.
  expect(await pb(\`'(halve all (every Row in the "Orders" Table))'\`)).toBe(2);
  await expect(page.locator('.price')).toHaveText(['$10.13', '$1.50']);
  expect(await pb(\`'(look at (the "Help" Link))'\`)).toBe('a link');
  expect(await pb(\`'(look at ({{bo}}))'\`)).toBe('a row');
  expect(await pb(\`'(look at (3))'\`)).toBe('a number');
});

test('what fills a slot is of its kind, told when the line is read or when the reference is', async () => {
  expect(await refused(\`'(apply discount to (the "Help" Link) in (red))'\`)).toContain('(row) takes a Row, and this is a Link');
  expect(await refused(\`'(apply discount to ("Ada") in (red))'\`)).toContain('(row) takes a Row, and this is the value "Ada"');
  expect(await refused(\`'(apply discount to (the "Ada" Row) in (green))'\`)).toContain('(colour) takes "red" or "blue", and this is the value "green"');
  expect(await refused(\`'(aply discount to (the "Ada" Row) in (red))'\`)).toContain('did you mean "apply discount to () in ()"?');
  await pb('save the "Help" Link as "link"');
  expect(await refused(\`'(apply discount to ({{link}}) in (red))'\`)).toContain('(row) takes a Row, and this is the "Help" Link');
  await pb('save "Ada" as "text"');
  expect(await refused(\`'(apply discount to ({{text}}) in (red))'\`)).toContain('(row) takes a Row, and this is the text "Ada"');
  expect(await refused(\`'(apply discount to ({{nobody}}) in (red))'\`)).toContain('the slot (row) needs a value, and {{nobody}} found nothing');
});

test('it stands wherever an action stands', async ({ page }) => {
  const n = () => page.evaluate('window.n ?? 0');
  await pb(\`'(count one)' 3 times\`);
  await pb(\`if '(count one)' then '(count one)', else '(give up)'\`);
  await pb(\`click the "Help" Link, then '(count one)' and '(count one)'\`);
  expect(await n()).toBe(7);
  expect(await pb(\`try '(give up)'\`)).toBe(false);
  expect(await pb(\`User "Alice" '(say who acts)'\`)).toBe('Alice, admin');
  // Its steps look where the line looks, as those of a flow do.
  await pb(\`in the "Bo" Row, '(press what is here)'\`);
  await pb(\`for every Row in the "Orders" Table: '(press what is here)'\`);
  await expect(page.locator('button').last()).toHaveAttribute('data-n', '2');
});

test('a step in it asks what fills a slot', async () => {
  await pb('save the "Bo" Row as "bo", then save the "Help" Link as "help"');
  expect(String(await pb(\`'(open ({{bo}}))'\`))).toBe('Bo');
  expect(String(await pb(\`'(open ({{help}}))'\`))).toBe('nothing to look into');
  await pb('ensure {{help}} is a Link or a Button, and {{bo}} is not a Link or a Button');
  expect(await refused('ensure {{bo}} is a Link or a Button')).toContain('it holds for 0 of 1');
  await pb('ensure the 1st Row is the "Ada" Row or the "Bo" Row');
});

test('what fails in it says where', async () => {
  const said = await refused(\`'(break it on (3))'\`);
  expect(said).toContain('In the custom step "break it on (what: data)" (profiles/default/custom-steps/fails.ts:6), at: click the "Nobody" Button');
  expect(await refused(\`'(give up)'\`)).toMatch(/given up\\nIn the custom step "give up" \\(profiles\\/default\\/custom-steps\\/throws.ts:3\\)/);
  expect(await refused(\`'(reach far)'\`)).toMatch(/level/);
});

test('a nearer profile has its own of the same words', async () => {
  expect(await pb(\`'(say who)'\`)).toBe('the project');
  profile('Pega');
  expect(await pb(\`'(say who)'\`)).toBe('Pega');
});
`;

test('a custom step runs in a test', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/custom.spec.ts': SPEC,
    'profiles/Pega/profile.ts': "import { profile } from 'playblocks';\n\nexport default profile({});\n",
    'profiles/default/users/alice.ts':
      "import { define } from 'playblocks';\n\nexport default define('user', 'Alice', { values: { role: 'admin' } });\n",
    'profiles/Pega/who.ts': step('say who', `{ run: () => 'Pega' }`),
  });
  mkdirSync(join(dir, 'profiles/default/custom-steps'), { recursive: true });
  for (const [name, text] of Object.entries(STEPS))
    writeFileSync(join(dir, 'profiles/default/custom-steps', `${name}.ts`), text);
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed, s.flaky], [7, 0, 0], JSON.stringify(s.failures, null, 1));
});
