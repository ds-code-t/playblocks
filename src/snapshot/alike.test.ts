// How alike two pages are: one comparison for a screen block, a clip and a Frozen Page check. The
// first tests score pages; the last ones read the library's source: a page or an element compared
// by hand anywhere else fails them.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { COVER, type Image } from '../select/index.ts';
import { howAlike, likenessChanges, likenessLine } from './alike.ts';
import type { SnapshotFile } from './model.ts';

const page = (body: string): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n0"><body data-pb-id="n1" data-pb-box="0,0,800,600">${body}</body></html>`,
});
const PAY = page(
  '<button data-pb-id="n2" data-pb-box="0,0,80,20">Pay</button><input data-pb-id="n3" aria-label="Card" data-pb-box="0,30,80,20">',
);
const PAY_CANCEL = page(
  '<button data-pb-id="n2" data-pb-box="0,0,80,20">Pay</button><input data-pb-id="n3" aria-label="Card" data-pb-box="0,30,80,20"><button data-pb-id="n4" data-pb-box="0,60,80,20">Cancel</button>',
);
const solid = (v: number): Image => ({ width: 16, height: 16, data: new Uint8Array(16 * 16 * 4).fill(v) });
const halves = (): Image => {
  const data = new Uint8Array(16 * 16 * 4).fill(255);
  for (let i = 0; i < 16 * 8 * 4; i++) data[i] = i % 4 === 3 ? 255 : 0;
  return { width: 16, height: 16, data };
};

test('the same page scores 1; a new control lowers the meaning and is named', () => {
  assert.equal(howAlike({ frame: PAY, picture: halves() }, { frame: PAY, picture: halves() }).score, 1);
  const l = howAlike({ frame: PAY }, { frame: PAY_CANCEL });
  assert.ok(l.structure! < 1 && l.score === l.structure);
  assert.equal(l.picture, undefined);
  assert.deepEqual(l.added, ['button "Cancel"']);
  assert.match(
    likenessLine(l, 'the frozen page "Pay"'),
    /^the page is 80% alike to the frozen page "Pay" \(structure 80%\)$/,
  );
  assert.equal(likenessChanges(l), '; new: button "Cancel"');
});

test('the meaning weighs seven tenths and the picture three; either alone is the whole', () => {
  const both = howAlike({ frame: PAY, picture: halves() }, { frame: PAY, picture: solid(255) });
  assert.ok(both.picture! < 0.5);
  assert.equal(both.score, 0.7 + 0.3 * both.picture!);
  const picture = howAlike({ picture: halves() }, { picture: solid(255) });
  assert.equal(picture.structure, undefined);
  assert.equal(picture.score, picture.picture);
  assert.equal(howAlike({}, {}).score, 0);
});

test('a page kept without its secrets is alike to one that shows them, or others, in their place', () => {
  const form = (key: string, more = '') =>
    page(
      `<button data-pb-id="n2" data-pb-box="0,0,80,20">Copy ${key} now, ${'which is long '.repeat(6)}</button><input data-pb-id="n3" aria-label="Token ${key}" data-pb-box="0,30,80,20"><button data-pb-id="n4" data-pb-box="0,60,80,20">Drop${more}</button>`,
    );
  const reads = (kept: string, name: string) => {
    const [before, after] = kept.split('*');
    return after !== undefined && name.startsWith(before) && name.endsWith(after);
  };
  for (const now of [form('Kv7-abc'), form('another-one-9'), form('*')]) {
    assert.equal(howAlike({ frame: form('*') }, { frame: now }, reads).score, 1);
    assert.equal(howAlike({ frame: now }, { frame: form('*') }, reads).score, 1);
  }
  const other = howAlike({ frame: form('*') }, { frame: form('Kv7-abc', ' it') }, reads);
  assert.deepEqual([other.missing, other.added], [['button "Drop"'], ['button "Drop it"']]);
  assert.ok(howAlike({ frame: form('*') }, { frame: form('Kv7-abc') }).score < 0.5);
  // One covered whole says nothing: the meaning alone tells.
  const covered: Image = {
    ...halves(),
    data: new Uint8Array(16 * 16 * 4).map((_, i) => COVER[i % 4]),
  };
  const l = howAlike({ frame: PAY, picture: covered }, { frame: PAY, picture: halves() });
  assert.deepEqual([l.score, l.picture], [1, undefined]);
});

