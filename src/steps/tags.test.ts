// Tags on things (Dan, 2026-12-17 night review): a verb needs a tag on what it acts on; a type's
// tags come from the tag library in force; a variant keeps its parent's tags and may add; a tag may
// do a verb its own way, after the type's own; a value type's variant keeps its parent's tags.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';
import { registerCategory, typeTags, unregisterCategory } from '../describe/index.ts';
import { defineValueType, valueTypeTags } from '../lexicon/index.ts';
import { missingTag, tagFits, tagLibrary, valueTagMissing, verbNeeds } from './tags.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-tags-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

test('a verb says the tag it needs; one needing none fits every type', () => {
  assert.equal(verbNeeds('drag'), 'draggable');
  assert.equal(verbNeeds('enter'), 'typeable');
  // `set` is the runner's overwrite.
  assert.equal(verbNeeds('overwrite'), 'settable');
  assert.equal(verbNeeds('click'), undefined);
  // Accept and dismiss are one runner verb: only dismiss needs a tag, so the runner verb needs none.
  assert.equal(verbNeeds('dialog'), undefined);
  // Every tag a verb needs is in the library, with words saying what it means.
  for (const t of [
    'typeable',
    'choosable',
    'settable',
    'expandable',
    'draggable',
    'attachable',
    'dismissible',
  ])
    assert.ok(tagLibrary()[t]?.about, t);
});

test('which verbs fit a type comes from its tags; a variant keeps its parent tags and adds', () => {
  assert.equal(missingTag('enter', 'Textbox'), undefined);
  assert.equal(missingTag('drag', 'Textbox'), 'draggable');
  assert.equal(missingTag('click', 'Textbox'), undefined);
  // Element, the root every type sits under, promises least: it carries no tag, so a verb needing
  // none fits it and one needing a tag does not.
  assert.equal(missingTag('click', 'Element'), undefined);
  for (const v of ['enter', 'drag', 'select', 'expand', 'attach']) assert.ok(missingTag(v, 'Element'), v);
  registerCategory('Kanban Card', {
    query: 'css=.kcard',
    tags: ['draggable'],
    variants: [{ name: 'editable', query: 'css=.kcard.edit', tags: ['typeable'] }],
  } as never);
  try {
    assert.deepEqual(typeTags('Kanban Card'), ['draggable']);
    assert.deepEqual(typeTags('Kanban Card', 'editable'), ['draggable', 'typeable']);
    assert.equal(missingTag('enter', 'Kanban Card'), 'typeable');
    assert.equal(missingTag('enter', 'Kanban Card', 'editable'), undefined);
  } finally {
    unregisterCategory('Kanban Card');
  }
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
