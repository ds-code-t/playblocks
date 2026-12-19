// Tags on things: a verb needs a tag on what it acts on, asked of the word the grammar read; a
// type's tags come from the tag library in force; a variant keeps its parent's tags and may add; a
// tag may do a verb its own way, after the type's own; a value type's variant keeps its parent's tags.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';
import { registerCategory, typeTags, unregisterCategory } from '../describe/index.ts';
import { defineValueType, valueTypeTags } from '../lexicon/index.ts';
import { stepDefinitions } from './core.ts';
import { parseSentence } from './grammar.ts';
import { hintsFor } from './hints.ts';
import { lacks, misfits, tagFits, tagLibrary, valueTagMissing } from './tags.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-tags-'));
// A project of its own for the operations test: nothing another test writes is in force in it.
const bare = mkdtempSync(join(tmpdir(), 'pb-tags-bare-'));
after(() => {
  for (const d of [dir, bare]) rmSync(d, { recursive: true, force: true });
});
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

/** The verbs of the grammar in force, and one of them by its key. */
const verbs = () => stepDefinitions().words.filter((w) => w.kind === 'verb');
const verb = (key: string) => {
  const w = verbs().find((x) => x.key === key);
  assert.ok(w, `the grammar has the verb ${key}`);
  return w;
};
/** The words the hint says a type does not take, for one line. */
const hinted = (line: string) =>
  hintsFor([line])
    .filter((h) => h.id === 'type-does-not-take')
    .map((h) => h.message);

test('a verb says the tag it needs; one needing none fits every type', () => {
  assert.equal(verb('drag').needs, 'draggable');
  assert.equal(verb('enter').needs, 'typeable');
  assert.equal(verb('set').needs, 'settable');
  assert.equal(verb('click').needs, undefined);
  // Every tag a verb needs is in the library, with words saying what it means.
  for (const w of verbs()) if (w.needs) assert.ok(tagLibrary()[w.needs]?.about, `${w.key} needs ${w.needs}`);
});

test('which verbs fit a type comes from its tags; a variant keeps its parent tags and adds', () => {
  assert.equal(lacks(verb('enter'), { type: 'Textbox' }), undefined);
  assert.equal(lacks(verb('drag'), { type: 'Textbox' }), 'draggable');
  assert.equal(lacks(verb('click'), { type: 'Textbox' }), undefined);
  // Element, the root every type sits under, promises least: it carries no tag, so a verb needing
  // none fits it and one needing a tag does not.
  for (const w of verbs()) assert.equal(lacks(w, { type: 'Element' }), w.needs, w.key);
  // A type no definition gives has no tags to go by: nothing is said of it.
  assert.equal(lacks(verb('drag'), { type: 'Gizmo' }), undefined);
  registerCategory('Kanban Card', {
    query: 'css=.kcard',
    tags: ['draggable'],
    variants: [{ name: 'editable', query: 'css=.kcard.edit', tags: ['typeable'] }],
  } as never);
  try {
    assert.deepEqual(typeTags('Kanban Card'), ['draggable']);
    assert.deepEqual(typeTags('Kanban Card', 'editable'), ['draggable', 'typeable']);
    assert.equal(lacks(verb('enter'), { type: 'Kanban Card' }), 'typeable');
    assert.equal(lacks(verb('enter'), { type: 'Kanban Card', variant: 'editable' }), undefined);
  } finally {
    unregisterCategory('Kanban Card');
  }
});

test('every verb needing a tag, on a type without it: the hint names the word and the menus grey it', () => {
  registerCategory('Plain Card', { query: 'css=.plain' } as never);
  try {
    const thing = 'the "X" Plain Card';
    const needing = verbs().filter((w) => w.needs);
    assert.ok(needing.some((w) => w.key === 'dismiss'));
    const greyed = tagFits({ thing }).verbs;
    for (const w of needing) {
      // The verb's own example, with the tagless thing wherever a thing stands.
      const pieces = parseSentence(w.example ?? '').phrases;
      assert.ok(
        pieces.some((p) => p.kind === 'target'),
        `${w.key}: its example names a thing`,
      );
      const line = pieces.map((p) => (p.kind === 'target' ? thing : p.text)).join(' ');
      assert.deepEqual(
        misfits(parseSentence(line).actions),
        [{ word: w.key, type: 'Plain Card', tag: w.needs }],
        line,
      );
      assert.equal(hinted(line).length, 1, line);
      assert.ok(
        hinted(line)[0].startsWith(`the Plain Card does not take ${w.key}: it needs the tag ${w.needs}`),
        hinted(line)[0],
      );
      assert.equal(greyed[w.key], `the Plain Card does not carry the tag ${w.needs}, which ${w.key} needs`);
      // The other way round, the action greys the type.
      assert.equal(
        tagFits({ phrase: line }).types['plain card'],
        `${w.key} needs the tag ${w.needs}, which the plain card type does not carry`,
      );
    }
    // The menus grey no verb the hint does not flag.
    assert.deepEqual(Object.keys(greyed).sort(), needing.map((w) => w.key).sort());
  } finally {
    unregisterCategory('Plain Card');
  }
});