// ---------- the guard: one "how alike", one "same element" ----------

/** Where a picture comparison may be called: the module that makes it, and the one comparison's module. */
const PICTURE_COMPARISONS: Record<string, string[]> = {
  ssim: ['select', 'snapshot'],
  hamming: ['records', 'snapshot'],
  paletteCloseness: ['records', 'snapshot'],
};
const PICTURE_CALL = new RegExp(`\\b(${Object.keys(PICTURE_COMPARISONS).join('|')})\\s*\\(`, 'g');
/** Two elements compared by hand: what one was kept as and what another is, tag for tag. */
const SAME_BY_HAND = /\b([\w$]+)\.tag\s*[!=]==?\s*([\w$]+)\.tag\b/g;
/**
 * Files that still find an element again by a comparison of their own, each with what takes it away.
 * The test fails once a file here no longer holds one, so the list only shrinks.
 */
const SAME_LEFT: Record<string, string> = {};

/** Each line of a library file that compares pages or elements by hand. */
function byHand(file: string, module: string, text: string): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    const picture = [...line.matchAll(PICTURE_CALL)].some(
      (m) => !PICTURE_COMPARISONS[m[1]].includes(module) && !/function\s+$/.test(line.slice(0, m.index)),
    );
    const same = module !== 'snapshot' && [...line.matchAll(SAME_BY_HAND)].some((m) => m[1] !== m[2]);
    if (picture || same) out.push(`${file}:${i + 1}: ${line.trim().slice(0, 80)}`);
  });
  return out;
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name === 'fixtures') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.ts$/.test(e.name) && !/\.(test|e2e)\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

test('no library code compares two pages or two elements by hand: only howAlike and the identity check do', () => {
  const root = join(import.meta.dirname, '..', '..');
  const modules = JSON.parse(readFileSync(join(root, 'src', 'modules.json'), 'utf8')) as Record<
    string,
    { side: string }
  >;
  const stray: string[] = [];
  const left = new Set<string>();
  for (const [name, info] of Object.entries(modules)) {
    if (name === '$root' || info.side !== 'library') continue;
    for (const p of sourceFiles(join(root, 'src', name))) {
      const file = relative(root, p).split(sep).join('/');
      const found = byHand(file, name, readFileSync(p, 'utf8'));
      if (file in SAME_LEFT) {
        if (found.length) left.add(file);
      } else stray.push(...found);
    }
  }
  assert.deepEqual(
    stray,
    [],
    'two pages are compared by howAlike (src/snapshot/alike.ts), two elements by the identity check (identityOf and replay, sameOf in src/snapshot/same.ts)',
  );
  assert.deepEqual(
    [...left].sort(),
    Object.keys(SAME_LEFT).sort(),
    'a file in SAME_LEFT that compares by hand no more leaves the list',
  );
});

test('the source check sees a page or an element compared by hand', () => {
  const sample = [
    'const score = ssim(decodePng(saved), now);',
    'const close = 1 - hamming(a.ph, b.ph) / 64;',
    'const same = was.tag === now.tag && (was.id ? was.id === now.id : was.text === now.text);',
    'export function ssim(template: Image, candidate: Image): number {',
    '// was.tag === now.tag in a comment',
    'if (a.tag === a.tag) n++;',
  ].join('\n');
  assert.deepEqual(
    byHand('src/x/y.ts', 'steps', sample).map((l) => Number(l.split(':')[1])),
    [1, 2, 3],
  );
  assert.deepEqual(byHand('src/select/pixels.ts', 'select', sample.split('\n')[3]), []);
});
