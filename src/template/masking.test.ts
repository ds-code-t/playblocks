import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginningOf, type Begun, holdsValue, maskAll, maskCut, maskWhole } from './masking.ts';

/** A text with how one value begins masked. */
const maskBegun = (text: string, begun: Begun) => maskAll(text, [], [begun]);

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

test('a value is masked in a pattern and three texts deep in quotes, and each way of a letter counts by itself', () => {
  const mask = (text: string, value: string) => maskWhole(text, { value, anyCase: false });
  const value = 'a.b*c+d?e^f$g{h}i(j)k|l[m]n';
  const pattern = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.equal(mask(`is no /${pattern}/`, value), 'is no /******/');
  assert.equal(mask(JSON.stringify(`is no /${pattern}/`), value), '"is no /******/"');
  let deep = 'dom\\user "x"';
  for (let i = 0; i < 3; i++) deep = JSON.stringify(deep).slice(1, -1);
  assert.equal(mask(`at ${deep}.`, 'dom\\user "x"'), 'at ******.');
  assert.equal(mask('https://shop.test/dom/user?a', 'dom\\user'), 'https://shop.test/******?a');
  for (const [c, ways] of Object.entries({
    '\u00e9': ['\u00e9', '&#233;', '\\u00e9', '%C3%A9'],
    "'": ["'", "''", '&apos;', '&#39;', "\\'", '%27'],
    '/': ['/', '\\/', '%2F'],
    ' ': [' ', '&nbsp;', '\\u0020', '\\u00a0', '%C2%A0', '%20', '+', '\u00a0'],
  }))
    for (const way of ways) assert.equal(mask(`(Kv7${way}abc)`, `Kv7${c}abc`), '(******)', way);
  for (const way of ['&zwnj;', '&zwj;', '&NoBreak;', '&shy;', '&ZeroWidthSpace;'])
    assert.equal(mask(`(Kv7${way}abc)`, 'Kv7abc'), '(******)', way);
  // What nobody sees is no white space too: a run of it, of 30 or of thousands, is read once.
  for (const many of [30, 3000]) {
    const marks = `Vqltz${'\ufeff'.repeat(many)}.`;
    const t0 = performance.now();
    assert.equal(
      maskAll(`${marks}<b>Vqltz xumbr</b>`, [{ value: 'Vqltz xumbr', anyCase: false }], []),
      `${marks}<b>******</b>`,
    );
    assert.ok(performance.now() - t0 < 1000, `${performance.now() - t0} ms`);
  }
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
  for (const [text, want] of [
    ['Card 4539 148 of', 'Card ****** of'],
    ['Card 4539-1488 03, 4 left', 'Card ******, 4 left'],
    ['/check?card=4539%201488&n=9', '/check?card=******&n=9'],
    ['4539&nbsp;1488', '******'],
  ])
    assert.equal(begun(text, '4539148803436467'), want, 'a long one in groups');
  assert.equal(begun('for tr4v q9z', 'tr4v-q9zk-2mw7'), 'for ******', 'with other signs than its own');
  for (const [text, want] of [
    ['tr4v quite, tr4v q9 of, tr4v q.', '****** quite, ****** of, ******.'],
    ['tr4v q9zk 2mwx', '****** 2mwx'],
    ['<b>tr4v</b> <b>q9</b>', '<b>******</b><b></b>'],
    ['<i>tr4v</i><i>q9</i><i>quite</i>', '<i>******</i><i></i><i>quite</i>'],
  ])
    assert.equal(
      begun(text, 'tr4v-q9zk-2mw7'),
      want,
      'a group ends where a word does, and a tag may part two',
    );
  assert.equal(begun('hun ter', 'hunter'), '****** ter', 'a word is in no groups');
  // In groups of two its first three letters stand in none together.
  for (const [text, value, want] of [
    ['is S7 MD, S7-MD-4S and S7 MD 4S Q2!', 'S7MD4SQ2', 'is ******, ****** and ******!'],
    ['is S7 M of S7 May', 'S7MD4SQ2', 'is S7 M of S7 May'],
    ['is S7 MDX, S7 MD-4SX', 'S7MD4SQ2', 'is S7 MDX, ******-4SX'],
    ['XS7 MD, S7 MD4 but, S7, MD', 'S7MD4SQ2', 'XS7 MD, ****** but, S7, MD'],
    ['<i>S7</i><i>MD</i> /a?k=S7%20MD%204S', 'S7MD4SQ2', '<i>******</i><i></i> /a?k=******'],
    ['/a?k=key%20S7%20MD and \\nS7 MD', 'S7MD4SQ2', '/a?k=key%20****** and \\n******'],
    // Of letters alone six are no words of the page's own.
    ['go to, go to ma, go to ma t4', 'gotomat4', 'go to, ******, ******'],
    ['45 39 14, 45 3', '4539148803436467', '******, 45 3'],
  ])
    assert.equal(begun(text, value), want, 'in groups of two');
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
  assert.equal(maskBegun('for two spa!', { value, anyCase: false, least: 3 }), 'for ******!');
});

