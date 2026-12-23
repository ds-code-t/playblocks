// A CSS selector asked of a kept page: what it says of the moment is what the capture marked, by Chrome's
// own rules (each row here is what Chrome 159 answers), and what the page as kept cannot say is refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { select } from '../select/index.ts';
import { Snapshot, snapshotBackend } from './index.ts';

const page = new Snapshot({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<body>
    <label id="mail" class="toggle"><input id="off" type="checkbox" checked data-pb-checked="false">Mail</label>
    <label id="post" class="toggle"><input id="on" type="checkbox" data-pb-checked="true">Post</label>
    <input id="partly" type="checkbox" checked data-pb-checked="mixed">
    <select id="size"><option id="small">S</option><option id="large" selected>L</option></select>
    <select id="none"><option id="first">S</option></select>
    <fieldset id="closed" disabled>
      <legend><button id="help">Help</button></legend><legend><button id="more">More</button></legend>
      <button id="pay">Pay</button>
      <div><input id="card"><select id="kind"><option id="visa">V</option></select>
        <fieldset id="inner"><legend><input id="deep"></legend></fieldset></div>
    </fieldset>
    <select id="shut" disabled><optgroup id="group"><option id="one">1</option></optgroup></select>
    <select id="part"><optgroup id="gone" disabled><option id="two">2</option></optgroup></select>
    <div id="form"><input id="typed" data-pb-focused="1" data-pb-ring="1" required><input id="secret" type="hidden" required></div>
    <p id="here" online one-way="yes">Ada</p><p id="said" title=":checked [onclick] :hover">x</p>
  </body>`,
});
const found = (css: string): string[] =>
  select(snapshotBackend(page, { mode: 'full' }), `css=${css}`).nodes.map(
    (n) => (n as unknown as { el: Element }).el.id,
  );

test('a selector asks what is ticked, chosen, off and in focus now, as a browser does', () => {
  const rows: [string, string[]][] = [
    [':checked', ['on', 'large']],
    ['.toggle:has(input:checked)', ['post']],
    ['.toggle:not(:has(:checked))', ['mail']],
    ['INPUT:CHECKED', ['on']],
    ['option:checked', ['large']],
    [':focus', ['typed']],
    ['input:focus-within, div:focus-within', ['form', 'typed']],
    [':focus-visible', ['typed']],
    // Asked of a neighbour, as of what is inside.
    ['label:has(+ label > :checked)', ['mail']],
    ['label:has(~ :disabled)', ['mail', 'post']],
    ['label:has(+ :not(input))', ['mail']],
    ['select:has(+ fieldset :disabled)', ['none', 'kind']],
    ['button:disabled', ['more', 'pay']],
    ['button:enabled', ['help']],
    ['fieldset:disabled', ['closed', 'inner']],
    ['input:disabled', ['card', 'deep']],
    [':is(option, optgroup):disabled', ['visa', 'group', 'one', 'gone', 'two']],
    ['option:enabled', ['small', 'large', 'first']],
    ['input:required', ['typed']],
    ['input[type="hidden"]:optional', ['secret']],
    // Words in a text are no part of the selector, nor is a letter written with a backslash.
    ['[title=":checked [onclick] :hover"]', ['said']],
    ["[title*=':hover']", ['said']],
    ['.a\\:checked', []],
    // An attribute of the page's own that begins as one for a script does.
    ['p[online][one-way="yes"]', ['here']],
  ];
  for (const [css, ids] of rows) assert.deepEqual(found(css), ids, css);
  // What the mouse pressed has the focus, and no ring.
  const pressed = page.file.html.replace(' data-pb-ring="1"', '');
  const after = snapshotBackend(new Snapshot({ ...page.file, html: pressed }), { mode: 'full' });
  assert.equal(select(after, 'css=:focus').nodes.length, 1);
  assert.equal(select(after, 'css=:focus-visible').nodes.length, 0);
});

test('what a page as it is kept cannot say is refused, and never answered with nothing', () => {
  const rows: [string, RegExp][] = [
    ['.row:hover', /^:hover cannot be asked of a page as it is kept: it does not hold where the mouse is$/],
    ['a:not(:visited)', /^:visited cannot be asked/],
    ['button:ACTIVE', /^:active cannot be asked/],
    ['input:read-only', /^:read-only cannot be asked .*the state `read-only`$/],
    ['td[onclick]', /^\[onclick\] cannot be asked .*leaves out what is for the page's scripts alone$/],
    ['script[nonce="a"]', /^\[nonce\] cannot be asked/],
  ];
  for (const [css, why] of rows) assert.throws(() => found(css), { message: why }, css);
  // A mark of PlayBlocks' own may be asked: its own definitions do.
  assert.deepEqual(found('[data-pb-focused]'), ['typed']);
  assert.throws(() => found('li::before'), {
    message: 'bad CSS selector: ::before is no element of the page',
  });
  for (const path of [
    '//td[@onclick]',
    'xpath3=//td[matches(@onclick, "x")]',
    'xpath3=//td[attribute::onclick]',
  ])
    assert.throws(
      () => select(snapshotBackend(page), path),
      { message: /onclick cannot be asked of a page as it is kept/ },
      path,
    );
  assert.deepEqual(select(snapshotBackend(page), '//td[. = "@onclick"]').nodes, []);
});
