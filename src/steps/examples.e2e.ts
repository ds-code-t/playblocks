// The grammar's own examples of what reads and compares a value, run and not only read. A step for
// each word whose example is one (the units and measures, the order words, the comparing adverbs, some
// value types); and for every value type of the lexicon, by its word, each writing its definition says
// it reads, saved from the page as what it says that becomes, and each it says it refuses, stopping
// the step at the type it names. And every member of a thing on a page and of a value, by its example.
// A reading that is broken fails here.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { DEFINITIONS } from '../backbone/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, data } from '../data/index.ts';
import { plainOf, readValue, valueTypeDef, valueTypeNames } from '../lexicon/index.ts';
import { putDefinitions } from '../registry/index.ts';
import { setSettings } from '../settings/index.ts';
import { runSentence } from './run.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** What the Texts the examples name hold. A Text is called by its words, so the project gives each its name. */
const HOLDS: Record<string, string> = {
  Total: '$40',
  Fee: '$0.50',
  Upload: '300 KB',
  Disk: '1.5 TB',
  Width: '320px',
  Font: '16px',
  Margin: '5 mm',
  Progress: '75%',
  Code: 'A-1',
  Name: 'Ada  Lovelace',
  Surname: 'Cole',
  Order: 'R-12',
  Help: 'Write {{name}} here',
  Wait: '20 s',
};
/** Where an example needs one of them to hold something else. */
const FOR: Record<string, Record<string, string>> = {
  'relation between': { Total: '$15' },
  'adverb numerically': { Total: '40' },
  'adverb alphanumerically': { Code: 'ab 12-C' },
  'measure centimeter': { Margin: '10 mm' },
  'measure inch': { Width: '96px' },
  'measure dollar': { Total: '$10' },
};
/** What the references hold. */
const SAVED: Record<string, unknown> = {
  shipped: '2026-12-09',
  due: '2026-12-24',
  done: 'Yes',
  code: 'A-1234',
  token: 'tok-1',
  price: '40',
  reply: '{"total": 40}',
};
const SAVED_FOR: Record<string, Record<string, unknown>> = {
  'valuetype yaml': { reply: 'total: 40' },
  'valuetype xml': { reply: '<order><total>40</total></order>' },
};

/** Examples that do not hold yet, each a line under "Bugs" in docs/open-items.md: it leaves this list when it does. */
const OPEN = ['adverb literally'];

const words = DEFINITIONS.words.filter(
  (w) =>
    w.example &&
    ((w.kind === 'valuetype' && valueTypeDef(w.key)) ||
      ['unit', 'measure', 'order'].includes(w.kind) ||
      (w.kind === 'adverb' && w.tags?.includes('comparing')) ||
      // `before` shows two things on the page, `after` two dates.
      (w.kind === 'relation' && ['after', 'between'].includes(w.key))),
);

