// Step pictures: exact repeats are the only "no change"; a tiny change gets a tiny share; areas
// that change by themselves still count, said apart; score only keeps no picture; scoring off keeps
// pictures without scores.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { encodePng } from '../select/index.ts';
import {
  decodePicture,
  paletteCloseness,
  pct,
  processShots,
  regionDiff,
  VISUAL_DEFAULTS,
  visualLine,
} from './shots.ts';

const W = 128;
const H = 72;
function pic(dir: string, name: string, paint: (x: number, y: number) => number = () => 255): string {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = paint(x, y);
      data.set([v, v, v, 255], (y * W + x) * 4);
    }
  const f = join(dir, name);
  writeFileSync(f, encodePng({ width: W, height: H, data }));
  return f;
}

test('only the same bytes are "no change"; one changed pixel is a tiny share with its box', (t) => {
  const dir = tempDir(t, 'pb-shots-');
  const a = pic(dir, 'a.png');
  const b = pic(dir, 'b.png');
  const c = pic(dir, 'c.png', (x, y) => (x === 5 && y === 6 ? 250 : 255));
  const { rows } = processShots(dir, [{ file: a }, { file: b }, { file: c }]);
  assert.equal(rows[1]!.same, true);
  assert.equal(rows[1]!.chg, 0);
  assert.ok(rows[2]!.chg > 0 && rows[2]!.chg < 0.001);
  assert.equal(rows[2]!.same, undefined);
  assert.deepEqual(rows[2]!.boxes, [[5, 6, 1, 1]]);
  assert.equal(pct(rows[2]!.chg), 'under 0.1%');
  // Both distinct pictures are kept (exact repeats only are folded).
  assert.equal(readdirSync(join(dir, 'shots')).length, 2);
});

test('score only keeps no picture but keeps the score and the hash; scoring off keeps pictures only', (t) => {
  const dir = tempDir(t, 'pb-shots-');
  const a = pic(dir, 'a.png');
  const b = pic(dir, 'b.png', (x) => (x < 64 ? 0 : 255));
  const only = processShots(dir, [
    { file: a, keep: false },
    { file: b, keep: false },
  ]);
  assert.equal(only.rows[1]!.img, '');
  assert.ok(only.rows[1]!.chg > 0.4);
  assert.ok(only.rows[1]!.dhash);
  assert.throws(() => readdirSync(join(dir, 'shots')));
  const off = processShots(dir, [{ file: a }, { file: b }], { ...VISUAL_DEFAULTS, score: false });
  assert.equal(off.rows[1]!.unscored, true);
  assert.ok(off.rows[1]!.img);
});

test('a picture that repeats one nobody kept is kept itself, and never told as an older one', (t) => {
  const dir = tempDir(t, 'pb-shots-');
  const old = pic(dir, 'old.png', () => 90);
  const [a, b, c] = ['a.png', 'b.png', 'c.png'].map((name) => pic(dir, name));
  const { rows } = processShots(dir, [
    { file: old },
    { file: a!, keep: false },
    { file: b!, keep: false },
    { file: c! },
  ]);
  assert.deepEqual(
    rows.map((r) => [!!r.img, !!r.same]),
    [
      [true, false],
      [false, false],
      [false, true],
      [true, true],
    ],
  );
  assert.notEqual(rows[3]!.img, rows[0]!.img);
});

