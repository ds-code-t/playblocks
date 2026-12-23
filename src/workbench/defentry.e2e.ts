// The one editor of definitions: a definition of any kind opens as a block per part, as its kind says it,
// code among them and what stands beside it in its file; saved untouched, its file is byte for byte the
// same. One a profile has from above has a look of its own, and editing it asks where.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { codeText } from '../registry/index.ts';
import { openChild, openKind } from './e2ereveal.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const FEE = 'profiles/default/template-functions/fee.ts';
const FEE_TEXT = `// What an order costs to send.
import { define } from 'playblocks';

const rate = 0.05;

export default define('template function', 'fee', {
  about: 'The fee of an order',
  inputs: { total: { kind: 'number' }, rush: { kind: 'boolean', default: false } }, // two of them
  gives: 'number',
  run: ({ total, rush }) => {
    const fee = total * rate;
    return rush ? fee * 2 : fee;
  },
});

parked({ about: 'Another way to say it' });
`;
const SPEC = `import { pb, test } from 'playblocks';

test('one', async () => {
  await pb('ensure the "Case 1" Row is archived');
  await pb('ensure the "Case 2" Row is archived');
});
`;

async function open(t: TestContext) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  mkdirSync(dirname(join(dir, FEE)), { recursive: true });
  writeFileSync(join(dir, FEE), FEE_TEXT);
  defineIn(dir, 'state', 'archived', { about: 'Moved to the archive.', meaning: { shows: '.is-archived' } });
  defineIn(dir, 'verb', 'tidy', {
    about: 'Puts it in order.',
    uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
    way: 'hover over it\nclick it',
  });
  defineIn(dir, 'shortcut', 'Paste', { mac: 'Meta+V', otherwise: 'Control+V' }, 'Pega');
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  return { dir, page };
}
type State = { parts: string[]; readOnly: boolean; inherited?: string; parked: number };
const state = (page: Page) => page.evaluate(() => (window as any).pbDefEditor.state()) as Promise<State>;
const saved = (page: Page) =>
  page.waitForFunction(() => /^Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));
/** Open an entry of a kind from the profile panel, and wait for its tab. */
async function entry(page: Page, kind: string, pointer: string, name: string) {
  await openKind(page, kind);
  await page
    .locator(`.pf-entry[data-path='${JSON.stringify(pointer.split('/'))}']`)
    .first()
    .dblclick();
  await page.waitForFunction(
    (n) => (window as any).pbDefEditor.state()?.entry === n && (window as any).pbDefEditor.state().root,
    name,
  );
}
/** Do something with the block of a part in the editor. */
const part = (page: Page, key: string, change?: string) =>
  page.evaluate(
    ([k, v]) => {
      const w = window as any;
      const ws = w.pbSelection.editors.get('definition').ws;
      const kind = w.pbDefEditor.state().kind;
      const type = w.pbBlocks.ENTRY_PARTS[kind].find((p: any) => p.key === k).block;
      const b = ws
        .getAllBlocks(false)
        .find((x: any) => x.type === type && !w.pbBlocks.isLoose(ws, x.getRootBlock()));
      if (v !== undefined) b.setFieldValue(v, 'V');
      return b.getFieldValue('V');
    },
    [key, change] as const,
  );

test('a template function opens as a block per part, its code and what stands beside it too; saved untouched, its file is the same', async (t) => {
  const { dir, page } = await open(t);
  const file = join(dir, FEE);
  await entry(page, 'template function', 'project/template-function/fee', 'fee');
  const st = await state(page);
  assert.deepEqual([st.parts, st.readOnly, st.parked], [['about', 'inputs', 'gives', 'run'], false, 1]);
  assert.match(await part(page, 'run'), /^\(\{ total, rush \}\) => \{\n {2,}const fee = total \* rate;/);
  // The line beside it, read by nothing, is shown and cannot be changed.
  const beside = await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const b = ws.getAllBlocks(false).find((x: any) => x.type === 'pb_beside');
    return [b.toString(), b.isEditable(), b.isDeletable()];
  });
  assert.match(String(beside[0]), /line 4 const rate = 0\.05;/);
  assert.deepEqual(beside.slice(1), [false, false]);
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(file, 'utf8'), FEE_TEXT);
  // One part changed: the rest of the file stays as it is, the parked part with it.
  await part(page, 'about', 'What sending it costs');
  await page.click('#def-save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));
  await page.waitForFunction(() => !document.querySelector('.tab.on .dot'));
  assert.equal(
    readFileSync(file, 'utf8'),
    FEE_TEXT.replace("about: 'The fee of an order'", "about: 'What sending it costs'"),
  );
  // An input of no kind there is: refused in place, nothing written, the edit kept to mend.
  await part(page, 'inputs', '{"total":{"kind":"@typable"}}');
  await page.click('#def-save');
  await page.waitForFunction(() =>
    /no tag is called @typable/.test(document.querySelector('#def-note')?.textContent ?? ''),
  );
  assert.match(readFileSync(file, 'utf8'), /rush: \{ kind: 'boolean'/);
});

