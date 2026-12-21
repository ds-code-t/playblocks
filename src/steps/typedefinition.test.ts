import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';

// Definitions as blocks: the definition editor reads a type's whole stored definition and writes it
// back whole, so no part it does not draw is lost; every verb line is read by the grammar first;
// the relations and accepts parts are checked as the type loads.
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

test('relations and the base are checked as the type loads; a bad one is refused and nothing stays written', async () => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ relations: { above: '3' } }, /"above" is not a relation a type reads its own way/],
    [{ relations: { near: 'close' } }, /near is a distance in pixels/],
    [{ relations: { in: 'inside' } }, /in is "opens"/],
    [{ base: 'gizmo' }, /its base "gizmo" is no element type/],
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
      base: 'element',
      tags: ['draggable'],
      relations: { in: 'opens' },
    }),
  );
  assert.ok(ok.ok, JSON.stringify(ok));
});

test('a part no type has is refused, naming it and the parts there are, on a type and on a variant, however it is written', async () => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ accepts: ['x'] }, /has "accepts", which is no part of a type \(its parts: about, /],
    [{ data: { a: 1 } }, /has "data", which is no part of a type/],
    [{ mousepath: 'straight' }, /has "mousepath", which is no part of a type/],
    [
      { variants: { fancy: { query: 'css=.fancy', plural: 'Fancies' } } },
      /, variant fancy has "plural", which is no part of a variant/,
    ],
  ] as const) {
    const r = await run(
      'categories.set',
      'Promo Card',
      '--definition',
      JSON.stringify({ query: 'css=.promo', ...part }),
    );
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    if ('mousepath' in part) assert.deepEqual(r.err?.candidates, ['mousePath']);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  // Written by hand in a project's file, it is refused as the type loads.
  const own = mkdtempSync(join(tmpdir(), 'pb-typedef-'));
  try {
    writeFileSync(
      join(own, 'cards.selectors.yaml'),
      'categories:\n  Promo Card:\n    query: css=.promo\n    accepts: [x]\n',
    );
    const read = await main(['parse', 'click the Promo Card'], { out: () => {}, cwd: own, env: {} });
    assert.match(String(read.err?.msg), /cards\.selectors\.yaml: the type "Promo Card" has "accepts"/);
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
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

test('a word that needs a tag its type does not carry is refused as the line is read; one it carries reads', async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', tags: ['draggable', 'checkable'] }),
  );
  const refused = async (sentence: string) => {
    const r = await run('parse', sentence);
    return r.ok ? '' : String(r.err?.msg);
  };
  assert.match(
    await refused('ensure the Promo Card is pressed'),
    /"pressed" needs the tag pressable, which the Promo Card type does not carry/,
  );
  assert.match(
    await refused('enter "x" into the Promo Card'),
    /"enter" needs the tag typeable, which the Promo Card type does not carry/,
  );
  // A word needing none, or one whose tag the type carries, fits.
  for (const line of [
    'ensure the Promo Card is checked, then click it',
    'drag the Promo Card to the "Done" List',
    'ensure the Promo Card contains "Sale"',
    'ensure the Promo Card is enabled',
  ])
    assert.equal(await refused(line), '', line);
});

test("the Workbench's offers: a line that pairs a type with a word it does not take is no line, and says why", async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', tags: ['checkable'] }),
  );
  const r = (
    await run('sentence.read', 'ensure the Promo Card is pressed', 'ensure the Promo Card is checked')
  ).items as { ok: boolean; message?: string }[];
  assert.equal(r[0]!.ok, false);
  assert.match(r[0]!.message ?? '', /needs the tag pressable, which the Promo Card type does not carry/);
  assert.equal(r[1]!.ok, true);
});
