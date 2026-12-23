// A state is a definition: a project's own state, given in its grammar with how it shows, is read,
// offered, checked, shown and explained as a shipped state is, with nothing else added. A type's
// `states` part is checked against the states of the grammar in force, never against a list.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import {
  CATALOG,
  registerCategory,
  STATE_TABLE,
  stateRow,
  unregisterCategory,
} from '../element-types/index.ts';
import { query, Snapshot, stateOk, stateWay } from '../snapshot/index.ts';
import { stepDefinitions } from './core.ts';
import { loadDefinitions } from './profiles.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import './index.ts';

type Word = { key: string; kind: string } & Record<string, unknown>;
const archived: Word[] = [
  {
    key: 'archived',
    kind: 'state',
    about: 'Moved to the archive.',
    example: 'ensure the "Case 7" Row is archived',
    meaning: { shows: '[data-archived]' },
  },
];

/** A project of its own, as the working folder (the grammar in force is the working folder's). */
function project(t: Parameters<typeof tempDir>[0], words: Word[]) {
  const dir = tempDir(t, 'pb-state-');
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => process.chdir(home));
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  for (const { key, kind, ...parts } of words) defineIn(dir, kind, key, parts);
  return { dir, run: (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} }) };
}

const desk = (html: string) =>
  new Snapshot({ v: 1, kind: 'desktop', viewport: { width: 800, height: 600 }, html });

test("a project's own state is read, offered, checked, shown and explained as a shipped one", async (t) => {
  const { dir, run } = project(t, archived);
  // Read: as a claim and as a filter.
  const claim = await run('parse', 'ensure the "Case 7" Row is archived');
  assert.ok(claim.ok, JSON.stringify(claim.err));
  assert.match(JSON.stringify(claim.items), /"expect":"archived"/);
  const filter = await run('parse', 'click the 1st archived Row');
  assert.ok(filter.ok, JSON.stringify(filter.err));
  assert.match(JSON.stringify(filter.items), /"states":\["archived"\]/);
  // Offered: the menus' words of the grammar hold it among the states.
  const schema = await run('phrases.schema');
  const grammar = (schema.items as { grammar: Record<string, string[]> }[])[0].grammar;
  assert.ok(grammar.state.includes('archived'));
  // Explained: the registry of definitions says what it is, where it is defined.
  const words = await run('grammar.words', '--here');
  type Entry = { key: string; kind: string; about: string; where: { file?: string }[] };
  const entry = (words.items as { entries: Entry[] }[])[0].entries.find(
    (e) => e.key === 'archived' && e.kind === 'state',
  );
  assert.equal(entry?.about, 'Moved to the archive.');
  assert.equal(entry?.where[0].file, 'profiles/default/states/archived.ts');
  // Checked: a type may say how it shows the project's state, or a shipped one by its word
  // (`hidden`, `read-only`); a state the grammar does not have is refused as the type loads.
  const shows = (states: Record<string, string>) =>
    defineIn(dir, 'element type', 'Case Card', { css: '.case', states });
  shows({ archivd: '.gone' });
  const typo = await run('parse', 'ensure the "Case 9" Case Card is archived');
  assert.equal(typo.ok, false);
  assert.match(String(typo.err?.msg), /says how "archivd" shows, which is no state of the grammar/);
  shows({ archived: '.gone', hidden: '.folded', 'read-only': '.locked' });
  const loads = await run('parse', 'ensure the "Case 9" Case Card is archived');
  assert.ok(loads.ok, JSON.stringify(loads.err));
  // Shown: the meaning tells it in the frame, and a type's own way comes first.
  const snap = desk(
    '<table><tr data-archived><td>Case 7</td></tr><tr><td>Case 8</td></tr></table><p class="case gone">Case 9</p><p class="case" data-archived>Case 10</p>',
  );
  assert.deepEqual(
    query(snap, 'the archived Rows').map((n) => n.name),
    ['Case 7'],
  );
  // The Case Card's own way: `.gone`, not the project's mark.
  const cards = query(snap, 'the Case Cards');
  const archivedCards = query(snap, 'the archived Case Cards');
  assert.equal(cards.length, 2);
  assert.deepEqual(
    archivedCards.map((m) => m.ref),
    [cards[0].ref],
  );
});

test('the state table has one row for each state of the grammar, and each shipped type says how a state shows only of those', () => {
  const states = stepDefinitions()
    .words.filter((w) => w.kind === 'state')
    .map((w) => w.key);
  assert.deepEqual(Object.keys(STATE_TABLE).sort(), [...states].sort());
  for (const s of states) {
    const row = stateRow(s)!;
    // A state of an element is told in a page and in a snapshot; one of a value, a step or a kept
    // picture by what holds those.
    if (!row.of || row.of.includes('element')) assert.ok(row.snapshot, s);
    else assert.ok(!row.snapshot, s);
  }
  for (const [name, type] of Object.entries(CATALOG))
    for (const s of Object.keys(type.states ?? {})) assert.ok(states.includes(s), `${name}: ${s}`);
});

