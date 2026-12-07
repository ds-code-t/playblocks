// The page side of the style fingerprint (batch 3, G84).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SNode } from './model.ts';
import { styleCloseness, styleFingerprint } from './style.ts';

const node = (role: string, fg: [number, number, number], bg: [number, number, number], depth = 3) =>
  ({ role, fg, bg, depth, level: 'visible' }) as unknown as SNode;

test('the same controls in the same colours give the same fingerprint; a new theme does not', () => {
  const a = styleFingerprint([
    node('button', [255, 255, 255], [0, 90, 200]),
    node('link', [0, 90, 200], [255, 255, 255]),
  ]);
  const b = styleFingerprint([
    node('link', [0, 90, 200], [255, 255, 255]),
    node('button', [255, 255, 255], [0, 90, 200]),
    node('button', [255, 255, 255], [0, 90, 200]),
  ]);
  const c = styleFingerprint([
    node('button', [0, 0, 0], [250, 200, 0]),
    node('link', [0, 90, 200], [255, 255, 255]),
  ]);
  assert.equal(a.fp, b.fp);
  assert.notEqual(a.fp, c.fp);
  assert.equal(styleCloseness(a.parts, c.parts), 0.5);
});
