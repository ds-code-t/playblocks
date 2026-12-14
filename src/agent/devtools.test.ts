import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextEmulation, parseViewport, styleLines } from './devtools.ts';

test('emulation bookkeeping names what a call replaced', () => {
  const first = nextEmulation({}, { colorScheme: 'dark', viewport: '390x844' }, false);
  assert.equal(first.replaced.colorScheme, 'default');
  assert.equal(first.now.colorScheme, 'dark');
  const next = nextEmulation(first.now, { colorScheme: 'light' }, false);
  assert.equal(next.replaced.colorScheme, 'dark');
  assert.equal(next.now.viewport, '390x844');
  const cleared = nextEmulation(next.now, {}, true);
  assert.deepEqual(cleared.now, {});
  assert.equal(cleared.replaced.colorScheme, 'light');
});

test('a viewport string carries size, pixel ratio, mobile and touch', () => {
  assert.deepEqual(parseViewport('390x844x3,mobile,touch'), {
    width: 390,
    height: 844,
    dpr: 3,
    mobile: true,
    touch: true,
  });
  assert.equal(parseViewport('1280x720').dpr, 1);
  assert.throws(() => parseViewport('wide'), /viewport/);
});

test('styles name the winning declaration, the overridden one, and a resolved variable', () => {
  const lines = styleLines(
    [{ name: 'color', value: 'var(--ink)' }],
    [
      {
        selector: '.old',
        props: [
          { name: 'color', value: 'red' },
          { name: 'margin', value: '0' },
        ],
      },
    ],
    new Map([['--ink', '#111']]),
  );
  const text = lines.join('\n');
  assert.match(text, /color: #111 \(from var\(--ink\)\) wins \(inline\)/);
  assert.match(text, /color: red overridden \(\.old\)/);
  assert.match(text, /margin: 0 wins \(\.old\)/);
  assert.ok(text.length < 2048);
});
