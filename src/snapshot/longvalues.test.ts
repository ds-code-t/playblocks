// A long value, name or attribute: the markup keeps its beginning, the read all of it. Who asks the read is
// answered of all of it; who asks a page that was stored is told where that keeps no more, never that nothing is there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { valueMarks } from '../driver/index.ts';
import { snapshotData } from './asdata.ts';
import { snapshotChanges } from './diff.ts';
import { cssIn } from './framecss.ts';
import { holdRead } from './held.ts';
import type { SnapshotFile } from './model.ts';
import { lineOf } from './outline.ts';
import { query } from './query.ts';
import { pageWords } from './shown.ts';
import { Snapshot } from './snapshot.ts';
import { xpath } from './xpath.ts';
import { xpath3 } from './xpathfull.ts';
import '../steps/index.ts';

const LOG = 'one more line of the log, '.repeat(40);
const BOX = 'data-pb-box="0,0,400,20"';

const fileOf = (body: string): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n1" ${BOX}><body data-pb-id="n2" ${BOX}>${body}</body></html>`,
});
/** A page with a log in a field, as the markup keeps it, and as its read has it. */
const logPage = (log: string, read = true): Snapshot => {
  const marks = valueMarks(log)
    .map(([mark, value]) => ` ${mark}="${value}"`)
    .join('');
  const file = fileOf(`<textarea data-pb-id="n3" aria-label="Log" ${BOX}${marks}></textarea>`);
  return new Snapshot(read ? holdRead(file, { values: new Map([['n3', log]]), drawn: new Map() }) : file);
};

test('the words of a page have all that stands in a field', () => {
  assert.match(pageWords(logPage(`${LOG}disk full`)).text, /disk full$/);
  const secret = fileOf(`<input data-pb-id="n3" ${BOX} data-pb-secret="1" data-pb-value="******">`);
  const held = holdRead(secret, { values: new Map([['n3', 'tulip-42']]), drawn: new Map() });
  assert.equal(pageWords(new Snapshot(held)).text, '******');
});

test('a page as data has each value, name and attribute in full, and a secret as its mask', () => {
  const file = fileOf(
    `<button data-pb-id="n3" ${BOX}>${LOG}pay</button><a data-pb-id="n4" ${BOX} href="data:text/csv…" data-note="one…" data-pb-short="href data-note">x</a>
<textarea data-pb-id="n5" ${BOX} data-pb-value="one…" data-pb-value-length="1049"></textarea>
<input data-pb-id="n6" ${BOX} data-pb-secret="1" data-pb-value="******">`,
  );
  const held = holdRead(file, {
    values: new Map([
      ['n5', `${LOG}done`],
      ['n6', 'tulip-42'],
    ]),
    drawn: new Map(),
    attributes: new Map([
      [
        'n4',
        new Map([
          ['href', 'data:text/csv,Ada'],
          ['data-note', `${LOG}end`],
        ]),
      ],
    ]),
  });
  const of = (snap: Snapshot, ref: string) => snapshotData(snap).elements.find((e) => e.ref === ref)!;
  const read = new Snapshot(held);
  assert.match(of(read, 'n3').name, /pay$/);
  assert.equal(of(read, 'n4').attributes.href, 'data:text/csv,Ada');
  assert.match(of(read, 'n4').attributes['data-note']!, /end$/);
  assert.match(of(read, 'n5').value!, /done$/);
  assert.equal(of(read, 'n6').value, '******');
  // Stored, it says of each that it goes on.
  const stored = new Snapshot({ ...file });
  assert.deepEqual(
    [of(stored, 'n4').attributes['data-note'], of(stored, 'n5').value, of(stored, 'n6').value],
    ['one…', 'one…', '******'],
  );
  assert.equal(of(stored, 'n4').attributes.href, 'data:text/csv…');
  // What a line says of it, and a search, is its beginning, without the sign that it goes on.
  assert.deepEqual(
    [stored.node('n5').value, stored.node('n5').valueLength, stored.untoldValue(stored.node('n5'))],
    ['one', 1049, 'cut'],
  );
});

