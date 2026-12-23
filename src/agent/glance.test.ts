// The glance over stored pages: what shouts and how it ranks, what came and went, the controls, and
// the comparison with a baseline. Markup is written as a capture writes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../steps/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { ATTENTION_RULES, type AttentionFlag, withProjectRules } from './attention.ts';
import { type GlanceFacts, glance, look } from './glance.ts';

/** A page: `#n7` on a tag is its ref, `@x,y,w,h` its box, `!` a click handler, `~r,g,b` its colour. */
function page(body: string, meta: { url?: string; title?: string; doc?: string } = {}): Snapshot {
  let auto = 1000;
  const html = `<html #${meta.doc ?? 'n1'} @0,0,800,600><body @0,0,800,600>${body}</body></html>`
    .replace(/<([a-z][\w-]*)( #(n\d+))?/g, (_m, tag: string, _h, ref?: string) => {
      return `<${tag} data-pb-id="${ref ?? `n${++auto}`}"`;
    })
    .replace(/ @([\d.,]+)/g, ' data-pb-box="$1"')
    .replace(/ ~([\d,]+)/g, ' data-pb-fg="$1"')
    .replace(/ !(?=[ >/])/g, ' data-pb-click="1"');
  return new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html,
    meta: { url: meta.url ?? 'http://shop.test/checkout', title: meta.title ?? 'Checkout' },
  });
}
const told = (f: Partial<GlanceFacts> & { now: Snapshot }) =>
  glance({ rules: ATTENTION_RULES, lines: 40, ...f });

const PAY = '<button #n7 @10,100,80,20>Pay</button>';
const MSG = (text: string, colour = '0,0,0') => `<p #n8 @10,140,300,20 ~${colour}>${text}</p>`;

test('a new red text that says it failed shouts first, a spinner that went says the page is ready, then the controls', () => {
  const lines = told({
    before: page(
      `${PAY}<div #n9 role="progressbar" aria-label="Loading" @10,200,100,20>Loading</div>${MSG('')}`,
    ),
    now: page(`<button #n7 disabled @10,100,80,20>Pay</button>${MSG('Card declined', '198,40,40')}`),
    step: 4,
    acted: { ref: 'n7', box: '10,100,80,20' },
  });
  assert.deepEqual(lines, [
    'page: Checkout, step 4, acted on n7 [10,100,80,20]',
    '! new n8 text "Card declined" turned red (error) since last step',
    '- gone n9 progressbar "Loading" since last step: page ready',
    '~ changed n7 button "Pay" [disabled] since last step (was: button "Pay")',
  ]);
});

test('the words and the look rank a text: red alone warns, beside an invalid field it is an error; "no errors" is quiet', () => {
  const said = (text: string, colour?: string, field = '') =>
    told({ before: page(MSG('')), now: page(`${field}${MSG(text, colour)}`) }).filter((l) => /^[!+]/.test(l));
  assert.deepEqual(said('Your order was placed'), [
    '! new n8 text "Your order was placed" (success) since last step',
  ]);
  assert.deepEqual(said('Unsaved changes'), ['! new n8 text "Unsaved changes" (warning) since last step']);
  assert.deepEqual(said('Please wait'), ['! new n8 text "Please wait" (info) since last step']);
  assert.deepEqual(said('Balance: 12', '200,0,0'), [
    '! new n8 text "Balance: 12" turned red (warning) since last step',
  ]);
  const field = '<input #n3 aria-invalid="true" aria-label="Zip" @10,10,80,20>';
  assert.match(said('Five digits', '200,0,0', field).join('\n'), /"Five digits" turned red \(error\)/);
  // A text that says there is none of it is quiet, wherever it says so.
  for (const none of [
    'No errors found',
    'Errors: 0',
    'Failed (0), passed (12)',
    'Validation passed without any errors',
    'No errors were found and nothing failed',
    'Warnings: none',
  ])
    assert.deepEqual(said(none), [`+ new n8 text "${none}" since last step`]);
  for (const some of ['Errors: 2', 'Error 0x80004005', 'No, it failed', 'Errors 0.5%'])
    assert.deepEqual(said(some), [`! new n8 text "${some}" (error) since last step`]);
});

