import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineFor } from './prove.ts';
import { EXAMPLES } from './examples.ts';
import { read } from './engine.ts';
import { lineText, type Piece, piecesOf, readPieces } from './pieces.ts';

const engine = engineFor();
const cut = (line: string) => {
  const r = readPieces(engine, line);
  assert.ok(r.ok, `${line} reads`);
  return r.pieces;
};
const show = (p: Piece): string =>
  p.t === 'word'
    ? p.joint
      ? `<${p.text}>`
      : `[${p.text}]`
    : p.t === 'value'
      ? `«${p.text}»`
      : `{${p.q.parts ? [p.q.det, p.q.pos, p.q.name, p.q.type].filter(Boolean).join('|') : p.q.head}${p.q.filters
          .map((f) => `+${f.word}${show(f.obj)}${f.rest}`)
          .join('')}}`;

test('every example line is given back exactly by its pieces', () => {
  for (const ex of EXAMPLES) {
    const r = read(engine, ex.text);
    if (!r.ok) continue;
    assert.equal(lineText(piecesOf(ex.text, r.reading)), ex.text);
  }
});

test('an action: the verb, a value and a query with its head by part', () => {
  const l = cut('enter "Ada" into the 2nd "Name" Textbox');
  assert.equal(l.phrases.length, 1);
  assert.equal(l.phrases[0].kind, 'do');
  assert.equal(l.phrases[0].pieces.map(show).join(''), '[enter ]«"Ada"»[ into ]{the|2nd|"Name"|Textbox}');
});

test('a query keeps the parts clipped onto it', () => {
  const l = cut('click the last "View" Button in the "Orders" Table');
  assert.equal(
    l.phrases[0].pieces.map(show).join(''),
    '[click ]{the|last|"View"|Button+ in {the|"Orders"|Table}}',
  );
});

test('a check: the subject, the joint and what it is compared with', () => {
  const l = cut('ensure {{total}} equals "10"');
  assert.equal(l.phrases[0].kind, 'check');
  assert.equal(l.phrases[0].pieces.map(show).join(''), '[ensure ]«{{total}}»< equals >«"10"»');
});

test('an inline if, its else and the joins between the phrases', () => {
  const l = cut('if the "A" Text is visible, save "open" as "state", else save "closed" as "state"');
  assert.deepEqual(
    l.phrases.map((p) => p.kind),
    ['if', 'do', 'else', 'do'],
  );
  assert.deepEqual(l.joins, [', ', ', ', ' ']);
  assert.equal(l.phrases[0].pieces.map(show).join(''), '[if ]{the|"A"|Text}< is visible>');
});

test('a colon after the if: the tail holds it, so the nested steps are the C', () => {
  const l = cut('if the "A" Text is visible then:');
  assert.equal(l.phrases.length, 1);
  assert.equal(l.tail, ' then:');
  assert.equal(cut('in the 2nd Row:').tail, ':');
});

test('a setting a line names is told apart in its piece, quotes and all, so its name can be picked', () => {
  const settings = (line: string) => {
    const l = cut(line);
    assert.equal(lineText(l), line);
    return l.phrases.flatMap((p) => p.pieces.flatMap((x) => (x.t === 'query' ? [x.q.setting] : [])));
  };
  assert.deepEqual(settings(`set the "waitTime" setting to 5, then clear the 'level' setting`), [
    '"waitTime"',
    "'level'",
  ]);
  assert.deepEqual(settings('ensure the "Name" Textbox is visible'), [undefined]);
});