test('a stored page says all the words in a place, and of a long field that it cannot tell', () => {
  const rows = Array.from({ length: 30 }, (_, i) => `Order ${i}, ${i === 27 ? 'Overdue' : 'Open'}`);
  const table = fileOf(
    `<table data-pb-id="n3" ${BOX}><tbody data-pb-id="n4" ${BOX}>${rows.map((r, i) => `<tr data-pb-id="n${10 + i}" ${BOX}><td data-pb-id="n${50 + i}" ${BOX}>${r}</td></tr>`).join('')}</tbody></table>`,
  );
  assert.deepEqual(
    query(new Snapshot(table), 'the Table containing "Overdue"').map((m) => m.ref),
    ['n3'],
  );
  const ask = (snap: Snapshot, line: string) => query(snap, line).length;
  const said = `${LOG}done`;
  for (const [line, live] of [
    ['the Textbox containing "one more"', 1],
    ['the Textbox containing "done"', 1],
    ['the Textbox containing "gone"', 0],
    ['the Textbox ending with "done"', 1],
    ['the Text containing "one more"', 1],
    ['the Text containing "done"', 1],
    ['the Text containing "gone"', 0],
    ['the Element containing "done"', 1],
  ] as const) {
    assert.equal(ask(logPage(said), line), live, line);
    if (line.includes('one more')) assert.equal(ask(logPage(said, false), line), 1, line);
    else
      assert.throws(
        () => ask(logPage(said, false), line),
        /cannot tell whether .* the first 4\d\d of its 1044 letters/,
        line,
      );
  }
  // How it begins the page has: only words that go on as it does leave it open.
  for (const type of ['Textbox', 'Text', 'Element']) {
    for (const words of ['one more line', 'ONE  more']) {
      const line = `the ${type} starting with "${words}"`;
      assert.equal(ask(logPage(said, false), line), ask(logPage(said), line), line);
    }
    assert.equal(ask(logPage(said, false), `the ${type} starting with "two"`), 0, type);
    assert.throws(
      () => ask(logPage(said, false), `the ${type} starting with "${said}"`),
      /cannot tell/,
      type,
    );
  }
  const word = logPage('k'.repeat(3000), false);
  assert.throws(() => ask(word, 'the Textbox starting with "two"'), /the first 0 of its 3000 letters/);
  assert.equal(ask(word, 'the empty Textbox'), 0);
  // Another that says the words is found all the same.
  const { file } = logPage(said, false);
  const two = file.html.replace('</body>', `<input data-pb-id="n9" ${BOX} data-pb-value="all done"></body>`);
  const both = new Snapshot({ ...file, html: two });
  for (const type of ['Textbox', 'Text']) assert.equal(ask(both, `the ${type} containing "done"`), 1, type);
  // One that stands elsewhere than the line looks leaves nothing open.
  const boxes = file.html
    .replace('<textarea', `<section data-pb-id="n7" ${BOX} aria-label="Log"><textarea`)
    .replace(
      '</textarea>',
      `</textarea></section><section data-pb-id="n8" ${BOX} aria-label="Pay"><p data-pb-id="n9" ${BOX}>Paid</p></section>`,
    );
  const parts = new Snapshot({ ...file, html: boxes });
  assert.equal(ask(parts, 'the Text containing "done" in the "Pay" Section'), 0);
  assert.throws(() => ask(parts, 'the Text containing "done" in the "Log" Section'), /cannot tell/);
  // By its name, and by words no long value can be, it is found or not as any other.
  assert.equal(ask(logPage(said, false), 'the "Log" Textbox'), 1);
  assert.equal(ask(logPage(said, false), 'the "Name" Textbox'), 0);
  assert.equal(ask(logPage('short', false), 'the Textbox containing "done"'), 0);
});