test('a text that only turns red is told, with the words it had; another shade, or red as before, is not', () => {
  const said = (was: string, now: string, field = '') =>
    told({
      before: page(MSG('Balance 12 dollars', was)),
      now: page(`${field}${MSG('Balance 12 dollars', now)}`),
      controls: 'never',
    }).slice(1);
  assert.deepEqual(said('0,0,0', '200,0,0'), [
    '! changed n8 text "Balance 12 dollars" turned red (warning) since last step',
  ]);
  const field = '<input #n3 aria-invalid="true" aria-label="Zip" @10,10,80,20>';
  assert.match(said('90,90,90', '200,0,0', field)[0]!, /turned red \(error\)/);
  assert.deepEqual(said('200,0,0', '190,0,0'), []);
  assert.deepEqual(said('200,0,0', '0,0,0'), []);
});

test('what changed says to wait while the control is off, something loads or a text is under way, until an answer comes', () => {
  const button = (words: string, off = '') => `<button #n7 ${off} @10,100,80,20>${words}</button>`;
  const waits = (now: string, before = button('Pay')) =>
    look({
      rules: ATTENTION_RULES,
      lines: 40,
      before: page(before + MSG('')),
      now: page(now),
      acted: { ref: 'n7' },
    }).waits;
  assert.equal(waits(button('Pay', 'disabled') + MSG('')), true);
  assert.equal(waits(button('Pay', 'aria-busy="true"') + MSG('')), true);
  assert.equal(waits(button('Paying...') + MSG('')), true);
  assert.equal(waits(button('Pay') + MSG('Please wait')), true);
  assert.equal(
    waits(`${button('Pay')}${MSG('')}<i #n9 role="progressbar" aria-label="Loading" @10,200,20,20></i>`),
    true,
  );
  // Its words gave way to a drawn ring.
  assert.equal(waits(`<button #n7 @10,100,80,20><i #n9 @40,104,12,12></i></button>${MSG('')}`), true);
  // The answer is there, or nothing says to wait.
  assert.equal(waits(button('Pay', 'disabled') + MSG('Card declined')), false);
  assert.equal(waits(button('Pay') + MSG('12 rows')), false);
  assert.equal(waits(button('Pay', 'disabled') + MSG('12 rows'), button('Pay', 'disabled')), false);
});

test('a page nothing was told of yet: what stands on it is there, what came since is new, and it says where it is from', () => {
  const alert = '<p #n5 role="alert" @10,10,200,20>Not saved</p>';
  const before = page(PAY + alert + MSG(''));
  const from = page('', { title: 'Cart', url: 'http://shop.test/cart', doc: 'n500' });
  const now = page(PAY + alert + MSG('Card declined'));
  assert.deepEqual(told({ before, now, untold: true, from }), [
    'page: Checkout (new page, from "Cart")',
    '! new n8 text "Card declined" (error) since last step',
    '! there n5 alert "Not saved" (error)',
    'n7 button "Pay"',
  ]);
  const f = { rules: ATTENTION_RULES, lines: 40, before, untold: true, from };
  // What was there all along is no answer: the page is still waited for.
  assert.equal(look({ ...f, now: before }).changed, false);
  assert.equal(look({ ...f, now }).changed, true);
  // With no page before it at all.
  assert.ok(told({ now }).includes('! there n5 alert "Not saved" (error)'));
});

test('nothing changed is one line, and a check that is told whole lists the controls', () => {
  const now = page(PAY);
  assert.deepEqual(told({ before: page(PAY), now }), ['page: Checkout: nothing changed']);
  assert.deepEqual(
    told({ before: page(MSG('Hello')), now: page(MSG('Bye') + PAY), controls: 'never' }).length,
    3,
  );
  assert.deepEqual(told({ before: page(PAY), now, controls: 'always' }), [
    'page: Checkout',
    'n7 button "Pay"',
  ]);
});

