// G175: the `it` reach check over a spec file's real nesting.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itReachProblems, specSteps } from './specnest.ts';

const SPEC = `import { pb, test } from 'playblocks';
test('x', async () => {
  // pb('commented out:', ...) is not a step
  await pb('click the "Save" Button');
  await pb('for every Row containing "Done":', async () => {
    await pb('click it');
    await pb("ensure it is visible", { timeout: 5 });
  });
  await pb('repeat 3 times:', async () => {
    await pb('click it');
    await pb('click the "Next" Button, then ensure it is enabled');
  });
  await pb(\`in the "Orders" Table:\`, async () => {
    await pb('for every Row:', async () => {
      await pb('select it');
    });
  });
});`;

test('the tree of pb() calls follows the callbacks they are written in', () => {
  const roots = specSteps(SPEC);
  assert.deepEqual(
    roots.map((r) => [r.sentence, r.children.map((c) => c.sentence)]),
    [
      ['click the "Save" Button', []],
      ['for every Row containing "Done":', ['click it', 'ensure it is visible']],
      ['repeat 3 times:', ['click it', 'click the "Next" Button, then ensure it is enabled']],
      ['in the "Orders" Table:', ['for every Row:']],
    ],
  );
  assert.equal(roots[3].children[0].children[0].sentence, 'select it');
  assert.equal(roots[2].children[0].line, 10);
});

test('it under a subjectless header is a save-time error, with its line; under a subject it reaches', () => {
  const bad = itReachProblems(SPEC);
  assert.equal(bad.length, 1);
  assert.equal(bad[0].line, 10);
  assert.match(bad[0].problem, /save-time error: "it" has nothing to point at/);
  assert.match(bad[0].problem, /the parent is "repeat 3 times:"/);
});