test('the example of every word that reads or compares a value holds when it is run', async (t) => {
  const page = await browser.newPage();
  setSettings(currentScope(), { level: 'page' });
  putDefinitions(
    Object.keys(HOLDS).map((name) => ({
      kind: 'tree correction',
      key: name,
      parts: { find: `css=p[data-is="${name}"]`, name },
    })),
  );
  t.after(() => putDefinitions([]));
  const failed: string[] = [];
  let ran = 0;
  for (const w of words) {
    // A minute's wait and a clock's hour say nothing of a value beyond what a second's says.
    if (/^wait for 1 minute$/.test(w.example!)) continue;
    const id = `${w.kind} ${w.key}`;
    const holds = { ...HOLDS, ...FOR[id] };
    // A name is one thing's: a Total is a Text or a Cell, a Name a Text or a Textbox, as the example says.
    const other = { Total: / Cell/, Name: / Textbox/ };
    const texts = Object.entries(holds).filter(([k]) => !other[k as keyof typeof other]?.test(w.example!));
    const field = (label: string, control: string) =>
      other[label as keyof typeof other]?.test(w.example!) === false
        ? ''
        : `<label>${label} ${control}</label>`;
    await page.setContent(`${texts.map(([k, v]) => `<p data-is="${k}">${v}</p>`).join('')}
      <table>${other.Total.test(w.example!) ? `<tr><td aria-label="Total">${holds.Total}</td></tr>` : ''}</table>
      <table aria-label="People"><tr><td>Ada</td><td><input type="checkbox" checked></td></tr>
        <tr><td>Bo</td><td>Ada</td></tr></table>
      ${field('Name', `<input value="${id === 'valuetype value' ? 'Ada' : 'Ada Lovelace'}">`)}
      <section aria-label="Terms"><h2>Terms</h2><p>Pay in 30 days</p></section><label>Token <input></label>
      <label>Notes <textarea>a note</textarea></label>`);
    for (const [k, v] of Object.entries({ ...SAVED, ...SAVED_FOR[id] })) data.set(k, v);
    try {
      await runSentence(page, w.example!, { timeout: 400, mode: 'full' });
      ran++;
    } catch (e) {
      failed.push(`${id}: ${w.example}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  assert.deepEqual(
    failed.filter((f) => !OPEN.some((o) => f.startsWith(`${o}:`))),
    [],
  );
  assert.equal(failed.length, OPEN.length, 'an example that holds now leaves OPEN');
  assert.ok(ran > 45, `${ran} examples ran`);
  await page.close();
});

/** The members no page holds, each with the test that runs it. */
const ELSEWHERE: Record<string, string> = {
  cookie: 'S38 of the demo',
  setting: 'S38 of the demo',
  'local-storage': 'S38 of the demo',
  'session-storage': 'S38 of the demo',
  duration: 'src/steps/lexicon.e2e.ts',
  round: 'src/steps/lexicon.e2e.ts',
  likeness: 'src/steps/clips.e2e.ts',
  status: 'S20 of the demo',
};

test('the example of every member holds when it is run', async () => {
  const page = await browser.newPage();
  setSettings(currentScope(), { level: 'page' });
  await page.route('**/*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<title>Checkout</title>
        <label for="e">Email address</label>
        <input id="e" placeholder="Email" aria-invalid="true" aria-errormessage="ee"><span id="ee">Email is required</span>
        <label for="p">Password</label><input id="p" aria-describedby="ph">
        <small id="ph" class="hint">At least 8 characters</small><div class="warning-text">Too weak</div>
        <label for="c">Colour</label><select id="c"><option>Red<option>Blue</select>
        <img src="logo.png" alt="Logo" width="20" height="20"><button>Save</button>
        <table><tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></table>`,
    }),
  );
  await page.goto('http://shop.test/cart');
  const failed: string[] = [];
  const members = (DEFINITIONS.members ?? []).filter((w) => !ELSEWHERE[w.key]);
  for (const w of members)
    try {
      assert.ok(w.example, 'it has no example');
      await runSentence(page, w.example, { timeout: 400, mode: 'full' });
    } catch (e) {
      failed.push(`${w.key}: ${w.example}: ${(e as Error).message.split('\n')[0]}`);
    }
  assert.deepEqual(failed, []);
  assert.ok(members.length > 40, `${members.length} members`);
  assert.deepEqual(
    Object.keys(ELSEWHERE).filter((k) => !DEFINITIONS.members?.some((w) => w.key === k)),
    [],
  );
  await page.close();
});

test('every value type reads from the page what it says it reads, and refuses what it says it refuses', async () => {
  const page = await browser.newPage();
  setSettings(currentScope(), { level: 'isolated' });
  const words = new Set(
    DEFINITIONS.words
      .filter((w) => w.kind === 'valuetype' && valueTypeDef(w.key)?.writings && !valueTypeDef(w.key)?.hands)
      .map((w) => w.key),
  );
  // A unit is written after an amount and no type by itself in a step; a variant with no writings is
  // read by its parent.
  const types = valueTypeNames().filter(
    (n) =>
      words.has(n) ||
      (valueTypeDef(n)?.of && DEFINITIONS.words.some((w) => w.kind === 'valuetype' && w.key === n)),
  );
  const failed: string[] = [];
  const read = new Set<string>();
  /** What a text says once read, written the type's way: the value kept, or read again from what was. */
  const says = (kept: unknown, name: string): string => {
    const write = [name, valueTypeDef(name)?.of].map((n) => n && valueTypeDef(n)?.write).find(Boolean);
    const plain = plainOf(kept, name);
    if (write) return write(plain);
    if (plain instanceof RegExp) return plain.source;
    return typeof plain === 'object' ? JSON.stringify(plain) : String(plain);
  };
  for (const name of types) {
    const { reads = {}, refuses = {} } = valueTypeDef(name)!;
    for (const [text, becomes] of [
      ...Object.entries(reads),
      ...Object.keys(refuses).map((t) => [t, undefined]),
    ]) {
      await page.setContent('<label>Value <textarea></textarea></label>');
      await page.locator('textarea').fill(text!);
      data.set('kept', 'nothing');
      data.set('text', text);
      let kept: unknown;
      let why: string | undefined;
      try {
        await runSentence(page, `save the "Value" Textarea ${name} kept whole as "kept"`, { timeout: 300 });
        kept = data.get('kept');
      } catch (e) {
        why = (e as Error).message.split('\n')[0];
      }
      if (becomes === undefined) {
        const level = (readValue(text, name) as { level?: string }).level;
        if (!why?.includes('cannot be read as')) failed.push(`${name}: ${text} is read as ${String(kept)}`);
        else if (level !== refuses[text!]) failed.push(`${name}: ${text} is refused by ${level}`);
      } else if (why !== undefined) failed.push(`${name}: ${text}: ${why}`);
      else if (says(kept, name) !== becomes) failed.push(`${name}: ${text} is kept as ${says(kept, name)}`);
      else read.add(name);
    }
  }
  assert.deepEqual(failed, []);
  assert.deepEqual(
    types.filter((n) => !read.has(n)),
    [],
    'every one of them is read',
  );
  assert.ok(types.length > 40, `${types.length} value types`);
  await page.close();
});
