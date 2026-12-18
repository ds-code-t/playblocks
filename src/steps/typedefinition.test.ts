import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';

// Definitions as blocks (plan, 2026-12-16 23:52): the definition editor reads a type's whole stored
// definition and writes it back whole, so no part it does not draw is lost; every verb line is read
// by the grammar first; the relations and accepts parts are checked as the type loads.
const dir = mkdtempSync(join(tmpdir(), 'pb-typedef-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const items = (e: Awaited<ReturnType<typeof run>>) => (e.items as Record<string, unknown>[])[0];
const file = join(dir, 'categories.selectors.yaml');

test('categories.show gives the stored definition; categories.set --definition writes it back whole', async () => {
  writeFileSync(
    file,
    [
      'categories:',
      '  Promo Card:',
      '    query: css=.promo',
      '    plural: Promo Cards',
      '    states:',
      '      selected: .is-on',
      '    verbs:',
      '      click: hover over it, then click it',
      '    of:',
      '      label: builtin:label',
      '',
    ].join('\n'),
  );
  const shown = items(await run('categories.show', 'Promo Card'));
  const def = shown.definition as Record<string, unknown>;
  assert.deepEqual(def.states, { selected: '.is-on' });
  assert.deepEqual(def.verbs, { click: 'hover over it, then click it' });
  // The editor changes one part and sends the whole: the others stay.
  const set = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ ...def, aliases: ['Promo', 'Offer Card'], relations: { near: '300' } }),
  );
  assert.ok(set.ok, JSON.stringify(set));
  const text = readFileSync(file, 'utf8');
  for (const part of [
    'selected: .is-on',
    'click: hover over it, then click it',
    'label: builtin:label',
    'near: "300"',
  ])
    assert.ok(text.includes(part), `${part} in\n${text}`);
  assert.match(text, /- Promo\n\s+- Offer Card/);
});

test('a verb line the grammar does not read is refused, and the file is unchanged', async () => {
  const before = readFileSync(file, 'utf8');
  const bad = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', verbs: { click: 'hover over it\nwobble the thing about' } }),
  );
  assert.equal(bad.ok, false);
  assert.match(
    String(bad.err?.msg),
    /the way to click has a line the grammar does not read: "wobble the thing about"/,
  );
  assert.equal(readFileSync(file, 'utf8'), before);
  // Several lines that read, run in order as one step.
  const good = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({
      query: 'css=.promo',
      verbs: { click: 'hover over it\nclick it', enter: 'click it, then enter "{{value}}" into it' },
    }),
  );
  assert.ok(good.ok, JSON.stringify(good));
});

test('relations and accepts are checked as the type loads; a bad one is refused and nothing stays written', async () => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ relations: { above: '3' } }, /"above" is not a relation a type reads its own way/],
    [{ relations: { near: 'close' } }, /near is a distance in pixels/],
    [{ relations: { in: 'inside' } }, /in is "opens"/],
    [{ accepts: { states: ['shiny'] } }, /"shiny" is not a state/],
    [{ accepts: { colours: ['red'] } }, /accepts lists states, not/],
  ] as const) {
    const r = await run(
      'categories.set',
      'Promo Card',
      '--definition',
      JSON.stringify({ query: 'css=.promo', ...part }),
    );
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  const ok = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({
      query: 'css=.promo',
      accepts: { states: ['checked'] },
      tags: ['draggable'],
      relations: { in: 'opens' },
    }),
  );
  assert.ok(ok.ok, JSON.stringify(ok));
});

test('a built-in edited whole becomes the project copy, with where it was copied from', async () => {
  const shown = items(await run('categories.show', 'Checkbox'));
  const def = shown.definition as Record<string, unknown>;
  assert.deepEqual(def.roles, ['checkbox']);
  const r = await run(
    'categories.set',
    'Checkbox',
    '--definition',
    JSON.stringify({ ...def, aliases: ['Tick Box'] }),
  );
  assert.ok(r.ok, JSON.stringify(r));
  const text = readFileSync(file, 'utf8');
  assert.match(text, /checkbox:[\s\S]*copied:\n\s+from: checkbox/i);
  assert.ok(existsSync(file));
});

test('a pairing its type does not take gets a hint; one it takes, or a type that lists nothing, gets none', async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', accepts: { states: ['checked', 'visible'] }, tags: ['draggable'] }),
  );
  const hints = async (sentence: string) =>
    ((items(await run('parse', sentence)).hints ?? []) as { id: string; message: string }[]).filter(
      (h) => h.id === 'type-does-not-take',
    );
  assert.match(
    (await hints('ensure the Promo Card is enabled'))[0]?.message ?? '',
    /the Promo Card does not take enabled/,
  );
  // A verb that needs a tag the type does not carry; one needing none, or one it carries, fits.
  assert.match(
    (await hints('enter "x" into the Promo Card'))[0]?.message ?? '',
    /the Promo Card does not take enter: it needs the tag typeable/,
  );
  assert.equal((await hints('ensure the Promo Card is checked, then click it')).length, 0);
  assert.equal((await hints('drag the Promo Card to the "Done" List')).length, 0);
  assert.equal((await hints('ensure the Promo Card contains "Sale"')).length, 0);
  assert.equal((await hints('ensure the "Save" Button is enabled')).length, 0);
});

test("the Workbench's offers: a line that pairs a type with what it does not take reads, and says why it is greyed", async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', accepts: { states: ['checked'] } }),
  );
  const r = (
    await run('sentence.read', 'ensure the Promo Card is enabled', 'ensure the Promo Card is checked')
  ).items as { ok: boolean; refused?: string }[];
  assert.equal(r[0]!.ok, true);
  assert.match(r[0]!.refused ?? '', /the Promo Card does not take enabled/);
  assert.equal(r[1]!.refused, undefined);
});
