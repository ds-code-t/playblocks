// A phrase's look comes from the grammar (2026-12-17, Dan: no second copy of the grammar's logic in
// the editor): a verb carrying `quiet` is drawn muted, a word carrying `repeats` in the loop colour,
// and an action knows the type it acts on. A project's own words carry the same tags.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { stepEngine } from './core.ts';
import { readPieces } from '../backbone/index.ts';

const looks = (dir: string, line: string) => {
  const r = readPieces(stepEngine(dir), line);
  assert.ok(r.ok, JSON.stringify(r));
  return r.pieces.phrases.map((p) => p.look ?? {});
};

test("each phrase's look is read from the grammar, a project's own words included", (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'grammar.json': JSON.stringify({
      words: [
        {
          key: 'nudge',
          kind: 'verb',
          tags: ['quiet'],
          uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
          about: 'Nudges it.',
          example: 'nudge the "Save" Button',
        },
      ],
    }),
  });
  assert.deepEqual(looks(dir, 'save "a" as "b"'), [{ quiet: true }]);
  assert.deepEqual(looks(dir, 'click every "Save" Buttons'), [{ actsOn: 'Button' }]);
  assert.deepEqual(looks(dir, 'nudge the "Save" Button'), [{ quiet: true, actsOn: 'Button' }]);
  assert.deepEqual(looks(dir, 'until the "Next" Button is disabled, click it'), [{ loop: true }, {}]);
  assert.deepEqual(looks(dir, 'for every Row:'), [{ loop: true }]);
  assert.deepEqual(looks(dir, 'whenever the page loads, log "x"'), [{ loop: true }]);
  assert.deepEqual(looks(dir, 'if the "Next" Button is disabled, click it'), [{}, {}]);
});
