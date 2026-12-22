import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdsValue, maskAll, maskBegun, maskWhole } from './masking.ts';

const HARD = `P&s"7<w 0>r'd\\é/€`;
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s: string) => html(s).replace(/"/g, '&quot;');

test('a value is masked in each way a file writes it', () => {
  const ways: Record<string, string> = {
    'as it is': HARD,
    JSON: JSON.stringify(HARD).slice(1, -1),
    'JSON in JSON': JSON.stringify(JSON.stringify(HARD)).slice(1, -1).slice(2, -2),
    markup: html(HARD),
    'an attribute': attr(HARD),
    'markup in JSON': JSON.stringify(html(HARD)).slice(1, -1),
    'an address': encodeURIComponent(HARD),
    "a form's address": new URLSearchParams({ q: HARD }).toString().slice(2),
    'YAML in single quotes': HARD.replaceAll("'", "''"),
    'JSON in a script': JSON.stringify(HARD)
      .slice(1, -1)
      .replace(/[<>&]/g, (c) => `\\u00${c.charCodeAt(0).toString(16)}`),
  };
  for (const [way, text] of Object.entries(ways))
    assert.equal(maskWhole(`a ${text} b`, { value: HARD, anyCase: false }), 'a ****** b', way);
  // JSON stays JSON, whatever stands beside the value.
  const row = JSON.stringify({ a: `\\${HARD}"`, b: 'x' });
  assert.deepEqual(JSON.parse(maskWhole(row, { value: HARD, anyCase: false })), { a: '\\******"', b: 'x' });
  assert.equal(maskWhole('Hunter2 hunter2', { value: 'hunter2', anyCase: false }), 'Hunter2 ******');
  assert.equal(maskWhole('Hunter2 hunter2', { value: 'hunter2', anyCase: true }), '****** ******');
  assert.equal(maskWhole('a.b axb', { value: 'a.b', anyCase: false }), '****** axb');
});

test('how a value begins is masked, as many of its letters as stand there', () => {
  const begun = (text: string, value = 'ZQ7x-Vault9', least = 3) =>
    maskBegun(text, { value, anyCase: false, least });
  assert.equal(begun('found for ZQ7x-Va, asZQ7 and ZQ7x-Vault9!'), 'found for ******, as****** and ******!');
  assert.equal(begun('ZQ of 7'), 'ZQ of 7', 'fewer letters tell nothing');
  assert.equal(begun('Password Password1', 'Password123', 9), 'Password ******', "a word of the page's own");
  assert.equal(begun('/find/P%26s%227', HARD), '/find/******');
  assert.equal(begun('<p>P&amp;s"7&lt;</p>', HARD), '<p>******</p>');
  assert.equal(begun('abc', 'abc'), 'abc', 'the whole of it is the mask of the value');
  assert.equal(maskBegun('found ZQ7X-v', { value: 'zq7x-vault9', anyCase: true, least: 3 }), 'found ******');
  // A long one (a token of some thousand letters) costs one walk over the text.
  const token = Array.from({ length: 4000 }, (_, i) => (i * 7919).toString(36)).join('');
  const t0 = performance.now();
  assert.equal(begun(`${'word '.repeat(50_000)}${token.slice(0, 9000)} end`, token).slice(-10), '****** end');
  assert.ok(performance.now() - t0 < 1000);
});

test('white space in a value is any white space, as a page shows it and a file writes it', () => {
  const value = 'two  spaces\tand a line\nbreak';
  for (const text of [
    value,
    'two spaces and a line break',
    'two\u00a0 spaces and a line break',
    'two&nbsp; spaces and a line&#10;break',
    'two%20%20spaces%09and%20a%20line%0Abreak',
    'two++spaces+and+a+line+break',
    JSON.stringify(value).slice(1, -1),
    JSON.stringify(JSON.stringify(value)).slice(3, -3),
  ]) {
    assert.equal(maskWhole(`a ${text} b`, { value, anyCase: false }), 'a ****** b', text);
    assert.ok(holdsValue(text, { value, anyCase: false }), text);
  }
  assert.equal(maskWhole('twospaces', { value: 'two spaces', anyCase: false }), 'twospaces');
  assert.equal(maskBegun('for two spa!', { value, anyCase: false, least: 3 }), 'for ******!');
});

test('a value a tag cuts in two is masked, and the tag stays', () => {
  const m = { value: 'Sekret-W9x', anyCase: false };
  assert.equal(maskWhole('<p>Sek<b class="x">ret</b>-W9x!</p>', m), '<p>******<b class="x"></b>!</p>');
  assert.equal(maskWhole('<p>Sek<b>rat</b>-W9x</p>', m), '<p>Sek<b>rat</b>-W9x</p>');
  assert.equal(maskWhole('a < b Sekret-W9x > c', m), 'a < b ****** > c');
  assert.equal(
    maskWhole('<i>P&amp;s<b>"7&lt;w</b> 0&gt;r\'d\\é/€</i>', { value: HARD, anyCase: false }),
    '<i>******<b></b></i>',
  );
  assert.equal(maskBegun('<li><b>Sek</b>r</li>', { ...m, least: 3 }), '<li><b>******</b></li>');
  assert.equal(maskBegun('<li>S<b>ek</b>r</li>', { ...m, least: 3 }), '<li>******<b></b></li>');
  assert.equal(
    maskAll('<i>Sek<b>ret-W9x</b></i> <i>Sek</i> Sekret-W9x', [m], [{ ...m, least: 3 }]),
    '<i>******<b></b></i> <i>******</i> ******',
  );
  // A page of some megabytes costs little, whatever is masked in it.
  const page = '<li class="row"><span>Some words of a row</span></li>\n'.repeat(40_000);
  const values = Array.from({ length: 20 }, (_, i) => ({ value: `Secret-${i}-value`, anyCase: false }));
  const t0 = performance.now();
  assert.equal(maskAll(page, values, []), page);
  assert.ok(performance.now() - t0 < 1000, `${performance.now() - t0} ms`);
});

test('a value whose letters are parted by what nobody sees is masked, however a file writes that', () => {
  const m = { value: 'Sekret-W9x', anyCase: false };
  for (const [way, unseen] of Object.entries({
    'a soft hyphen': '\u00ad',
    'as markup names it': '&shy;',
    'by its number': '&#173;',
    'by its number in hex': '&#xAD;',
    'in JSON': '\\u00ad',
    'in an address': '%C2%AD',
    'a space of no width': '\u200b',
    'its name': '&ZeroWidthSpace;',
    'joiners of no width': '\u200c\u200d\u2060\ufeff',
  })) {
    const text = `Sekr${unseen}et-${unseen}${unseen}W9x`;
    assert.equal(maskWhole(`a ${text} b${unseen}c`, m), `a ****** b${unseen}c`, way);
    assert.equal(maskWhole(`<p>Se${unseen}k<b>r</b>et-W9x</p>`, m), '<p>******<b></b></p>', way);
    assert.equal(maskBegun(`for S${unseen}ekr!`, { ...m, least: 3 }), 'for ******!', way);
  }
  // Drawn text holds them as they are.
  assert.ok(holdsValue('Sekr\u00adet-W9x', m) && !holdsValue('Sekr\u00adit-W9x', m));
  // A value that holds one itself is the same value without it.
  const own = { value: 'Sekr\u00adet-W9x', anyCase: false };
  for (const text of ['Sekret-W9x', 'Sekr\u00adet-W9x', 'Se\u200bkret-W9x'])
    assert.equal(maskWhole(`a ${text} b`, own), 'a ****** b');
  // A page of some megabytes that holds them costs little.
  const page = '<li>Some long\u00adish words of a row</li>\n'.repeat(40_000);
  const values = Array.from({ length: 20 }, (_, i) => ({ value: `Secret-${i}-value`, anyCase: false }));
  const t0 = performance.now();
  assert.equal(maskAll(page, values, []), page);
  assert.ok(performance.now() - t0 < 1000, `${performance.now() - t0} ms`);
});

test('a whole reply is masked however long it is, and hundreds of values cost a line little', () => {
  const reply = JSON.stringify(Array.from({ length: 900 }, (_, i) => ({ id: i, name: `Ada "${i}" & Bo` })));
  const m = { value: reply, anyCase: false };
  assert.ok(reply.length > 30_000);
  const said = JSON.stringify({ got: reply, ok: true });
  assert.equal(maskWhole(said, m), '{"got":"******","ok":true}');
  assert.equal(maskWhole(`<p>${html(reply)}</p>`, m), '<p>******</p>');
  assert.equal(maskWhole(`<p>${html(reply).replace('Bo', '<b>B</b>o')}</p>`, m), '<p>******<b></b></p>');
  assert.ok(holdsValue(said, m) && !holdsValue(said.replace('Bo', 'Bob'), m));
  // Another reply that only begins as it does stays.
  const other = `${reply.slice(0, 20_000)}!`;
  assert.equal(maskWhole(other, m), other);
  const many = Array.from({ length: 600 }, (_, i) => ({ value: `Person ${i} & co`, anyCase: false }));
  const t0 = performance.now();
  for (let i = 0; i < 100; i++)
    assert.equal(
      maskAll('click the "Pay" Button for Person 7 & co', many, []),
      'click the "Pay" Button for ******',
    );
  assert.ok(performance.now() - t0 < 1000);
});
