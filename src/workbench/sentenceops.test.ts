// The operations behind the step blocks: a line cut into its blocks by the grammar, with the reason
// when it does not read, and a new test file to start from.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { flow, getWorkerScope, resetScopes, runInScope, Scope } from '../data/index.ts';
import { pb } from '../steps/index.ts';
import { sentenceRead, specNew } from './ops.ts';

const ctxOf = (cwd: string) => ({ cwd }) as never;
type Read = {
  ok: boolean;
  message?: string;
  unknown?: string;
  pieces?: { phrases: { kind: string }[]; tail: string };
};

test('sentence.read cuts each line into its phrases, and says why a line does not read', async (t) => {
  const dir = tempDir(t, 'pb-sent-');
  const [inline, colon, guarded, bad, plainColon, unknown] = (await sentenceRead.run(
    {
      lines: [
        'if the "A" Text is visible, click the "B" Button, else click the "C" Button',
        'if the "A" Text is visible then:',
        'if "{{plan}}" equals "Pro" then save "p" as "picked":',
        'click the the Button',
        'click the "View" Button:',
        'ensure the "Case" Row is frobbed',
      ],
    },
    ctxOf(dir),
  )) as Read[];
  assert.deepEqual(
    inline.pieces?.phrases.map((p) => p.kind),
    ['if', 'do', 'else', 'do'],
  );
  assert.equal(colon.pieces?.tail, ' then:');
  // A colon after a phrase an inline if guards reads: the nested steps stand under the condition.
  assert.equal(guarded.ok, true);
  assert.equal(bad.ok, false);
  assert.match(String(bad.message), /cannot stand here/);
  // A stop at a word the grammar does not know names that word; a known word in a wrong place does not.
  assert.equal(bad.unknown, undefined);
  assert.deepEqual([unknown.ok, unknown.unknown], [false, 'frobbed']);
  // What a line means is checked too: a colon after a plain action has nothing to hold.
  assert.equal(plainColon.ok, false);
  assert.match(String(plainColon.message), /a colon goes after a phrase that finds something/);
});

test('sentence.read reads with the grammar of the project it is asked in', async (t) => {
  const dir = tempDir(t, 'pb-sent-');
  defineIn(dir, 'state', 'archived', { about: 'Moved to the archive.', meaning: { shows: '.gone' } });
  const [read] = (await sentenceRead.run(
    { lines: ['ensure the "Case 7" Row is archived'] },
    ctxOf(dir),
  )) as Read[];
  assert.equal(read.ok, true, read.message);
});

test('what may fill an input of several kinds is what a run of the flow takes, each once', async (t) => {
  const cwd = tempDir(t, 'pb-fills-');
  const offers = async (kind: string) =>
    (await main(['sentence.fills', kind], { out: () => {}, cwd, env: {} })).items as {
      group: string;
      text: string;
    }[];
  assert.deepEqual(
    (await offers('text/number')).map((x) => x.text),
    ['"Ada Lovelace"', '"42" number', '"-3.5" number', '"1,234.50" number'],
  );
  // One that a tag takes as it came is no number: the offer under a type is of that type.
  const orders = (await offers('@orderable')).map((x) => x.text);
  assert.ok(orders.includes('"42" number') && !orders.includes('"42"'), orders.join());
  assert.ok(orders.includes('"$12.50"'), orders.join());
  assert.ok((await offers('size/text')).some((x) => x.text === '"2 MB" size'));
  for (const kind of ['date', 'Row/date', 'red/text', '@dated', '@orderable', '@sized', 'size/text']) {
    const all = await offers(kind);
    assert.equal(new Set(all.map((x) => x.text)).size, all.length, kind);
    assert.ok(all.some((x) => x.group === 'values'));
    flow('Fill', { inputs: { x: { kind } } }, async () => {});
    for (const { text } of all.filter((x) => x.group !== 'things')) {
      resetScopes();
      await runInScope(new Scope('test', 'a test', getWorkerScope()), () =>
        pb(`run "Fill" passing "x" set to ${text}`),
      );
    }
  }
});

test('spec.new makes a test file named after its title, and never writes over one', (t) => {
  const dir = tempDir(t, 'pb-new-');
  const r = specNew.run({ name: 'Sign in with a coupon' }, ctxOf(dir)) as { file: string };
  assert.equal(r.file, 'tests/sign-in-with-a-coupon.spec.ts');
  const text = readFileSync(join(dir, r.file), 'utf8');
  assert.match(text, /^import \{ pb, test \} from 'playblocks';/);
  assert.match(text, /test\('Sign in with a coupon', async \(\) => \{/);
  assert.throws(() => specNew.run({ name: 'Sign in with a coupon' }, ctxOf(dir)), /exists already/);
  assert.throws(() => specNew.run({ name: '  ' }, ctxOf(dir)), /needs a name/);
  assert.ok(!existsSync(join(dir, 'tests/-.spec.ts')));
});
