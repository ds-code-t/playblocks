// What an icon drawn with no name shows: its own meaning among every meaning's reference icons, none
// where it is like none of them, and neither of two it is as like.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_REFS, query, Snapshot } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';
import { useNameLists } from './query.ts';
import { NAME_NOISE, NAME_PREFIXES } from './wordsfirst.ts';

useNameLists(() => ({ clean: { prefixes: NAME_PREFIXES, noise: NAME_NOISE }, attrs: [], pictures: true }));

/** A page of buttons, each with one icon and the id given; none says what its icon is. */
const page = (icons: Record<string, string>, label = '') =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: Object.entries(icons)
      .map(([id, svg]) => `<button id="${id}"${label}>${svg}</button>`)
      .join(''),
  });
const ids = (s: Snapshot, q: string) => query(s, q).map((m) => s.node(m.ref).el.getAttribute('id'));
const icon = (means: string, lib: string) => ICON_REFS[means].find(([l]) => l === lib)![1];
const lines = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2">${body}</svg>`;

const TYPES: Record<string, string> = {
  delete: 'Delete Button',
  close: 'Close Button',
  upload: 'Upload Button',
  download: 'Download Button',
  search: 'Search Button',
  settings: 'Settings Button',
  pause: 'Pause Button',
  stop: 'Stop Button',
  print: 'Print Button',
  edit: 'Edit Button',
};

test('every reference icon is found as its own meaning and as no other', () => {
  for (const lib of ICON_REFS.menu.map(([l]) => l)) {
    const s = page(Object.fromEntries(Object.keys(ICON_REFS).map((m, i) => [`i${i}`, icon(m, lib)])));
    for (const [means, type] of Object.entries(TYPES))
      assert.deepEqual(
        ids(s, `every ${type}`),
        [`i${Object.keys(ICON_REFS).indexOf(means)}`],
        `${lib}: ${type}`,
      );
  }
});

test('another icon, or a plain shape, is no answer for the one asked for', () => {
  const others = page({ bell: icon('bell', 'material'), minus: icon('minimize', 'heroicons') });
  assert.deepEqual(ids(others, 'every Delete Button'), []);
  assert.deepEqual(ids(others, 'every Close Button'), []);
  for (const lib of ['material', 'lucide', 'bootstrap', 'phosphor'])
    assert.deepEqual(ids(page({ down: icon('download', lib) }), 'every Upload Button'), [], lib);
  const circle = page({ panel: lines('<circle cx="12" cy="12" r="9"/>') }, ' aria-label="Panel"');
  for (const type of ['Delete', 'Pause', 'Stop', 'Settings', 'Print'])
    assert.deepEqual(ids(circle, `every ${type} Button`), [], type);
  // A mark of its own inside the same frame makes another icon.
  const frame = '<rect x="4" y="4" width="16" height="16"/>';
  assert.deepEqual(ids(page({ box: lines(frame) }), 'every Stop Button'), ['box']);
  assert.deepEqual(ids(page({ plus: lines(`${frame}<path d="M12 8v8M8 12h8"/>`) }), 'every Stop Button'), []);
});

test('the same icon drawn another way is the same: moved, scaled, written short or styled', () => {
  const [, d] = /<path d="([^"]+)"/.exec(icon('delete', 'material'))!;
  const small = `<svg viewBox="-10 -10 60 60" width="16"><path d="${d}"/></svg>`;
  const cut = `<svg viewBox="0 0 24 24"><defs><clipPath id="c"><rect width="24" height="24"/></clipPath></defs><path d="${d}"/></svg>`;
  assert.deepEqual(ids(page({ small, cut }), 'every Delete Button'), ['small', 'cut']);
  // A path written short: an arc's two flags run into the number after them.
  const ring = '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2">';
  const long = `${ring}<path d="M21 12a9 9 0 1 1 -18 0a9 9 0 0 1 18 0"/><path d="M12 8v4M12 16h.01"/></svg>`;
  const short = `${ring}<path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0"/><path d="M12 8v4M12 16h.01"/></svg>`;
  const styled = long.replace(
    /fill="none" stroke="#000" stroke-width="2"/,
    'style="fill:none;stroke:#000;stroke-width:2px"',
  );
  const help = (svg: string) =>
    svg.replace('M12 8v4M12 16h.01', 'M12 17v.01M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4');
  const s = page({ long: help(long), short: help(short), styled: help(styled) });
  assert.deepEqual(ids(s, 'every Help Button'), ['long', 'short', 'styled']);
});

test('an icon as like one meaning as another is neither, unless its own name says which', () => {
  // A ring round an upright line with a gap in its middle: an i as much as an exclamation mark.
  const both = lines('<circle cx="12" cy="12" r="9"/><path d="M12 7v3.6M12 13.4v3.6"/>');
  const s = page({ x: both });
  assert.throws(() => ids(s, 'every Info Button'), /could be either "(info|error)" or "(info|error)"/);
  assert.deepEqual(ids(s, 'every Delete Button'), []);
  const named = page({ x: both.replace('<svg', '<svg class="icon-error"') });
  assert.deepEqual(ids(named, 'every Info Button'), []);
});