test("the frame's query reads a type's own way of a state by its variants, as the page's engine does", () => {
  registerCategory('Toggle box', {
    roles: ['checkbox', 'switch'],
    tags: ['checkable'],
    variants: { fancy: { query: 'css=.fancy', states: { checked: '.is-on' } } },
  });
  try {
    const snap =
      desk(`<span role="switch" class="fancy is-on" aria-checked="false" aria-label="Wifi">Wifi</span>
      <span role="switch" aria-checked="false" aria-label="Bluetooth">Bluetooth</span>
      <input type="checkbox" checked aria-label="Sound">`);
    // The fancy one by its own part, the rest by the shipped row.
    assert.deepEqual(
      query(snap, 'the checked Toggle Boxes').map((n) => n.name),
      ['Wifi', 'Sound'],
    );
    const wifi = snap.node(query(snap, 'the "Wifi" Toggle Box')[0].ref);
    const bt = snap.node(query(snap, 'the "Bluetooth" Toggle Box')[0].ref);
    const way = stateWay(snap, 'Toggle box');
    assert.ok(stateOk(wifi, 'checked', way('checked', wifi), snap));
    assert.ok(!stateOk(bt, 'checked', way('checked', bt), snap));
    assert.ok(stateOk(bt, 'not checked', way('not checked', bt), snap));
  } finally {
    unregisterCategory('Toggle box');
  }
});

test('a state is told by a query as well as by a CSS selector, and what is neither is refused', async (t) => {
  project(t, [
    { key: 'checkout.save', kind: 'named selector', query: 'role=button[name="Go"]' },
    { key: 'Card Row', kind: 'element type', query: 'css=.card' },
  ]);
  loadDefinitions(process.cwd());
  t.after(() => loadDefinitions(process.cwd()));
  const snap = desk(
    `<button class="hot" id="save" title="A OR B">Go</button><button class="b2">Stay</button>`,
  );
  const [go, stay] = ['Go', 'Stay'].map((n) => snap.node(query(snap, `the "${n}" Button`)[0].ref));
  for (const way of [
    '.hot',
    '#save, .none',
    '[title="A OR B"]',
    'css=.hot AND NOT css=.b2',
    'role=button[name="Go"]',
    'text=Go',
    '(role=button) AND NOT text=Stay',
    '@checkout.save',
    '@checkout.save AND role=button',
    'xpath=//button[@id="save"]',
    'the "Go" Button',
    '"Go" Button',
  ]) {
    assert.equal(stateOk(go, 'hot', way, snap), true, way);
    assert.equal(stateOk(go, 'not hot', way, snap), false, way);
    assert.equal(stateOk(stay, 'hot', way, snap), false, way);
  }
  // A type's name is the type, whatever the page's markup would take it for.
  assert.equal(stateOk(go, 'hot', 'Button', snap), true);
  assert.equal(stateOk(go, 'hot', 'Card Row', snap), false);
  for (const way of ['.hot AND NOT .b2', '@nope', '.hot['])
    assert.throws(() => stateOk(go, 'hot', way, snap), /cannot read|unknown named selector/, way);
  // Every operand is a query by itself too: what a correction finds, and a member is read by.
  for (const [q, names] of [
    ['@checkout.save', ['Go']],
    ['(role=button)', ['Go', 'Stay']],
    ['(//button)[2]', ['Stay']],
    ['css=.hot', ['Go']],
    ['xpath=//button', ['Go', 'Stay']],
    [go.ref, ['Go']],
    [`ref=${go.ref}`, ['Go']],
    ['severity=error', []],
  ] as const)
    assert.deepEqual(
      query(snap, q).map((n) => n.name),
      names,
      q,
    );
  assert.throws(() => query(snap, '@nope'), /unknown named selector @nope/);
  assert.throws(() => query(snap, 'css=.a['), /bad CSS selector|unclosed bracket/);
  // The editor draws it as the runner reads it.
  const drawn = async (q: string) =>
    (
      (await main(['select.parse', q, '--state'], { out: () => {}, cwd: process.cwd(), env: {} })).items as {
        tree: unknown;
      }[]
    )[0].tree;
  assert.deepEqual(await drawn('.hot'), { op: 'operand', src: 'css=.hot' });
  assert.deepEqual(await drawn('[title="A OR B"]'), { op: 'operand', src: 'css=[title="A OR B"]' });
  assert.deepEqual(await drawn('text=Go'), { op: 'operand', src: 'text=Go' });
  assert.deepEqual(await drawn('the "Go" Button'), { op: 'operand', src: 'the "Go" Button' });
  assert.deepEqual(await drawn('builtin:checked'), { op: 'operand', src: 'builtin:checked' });
});
