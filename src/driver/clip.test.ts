// What a style cuts away whole: the shapes that leave nothing to paint, and those that leave something.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipsAll } from './index.ts';

test('a clip that leaves nothing to paint is told from one that leaves something', () => {
  const cut = (clip?: string, path?: string) => clipsAll(clip, path);
  for (const path of [
    'inset(50%)',
    'inset(100% 0% 0%)',
    'inset(0px 100% 0px 0px)',
    'inset(0px 30% 0px 70% round 4px)',
    'circle(0px at 50% 50%)',
    'polygon(0px 0px, 0px 0px, 0px 0px)',
    'polygon(evenodd, 0px 0px, 100% 0px, 50% 0px)',
  ])
    assert.equal(cut(undefined, path), true, path);
  for (const path of [
    'none',
    'inset(10%)',
    // Half of a picture beside its other half.
    'inset(0px 50% 0px 0px)',
    'inset(60% 20px 0px)',
    // A bar filled in part, some of five stars; a rounding is no side.
    'inset(0px 60% 0px 30px)',
    'inset(0% round 100%)',
    'circle(40%)',
    'polygon(0px 0px, 100% 0px, 50% 100%)',
    'polygon(calc(10px + 1%) 0px, 100% 0px, 50% 100%)',
    'url("#shape")',
  ])
    assert.equal(cut(undefined, path), false, path);
  assert.deepEqual(
    [cut('rect(0px, 0px, 0px, 0px)'), cut('rect(0px, 9px, 9px, 0px)'), cut('auto')],
    [true, false, false],
  );
});