test('a new row is one line, and a text that only moved has none', () => {
  const row = (n: number, y: number, words: string[]) =>
    `<tr #n${n} @0,${y},400,20>${words.map((w, i) => `<td #n${n + 1 + i} @${i * 100},${y},100,20>${w}</td>`).join('')}</tr>`;
  const table = (rows: string) =>
    page(`<table #n20 @0,0,400,200><tbody #n21 @0,0,400,200>${rows}</tbody></table>`);
  const lines = told({
    before: table(row(30, 20, ['1041', 'Ava', 'Sent'])),
    now: table(row(40, 20, ['1042', 'Bo', 'On hold']) + row(30, 40, ['1041', 'Ava', 'Sent'])),
  });
  assert.deepEqual(lines, ['page: Checkout', '+ new n40 row "1042 Bo On hold" since last step']);
});

test('a long text and a long value that change past what a line shows are told', () => {
  const words = 'one more line of the log, '.repeat(8);
  const at = (text: string, value: string) =>
    page(
      `<p #n8 @10,140,300,20>${words}${text}</p><textarea #n9 aria-label="Log" @10,200,300,60 data-pb-value="${words}${value}"></textarea>`,
    );
  const lines = told({ before: at('3 left', 'one'), now: at('2 left', 'two') });
  assert.match(
    lines[1]!,
    /^~ changed n8 text "one more .*…" since last step \(its text changed after its first 208 letters\)$/,
  );
  assert.match(
    lines[2]!,
    /^~ changed n9 .* \(211 letters\) since last step \(its value changed after its first 208 letters\)$/,
  );
  assert.equal(
    told({ before: at('3 left', 'one'), now: at('3 left', 'one') }).filter((l) => /^~/.test(l)).length,
    0,
  );
});

test('while something modal lies over the page, the controls are its own; what a script alone reaches is counted', () => {
  const lines = told({
    before: page(PAY),
    now: page(
      `<button #n7 @10,100,80,20 data-pb-hit="0" data-pb-cover="n50">Pay</button>
       <a #n6 href="/x" style="display:none" data-pb-display="none">Never</a>
       <div #n50 role="dialog" aria-label="Cookies" data-pb-modal="1" data-pb-top="1" @0,0,800,300>
         <button #n51 @10,200,80,20>Accept</button></div>`,
    ),
  });
  assert.equal(lines[1], '! new n50 dialog "Cookies" (warning) since last step');
  assert.equal(lines[2], 'n51 button "Accept"');
  assert.match(lines[3]!, /^1 more control behind it/);
  assert.equal(lines.length, 4);
});

test('a page with no control says what there is to ask for: its table and its list, else its text', () => {
  const rows = Array.from(
    { length: 12 },
    (_, i) =>
      `<tr @0,${40 + i * 20},400,20><td @0,${40 + i * 20},100,20>${1040 + i}</td><td @100,${40 + i * 20},100,20>Sent</td></tr>`,
  ).join('');
  const table = `<table #n20 aria-label="Orders" @0,20,400,260><tr @0,20,400,20><th @0,20,100,20>Order</th><th @100,20,100,20>State</th></tr>${rows}</table>`;
  const list = '<ul #n40 @0,300,300,60><li @0,300,300,20>Bread</li><li @0,320,300,20>Milk</li></ul>';
  const asked = (body: string, more: Partial<GlanceFacts> = {}) =>
    told({ now: page(body), controls: 'always', ...more }).slice(1);
  assert.deepEqual(asked(list + table), [
    `n20 table "Orders" of 12 rows (find 'the Row containing "…"')`,
    `n40 list of 2 items (find 'the List Item containing "…"')`,
  ]);
  // Of a finished run's page, in the operation that reads it.
  assert.deepEqual(asked(table, { find: 'snapshot.query snap:r1.st4' }), [
    `n20 table "Orders" of 12 rows (snapshot.query snap:r1.st4 'the Row containing "…"')`,
  ]);
  assert.deepEqual(asked('<h1 @0,0,300,30>Thanks</h1><p @0,40,300,20>See you soon</p>'), [
    'no controls, 2 lines of text (snap)',
  ]);
  assert.deepEqual(asked(''), ['nothing on it that a person can see']);
  // Told on a page not seen before, not again after each step on it.
  const orders = page(table);
  assert.equal(told({ now: orders }).length, 2);
  assert.equal(told({ before: page(table), now: page(table + MSG('Sent')) }).length, 2);
  // With a control on it, the controls are what it tells.
  assert.deepEqual(asked(table + PAY), ['n7 button "Pay"']);
});

