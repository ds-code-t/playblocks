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
    `<button data-pb-id="n3" ${BOX}>${LOG}pay</button><a data-pb-id="n4" ${BOX} href="data:…" data-note="one" data-pb-short="href data-note">x</a>
<textarea data-pb-id="n5" ${BOX} data-pb-value="one" data-pb-value-length="1049"></textarea>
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
  ] as const) {
    assert.equal(ask(logPage(said), line), live, line);
    if (line.includes('one more')) assert.equal(ask(logPage(said, false), line), 1, line);
    else
      assert.throws(
        () => ask(logPage(said, false), line),
        /cannot tell whether .* of its 1044 letters/,
        line,
      );
  }
  // Another that says the words is found all the same.
  const { file } = logPage(said, false);
  const two = file.html.replace('</body>', `<input data-pb-id="n9" ${BOX} data-pb-value="all done"></body>`);
  assert.equal(ask(new Snapshot({ ...file, html: two }), 'the Textbox containing "done"'), 1);
  // By its name, and by words no long value can be, it is found or not as any other.
  assert.equal(ask(logPage(said, false), 'the "Log" Textbox'), 1);
  assert.equal(ask(logPage(said, false), 'the "Name" Textbox'), 0);
  assert.equal(ask(logPage('short', false), 'the Textbox containing "done"'), 0);
});

test('an attribute the markup cuts is asked whole of a read, and of a stored page as far as its beginning tells', () => {
  const file = fileOf(
    `<a data-pb-id="n3" data-pb-short="href" href="data:…">CSV</a><i data-pb-id="n4" data-state="open and" data-pb-short="data-state">x</i>
<img data-pb-id="n5" data-pb-short="src" src="data:…"><b data-pb-id="n6" data-state="shut">y</b>`,
  );
  const read = new Snapshot(
    holdRead(
      { ...file },
      {
        values: new Map(),
        drawn: new Map(),
        attributes: new Map([
          ['n3', new Map([['href', 'data:text/csv,Ada']])],
          ['n4', new Map([['data-state', 'open and on to error']])],
          ['n5', new Map([['src', 'data:image/png;base64,AAAA']])],
        ]),
      },
    ),
  );
  const stored = new Snapshot({ ...file });
  const found = (snap: Snapshot, css: string) =>
    cssIn(snap.doc, css).map((e) => e.getAttribute('data-pb-id'));
  const cannot = /cannot tell the "(?:href|data-state)" attribute of this <[ai]>/;
  for (const [css, live, kept] of [
    ['[data-state$="error"]', ['n4'], cannot],
    ['[data-state*="on to"]', ['n4'], cannot],
    ['[data-state~="error"]', ['n4'], cannot],
    ['[data-state="open and on"]', [], cannot],
    ['[data-state^="open"]', ['n4'], ['n4']],
    ['[data-state^="sh"]', ['n6'], ['n6']],
    ['[data-state="shut"]', ['n6'], ['n6']],
    ['[data-state~="open"]', ['n4'], ['n4']],
    ['[data-state~="and"]', ['n4'], cannot],
    ['b[data-state$="ut"]', ['n6'], ['n6']],
    ['[href$="Ada"]', ['n3'], cannot],
    ['[href^="data:text/csv"]', ['n3'], cannot],
    ['[href^="/orders"]', [], []],
    ['[href]', ['n3'], ['n3']],
    // Of a picture written as text nobody asks its end.
    ['[src$=".png"]', [], []],
    ['[src^="data:image/png"]', ['n5'], []],
  ] as [string, string[], string[] | RegExp][]) {
    assert.deepEqual(found(read, css), live, css);
    if (kept instanceof RegExp) assert.throws(() => found(stored, css), kept, css);
    else assert.deepEqual(found(stored, css), kept, css);
  }
  const paths = [xpath, xpath3];
  for (const by of paths) {
    const refs = (snap: Snapshot, path: string) =>
      by(snap.doc, path).map((e) => e.getAttribute('data-pb-id'));
    assert.deepEqual(refs(read, '//a[contains(@href, "Ada")]'), ['n3'], by.name);
    assert.deepEqual(refs(read, '//*[@*="open and on to error"]'), ['n4'], by.name);
    assert.throws(() => refs(stored, '//a[contains(@href, "Ada")]'), cannot, by.name);
    assert.deepEqual(refs(stored, '//b[@data-state="shut"]'), ['n6'], by.name);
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
  // So is one of a long text.
  const text = (words: string) =>
    new Snapshot(fileOf(`<p data-pb-id="n3" ${BOX}>${LOG.slice(0, 100)}${words}</p>`));
  assert.match(
    snapshotChanges(text('3 left'), text('2 left'), { fp: false }).lines[0]!,
    /\(its text changed after its first 100 letters\)$/,
  );
});