const LONG_STATE = `open and on ${'and on '.repeat(80)}to error`;
test('an attribute the markup cuts is asked whole of a read, and of a stored page as far as its beginning tells', () => {
  const file = fileOf(
    `<a data-pb-id="n3" data-pb-short="href" href="data:text/csv…">CSV</a><i data-pb-id="n4" data-state="open and…" data-pb-short="data-state">x</i>
<img data-pb-id="n5" data-pb-short="src" src="data:image/png;base64…" title="data:image/png;base64,CCCC"><b data-pb-id="n6" data-state="shut">y</b><u data-pb-id="n7" data-token="…" data-pb-short="data-token">z</u>`,
  );
  const read = new Snapshot(
    holdRead(
      { ...file },
      {
        values: new Map(),
        drawn: new Map(),
        attributes: new Map([
          ['n3', new Map([['href', 'data:text/csv,Ada']])],
          ['n4', new Map([['data-state', LONG_STATE]])],
          ['n5', new Map([['src', 'data:image/png;base64,AAAA']])],
          ['n7', new Map([['data-token', `eyJ${'k'.repeat(3000)}`]])],
        ]),
      },
    ),
  );
  const stored = new Snapshot({ ...file });
  const found = (snap: Snapshot, css: string) =>
    cssIn(snap.doc, css).map((e) => e.getAttribute('data-pb-id'));
  const cannot = /cannot tell the "(?:href|src|data-state|data-token)" attribute of this <(?:a|i|u|img)>/;
  for (const [css, live, kept] of [
    ['[data-state$="error"]', ['n4'], cannot],
    ['[data-state*="on to"]', ['n4'], cannot],
    ['[data-state~="error"]', ['n4'], cannot],
    ['[data-state^="open"]', ['n4'], ['n4']],
    ['[data-state^="open and on to"]', [], cannot],
    ['[data-state^="sh"]', ['n6'], ['n6']],
    ['[data-state="shut"]', ['n6'], ['n6']],
    ['[data-state~="open"]', ['n4'], ['n4']],
    ['[data-state~="and"]', ['n4'], cannot],
    ['b[data-state$="ut"]', ['n6'], ['n6']],
    // It is longer than so few letters, whatever they are.
    ['[data-state="open and on"]', [], []],
    ['[data-state="open and"]', [], []],
    [`[data-state="${LONG_STATE}"]`, ['n4'], cannot],
    ['[data-state|="open and"]', [], cannot],
    ['[data-state|="shut"]', ['n6'], ['n6']],
    ['[href$="Ada"]', ['n3'], cannot],
    ['[href^="data:text/csv"]', ['n3'], ['n3']],
    ['[href^="data:text/csv,Ada"]', ['n3'], cannot],
    ['[href^="/orders"]', [], []],
    ['[href]', ['n3'], ['n3']],
    // One long word is kept as no more than a sign that it is there.
    ['[data-token^="eyJ"]', ['n7'], cannot],
    ['[data-token*="kk"]', ['n7'], cannot],
    ['[data-token="eyJ"]', [], []],
    ['[data-token]', ['n7'], ['n7']],
    // Of a picture written as text nobody asks its end, but what kind it is, and how it begins.
    ['[src$=".png"]', [], []],
    ['[src*="/logo"]', [], []],
    ['[src^="data:image/png"]', ['n5'], ['n5']],
    ['[src^="data:image/gif"]', [], []],
    ['[src^="data:image/png;base64,AAAA"]', ['n5'], cannot],
    ['[src="data:image/png;base64,BBBB"]', [], cannot],
  ] as [string, string[], string[] | RegExp][]) {
    assert.deepEqual(found(read, css), live, css);
    if (kept instanceof RegExp) assert.throws(() => found(stored, css), kept, css);
    else assert.deepEqual(found(stored, css), kept, css);
  }
  const refs = (by: typeof xpath, snap: Snapshot, path: string) =>
    by(snap.doc, path).map((e) => e.getAttribute('data-pb-id'));
  /** A path, and what of it a stored page answers: by itself, and by XPath 3, which reads each value it asks. */
  for (const [path, live, kept, kept3] of [
    ['//a[contains(@href, "Ada")]', ['n3'], cannot, cannot],
    ['//a[@href="/orders"]', [], [], cannot],
    ['//*[@href]', ['n3'], ['n3'], ['n3']],
    ['//*[not(@href) and @data-state]', ['n4', 'n6'], ['n4', 'n6'], ['n4', 'n6']],
    ['//i[starts-with(@data-state, "open")]', ['n4'], ['n4'], cannot],
    ['//i[starts-with(@data-state, "shut")]', [], [], cannot],
    ['//i[starts-with(@data-state, "")]', ['n4'], ['n4'], ['n4']],
    ['//i[contains(@data-state, "pen a")]', ['n4'], ['n4'], cannot],
    ['//i[contains(@data-state, "error")]', ['n4'], cannot, cannot],
    ['//i[@data-state!="shut"]', ['n4'], ['n4'], cannot],
    ['//b[@data-state="shut"]', ['n6'], ['n6'], ['n6']],
    [`//i[@*="${LONG_STATE}"]`, ['n4'], cannot, cannot],
    ['//b[@*="shut"]', ['n6'], ['n6'], ['n6']],
    ['//*[@*="shut"]', ['n6'], ['n6'], cannot],
    ['//u[starts-with(@data-token, "eyJ")]', ['n7'], cannot, cannot],
    ['//img[starts-with(@src, "data:image/png")]', ['n5'], ['n5'], ['n5']],
    ['//img[starts-with(@src, "data:image/gif")]', [], [], []],
    ['//img[starts-with(@src, "data:image/png;base64,A")]', ['n5'], cannot, cannot],
    ['//img[contains(@src, ".png")]', [], [], []],
    // Any of its attributes would do.
    ['//img[@*="data:image/png;base64,CCCC"]', ['n5'], ['n5'], cannot],
    ['//img[@*="data:image/png;base64,DDDD"]', [], cannot, cannot],
  ] as [string, string[], string[] | RegExp, string[] | RegExp][])
    for (const [by, told] of [
      [xpath, kept],
      [xpath3, kept3],
    ] as const) {
      const why = `${by.name} ${path}`;
      assert.deepEqual(refs(by, read, path), live, why);
      if (told instanceof RegExp) assert.throws(() => refs(by, stored, path), told, why);
      else assert.deepEqual(refs(by, stored, path), told, why);
    }
});

