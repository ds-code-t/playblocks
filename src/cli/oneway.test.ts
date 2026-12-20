// One way in. A step sentence reaches what runs it or shows it only as the grammar's reading of the
// line, bound into a plan: a line the grammar does not read is refused by every way in that takes a
// sentence, each with the reader's own reason, and nothing else is asked what the line could mean.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { read } from '../backbone/index.ts';
import { parseSentence, pb, runOnDriver, runSentence, stepEngine } from '../steps/index.ts';
import { main } from './index.ts';

/** Lines that follow no rule of the grammar: an unknown first word, and known words in no order the grammar has. */
const UNREAD = ['wiggle the "Zed" widget', 'the "Save" Button click'];

/** What the reader says of a line it does not read. */
const reasonOf = (line: string): string => {
  const r = read(stepEngine(), line);
  assert.equal(r.ok, false, line);
  return r.ok ? '' : r.message;
};

/** The one message: the line, then the reader's reason. */
const unread = (line: string) => `cannot read "${line}": ${reasonOf(line)}`;

/** The message a call fails with. */
const failure = async (run: () => unknown): Promise<string> => {
  try {
    await run();
  } catch (e) {
    return (e as Error).message;
  }
  return '(it did not fail)';
};

test("a line the grammar does not read is refused by every way in, each with the reader's reason", async (t) => {
  const cwd = tempDir(t, 'pb-oneway-');
  writeFileSync(join(cwd, 'package.json'), '{ "name": "x", "type": "module" }\n');
  const cli = (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  for (const line of UNREAD) {
    const said = unread(line);
    // The library: a plan is asked for, a step is run in a test and on a page, and a step is run on
    // a driver, which is how the `step` operation runs a sentence on a session.
    assert.equal(await failure(() => parseSentence(line)), said);
    assert.equal(await failure(() => pb(line)), said);
    assert.equal(await failure(() => runSentence({} as never, line)), said);
    assert.equal(await failure(() => runOnDriver({} as never, line)), said);
    // `parse`.
    const parsed = await cli('parse', line);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.err?.msg, said);
    // `check` over a spec that holds the line.
    writeFileSync(
      join(cwd, 'a.spec.ts'),
      `import { pb, test } from 'playblocks';\ntest('t', async () => {\n  await pb(${JSON.stringify(line)});\n});\n`,
    );
    const problems = (await cli('check', 'a.spec.ts')).items as { line: number; problem: string }[];
    assert.deepEqual(
      problems.map((p) => `${p.line}: ${p.problem}`),
      [`3: ${said}`],
    );
    // The Workbench's read: the spec as blocks keeps the line as text with the reason, and the
    // editor's own question about a line gets the reader's reason.
    const [model] = (await cli('spec.open', 'a.spec.ts')).items as { blocks: unknown[] }[];
    const invalid: string[] = [];
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') {
        const o = x as { sentence?: string; invalid?: string };
        if (o.sentence === line && o.invalid) invalid.push(o.invalid);
        Object.values(o).forEach(walk);
      }
    };
    walk(model);
    assert.deepEqual(invalid, [said]);
    const [asked] = (await cli('sentence.read', line)).items as { ok: boolean; message: string }[];
    assert.equal(asked.ok, false);
    assert.equal(asked.message, reasonOf(line));
    // The hints say the same of it, and nothing else.
    const hints = (await cli('hints', line)).items as { message: string }[];
    assert.equal(hints.length, 1);
    assert.ok(hints[0].message.endsWith(said), hints[0].message);
  }
});

test('a plan comes from the binder alone: the same line gives the same plan from every way in', async (t) => {
  const cwd = tempDir(t, 'pb-oneway-');
  writeFileSync(join(cwd, 'package.json'), '{ "name": "x", "type": "module" }\n');
  const line = 'click the "Save" Button, then ensure the "Saved" Text is displayed';
  const plan = parseSentence(line);
  const [raw] = (await main(['parse', line, '--verbose'], { out: () => {}, cwd, env: {} })).items as {
    actions: unknown;
  }[];
  assert.deepEqual(JSON.parse(JSON.stringify(raw.actions)), JSON.parse(JSON.stringify(plan.actions)));
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    `import { pb, test } from 'playblocks';\ntest('t', async () => {\n  await pb(${JSON.stringify(line)});\n});\n`,
  );
  const [model] = (await main(['spec.open', 'a.spec.ts'], { out: () => {}, cwd, env: {} }))
    .items as unknown[];
  const found: unknown[] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as { sentence?: string; phrase?: { actions: unknown } };
      if (o.sentence === line && o.phrase) found.push(o.phrase.actions);
      Object.values(o).forEach(walk);
    }
  };
  walk(model);
  assert.equal(found.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(found[0])), JSON.parse(JSON.stringify(plan.actions)));
});