test('on another page the first line says so, and a word shouts only where its look agrees', () => {
  const lines = told({
    before: page(PAY),
    now: page(
      `<h1 #n60 @0,0,300,30>Thanks for shopping</h1><p #n61 @0,40,300,20>Errors are rare</p>
       <p #n62 class="alert-error" ~200,0,0 @0,80,300,20>Payment failed</p>${PAY}`,
      { doc: 'n59', title: 'Done' },
    ),
  });
  assert.deepEqual(lines, [
    'page: Done (new page, from "Checkout")',
    '! new n62 text "Payment failed" turned red (error) since last step',
    'n7 button "Pay"',
  ]);
});

test('what came up and went while a check waited is told', () => {
  const quiet = page(PAY);
  const toast = page(`${PAY}<div #n70 role="status" @500,10,200,30>Saved</div>`);
  const lines = told({ before: quiet, between: [quiet, toast, page(PAY)], now: page(PAY) });
  assert.deepEqual(lines, [
    'page: Checkout',
    '! came and went n70 status "Saved" (success) while the step waited',
  ]);
});

test('rows of the event stream rank with the page: an error the step started, then one the background did', () => {
  const flag = (seq: number, cause?: string): AttentionFlag => ({
    ptr: `watch:${seq}`,
    reason: 'a request failed',
    code: 'failed-request',
    rank: 'error',
    row: {
      seq,
      at: '',
      kind: 'net',
      sub: 'failed',
      method: 'POST',
      url: `http://shop.test/p${seq}`,
      ...(cause ? { cause } : {}),
    },
  });
  const lines = told({
    before: page(MSG('')),
    now: page(MSG('Order placed')),
    flags: [flag(1, 'background'), flag(2, 'step'), flag(3)],
  });
  assert.deepEqual(lines.slice(1, 5), [
    '! new watch:2 a request failed: POST /p2 (error) started by the step',
    '! new watch:3 a request failed: POST /p3 (error) during the step',
    '! new watch:1 a request failed: POST /p1 (error) in the background',
    '! new n8 text "Order placed" (success) since last step',
  ]);
});

test('ten lines shout, then how many more; the whole stays within its lines', () => {
  const many = Array.from(
    { length: 14 },
    (_, i) => `<p #n${100 + i} @0,${i * 20},300,18>Row ${i + 1} failed</p>`,
  ).join('');
  const buttons = Array.from(
    { length: 40 },
    (_, i) => `<button #n${200 + i} @400,${i * 14},80,12>B${i}</button>`,
  );
  const lines = told({ before: page(''), now: page(many + buttons.join('')), lines: 30 });
  assert.equal(lines.filter((l) => l.startsWith('!')).length, 10);
  assert.equal(lines[11], '… 4 more that shout');
  assert.equal(lines.length, 30);
  assert.match(lines.at(-1)!, /^… \d+ more controls \(snap lists them all\)$/);
});