test('each tab and app is scored among its own pictures, in whatever order they were taken', (t) => {
  const dir = tempDir(t, 'pb-shots-');
  // A white page and a dark app, each with a clock in its corner; one line more on the page at the end.
  const clock = (ground: number, at: number) => (x: number, y: number) =>
    x < 4 && y < 4 ? (ground + 60 + 60 * at) % 256 : ground;
  const page = (n: number) => pic(dir, `page${n}.png`, clock(255, n));
  const app = (n: number) => pic(dir, `app${n}.png`, clock(0, n));
  const more = pic(dir, 'more.png', (x, y) => (y > 40 && y < 50 ? 0 : clock(255, 2)(x, y)));
  const taken: [string, string][] = [
    ['t1', page(0)],
    ['a1', app(0)],
    ['t1', page(1)],
    ['a1', app(1)],
    ['t1', page(1)],
    ['a1', app(2)],
    ['t1', page(2)],
    ['t1', more],
  ];
  const { rows, notes } = processShots(
    dir,
    taken.map(([tab, file], i) => ({ file, tab, st: i + 1 })),
  );
  const near = (x: number) => (x === 1 ? 'first' : x === 0 ? 'none' : x < 0.01 ? 'clock' : 'more');
  assert.deepEqual(
    rows.map((r) => [r.st, r.tab, near(r.chg), !!r.same]),
    [
      [1, 't1', 'first', false],
      [2, 'a1', 'first', false],
      [3, 't1', 'clock', false],
      [4, 'a1', 'clock', false],
      [5, 't1', 'none', true],
      [6, 'a1', 'clock', false],
      [7, 't1', 'clock', false],
      [8, 't1', 'more', false],
    ],
  );
  // What changes by itself is learned of each too.
  assert.deepEqual(
    notes.map((n) => n.replace(/: ignored \d+ .*/, '')),
    ['t1', 'a1'],
  );
  // The first of a tab changed nothing.
  assert.match(visualLine(rows), /^step 8 changed 1\d(\.\d)?%, step \d changed/);
  assert.doesNotMatch(visualLine(rows), /100%/);
  // A repeat of a tab is no repeat of what was on screen just before it, which another tab was.
  const turns = ['t1', 'a1', 't1', 'a1', 't1', 't1', 't1'].map((tab, i) => ({
    file: tab === 't1' ? page(0) : app(0),
    tab,
    st: i + 1,
  }));
  assert.equal(visualLine(processShots(dir, turns).rows), 'steps 6 to 7 look the same as step 5');
});

test('colour fingerprints: the same theme on another screen is close, another theme is not', (t) => {
  const dir = tempDir(t, 'pb-shots-');
  const p1 = processShots(dir, [{ file: pic(dir, 'a.png', (x) => (x < 20 ? 40 : 255)) }]).rows[0]!.pal!;
  const p2 = processShots(dir, [
    { file: pic(dir, 'b.png', (x, y) => (x < 20 || (y > 30 && y < 40 && x > 40 && x < 100) ? 40 : 255)) },
  ]).rows[0]!.pal!;
  const p3 = processShots(dir, [{ file: pic(dir, 'c.png', () => 120) }]).rows[0]!.pal!;
  assert.match(p1, /^bg:[0-7]{3};/);
  assert.ok(paletteCloseness(p1, p2) >= 0.8, `${p1} ~ ${p2}`);
  assert.ok(paletteCloseness(p1, p3) < 0.5, `${p1} vs ${p3}`);
});

test('a boxed diff names a shift, a new region, or no change outside the box', (t) => {
  const dir = tempDir(t, 'pb-region-');
  const load = (name: string, paint: (x: number, y: number) => number) =>
    decodePicture(readFileSync(pic(dir, name, paint)));
  const block = (x0: number, y0: number) => (x: number, y: number) =>
    x >= x0 && x < x0 + 24 && y >= y0 && y < y0 + 24 ? 0 : 255;
  const white = load('w.png', () => 255);
  const left = load('l.png', block(8, 8));
  const right = load('r.png', block(64, 8));
  assert.equal(regionDiff(white, white).kind, 'same');
  assert.equal(regionDiff(left, right).kind, 'shift');
  assert.equal(regionDiff(white, left).kind, 'new');
  assert.equal(regionDiff(white, left, [80, 0, 40, 70]).kind, 'same');
  assert.ok(regionDiff(white, left, [0, 0, 40, 40]).changed > 0);
});