test('a word is asked for itself, whichever verb the runner does it with', () => {
  // `dismiss` and `close` on a thing are one runner verb; only `dismiss` needs a tag.
  const [dismiss] = parseSentence('dismiss the "Name" Textbox').actions;
  const [close] = parseSentence('close the "Name" Textbox').actions;
  assert.equal(dismiss.verb, close.verb);
  assert.deepEqual([dismiss.word, close.word], ['dismiss', 'close']);
  // The fit is asked of a word of the grammar. The runner's name for a verb is not one: the type
  // check refuses it here, and fails on this line the day it is accepted.
  // @ts-expect-error
  lacks(dismiss.verb, { type: 'Textbox' });
  assert.match(
    hinted('dismiss the "Name" Textbox')[0] ?? '',
    /^the Textbox does not take dismiss: it needs the tag dismissible/,
  );
  assert.deepEqual(hinted('close the "Name" Textbox'), []);
  assert.deepEqual(hinted('dismiss the "Saved" Toast'), []);
  // A verb inside a condition, after `or`, or on a thing the evaluator finds is asked too.
  assert.match(
    hinted('if able to dismiss the "Go" Button, click the "Go" Button')[0] ?? '',
    /Button does not take dismiss/,
  );
  assert.match(hinted('click or dismiss the "Go" Button')[0] ?? '', /Button does not take dismiss/);
  assert.match(hinted('enter "x" into the 2nd to 4th Buttons')[0] ?? '', /Button does not take enter/);
  assert.match(
    hinted('drag the "A" Row and the "B" Textbox to the "Bin" Section')[0] ?? '',
    /^the Textbox does not take drag/,
  );
  // The Item of a thing is an Item, which a drag moves; `it` has a type only the page tells.
  assert.deepEqual(hinted('drag the Item of the "Sizes" Dropdown to the "Bin" Section'), []);
  assert.deepEqual(hinted('click the "Name" Textbox, then dismiss it'), []);
});

test('the hints and sentence.fits operations give one answer', async () => {
  const items = async (...a: string[]) => {
    const r = await main(a, { out: () => {}, cwd: bare, env: {} });
    assert.ok(r.ok, JSON.stringify(r.err));
    return (r.items ?? []) as { id?: string; message?: string; verbs?: Record<string, string> }[];
  };
  const fits = (await items('sentence.fits', '--thing', 'the "Name" Textbox'))[0]?.verbs ?? {};
  for (const [w, line] of [
    ['dismiss', 'dismiss the "Name" Textbox'],
    ['drag', 'drag the "Name" Textbox to the "Bin" Section'],
  ]) {
    const hints = await items('hints', line);
    assert.equal(hints.length, 1, line);
    assert.match(hints[0].message ?? '', new RegExp(`^the Textbox does not take ${w}: `));
    assert.ok(fits[w], `sentence.fits greys ${w}`);
  }
  // A verb the Textbox takes is in neither answer.
  assert.deepEqual(await items('hints', 'enter "Ada" into the "Name" Textbox'), []);
  assert.equal(fits.enter, undefined);
});

test("a value type's variant keeps the tags of the type it is a variant of", () => {
  defineValueType({ name: 'ticket-ref', pattern: 'T-\\d+', tags: ['draggable'] });
  defineValueType({ name: 'loose-ticket-ref', pattern: 't-?\\d+', of: 'ticket-ref', tags: ['typeable'] });
  assert.deepEqual(valueTypeTags('loose-ticket-ref'), ['typeable', 'draggable']);
});

test('a type carrying a tag the library does not have is refused as it loads; a project adds tags in its grammar', async () => {
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    join(dir, 'categories.selectors.yaml'),
    'categories:\n  Promo Card:\n    query: css=.promo\n    tags: [pinnable]\n',
  );
  const bad = await run('parse', 'click the Promo Card');
  assert.equal(bad.ok, false);
  assert.match(String(bad.err?.msg), /carries the tag "pinnable", which is not in the tag library/);
  writeFileSync(
    join(dir, 'grammar.json'),
    `${JSON.stringify({ tags: { pinnable: { about: 'It can be pinned to the top.' } } })}\n`,
  );
  const ok = await run('parse', 'click the Promo Card');
  assert.ok(ok.ok, JSON.stringify(ok.err));
});

test('what fits, both ways: the verbs a thing takes by its tags, the types a verb takes by theirs', () => {
  const { verbs } = tagFits({ thing: 'the "Name" Textbox' });
  assert.ok(verbs.drag, 'a Textbox carries no draggable');
  assert.equal(verbs.enter, undefined);
  const { types } = tagFits({ phrase: 'enter "Ada" into the "Name" Textbox' });
  assert.equal(types.textbox, undefined);
  assert.match(types.checkbox ?? '', /enter needs the tag typeable/);
});

test('plain greater than on text is flagged, naming alphabetically; a number, money or alphabetically fits', () => {
  assert.match(
    valueTagMissing('gt', 'Bob', undefined) ?? '',
    /"Bob" is text, which does not carry the tag orderable[\s\S]*alphabetically gives it one/,
  );
  assert.equal(valueTagMissing('gt', 'Bob', 'alphabetical'), undefined);
  assert.equal(valueTagMissing('gt', '12', undefined), undefined);
  assert.equal(valueTagMissing('gt', '$40', undefined), undefined);
  // A bare reference is checked when it runs.
  assert.equal(valueTagMissing('gt', '{{x}}', undefined), undefined);
  assert.equal(valueTagMissing('longer', 'Bob', undefined), undefined);
});
