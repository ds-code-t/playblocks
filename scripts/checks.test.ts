import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, sep } from 'node:path';
import { type TestContext, test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { checkBoundaries, sharedUtilitiesPage } from './check-boundaries.ts';
import { unusedExports } from './check-exports.ts';
import { checkLicenses, licenseAllowed } from './check-licenses.ts';
import {
  colourValuesIn,
  entityQuestionsIn,
  grammarWordKinds,
  namersIn,
  pageCopies,
  pageWordLists,
  servedCopiesIn,
  servedTables,
} from './check-page-words.ts';
import { testOnlyFile, testOnlyImports, unitTestsNeedingTheBuild, vendoredTwice } from './check-pack.ts';
import { stepEngine } from '../src/steps/index.ts';
import { tempDir } from './testkit.ts';

const fx = join(import.meta.dirname, 'fixtures');

test('boundary check passes a clean tree', () => {
  assert.deepEqual(checkBoundaries(join(fx, 'boundary-ok')), []);
});

test('boundary check reports internals, undeclared and library->workbench imports, and a second reader', () => {
  const p = checkBoundaries(join(fx, 'boundary-bad'));
  assert.ok(p.some((x) => x.includes('imports internals of "a"')));
  assert.ok(p.some((x) => x.includes('does not declare a dependency on "w"')));
  assert.ok(p.some((x) => x.includes('library module imports workbench module "w"')));
  assert.ok(p.some((x) => x.includes('readWidget reads a text into a reading without the grammar')));
});

test('boundary check: what a project defines is read in one place, and has no store of one kind', () => {
  const root = mkdtempSync(join(tmpdir(), 'pb-stores-'));
  try {
    const write = (file: string, text: string) => {
      mkdirSync(join(root, file, '..'), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    write(
      'modules.json',
      JSON.stringify({ steps: { side: 'library', deps: [] }, a: { side: 'library', deps: [] } }),
    );
    write('steps/index.ts', 'export {};\n');
    write('steps/profilefiles.ts', "export const all = () => readdirSync(join(root, 'profiles'));\n");
    write('steps/own.ts', "export const own = () => join(root, 'profiles', 'default', 'profile.ts');\n");
    write('a/index.ts', 'export {};\n');
    assert.deepEqual(checkBoundaries(root, {}), []);
    write('a/b.ts', "export const mine = () => walk(join(root, 'profiles'), 0);\n");
    write('a/c.ts', "export const mine = () => readFileSync(join(root, 'grammar.json'), 'utf8');\n");
    assert.deepEqual(checkBoundaries(root, {}), [
      'a/b.ts: looks through the folder of profiles by itself; ask steps/profilefiles.ts',
      "a/c.ts: names grammar.json, a store of one kind; what a project defines is a definition in a profile's folder",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('boundary check: a copy of a shared utility is refused, unless its file waits to be switched, and then only while it holds one', () => {
  const root = mkdtempSync(join(tmpdir(), 'pb-copies-'));
  try {
    const write = (file: string, text: string) => {
      mkdirSync(join(root, file, '..'), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    write(
      'modules.json',
      JSON.stringify({
        u: { side: 'library', deps: [], shared: { about: 'Spelling.', copies: ['a[i - 1] === b[j - 1]'] } },
        m: { side: 'library', deps: ['u'] },
      }),
    );
    write(
      'u/index.ts',
      'export const near = (a: string, b: string, i = 1, j = 1) => a[i - 1] === b[j - 1];\n',
    );
    write(
      'm/index.ts',
      'export const mine = (a: string, b: string, i = 1, j = 1) => a[i - 1] === b[j - 1];\n',
    );
    assert.deepEqual(checkBoundaries(root, {}), [
      'm/index.ts: does by hand what the shared utility "u" does (a[i - 1] === b[j - 1]); use u/index.ts',
    ]);
    assert.deepEqual(checkBoundaries(root, { 'm/index.ts': 'u' }), []);
    write('m/index.ts', "export { near as mine } from '../u/index.ts';\n");
    assert.deepEqual(checkBoundaries(root, { 'm/index.ts': 'u' }), [
      'm/index.ts: no copy of what the shared utility "u" does any more: take it off COPIES_TO_MOVE and its open item',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('boundary check: a second reader is known by what it gives, under whatever name', (t) => {
  const root = tempDir(t, 'pb-readers-');
  const write = (file: string, text: string) => {
    mkdirSync(join(root, file, '..'), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  write('modules.json', JSON.stringify({ m: { side: 'library', deps: [] } }));
  write(
    'm/things.ts',
    'export interface Description { type: string }\nexport type Found = Description | undefined;\n',
  );
  const second = (text: string) => {
    write('m/index.ts', text);
    return checkBoundaries(root, {}).map((p) => p.replace(/ .*/, ''));
  };
  const gives = (type: string) =>
    `export function readIt(line: string): ${type} { return { type: line }; }\n`;
  const from = (names: string) => `import type { ${names} } from './things.ts';\n`;
  assert.deepEqual(second(from('Description') + gives('Description')), ['m/index.ts:']);
  assert.deepEqual(second(from('Description as D0') + gives('D0')), ['m/index.ts:']);
  assert.deepEqual(second(from('Found') + gives('Found')), ['m/index.ts:']);
  assert.deepEqual(second(`${from('Found as F')}type G = F;\n${gives('G')}`), ['m/index.ts:']);
  assert.deepEqual(second(`${from('Description')}interface E extends Description {}\n${gives('E')}`), [
    'm/index.ts:',
  ]);
  assert.deepEqual(second(gives('{ type: string }')), []);
});

test('boundary check: a library module that loads another by itself is refused, a type and a text are not', (t) => {
  const root = tempDir(t, 'pb-bare-');
  mkdirSync(join(root, 'm'));
  writeFileSync(join(root, 'modules.json'), JSON.stringify({ m: { side: 'library', deps: [] } }));
  const holds = (text: string) => {
    writeFileSync(join(root, 'm/index.ts'), text);
    return checkBoundaries(root, {}).length;
  };
  assert.equal(holds("export const a = async () => (await import('yaml')).parse;"), 1);
  assert.equal(holds('export const a = (f: string) => import(`${f}?v=1`);'), 1);
  assert.equal(holds("export const a = () => import('yaml').then((m) => m.parse);"), 1);
  assert.equal(holds("export const a = () => later(() => import('yaml'));"), 0);
  assert.equal(holds("export const a = () =>\n  later(\n    () => import('yaml'),\n  );"), 0);
  assert.equal(holds("export type A = import('yaml').Document;\nexport type B = typeof import('yaml');"), 0);
  assert.equal(holds("// await import('yaml')\nexport const a = 1;"), 0);
});

test('boundary CLI exits non-zero on a violation', () => {
  const r = spawnSync(process.execPath, [
    join(import.meta.dirname, 'check-boundaries.ts'),
    join(fx, 'boundary-bad'),
  ]);
  assert.equal(r.status, 1);
});

test('export check: an export no other file imports is reported; an index, a lazy import and a type count', () => {
  const found = unusedExports(join(fx, 'exports')).map(
    (u) => `${u.file}: ${u.name}${u.usedInFile ? ' (used in its file)' : ''}`,
  );
  assert.deepEqual(found, [
    'src/a/a.ts: handedToNobody',
    'src/a/a.ts: usedHere (used in its file)',
    'src/a/a.ts: dead',
    'src/a/index.ts: handedToNobody',
  ]);
});

test('export check: a name a page script imports from a served file is used, and no other of the file', (t) => {
  const root = tempDir(t, 'pb-exports-page-');
  execFileSync('git', ['init', '-q'], { cwd: root });
  mkdirSync(join(root, 'src', 'list', 'site'), { recursive: true });
  writeFileSync(
    join(root, 'src', 'list', 'ask.ts'),
    ['one', 'two', 'three', 'dead'].map((n) => `export const ${n} = 1;\n`).join(''),
  );
  writeFileSync(
    join(root, 'src', 'list', 'site', 'page.js'),
    "import { one, two as second } from './lib/list/ask.js';\nimport { three } from '../list/ask.js';\n",
  );
  assert.deepEqual(
    unusedExports(root).map((u) => u.name),
    ['dead'],
  );
});

test('export check: a file nested far deeper than a recursive walk could go is read', (t) => {
  const root = tempDir(t, 'pb-exports-');
  execFileSync('git', ['init', '-q'], { cwd: root });
  mkdirSync(join(root, 'src', 'deep'), { recursive: true });
  writeFileSync(
    join(root, 'src', 'deep', 'chain.ts'),
    `export const chain = ${Array(20000).fill("'a'").join(' + ')};\n`,
  );
  writeFileSync(
    join(root, 'src', 'deep', 'user.ts'),
    "import { chain } from './chain.ts';\nconsole.log(chain);\n",
  );
  assert.deepEqual(unusedExports(root), []);
});

test('page-words check: a list of two words of one kind is reported, in every form a list takes', () => {
  const words = new Map(
    Object.entries({
      state: ['visible', 'hidden', 'checked'],
      mode: ['try', 'verify'],
      condition: ['if'],
      saveoption: ['to the test', 'to the run'],
      verb: ['click', 'open', 'close', 'save'],
      unit: ['seconds', 'minutes'],
      reference: ['it', 'them'],
    }).flatMap(([kind, list]) => list.map((w): [string, Set<string>] => [w, new Set([kind])])),
  );
  const found = pageWordLists(join(fx, 'page-words'), words).map(
    (l) => `${l.file}:${l.line}: ${l.how}: ${l.kind}: ${l.words.join(', ')}`,
  );
  const at = 'src/demo/site/menus.js';
  assert.deepEqual(found, [
    `${at}:4: an array: state: visible, hidden`,
    `${at}:6: an array: mode: try, verify`,
    `${at}:12: an array: saveoption: to the test, to the run`,
    `${at}:14: the keys of an object: saveoption: to the test, to the run`,
    `${at}:16: a pattern: verb: open, close`,
    `${at}:17: a pattern: unit: seconds, minutes`,
    `${at}:19: a string cut by split: verb: click, open`,
  ]);
  const r = spawnSync(process.execPath, [
    join(import.meta.dirname, 'check-page-words.ts'),
    join(fx, 'page-words'),
  ]);
  assert.equal(r.status, 1);
  assert.match(
    String(r.stderr),
    /menus\.js:4: an array lists 2 state words of the grammar \(visible, hidden\)/,
  );
});

test("page-words check: the words are the program's own, by kind, without type names and JSON values", () => {
  const words = grammarWordKinds();
  const engine = stepEngine(join(import.meta.dirname, '..'), ['default']);
  const isJsonValue = (text: string) => {
    try {
      JSON.parse(text);
      return true;
    } catch {
      return false;
    }
  };
  for (const w of engine.defs.words) {
    const counted = w.kind !== 'type' && w.kind !== 'valuetype' && !isJsonValue(w.key);
    assert.equal(words.get(w.key)?.has(w.kind) ?? false, counted, `${w.kind} ${w.key}`);
  }
  // A form that is not the key counts too: the filter form of a claim verb, the plural of a unit.
  for (const f of engine.compiled.forms.filter((x) => x.kind === 'claimverb' || x.kind === 'unit'))
    assert.ok(words.get(f.text)?.has(f.kind), f.text);
});

test('page-words check: a colour value in a page script fails, in every form one is written', () => {
  const scratch = [
    "const a = '#5b80a5';",
    'const b = `<path fill="#fff"/>`;',
    "const c = 'rgb(0 0 0 / 35%)';",
    'block.setColour(210);',
    'const d = { colour: 330 };',
    'const e = `<rect fill="white"/>`;',
    "const f = { stroke: 'red' };",
    "el.setAttribute('fill', 'black');",
    "el.style.color = 'teal';",
    'const HUE = { do: 140, check: 28 }; block.setColour(HUE[kind]);',
    "block.setColour('steelblue');",
    'const def = { colour: HUE.do };',
    "block.setColour(kept ? role('kept-words') : hue);",
  ].join('\n');
  const found = colourValuesIn('src/demo/site/paint.js', scratch).map((f) => `${f.line}: ${f.what}`);
  assert.deepEqual(found, [
    '1: the colour #5b80a5',
    '2: the colour #fff',
    '3: the colour function rgb(…)',
    '6: the colour "white" for fill',
    '4: the Blockly hue 210',
    '5: the Blockly hue 330 for colour',
    '7: the colour "red" for stroke',
    '8: the colour "black" for fill',
    '9: the colour "teal" for color',
    '10: the block colour HUE[kind], no role of the sheet',
    "11: the block colour 'steelblue', no role of the sheet",
    '12: the block colour HUE.do, no role of the sheet for colour',
    "13: the block colour kept ? role('kept-words') : hue, no role of the sheet",
  ]);
  // What is not a colour: a selector, a role read from the role sheet, a colour place given none.
  const clean = [
    "$('#add').hidden = true;",
    "$('#def-title').textContent = '';",
    "block.setColour(window.pbRole('test'));",
    "block.setColour(kept ? role('kept-words') : window.pbRole.ofBlock(block.type));",
    "const def = { colour: roleOf('pb_test') };",
    'const g = `<stop style="stop-color: var(--role-run-sweep)"/>`;',
    "const h = { fill: 'none' };",
  ].join('\n');
  assert.deepEqual(colourValuesIn('src/demo/site/clean.js', clean), []);
});

test('page-words check: a table the program serves, put back in a page script, fails; a list of block definitions does not', () => {
  const served = servedTables();
  assert.ok(served.names.has('pbCommands') && served.names.has('pbBlockCatalog'), [...served.names].join());
  const scratch = [
    "window.pbCommands = [{ id: 'file.save', title: 'Save' }];",
    "const MENU = [C('file.save', 'Save'), C('view.chat', 'Chat')];",
    "const KEYS = { 'file.save': 'Ctrl+S', 'search.focus': 'Ctrl+K' };",
    "const help = 'Else: runs when the if before it did not.';",
    'globalThis.pbStyleDictionary = {};',
    "const STEPS = ['pb_line', 'pb_step'];",
    "const span = ['every', 'step time', 'test time'].includes(on);",
    "const first = { times: '3', rows: 'shoppers' };",
    "const DEFS = [{ type: 'pb_test', message0: 'test' }, { type: 'pb_flow', message0: 'flow' }];",
  ].join('\n');
  const found = servedCopiesIn('src/demo/site/copy.js', scratch, served).map((f) => `${f.line}: ${f.what}`);
  assert.deepEqual(found, [
    '4: the text of a served row ("Else: runs when the if before it did not…")',
    '1: pbCommands, a table the program serves',
    '2: an array of 2 command ids (file.save, view.chat)',
    '3: the keys of an object: 2 command ids (file.save, search.focus)',
    '5: pbStyleDictionary, a table the program serves',
    '6: an array of 2 blocks of the structures (pb_line, pb_step)',
    '7: an array of 3 moments of a whenever row (every, step time, test time)',
    '8: the keys of an object: 2 slots of a repeat block (times, rows)',
  ]);
  // One command named alone is a script using it, not a copy of the table.
  assert.deepEqual(servedCopiesIn('src/demo/site/one.js', "run('file.save');", served), []);
});

test('page-words check: the page scripts under the repository hold no colour and no served table, and the list of scripts still to move only shrinks', () => {
  const root = join(import.meta.dirname, '..');
  assert.deepEqual(pageCopies(root), []);
  const dir = mkdtempSync(join(tmpdir(), 'pb-paint-'));
  try {
    mkdirSync(join(dir, 'src', 'demo', 'site'), { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: dir });
    writeFileSync(join(dir, 'src', 'demo', 'site', 'paint.js'), "const a = '#5b80a5';\n");
    writeFileSync(join(dir, 'src', 'demo', 'site', 'moved.js'), 'const a = 1;\n');
    const found = pageCopies(dir, servedTables(), ['src/demo/site/moved.js']).map(
      (f) => `${f.file}:${f.line}: ${f.what}`,
    );
    assert.deepEqual(found, [
      'src/demo/site/moved.js:1: no colour value any more: take it off COLOURS_TO_MOVE and its open item',
      'src/demo/site/paint.js:1: the colour #5b80a5',
    ]);
    const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-page-words.ts'), dir]);
    assert.equal(r.status, 1);
    assert.match(String(r.stderr), /paint\.js:1: the colour #5b80a5/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('page-words check: a page script asks the program what an element is called', () => {
  const found = (text: string) => namersIn('src/demo/site/names.js', text).map((f) => `${f.line}: ${f.what}`);
  assert.deepEqual(found("const BY = { button: 'Button', link: 'Link', other: 'x' };"), [
    '1: roles as element types (button, link)',
  ]);
  assert.deepEqual(
    found(
      "function kindOf(el) {\n  if (el.matches('a')) return 'Link';\n  return el.big ? 'Button' : 'Text';\n}",
    ),
    ["1: a function that gives element types' names (Link, Button, Text)"],
  );
  // One type named alone, and a label beside a role that is no type's, are the script's own.
  assert.deepEqual(found("const a = { button: 'Button', link: 'https://x' }; const f = () => 'Button';"), []);
});

test('page-words check: what is asked of an index about entities is asked in one file', () => {
  const found = (text: string, file = 'src/demo/site/list.js') =>
    entityQuestionsIn(file, text).map((f) => `${f.line}: ${f.what}`);
  const what = 'SQL over the entities: ask src/dashboard/entities.ts (lib/dashboard/entities.js)';
  assert.deepEqual(
    found(
      [
        "q('SELECT DISTINCT run FROM entities WHERE kind = ?', [k]);",
        'q(`SELECT count(*) FROM runs r JOIN "entities" e ON e.run = r.id WHERE r.id IN ${ids}`);',
        'q(`SELECT * FROM runs WHERE id IN ${ids} AND id IN (SELECT run\n  from entities)`);',
        "q('SELECT e.kind FROM runs r, entities e WHERE e.run = r.id');",
        "q('SELECT run FROM ' + 'entities' + (kind ? ' WHERE kind = ?' : ''));",
        "q(`SELECT run FROM ${'entities'}`);",
      ].join('\n'),
    ),
    [1, 2, 3, 5, 6, 7].map((line) => `${line}: ${what}`),
  );
  assert.deepEqual(found("q('SELECT * FROM steps WHERE run = ?', [r.id]); say('no entities');"), []);
  // The one search filters runs by an entity; Node loads the same file.
  assert.deepEqual(found("x('SELECT run FROM entities');", 'src/dashboard/site/search.js'), []);
});

test('package check: a library the pages load is there once, in any folder and version', () => {
  const held: Record<string, string> = {
    'src/a/site/vendor/lit.js': 'lit 3 litHtmlVersions',
    'src/a/site/vendor/x.js': 'x',
    'src/b/site/app.js': 'app',
    'src/b/site/copy.js': 'x',
    'src/b/site/lit.js': 'lit 4 litHtmlVersions',
  };
  assert.deepEqual(
    vendoredTwice(Object.keys(held).reverse(), (f) => Buffer.from(held[f])),
    [
      'src/b/site/lit.js is a second copy of src/a/site/vendor/lit.js: load the one',
      'src/b/site/copy.js is a second copy of src/a/site/vendor/x.js: load the one',
    ],
  );
});

test('license expressions', () => {
  assert.ok(licenseAllowed('MIT'));
  assert.ok(licenseAllowed('(MIT OR Apache-2.0)'));
  assert.ok(licenseAllowed('MIT AND ISC'));
  assert.ok(!licenseAllowed('GPL-3.0'));
  assert.ok(!licenseAllowed('MIT AND LGPL-2.1'));
  assert.ok(!licenseAllowed(undefined));
});

test('license check ignores dev-only packages and fails on copyleft', () => {
  assert.deepEqual(checkLicenses(join(fx, 'license-ok')), []);
  assert.deepEqual(checkLicenses(join(fx, 'license-bad')), ['bad@2.0.0: GPL-3.0-only']);
  const r = spawnSync(process.execPath, [
    join(import.meta.dirname, 'check-licenses.ts'),
    join(fx, 'license-bad'),
  ]);
  assert.equal(r.status, 1);
});

test('package check: test apps, tests, fixtures, examples and scripts are never shipped', () => {
  for (const p of [
    'dist/x/TestApp.exe',
    'examples/consumer/winapp/TestApp.cs',
    'dist/steps/run.test.js',
    'dist/steps/appdialog.e2e.d.ts',
    'dist/driver-windows/fixtures/notepad.uia.json',
    'examples/consumer/README.md',
    'scripts/testkit.ts',
  ])
    assert.ok(testOnlyFile(p), p);
  for (const p of [
    'dist/steps/run.js',
    'dist/steps/run.d.ts',
    'guide/README.md',
    'README.md',
    'package.json',
  ])
    assert.equal(testOnlyFile(p), undefined, p);
});

test('package check: a shipped file importing the test kit, a test or the demo is reported', () => {
  const repo = join('r');
  const file = join(repo, 'src', 'steps', 'apps.ts');
  const text = [
    "import { freshProject } from '../../scripts/testkit.ts';",
    "import { x } from './run.test.ts';",
    "const y = await import('./appdialog.e2e.ts');",
    "import '../../examples/consumer/setup.ts';",
    "import { run } from './run.ts';",
    "import { PbError } from '../registry/index.ts';",
    "import { test } from '@playwright/test';",
    '// a comment naming examples/consumer and scripts/testkit.ts is not an import',
  ].join('\n');
  assert.deepEqual(testOnlyImports(file, text, repo), [
    '../../scripts/testkit.ts',
    './run.test.ts',
    './appdialog.e2e.ts',
    '../../examples/consumer/setup.ts',
  ]);
});

test('package check: a unit test that stands a project up with the built package is reported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-pack-'));
  try {
    // Written in two halves, so this file does not itself read as a unit test that calls it.
    const call = `const dir = ${'fresh'}${'Project'}(t, { 'package.json': '{}' });\n`;
    writeFileSync(join(dir, 'a.test.ts'), call);
    writeFileSync(join(dir, 'b.e2e.ts'), call);
    writeFileSync(join(dir, 'c.test.ts'), "const line = 'the test kit has freshProject';\n");
    assert.deepEqual(unitTestsNeedingTheBuild(dir), [join(dir, 'a.test.ts')]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a shared utility is the one place its job is done, and its page is current', (t) => {
  const src = mkdtempSync(join(tmpdir(), 'pb-shared-'));
  t.after(() => rmSync(src, { recursive: true, force: true }));
  const mod = (name: string, body: string) => {
    mkdirSync(join(src, name), { recursive: true });
    writeFileSync(join(src, name, 'index.ts'), body);
  };
  writeFileSync(
    join(src, 'modules.json'),
    JSON.stringify({
      paths: { side: 'library', deps: [], shared: { about: 'Paths.', copies: ["replaceAll('\\\\', '/')"] } },
      a: { side: 'library', deps: [] },
    }),
  );
  mod('paths', "export function toPosix(p: string) { return p.replaceAll('\\\\', '/'); }\n");
  mod('a', "export const f = (p: string) => p.replaceAll('\\\\', '/');\n");
  assert.deepEqual(checkBoundaries(src), [
    `a${sep}index.ts: does by hand what the shared utility "paths" does (replaceAll('\\\\', '/')); use paths/index.ts`,
  ]);
  assert.match(sharedUtilitiesPage(src), /## `paths`[\s\S]*Public names: `toPosix`/);
  const repo = join(import.meta.dirname, '..');
  assert.equal(
    readFileSync(join(repo, 'docs', 'reference', 'shared-utilities.md'), 'utf8'),
    sharedUtilitiesPage(join(repo, 'src')),
    'docs/reference/shared-utilities.md: run npm run backbone',
  );
});

/** What the boundary check says of one line, held against the copies a shared module of src rules out. */
function boundaryOf(t: TestContext, name: string) {
  const root = tempDir(t, 'pb-copies-of-');
  const real = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'src', 'modules.json'), 'utf8'),
  ) as Record<string, { shared?: { copies?: unknown[] } }>;
  mkdirSync(join(root, name), { recursive: true });
  mkdirSync(join(root, 'm'), { recursive: true });
  writeFileSync(join(root, name, 'index.ts'), 'export const read = 1;\n');
  writeFileSync(
    join(root, 'modules.json'),
    JSON.stringify({
      [name]: { side: 'library', deps: [], shared: { about: 'One.', copies: real[name].shared?.copies } },
      m: { side: 'library', deps: [] },
    }),
  );
  return (line: string, noCopies: Record<string, string[]> = {}) => {
    writeFileSync(join(root, 'm', 'index.ts'), `export function f(v: string) {\n  ${line}\n}\n`);
    return checkBoundaries(root, {}, noCopies);
  };
}

test('boundary check: an element named by hand is refused, whatever the step', (t) => {
  const refused = boundaryOf(t, 'steps');
  for (const line of [
    'return `the ${q(v)} Button`;',
    'return `click the ${q(v)} ${role}`;',
    'return `press "Enter" in the`, `ensure the ${JSON.stringify(v.replace(/x{2}/, \'\'))} Link is shown`;',
    'return `type "x" into`, `hover over the ${quote(nameOf({ v }))} Tab`;',
  ])
    assert.ok(refused(line).length, line);
  for (const line of ['return `call the ${q(v)} Service`;', 'return `the file ${q(v)}`;'])
    assert.deepEqual(refused(line), [], line);
});

test('boundary check: a file of the project run by hand is refused, whatever its address is called', (t) => {
  const refused = boundaryOf(t, 'registry');
  for (const line of [
    'return import(pathToFileURL(v).href);',
    'return import(`${pathToFileURL(v).href}?v=1`);',
    'return import(String(pathToFileURL(v)));',
    'const { href } = pathToFileURL(v); return later(() => import(href));',
    'return createRequire(import.meta.url)(path);',
    "return createRequire(join(cwd, 'x.js'))(own.path);",
    'return mod.default.default;',
    'return (mod.default as { default: unknown }).default;',
    'return mod.default?.default;',
  ])
    assert.ok(refused(line).length, line);
  for (const line of [
    'return later(() => import(name));',
    "return createRequire(import.meta.url)('yaml');",
    "return createRequire(base).resolve('playwright/package.json');",
    'return pathToFileURL(v).href;',
    'return row.default ?? other.default;',
  ])
    assert.deepEqual(refused(line), [], line);
});

test('boundary check: a text cut short by hand in what is told is refused', (t) => {
  const refused = boundaryOf(t, 'registry');
  for (const line of [
    'return `it shows "${v.trim().slice(0, 80)}"`;',
    'return v.length > 80 ? `${v.slice(0, 78)}…` : v;',
    'return `${v.slice(0, MOST - 1)}...`;',
    'return `${v.slice(0, MOST).trimEnd()}…`;',
    'return `got ${JSON.stringify(v)?.slice(0, 80)}`;',
    "return `they are ${v.split(' ').slice(0, 5).join(', ')}…`;",
    // By a length that has a name, and wherever it goes.
    'return { cut: true, head: text.slice(0, limit) };',
    'return { said: said.text.slice(0, MOST) };',
    'msg = msg.slice(0, 2_000);',
    'log(value.slice(0, max - 1));',
    // And of what is put together or read first.
    'what: `${t}: ${v}`.slice(0, 160),',
    "said.push(String(v.msg ?? '').slice(0, 80));",
    'return { sig, m: m.slice(0, 120) };',
  ])
    assert.ok(refused(line).length, line);
  // The short number of a commit, a day, and a text put together again are no text told short.
  for (const line of [
    'return `commit ${v.slice(0, 12)}`;',
    'return `on ${new Date().toISOString().slice(0, 10)}`;',
    'return `${v.slice(0, at)}new${v.slice(at)}`;',
    // A list, and the first words of one.
    'return rows.slice(0, limit);',
    "return words.slice(0, n).join(' ');",
  ])
    assert.deepEqual(refused(line), [], line);
});

test('boundary check: a value read by hand is refused however it is spelt', (t) => {
  const refused = boundaryOf(t, 'lexicon');
  for (const line of [
    "return v.trim() !== '' && !Number.isNaN(Number(v));",
    'return Number.isFinite(Number(v));',
    'return Number.isNaN(+v);',
    'return !Number.isNaN(Number.parseFloat(v));',
    String.raw`return /^-?\d+(\.\d+)?$/.test(v);`,
    String.raw`return /^\d+(?:\.\d*)?$/.test(v);`,
    'return Date.parse(v);',
    'return new Date(v);',
    'return new Date(String(v));',
    String.raw`return /^(\d+)\s*(s|m|h|d)$/.exec(v);`,
    String.raw`return /^(\d+)([smhd])$/.exec(v);`,
    'return { s: 1000, m: 60000, h: 3600000 };',
    'return { m: 60 * 1000 };',
    'return Number.parseFloat(v);',
    'return parseFloat(v) + 1;',
    'return +v;',
    'const n = +(v.trim());',
    'use(1, +v);',
    "return Number(v.replace(/,/g, ''));",
    "return { 'minute': 6e4 };",
    'return { kb: 1024, mb: 1024 ** 2 };',
  ])
    assert.ok(refused(line).length, line);
  for (const line of [
    'return new Date();',
    'return Number(v) + 1;',
    'return new Date(Date.now() - 60_000);',
    'return v.length + v.trim().length;',
    'let n = 1; n += v.length; return ++n;',
    'return `(+${v})`;',
  ])
    assert.deepEqual(refused(line), [], line);
  // One that reads what a program wrote is listed by its piece, which leaves the list with the line.
  assert.deepEqual(refused('return Date.parse(v);', { 'm/index.ts': ['Date.parse(v)'] }), []);
  assert.deepEqual(refused('return 1;', { 'm/index.ts': ['Date.parse(v)'] }), [
    'm/index.ts: holds no Date.parse(v) any more: take it off NO_COPIES',
  ]);
});
