// The plan names its actions by the grammar's own words: every word a runner, a writer
// or a reader of a plan compares an action's word with is a word of the shipped grammar, a
// template that opens a structure, or `group`, the one name the plan adds. A name of the runner's
// own has nowhere to stand.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { TEMPLATES, WORDS } from '../backbone/index.ts';
import { parseSentence, word } from './grammar.ts';

const KNOWN = new Set<string>([
  'group',
  ...WORDS.flatMap((w) => [w.key, ...Object.values(w.forms ?? {}), ...(w.aliases ?? []).map((x) => x.text)]),
  ...TEMPLATES.map((t) => t.id),
]);

/** The case labels at the first level of each `switch (….word)` and of the switch on what a phrase does. */
function caseLabels(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/switch \((?:\w+\.word|doing)\) \{/g)) {
    let depth = 0;
    let i = m.index + m[0].length - 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
      else if (depth === 1 && src.startsWith('case ', i)) {
        const label = /^case '([^']+)':/.exec(src.slice(i));
        if (label) out.push(label[1]);
      }
    }
  }
  return out;
}

/** Every source file of a folder at any depth, the page scripts included (never a vendored one). */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory())
      return e.name === 'vendor' || e.name === 'fixtures' ? [] : sources(join(dir, e.name));
    return /\.(ts|js)$/.test(e.name) && !/\.(test|e2e)\.ts$/.test(e.name) ? [join(dir, e.name)] : [];
  });
const FILES = ['src/steps', 'src/workbench', 'src/agent', 'src/dashboard'].flatMap(sources);

test("every word a plan's action is compared with is a word of the grammar", () => {
  const bad: string[] = [];
  for (const file of FILES) {
    const src = readFileSync(file, 'utf8');
    const said = [
      ...[...src.matchAll(/(?<!typeof \S*)\.word\s*[!=]==\s*'([^']+)'/g)].map((m) => m[1]),
      ...[...src.matchAll(/\bword\('([^']+)'\)/g)].map((m) => m[1]),
      ...caseLabels(src),
    ];
    for (const w of said) if (!KNOWN.has(w)) bad.push(`${file}: "${w}"`);
  }
  assert.deepEqual(bad, []);
});

test("the check reads the page scripts, where a runner's own name would be compared with a word too", () => {
  assert.ok(FILES.some((f) => /src.workbench.site.app\.js$/.test(f)));
  assert.ok(FILES.some((f) => /src.dashboard.site.app\.js$/.test(f)));
  assert.deepEqual(
    caseLabels("switch (a.word) { case 'overwrite': break; }").filter((w) => !KNOWN.has(w)),
    ['overwrite'],
  );
});

test('a name the grammar lacks cannot be made a word', () => {
  assert.throws(() => word('dblclick'), /no word of the grammar/);
  assert.equal(word('double-click'), 'double-click');
});

test('the plan keeps the word read, for verbs and for the structures around them', () => {
  const words = (line: string) => parseSentence(line).actions.map((a) => a.word);
  assert.deepEqual(words('double-click the "Report" Row'), ['double-click']);
  assert.deepEqual(words('dismiss the "Saved" Toast'), ['dismiss']);
  assert.deepEqual(words('set the "Name" Textbox to "Ada"'), ['set']);
  assert.deepEqual(words('enter "hi"'), ['enter']);
  const [g] = parseSentence('if the "Save" Button is visible then click it').actions;
  assert.deepEqual([g.word, ...(g.group ?? []).map((a) => a.word)], ['group', 'if', 'click']);
});