test('a user opens with what is known of it, written there, kept in data or worked out by code; each is saved as it is written', async (t) => {
  const { dir, page } = await open(t);
  const at = (name: string) => join(dir, `profiles/default/users/${name}.ts`);
  defineIn(dir, 'user', 'Ada', {
    values: { role: 'admin', login: { user: 'ada' }, token: codeText('() => 7') },
  });
  defineIn(dir, 'user', 'Bob', { values: '{{users.bob}}' });
  const text = readFileSync(at('ada'), 'utf8');
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await entry(page, 'user', 'project/user/Ada', 'Ada');
  assert.deepEqual((await state(page)).parts, ['values', 'codeat']);
  assert.equal(await part(page, 'values'), '{"role":"admin","login":{"user":"ada"}}');
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(at('ada'), 'utf8'), text);
  await entry(page, 'user', 'project/user/Bob', 'Bob');
  assert.equal(await part(page, 'values'), '{{users.bob}}');
  await part(page, 'values', '{{people.bob}}');
  await page.click('#def-save');
  await saved(page);
  assert.equal(readDefinitionFile(at('bob'))!.parts.values, '{{people.bob}}');
  await part(page, 'values', "cache.once(async () => (await call('bob')).body)");
  await page.click('#def-save');
  await page.waitForFunction(() => !document.querySelector('.tab.on .dot'));
  assert.match(
    readFileSync(at('bob'), 'utf8'),
    /^import \{ cache, call, define \} from 'playblocks';[\s\S]*values: cache\.once\(async/,
  );
});

test("a verb's way is its lines; a part taken off and one added are saved", async (t) => {
  const { dir, page } = await open(t);
  await entry(page, 'verb', 'project/verb/tidy', 'tidy');
  assert.deepEqual((await state(page)).parts, ['about', 'uses', 'way']);
  const lines = await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const ls = ws.getAllBlocks(true).filter((b: any) => b.type === 'pb_wayline');
    ls[1].setFieldValue('click the Checkbox in it', 'S');
    // The explanation is taken off, and left loose: parked in the file.
    const about = ws.getAllBlocks(false).find((b: any) => b.type === 'pk_verb_about');
    about.unplug(true);
    about.moveBy(500, 0);
    return ls.length;
  });
  assert.equal(lines, 2);
  await page.waitForFunction(() => (window as any).pbDefEditor.state().parked === 1);
  await page.click('#def-save');
  await saved(page);
  const now = readDefinitionFile(join(dir, 'profiles/default/verbs/tidy.ts'))!;
  assert.equal(now.parts.way, 'hover over it\nclick the Checkbox in it');
  assert.equal(now.parts.about, undefined);
  assert.deepEqual(now.parked, [{ about: 'Puts it in order.' }]);
});

test('one from a profile above is drawn in a colour of its own and says whose it is; editing it asks where, and says how many use it', async (t) => {
  const { dir, page } = await open(t);
  await openChild(page, 'project/Pega');
  await entry(page, 'state', 'project/Pega/state/archived', 'archived');
  const st = await state(page);
  assert.deepEqual([st.readOnly, st.inherited], [true, 'Project']);
  assert.equal(await page.textContent('#def-where'), 'inherited from Project: read only here');
  const colours = await page.evaluate(() => {
    const w = window as any;
    const ws = w.pbSelection.editors.get('definition').ws;
    return [...new Set(ws.getAllBlocks(false).map((b: any) => b.getColour())), w.pbRole('inherited')];
  });
  assert.equal(new Set(colours).size, 1, String(colours));
  // The question: how many places, and in place or a copy.
  await page.click('#def-own');
  const ask = page.locator('#def-editor .inline-bar');
  assert.match(
    (await ask.textContent()) ?? '',
    /Used in 2 places\..*in Project, for every place there, or make a copy in Pega\?/,
  );
  await ask.locator('button[data-choice="place"]').click();
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.readOnly === false);
  assert.equal(await page.textContent('#def-where'), 'editing in: the project');
  // Again from Pega, and this time a copy: Pega's own, over the project's.
  await openChild(page, 'project/Pega');
  await entry(page, 'state', 'project/Pega/state/archived', 'archived');
  await page.click('#def-own');
  await ask.locator('button[data-choice="copy"]').click();
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.profile === 'Pega');
  assert.equal(readDefinitionFile(join(dir, 'profiles/Pega/states/archived.ts'))?.name, 'archived');
  await page.waitForSelector(
    `.pf-entry[data-path='["project","Pega","state","archived"]'][data-mark="overrides"]`,
  );
  // One of PlayBlocks' cannot be edited where it is: it is copied, with no question.
  await entry(page, 'state', 'project/Pega/state/disabled', 'disabled');
  assert.equal((await state(page)).inherited, undefined);
  assert.equal(await page.textContent('#def-own'), "Edit: make it Pega's own");
});