test('a line says how long a value is that it cuts, and a change past what it shows is told', () => {
  const line = (snap: Snapshot) => lineOf(snap, snap.node('n3'), { fp: false });
  assert.match(line(logPage(`${LOG}done`)), /="one more .*…" \(1044 letters\)/);
  assert.doesNotMatch(line(logPage('short')), /letters/);
  const told = (was: string, now: string) => snapshotChanges(logPage(was), logPage(now), { fp: false }).lines;
  assert.match(told(`${LOG}a`, `${LOG}a and more`)[0]!, /\(1050 letters\) \(was: .*\(1041 letters\)\)$/);
  const [one, ...rest] = told(`${LOG}done`, `${LOG}gone`);
  assert.match(one!, /^~ n3 .*\(its value changed after its first \d{3} letters\)$/);
  assert.deepEqual(rest, []);
  const [near] = told(`${LOG.slice(0, 200)}a`, `${LOG.slice(0, 200)}b`);
  assert.match(near!, /\(its value changed after its first 200 letters\)$/);
  assert.deepEqual(told(`${LOG}done`, `${LOG}done`), []);
  // Of one long word it has no beginning to count.
  const [token] = told('k'.repeat(3000), `${'k'.repeat(2999)}j`);
  assert.match(token!, /\(its value changed\)$/);
  // So is one of a long text.
  const text = (words: string) =>
    new Snapshot(fileOf(`<p data-pb-id="n3" ${BOX}>${LOG.slice(0, 100)}${words}</p>`));
  assert.match(
    snapshotChanges(text('3 left'), text('2 left'), { fp: false }).lines[0]!,
    /\(its text changed after its first 100 letters\)$/,
  );
  // And one of a name past where that is cut, wherever in the thing the words stand.
  const card = (many: number, price: string, inside = false) => {
    const words = `${LOG.slice(0, many)} ${price}`;
    return new Snapshot(
      fileOf(
        `<a data-pb-id="n3" ${BOX} href="/a">${inside ? `<p data-pb-id="n4" ${BOX}>${LOG.slice(0, many)}</p><b data-pb-id="n5" ${BOX}>${price}</b>` : words}</a>`,
      ),
    );
  };
  for (const inside of [false, true])
    for (const many of [25, 125, 300, 750]) {
      const { lines } = snapshotChanges(card(many, '$19', inside), card(many, '$29', inside), { fp: false });
      assert.equal(lines.length, 1, `${many} ${inside}: ${lines.join(' | ')}`);
      assert.match(
        lines[0]!,
        many < 200
          ? /^~ n3 link/
          : /^~ n3 link .*\(its (?:name|text) changed after its first \d{3} letters\)$/,
      );
      assert.deepEqual(snapshotChanges(card(many, '$19', inside), card(many, '$19', inside)).lines, []);
    }
});