test('a value of several words is masked where these touch, as a page has those on lines of their own, but for a short one', () => {
  const m = { value: 'correct horse  battery', anyCase: false };
  for (const [text, want] of [
    ['correcthorsebattery', '******'],
    ['Show correct horsebatteryb.', 'Show ******b.'],
    ['<p>correct<br>horse<br>battery</p>', '<p>******<br><br></p>'],
    ['<div>corr<b>ect</b></div><div>horse battery</div>', '<div>******<b></b></div><div></div>'],
    ['correct horse, battery', 'correct horse, battery'],
    ['correcthorse', 'correcthorse'],
  ]) {
    assert.equal(maskWhole(text, m), want);
    assert.equal(holdsValue(text.replace(/<[^>]*>/g, ''), m), want !== text, text);
  }
  assert.equal(
    maskWhole('<b>New</b><b>York</b> NewYork', { value: 'New York', anyCase: false }),
    '<b>New</b><b>York</b> NewYork',
  );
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

test('a value whose groups stand in cells of a table is masked, however these stand in the markup', () => {
  const m = { value: 'TR4V Q9ZK 2MW7', anyCase: false };
  for (const [cells, tags] of [
    ['<td>TR4V</td>\n   <td>Q9ZK</td>\n   <td>2MW7</td>', '</td><td></td><td>'],
    ['<td>\n TR4V\n</td>\n<td>\n Q9ZK\n</td>\n<td>\n 2MW7\n</td>', '</td><td></td><td>'],
  ])
    assert.equal(maskWhole(`<tr>${cells}</tr>`, m).replace(/\s/g, ''), `<tr><td>******${tags}</td></tr>`);
  // Many cells that only begin as it does cost little.
  const many = '<td> TR4V </td> <td> Q9ZK </td> '.repeat(20_000);
  const t0 = performance.now();
  assert.equal(maskWhole(many, m), many);
  assert.ok(performance.now() - t0 < 1500, `${performance.now() - t0} ms`);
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

test('a value in base64 is masked where the text says that it is base64, with all that is packed with it', () => {
  const all = (text: string) => maskAll(text, [{ value: 'ZW4v"Orchid', anyCase: false }], []);
  const packed = Buffer.from('me:ZW4v"Orchid').toString('base64');
  assert.equal(all(`  authorization: Basic ${packed}\n x`), '  authorization: Basic ******\n x');
  assert.equal(all(`url(data:text/css;base64,${packed})`), 'url(data:text/css;base64,******)');
  const signs = Buffer.from('???>>>ZW4v"Orchid').toString('base64');
  assert.match(signs, /\/.*\+/);
  for (const as of [encodeURIComponent(signs), signs.replaceAll('/', '\\/')])
    assert.equal(all(`u=data:;base64,${as}&x`), 'u=data:;base64,******&x');
  assert.equal(all(`Basic bWU6b3RoZXI= ${packed}`), `Basic bWU6b3RoZXI= ${packed}`);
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

test('how a value begins is masked where Playwright cut a text inside it, and nowhere else', () => {
  const values = [
    'Kv7-abc-QZ',
    'two words of it',
    "Ibex'41-heron",
    'Search-2024',
    '7304-Farnok-1x',
    '5 of it',
    'Vqltzarn\nxumbrmwq 31',
    'Zvqkxjw%41Kwzqhxp&lt;9',
    `"Jqxwzvk'&<Hzkqpfj>\\`,
    'Fjordkelp & Vexquill99 zorbat',
    'Wyzgrel&Vexquill99',
    '\u9752\u3044\u9ce5\u306e\u79d8\u5bc6\u306e\u9375\u56db\u5341\u4e8c',
  ];
  const begins = beginningOf(values.map((value) => ({ value, anyCase: false })));
  const pad = (n: number) => 'word '.repeat(n).slice(0, n);
  const reply = (cut: string) => `500 Error\nResponse text:\n${pad(990)}${cut}`;
  for (const [text, want, why] of [
    [`<p>${pad(43)}Kv7-ab…</p>`, `<p>${pad(43)}******…</p>`, 'the text of an element, at its 49th letter'],
    [
      `<li>${pad(35)}x two\u21b5  words…</li>`,
      `<li>${pad(35)}x ******…</li>`,
      'white space, however it is written',
    ],
    [`<p>****** Kv7-ab…</p>`, '<p>****** ******…</p>', 'a text a mask has made shorter'],
    [`<p>${pad(47)}Kv…</p>`, `<p>${pad(47)}Kv…</p>`, 'two letters'],
    ['<b>Search…</b>', '<b>Search…</b>', "the page's own words"],
    [`<p>${pad(43)}kv7-ab…</p>`, `<p>${pad(43)}kv7-ab…</p>`, 'another text'],
    [`<a data-n="${pad(485)}Kv7…>Go</a>`, `<a data-n="${pad(485)}******…>Go</a>`, 'its attributes'],
    [`<input value="${pad(485)}Kv7…/>`, `<input value="${pad(485)}******…/>`, 'those of one with no end'],
    [`${pad(195)}Kv7-a…`, `${pad(195)}******…`, "a call's value, at its 200th letter"],
    ['Kv7-a…', 'Kv7-a…', 'a short text that ends so'],
    [
      'is "for two  words…" and "two…"',
      'is "for ******…" and "******…"',
      'one PlayBlocks cut between two words of it',
    ],
    ['is "two wor…"', 'is "two wor…"', "a word cut in two is the page's own"],
    [reply('Kv7-abc...\nCall log:'), reply('******...\nCall log:'), 'a reply, at its 997th'],
    [reply('Kv7-abc-Q'), reply('******'), 'a reply cut with nothing said'],
    [reply('Kv7-abc-Q\u001b[22m\n'), reply('******\u001b[22m\n'), 'the same, in colour'],
    [reply('Kv7-abc-Q\n    at x.ts:1'), reply('******\n    at x.ts:1'), 'the same, in a stack'],
    [
      "1) <button>…</button> aka getByRole('button', { name: 'for Kv7-' }).first()",
      "1) <button>…</button> aka getByRole('button', { name: 'for ******' }).first()",
      'the name in a locator it suggests',
    ],
    [
      "1) <p>…</p> aka getByText('Ibex\\'41-')",
      "1) <p>…</p> aka getByText('******')",
      'one with a quote in it',
    ],
    ["getByText('for Kv7-')", "getByText('for Kv7-')", "the test's own locator"],
    [
      `waiting for response "https://a.test/${pad(28)}Kv7-…"`,
      `waiting for response "https://a.test/${pad(28)}******…"`,
      'an address it waits for, at its 49th letter',
    ],
    ['waiting for request /find.*Kv7\\-ab…/i', 'waiting for request /find.*******…/i', 'a pattern'],
    [
      'navigated to "https://a.test/?q=Kv7%2Da%2…"',
      'navigated to "https://a.test/?q=******…"',
      'one as an address writes it',
    ],
    ['waiting for "Kv7-ab…"', 'waiting for "Kv7-ab…"', 'what the page has in quotes'],
    [
      "1) <p>…</p> aka getByText('-Farnok-1x for Ada')",
      "1) <p>…</p> aka getByText('****** for Ada')",
      'a name whose number in front is left out',
    ],
    ["1) <p>…</p> aka getByText('-Farnok-')", "1) <p>…</p> aka getByText('******')", 'the same, cut'],
    ["1) <p>…</p> aka getByText('of it')", "1) <p>…</p> aka getByText('******')", 'one past a space'],
    [
      "1) <p>…</p> aka getByText('for -Farnok-1x')",
      "1) <p>…</p> aka getByText('for -Farnok-1x')",
      'no name that begins so',
    ],
    [
      "1) <p>…</p> aka getByText('Kv7-', { exact: true })",
      "1) <p>…</p> aka getByText('Kv7-', { exact: true })",
      'a name told whole',
    ],
    // As something else wrote it, a sign of that cut in two.
    ['say {"key":"Vqltzarn\\nxumbrmwq…', 'say {"key":"******…', 'in JSON that a page shows'],
    [
      'say {"key":"Zvqkxjw%41Kwzqhxp&amp;…',
      'say {"key":"******…',
      'one that looks written itself, in markup',
    ],
    ["say &quot;Jqxwzvk'…", 'say ******…', "at a quote of the value's own"],
    [
      `<p>${pad(27)}Fjordkelp &amp; Vexq…</p>`,
      `<p>${pad(27)}******…</p>`,
      "in markup, at an element's 49th letter",
    ],
    [`<p>${pad(35)}Fjordkelp &am…</p>`, `<p>${pad(35)}******…</p>`, 'inside a sign'],
    ['is "Wyzgrel&amp;…"', 'is "******…"', 'between two words, where a sign as markup writes it ends one'],
    ['is "Wyzgrel…"', 'is "Wyzgrel…"', "a word of the page's own"],
    [
      'button "\u79c1\u305f\u3061\u306f\u9752\u3044\u9ce5\u306e\u79d8\u5bc6\u306e\u9375\u56db…"',
      'button "\u79c1\u305f\u3061\u306f******…"',
      'in a language that writes no spaces',
    ],
    ['Kv7-ab stands here', 'Kv7-ab stands here', 'nothing cut'],
  ])
    assert.equal(maskCut(text, begins), want, why);
  assert.ok(beginningOf([{ value: 'Kv7-abc', anyCase: true }])('kV7-A'));
});

test('of what an address was cut in, the first letter of a value counts, and one cut in two is none', () => {
  const begins = beginningOf(
    ['Vqltzarn\nxumbrmwq 31', 'xumbrmwq 31', '\u9752\u3044\u9ce5\u306e\u79d8\u5bc6'].map((value) => ({
      value,
      anyCase: false,
    })),
  );
  const waits = (path: string) => `waiting for response "https://a.test/${path}\u2026"`;
  assert.equal(maskCut(waits('?q=Vqltzarn%0Axumbr'), begins), waits('?q=******'), 'a line of it is one too');
  for (const cut of [
    '%E9%9D%92%E3%81%84%E9%B3%A5%E3',
    '%E9%9D%92%E3%81%84%E9%B3%A5%E3%81',
    '%25E9%259D%2592%25E3%2581%2584%25E9%25B3%25A5%25E3',
  ])
    assert.equal(maskCut(waits(cut), begins), waits('******'), cut);
});

test('of white space between two words the engine keeps no place for each of some millions', () => {
  const page = `Vqltz${'\\n'.repeat(6_000_000)}.`;
  assert.ok(maskWhole(page, { value: 'Vqltz xumbr', anyCase: false }) === page);
});

test('how a long value begins in groups is masked where a text was cut after one of them', () => {
  const values = ['g8cz4ds3ks2t', '4929187655283071', 'item-2024-x7f3', 'Summer2026', 'wq5m rj8n p4kd'];
  const begins = beginningOf(values.map((value) => ({ value, anyCase: false })));
  const cut = (text: string) => maskCut(text, begins, begins.inGroups);
  for (const [text, want, why] of [
    ['a word  G8CZ 4DS3 KS2T…', 'a word  ******…', 'after its third group'],
    ['a word G8CZ 4DS3…', 'a word ******…', 'after its second'],
    ['a word G8CZ…', 'a word ******…', 'after its first'],
    ['pay 4929-1876 …', 'pay ******…', 'a card, a space behind it'],
    ['/q?key=G8CZ%204DS3%20…', '/q?key=******…', 'in an address'],
    ['{"key":"WQ5M\\u00b7RJ8N…', '{"key":"******…', 'in JSON, with another sign'],
    [
      `<p>${'word '.repeat(8)}G8CZ 4D…</p>`,
      `<p>${'word '.repeat(8)}******…</p>`,
      'in the middle of one, by Playwright',
    ],
    ['a word G8CZ 4DS3 KS2T', 'a word G8CZ 4DS3 KS2T', 'nothing cut'],
    ['a word xG8CZ 4DS3…', 'a word xG8CZ 4DS3…', 'the end of another word'],
    ['a word G8CZ, then 4DS3…', 'a word G8CZ, then 4DS3…', 'words between them'],
    ['our item-2024…', 'our item-2024…', "a word of the page's own, with the value's own sign"],
    ['our Summer…', 'our Summer…', 'letters alone'],
    ['at 49…', 'at 49…', 'two of them'],
  ])
    assert.equal(cut(text), want, why);
});