const TAX = `import { define, parked } from 'playblocks';

export default define('template function', 'tax', {
  inputs: { total: { kind: 'number' } },
  async run({ total }) {
    return total * 0.2;
  },
});

parked(async () => {
  await tryOut();
});
`;
const CARD = `import { define } from 'playblocks';

export default define('element type', 'Promo Card', {
  css: '.promo',
  formsConfirmed: true,
  states: { selected: 'text=Ada', checked: '"Go" Button', busy: '.is-busy' },
});
`;

test('code written as a method and loose code are kept; a state is drawn as what it is told by; a refused one has a row to mend it from', async (t) => {
  const { dir, page } = await open(t);
  const tax = join(dir, 'profiles/default/tax.ts');
  const card = join(dir, 'profiles/default/card.ts');
  writeFileSync(tax, TAX);
  writeFileSync(card, CARD);
  defineIn(dir, 'named selector', 'icons.save', { query: 'css=.save', treshold: 0.5 });
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await entry(page, 'template function', 'project/template-function/tax', 'tax');
  assert.match(await part(page, 'run'), /^async run\(\{ total \}\) \{/);
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(tax, 'utf8'), TAX);
  await part(page, 'run', 'async run({ total }) {\n    return total * 0.3;\n  }');
  await page.click('#def-save');
  await page.waitForFunction(() => !document.querySelector('.tab.on .dot'));
  assert.equal(readFileSync(tax, 'utf8'), TAX.replace('0.2', '0.3'));

  // Each state as the runner reads it: a query, a thing in words, a CSS selector.
  await page.evaluate(() => (window as any).pbDefEditor.open('Promo Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parts?.length > 3);
  const states = await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    return ws
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pd_state')
      .map((b: any) => {
        const q = b.getInputTargetBlock('Q');
        const was = [b.getFieldValue('K'), q.getFieldValue('KIND'), q.getFieldValue('TEXT')];
        if (was[0] === 'selected') q.setFieldValue('Bo', 'TEXT');
        return was;
      });
  });
  assert.deepEqual(states, [
    ['selected', 'text', 'Ada'],
    ['checked', 'desc', '"Go" Button'],
    ['busy', 'css', '.is-busy'],
  ]);
  await page.click('#def-save');
  await saved(page);
  assert.deepEqual(readDefinitionFile(card)!.parts.states, {
    selected: 'text=Bo',
    checked: '"Go" Button',
    busy: '.is-busy',
  });

  // One a run stops at is in the panel with why, and is mended from there.
  await entry(page, 'named selector', 'project/named-selector/icons.save', 'icons.save');
  const row = page.locator(`.pf-entry[data-path='["project","named-selector","icons.save"]']`).first();
  assert.match(
    (await row.getAttribute('title')) ?? '',
    /^Not in force: .*"treshold" is no part of a named selector; did you mean "threshold"/,
  );
  assert.match((await page.textContent('#def-note')) ?? '', /"treshold" is no part/);
});

const ALICE = `import { define } from 'playblocks';

export default define('user', 'Alice', {
  values: {
    // Who may pay.
    role: 'admin',
    email: () => 'a@x.org',
    n: 7,
  },
});
`;

test('a word no run would load is told in the panel and mended there; a map with code among its values stays as it is', async (t) => {
  const { dir, page } = await open(t);
  const alice = join(dir, 'profiles/default/alice.ts');
  writeFileSync(alice, ALICE);
  const filed = defineIn(dir, 'state', 'filed', {
    about: 'Put away.',
    variantOf: 'nowhere',
    meaning: { shows: '.is-filed' },
  });
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  // The others open, and are saved.
  await entry(page, 'user', 'project/user/Alice', 'Alice');
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(alice, 'utf8'), ALICE);

  await entry(page, 'state', 'project/state/filed', 'filed');
  const row = page.locator(`.pf-entry[data-path='["project","state","filed"]']`).first();
  const why = /"filed" is a variant of "nowhere", which is not defined/;
  assert.match((await row.getAttribute('title')) ?? '', why);
  assert.match((await page.textContent('#def-note')) ?? '', why);
  await part(page, 'variantOf', 'archived');
  await page.click('#def-save');
  await saved(page);
  assert.equal(readDefinitionFile(filed)!.parts.variantOf, 'archived');
  await page.waitForFunction(
    () =>
      !/^Not in force/.test(
        document.querySelector(`.pf-entry[data-path='["project","state","filed"]']`)?.getAttribute('title') ??
          '',
      ),
  );
});