test('against the baseline: a success that is missing, a control in another state; never a date or an order number', () => {
  const side = (msg: string, extra = '', button = '<button #n7 id="pay" @10,100,80,20>Pay</button>') =>
    page(
      `<h1 id="day" @0,0,300,20>Friday 12 June</h1>${button}${extra}<p #n8 id="msg" @10,140,300,20>${msg}</p>`,
    );
  const met = side('');
  const pass = side('Order 1042 placed', '<a id="receipt" href="/r" @10,300,80,20>Receipt</a>');
  const now = page(
    `<h1 id="day" @0,0,300,20>Monday 15 June</h1>
     <button #n7 id="pay" disabled @10,100,80,20>Pay</button><p #n8 id="msg" @10,140,300,20></p>`,
  );
  const baseline = {
    said: 'the last 2 passes',
    pages: [
      { before: met, page: pass, texts: [] },
      { before: met, page: pass, texts: [] },
    ],
  };
  assert.deepEqual(told({ before: now, now, baseline }), [
    'page: Checkout',
    '! missing text "Order 1042 placed" (success) baseline: shown at this step in the last 2 passes',
    '~ changed n7 button "Pay" [disabled] baseline: not disabled at this step in the last 2 passes',
    '- missing link "Receipt" baseline: there at this step in the last 2 passes',
  ]);
  // One pass had neither the receipt nor the message: neither is missed.
  const mixed = {
    said: 'the last 2 passes',
    pages: [
      { before: met, page: pass, texts: [] },
      { before: met, page: met, texts: [] },
    ],
  };
  assert.deepEqual(told({ before: now, now, baseline: mixed }), [
    'page: Checkout',
    '~ changed n7 button "Pay" [disabled] baseline: not disabled at this step in the last 2 passes',
  ]);
  // A run that kept no page has the words that came up.
  const words = { said: 'the last pass', pages: [{ texts: ['Cart Pay Order 7 placed', 'Order 7 placed'] }] };
  assert.deepEqual(told({ before: now, now, baseline: words }).slice(1), [
    '! missing "Order 7 placed" (success) baseline: shown at this step in the last pass',
  ]);
  // Another page altogether is said once, and nothing on it is compared.
  const away = page('<h1>Sign in</h1>', { url: 'http://shop.test/login', title: 'Sign in' });
  const elsewhere = { said: 'the golden run', pages: [{ before: met, page: pass, texts: [] }] };
  assert.deepEqual(told({ before: away, now: away, baseline: elsewhere }).slice(1), [
    '! another page (error) baseline: "Checkout" at this step in the golden run',
  ]);
});

test('beside the golden run, what the last passes show another of each time is not missing', () => {
  const shop = (row: string, extra = '') =>
    page(`${PAY}<table @0,200,400,40><tr @0,200,400,20><td @0,200,100,20>${row}</td>
      <td @100,200,100,20><button data-testid="open-${row}" @100,200,60,20>Open</button></td></tr></table>${extra}`);
  const help = '<a id="help" href="/help" @10,300,80,20>Help</a>';
  const side = (...runs: Snapshot[]) => ({
    said: 'the golden run',
    pages: runs.map((p) => ({ page: p, texts: [] })),
  });
  const missing = (baseline: Parameters<typeof told>[0]['baseline']) =>
    told({ now: shop('999'), before: shop('999'), baseline }).filter((l) => l.startsWith('- missing'));
  const against = (...runs: Snapshot[]) => missing(side(...runs));
  const golden = shop('101', help);
  assert.deepEqual(against(golden, shop('102', help), shop('103', help)), [
    '- missing link "Help" baseline: there at this step in the golden run',
  ]);
  assert.deepEqual(against(golden, shop('102')), []);
  // No other pass kept its page: nothing says that the rows are others each time.
  assert.deepEqual(missing({ ...side(golden), shoutsAlone: true }), []);
});

test('a project adds a rule of its own for the page, and one that asks for nothing is refused', () => {
  const { rules, problems } = withProjectRules(ATTENTION_RULES, [
    {
      key: 'stock',
      parts: { rank: 'warning', reason: 'stock runs low', page: { words: ['only a few left'] } },
    },
  ]);
  assert.deepEqual(problems, []);
  const lines = told({ before: page(MSG('')), now: page(MSG('Only a few left')), rules });
  assert.equal(lines[1], '! new n8 text "Only a few left" (warning) since last step');
  assert.match(
    withProjectRules(ATTENTION_RULES, [{ key: 'x', parts: { reason: 'r' } }]).problems.join(),
    /x: a rule needs when\.kind .* or page/,
  );
  assert.match(
    withProjectRules(ATTENTION_RULES, [{ key: 'x', parts: { reason: 'r', page: {} } }]).problems.join(),
    /x: page is one of roles, over, thing, words, turned/,
  );
});
