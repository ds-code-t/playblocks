// The number a browser says that a field or a bar holds has a point, whatever the locale: a step reads it as a
// person of the locale writes it, a gesture goes by it as it is, and an app's control says its own as it shows.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { uiaToMarkup } from '../driver-windows/index.ts';
import { useLocale } from '../lexicon/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { asTaken } from './datefields.ts';
import { lookOf, readOn, seenOf } from './seen.ts';

afterEach(() => useLocale(() => ({})));

const COMMA = () => ({ decimalMark: ',' as const });
const viewport = { width: 800, height: 600 };
const on = (html: string, kind: 'browser' | 'desktop' = 'browser') =>
  new Snapshot({ v: 1, kind, viewport, html });

/** What a step reads of the element a frame holds, and what a gesture on it goes by. */
function told(snap: Snapshot, role: string) {
  const n = snap.nodes.find((x) => x.role === role)!;
  return { read: String(readOn(snap, n).value), held: seenOf(snap, n).value, raw: lookOf(n, snap).value };
}

test('a number of the page is read with the decimal mark of the locale, and given as it is', () => {
  const PAGES: [string, string, string, string][] = [
    ['spinbutton', '<input type="number" data-pb-value="1.234">', '1.234', '1,234'],
    ['slider', '<input type="range" data-pb-value="-0.5">', '-0.5', '-0,5'],
    ['slider', '<div role="slider" aria-valuenow="1.5e-7"></div>', '1.5e-7', '1,5e-7'],
    ['meter', '<meter value="0.125"></meter>', '0.125', '0,125'],
    ['progressbar', '<progress value=".5"></progress>', '.5', ',5'],
    ['spinbutton', '<div role="spinbutton" aria-valuenow="1.234"></div>', '1.234', '1,234'],
    // Its digits are those it has: a zero in front, more than a number holds.
    ['spinbutton', '<input type="number" data-pb-value="007.50">', '007.50', '007,50'],
    [
      'spinbutton',
      '<input type="number" data-pb-value="12345678901234567.25">',
      '12345678901234567.25',
      '12345678901234567,25',
    ],
    // What is no such number, or is written by the page as a person reads it.
    ['spinbutton', '<input type="number" data-pb-value="12">', '12', '12'],
    ['spinbutton', '<input type="number" data-pb-value="">', '', ''],
    ['spinbutton', '<input role="spinbutton" aria-valuenow="1.234" data-pb-value="1.234">', '1.234', '1.234'],
    ['textbox', '<input data-pb-value="1.234">', '1.234', '1.234'],
    ['textbox', '<textarea data-pb-value="1.234">1.234</textarea>', '1.234', '1.234'],
    ['combobox', '<select data-pb-value="1.234"><option selected>1.234</option></select>', '1.234', '1.234'],
  ];
  for (const [role, html, raw, written] of PAGES) {
    useLocale(() => ({}));
    assert.deepEqual(told(on(html), role), { read: raw, held: raw, raw }, `${html} with no locale`);
    useLocale(COMMA);
    assert.deepEqual(told(on(html), role), { read: written, held: written, raw }, html);
  }
  // What a page writes for a person beside its number is told as it is.
  const words = '<div role="spinbutton" aria-valuenow="1.5" aria-valuetext="1.5 stars"></div>';
  assert.equal(told(on(words), 'spinbutton').read, '1.5 stars');
});

test("an app's number is what its window shows, read and typed as it stands", () => {
  const { html } = uiaToMarkup({
    runtimeId: '1',
    type: 'Window',
    name: 'Orders',
    rect: [0, 0, 800, 600],
    children: [{ runtimeId: '2', type: 'Spinner', name: 'Weight', value: '1.234', rect: [10, 10, 100, 20] }],
  });
  const snap = on(html, 'desktop');
  const n = snap.nodes.find((x) => x.role === 'spinbutton')!;
  useLocale(COMMA);
  assert.deepEqual(told(snap, 'spinbutton'), { read: '1.234', held: '1.234', raw: '1.234' });
  assert.equal(asTaken('1,5', lookOf(n, snap)), '1,5');
  const field = on('<input type="number" data-pb-value="">');
  assert.equal(asTaken('1,5', lookOf(field.nodes.find((x) => x.role === 'spinbutton')!, field)), '1.5');
});
