// What a field holds, and a secret among it: a password, a card number or a one-time code that nobody
// marked, a masked value the page's own script writes another way in its field, one a page cuts in
// pieces, and one of a few digits, which is in many a name of PlayBlocks' own. Every file a run leaves
// is read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";

/** A spec whose tests each open a page of their own and run some lines, the last of which may fail. */
const spec = (tests: Record<string, { page: string; lines: string[] }>): string =>
  `import { pb, test } from 'playblocks';
const tests = ${JSON.stringify(tests)};
for (const [name, { page: body, lines }] of Object.entries(tests))
  test(name, async ({ page }) => {
    await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Shop</title>' + body }));
    await page.goto('https://shop.test/');
    for (const line of lines) await pb(line, { timeout: 700 });
  });
`;

/** Where a text stands in the files a run left, each with what is round it. */
const standsIn = (files: [string, string][], sought: RegExp): string[] => [
  ...new Set(
    files.flatMap(([p, text]) =>
      [...`${p}\n${text}`.matchAll(sought)].map(
        (m) => `${p}: ${`${p}\n${text}`.slice(Math.max(0, m.index - 60), m.index + 40)}`,
      ),
    ),
  ),
];
/** The copy of the spec in the record, which says what these pages hold. */
const written = ([p]: [string, string]) => !p.endsWith('spec.ts');

const FIELDS = `<label>Pass <input type="password" value="kestrel-moon"></label>
<label>Card number <input autocomplete="cc-number" value="4111 1111 1111 1234"></label>
<label>Code <input autocomplete="one-time-code" value="482915"></label>
<label>Security code <input autocomplete="cc-csc" value="907"></label>`;
// A trace counts microseconds, whose digits hold any six now and then.
const HELD = /kestrel|4111 1111|(?<!\d)482915(?!\d)/g;

test('what a password, card or one-time code field holds is in no file, whoever wrote it there', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      'nobody read it': {
        page: `${FIELDS}<label><input type="checkbox"> Pay with <input style="text-transform: uppercase" aria-label="Card number" value="kestrel-moon"></label>`,
        lines: ['click the "Gone" Button'],
      },
    }),
  });
  await assert.rejects(runTests(dir, {}), /Gone/);
  const files = filesLeft(dir).filter(written);
  // The runner's own page of the failure is its own file: the record keeps a copy without them.
  assert.deepEqual(
    standsIn(
      files.filter(([p]) => !/^test-results.*error-context\.md$/.test(p)),
      HELD,
    ),
    [],
  );
  const ax = JSON.parse(files.find(([p]) => /^playblocks-results.*ax\.json$/.test(p))![1]) as {
    nodes: { id: string; role: string; name?: string; parent?: string }[];
  };
  const inside = (id: string): string[] =>
    ax.nodes.filter((n) => n.parent === id).flatMap((n) => [...(n.name ? [n.name] : []), ...inside(n.id)]);
  for (const name of ['Card number', 'Code', 'Security code']) {
    const field = ax.nodes.find((n) => n.role === 'textbox' && n.name === name);
    assert.deepEqual(inside(field!.id), ['[redacted]'], name);
  }
});

/** Lines that read a field, and keep, say or compare what it holds. */
const READ = [
  'ensure the "Pass" Textbox is visible as "a"',
  'click the "Pass" Textbox as "b"',
  'for every Textbox as "c", log "one"',
  'in the "Pass" Textbox as "d", log "two"',
  'save the "Pass" Textbox value as "e"',
  'log "{{e}}"',
  'save the "Card number" Textbox text as "f"',
  'save the "Code" Textbox as "g"',
  'save every Textbox value as "h"',
  'log "{{h}}"',
];

test('what a step reads of such a field is a secret from then on, and the test uses it as it is', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      ...Object.fromEntries(
        READ.map((line) => [line.slice(0, 20), { page: FIELDS, lines: [line] }]).slice(0, 5),
      ),
      'one after the other': {
        page: `${FIELDS}<label>Note <input></label>`,
        lines: [
          ...READ,
          'ensure the "Pass" Textbox is "{{e}}"',
          'enter "{{e}}" into the "Note" Textbox',
          'ensure the "Note" Textbox is "{{e}}"',
        ],
      },
      'a password': { page: FIELDS, lines: ['ensure the "Pass" Textbox is "wrong"'] },
      'a card number': { page: FIELDS, lines: ['ensure the "Card number" Textbox contains "wrong"'] },
      'a code': { page: FIELDS, lines: ['ensure the "Code" Textbox is "wrong"'] },
    }),
  });
  await assert.rejects(runTests(dir, {}), (e: Error) => {
    assert.match(e.message, /3 failed, 6 passed/);
    assert.match(e.message, /"Pass" is "\*{6}", not "wrong"/);
    return true;
  });
  const files = filesLeft(dir).filter(written);
  // A field no step of a failed test read is as it was in the runner's own page of that failure.
  assert.deepEqual(
    standsIn(
      files.filter(([p]) => !/^test-results.*error-context\.md$/.test(p)),
      HELD,
    ),
    [],
  );
  assert.ok(
    files.some(([p, text]) => p.endsWith('log.jsonl') && /"save e to test","d":\{"value":"\*{6}"/.test(text)),
  );
});

/** Each way a page's own script writes what is typed into a field, by the secret typed there. */
const ECHO = "document.getElementById('echo').textContent = 'for ' + ";
const field = (on: string, does: string) =>
  `<label>Key <input ${on}="${does}; ${ECHO}this.value; console.log('key ' + this.value)"></label><p id="echo">nothing</p><button>Pay</button>`;
const FOURS = "this.value = this.value.replace(/\\W/g, '').replace(/(.{4})(?=.)/g, '$1 ').toUpperCase()";
const REWRITTEN: Record<string, { secret: string; page: string; left: RegExp; wait?: true; fails?: true }> = {
  'in capitals': {
    secret: 'kestrel-moon',
    page: field('oninput', 'this.value = this.value.toUpperCase()'),
    left: /(?:for|key) KE|KESTREL|REL-MOON/gi,
    fails: true,
  },
  'in groups of four': {
    secret: 'gb82wren12345698765432',
    page: field('oninput', FOURS),
    left: /(?:for|key) GB|GB82 ?WREN|1234 5698/gi,
    fails: true,
  },
  'once it is left': {
    secret: 'fr76finch0060030001234',
    page: field('onchange', FOURS),
    left: /FR76 ?FINC|H006 0030/gi,
  },
  // No letter of it but the last four: the field alone says that this is the secret.
  'cut short': {
    secret: 'heron-weir-4417',
    page: field('onblur', "this.value = 'xx-' + this.value.slice(-4)"),
    left: /xx-4417/g,
  },
  'a while later': {
    secret: 'osprey-lane-77',
    page: `<label>Key <input oninput="clearTimeout(window.later); later = setTimeout(() => { this.value = this.value.toUpperCase(); ${ECHO}this.value; console.log('key ' + this.value); document.title = this.value }, 900)"></label><p id="echo">nothing</p><button>Pay</button>`,
    left: /OSPREY|LANE-77/gi,
    wait: true,
    fails: true,
  },
  'in a field put in its place': {
    secret: 'plover-reed-31',
    page: `<div id="box"><label>Key <input oninput="const v = this.value.toUpperCase(); if (v.length > 13) setTimeout(() => { box.innerHTML = '<label>Key <input value=' + v + '></label>'; ${ECHO}v }, 100)"></label></div><p id="echo">nothing</p><button>Pay</button>`,
    left: /PLOVER|REED-31/gi,
    wait: true,
  },
  'in a shadow root': {
    secret: 'godwit-fen-58',
    page: `<div id="host"></div><p id="echo">nothing</p><button>Pay</button><script>
const root = host.attachShadow({ mode: 'open' });
root.innerHTML = '<label>Key <input></label>';
root.querySelector('input').oninput = (e) => { e.target.value = e.target.value.toUpperCase(); echo.textContent = 'for ' + e.target.value; };
</script>`,
    left: /GODWIT|IT-FEN-58/gi,
  },
  'in a closed shadow root': {
    secret: 'avocet-bay-64',
    page: `<div id="host"></div><p id="echo">nothing</p><button>Pay</button><script>
const root = host.attachShadow({ mode: 'closed' });
root.innerHTML = '<label>Key <input></label>';
root.querySelector('input').oninput = (e) => { e.target.value = e.target.value.toUpperCase(); echo.textContent = 'for ' + e.target.value; };
</script>`,
    left: /AVOCET|ET-BAY-64/gi,
    fails: true,
  },
  'in a frame': {
    secret: 'curlew-tarn-29',
    page: `<iframe width="400" height="100" srcdoc="&lt;label&gt;Key &lt;input oninput=&quot;this.value = this.value.toUpperCase(); parent.echo.textContent = 'for ' + this.value&quot;&gt;&lt;/label&gt;"></iframe><p id="echo">nothing</p><button>Pay</button>`,
    left: /CURLEW|TARN-29/gi,
  },
  'in text a person edits': {
    secret: 'linnet-gorse-83',
    page: `<div contenteditable="true" role="textbox" aria-label="Key" style="border: 1px solid; width: 300px; height: 30px" onblur="this.textContent = this.textContent.toUpperCase(); ${ECHO}this.textContent"></div><p id="echo">nothing</p><button>Pay</button>`,
    left: /LINNET|GORSE-83/gi,
  },
};

test('a secret a page writes another way in its field is that secret, there and wherever it stands', async (t) => {
  const keyed = Object.entries(REWRITTEN).map(([name, r], i) => [name, r, `KEY${i}`] as const);
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec(
      Object.fromEntries(
        keyed.map(([name, { page, wait, fails }, key]) => [
          name,
          {
            page,
            lines: [
              `enter "{{secret:${key}}}" into the "Key" Textbox`,
              ...(wait ? ['wait for 2 seconds'] : []),
              'click the "Pay" Button',
              `ensure the "Key" Textbox is ${fails ? '' : 'not '}"wrong"`,
            ],
          },
        ]),
      ),
    ),
  });
  const secrets = Object.fromEntries(
    keyed.map(([, { secret }, key]) => [`PLAYBLOCKS_SECRET_${key}`, secret]),
  );
  await assert.rejects(runTests(dir, {}, { ...process.env, ...secrets }), /4 failed, 6 passed/);
  const files = filesLeft(dir).filter(written);
  for (const [name, { left }] of Object.entries(REWRITTEN)) assert.deepEqual(standsIn(files, left), [], name);
  // What the page showed is there, masked.
  const pages = files.filter(([p]) => p.includes('/frames/'));
  assert.ok(pages.filter(([, text]) => text.includes('for ******<')).length >= keyed.length);
});

test('a long secret with a digit in it is that secret however a page says it again, a short one or a word is not', async (t) => {
  const says = (js: string) =>
    `<label>Key <input id="key"></label><p id="echo">nothing</p><button onclick="const v = key.value; ${js}">Pay</button>`;
  const lines = [
    'enter "{{secret:KEY}}" into the "Key" Textbox',
    'click the "Pay" Button',
    'wait for the "nothing" Text to disappear',
    'ensure the "Key" Textbox is "wrong"',
  ];
  const GROUPS = 'v.toUpperCase().match(/.{1,4}/g)';
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      'in capitals': { page: says(`echo.textContent = 'You typed ' + v.toUpperCase()`), lines },
      'in groups, marked': {
        page: says(`echo.innerHTML = '<b>' + ${GROUPS}.join('</b>&nbsp;<b>') + '</b>'`),
        lines,
      },
      'in the console alone': {
        page: says(`echo.textContent = 'sent'; console.log('paid with ' + ${GROUPS}.join('-'))`),
        lines,
      },
      'a word': {
        page: says(`echo.textContent = 'Kestrelmoon is a bird'`),
        lines: ['enter "{{secret:WORD}}" into the "Key" Textbox', ...lines.slice(1)],
      },
    }),
  });
  await assert.rejects(
    runTests(
      dir,
      {},
      {
        ...process.env,
        PLAYBLOCKS_SECRET_KEY: 'qx7rp2mk9vtz4hwd',
        PLAYBLOCKS_SECRET_WORD: 'kestrelmoon',
      },
    ),
    /4 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /qx7r|p2mk|9vtz|4hwd/gi), []);
  assert.ok(files.some(([p, text]) => p.endsWith('log.jsonl') && text.includes('paid with ******')));
  assert.ok(files.some(([p, text]) => p.includes('/frames/') && text.includes('Kestrelmoon is a bird')));
});

test('a field whose mask never leaves it empty holds no secret once it is cleared', async (t) => {
  /** A field whose script takes each key itself, as input masks do, and writes what `shown` makes of the digits. */
  const masked = (shown: string) =>
    `<label>Key <input id="key"></label><p id="echo">nothing</p><button onclick="echo.textContent = 'for ' + key.value">Pay</button>
    <script>
      let digits = '';
      const draw = () => { key.value = (${shown})(digits); key.dispatchEvent(new Event('input', { bubbles: true })); };
      key.value = (${shown})('');
      key.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.key === 'Tab') return;
        e.preventDefault();
        if (/^\\d$/.test(e.key)) digits += e.key;
        else if (e.key === 'Backspace' || e.key === 'Delete') digits = '';
        draw();
      });
    </script>`;
  const lines = [
    'enter "{{secret:DAY}}" into the "Key" Textbox',
    'press "Delete"',
    'enter "24121999" into the "Key" Textbox',
    'click the "Pay" Button',
    'ensure the "Key" Textbox is "wrong"',
  ];
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      'a date': {
        page: masked("(d) => d.padEnd(8, '_').replace(/^(..)(..)(....).*/, '$1.$2.$3')"),
        lines,
      },
      'an amount': { page: masked("(d) => '$' + (d || '0.00')"), lines },
    }),
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_DAY: '17031984' }), /2 failed/);
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /17\.?03\.?1984/g), []);
  for (const said of ['for 24.12.1999', 'for $24121999'])
    assert.ok(
      files.some(([p, text]) => p.includes('/frames/') && text.includes(said)),
      said,
    );
});

test('another text typed where a secret was is told as it is', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      search: {
        page: field('oninput', 'this.value = this.value.toUpperCase()'),
        lines: [
          'enter "{{secret:KEY}}" into the "Key" Textbox',
          'set the "Key" Textbox to "shoes"',
          'click the "Pay" Button',
          'ensure the "Key" Textbox is "SHOES"',
          'clear the "Key" Textbox',
          'enter "a red hat" into the "Key" Textbox',
          'ensure the "for A RED HAT" Text is visible',
        ],
      },
    }),
  });
  await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_KEY: 'kestrel-moon' });
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /KESTREL|REL-MOON/gi), []);
  assert.ok(files.some(([p, text]) => p.endsWith('log.jsonl') && text.includes('for SHOES')));
});

/** A masked value a page shows in three parts, each layout's own. */
const cut = (part: (from: number, to: number) => string, round = (inner: string) => inner) =>
  `'${round(
    `' + ${[
      [0, 4],
      [4, 8],
      [8, 12],
    ]
      .map(([a, b]) => part(a, b))
      .join(' + ')} + '`,
  )}'`;
const CUT: Record<string, string> = {
  'by what nobody sees': `v.slice(0, 4) + '&shy;' + v.slice(4, 8) + '&#8203;' + v.slice(8)`,
  'marked in it': `v.slice(0, 4) + '<b style=&quot;font-size: 60px&quot;>' + v.slice(4, 8) + '</b>' + v.slice(8)`,
  'marked, in capitals': `v.slice(0, 4) + '<b style=&quot;font-size: 60px; text-transform: uppercase&quot;>' + v.slice(4, 8) + '</b>' + v.slice(8)`,
  'all of it in capitals': `'<div style=&quot;text-transform: uppercase&quot;>' + v.slice(0, 4) + '<b style=&quot;font-size: 60px&quot;>' + v.slice(4, 8) + '</b>' + v.slice(8) + '</div>'`,
  capitalized: `'<div style=&quot;text-transform: capitalize&quot;>' + v.slice(0, 4) + '<b style=&quot;font-size: 60px&quot;>' + v.slice(4, 8) + '</b>' + v.slice(8) + '</div>'`,
  'in boxes side by side': cut(
    (a, b) => `'<span>' + v.slice(${a}, ${b}) + '</span>'`,
    (x) =>
      `<div style=&quot;display: flex; gap: 4px; font-size: 30px; text-transform: uppercase&quot;>${x}</div>`,
  ),
  'in a button and a link': cut(
    (a, b) => `(${a} === 4 ? '<i>' + v.slice(${a}, ${b}) + '</i>' : v.slice(${a}, ${b}))`,
    (x) => `<button style=&quot;font-size: 30px; text-transform: uppercase&quot;>${x}</button>`,
  ),
};

test('no piece of a secret a page cuts in parts is left, whatever letters a style draws', async (t) => {
  const page = (js: string) =>
    `<label>Key <input oninput="v = this.value"></label><p id="echo">nothing</p><button onclick="setTimeout(() => { echo.innerHTML = ${js} }, 300)">Pay</button>`;
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec(
      Object.fromEntries(
        Object.entries(CUT).map(([name, js]) => [
          name,
          {
            page: page(js),
            lines: [
              'enter "{{secret:KEY}}" into the "Key" Textbox',
              'click the "Pay" Button',
              'wait for 1 second',
              'click the "Gone" Button',
            ],
          },
        ]),
      ),
    ),
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_KEY: 'qzjxvkwbgyhp' }),
    /7 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /qzjx|vkwb|gyhp|QZJX|VKWB|GYHP|Qzjx|Vkwb|Gyhp/g), []);
  assert.ok(files.some(([p, text]) => p.endsWith('log.jsonl') && /appeared: \w+ \\"\*{6}/.test(text)));
});

/** Reports of Playwright's own beside PlayBlocks', each of which a run writes in full. */
const REPORTS = `import { defineConfig } from 'playblocks';
export default defineConfig({
  workers: 1,
  reporter: [['html', { open: 'never' }], ['playblocks/reporter'], ['json', { outputFile: 'own.json' }], ['blob', { outputDir: 'blob' }]],
});
`;

test("a secret inside a sentence stands in no page of a failure, no step's title and no report", async (t) => {
  const says = [
    'X.',
    'X!',
    'X\u2026',
    '\u201cX\u201d',
    'X.pdf',
    'ID-X',
    'pre_X',
    '\u20acX',
    'X%',
    '*X*',
    'a|X|b',
    'XX',
  ];
  const dir = freshProject(t, {
    'playwright.config.ts': REPORTS,
    't.spec.ts': `import { pb, step, test } from 'playblocks';
const says = ${JSON.stringify(says)};
// One the reporter's own process knows too, and one that only the test knows.
for (const own of [false, true]) test('said ' + own, async ({ page }) => {
  await page.setContent('<label>Code <input oninput="for (const p of document.querySelectorAll(\\'p\\')) p.textContent = p.id.replace(/X/g, value)"></label>' + says.map((s) => '<p id="Your code is ' + s + '">-</p>').join(''));
  const code = own ? ['Qz4', 'xyz', 'mW'].join('-') : process.env.PLAYBLOCKS_SECRET_CODE;
  await pb('enter "{{' + (own ? "$mask('" + code + "')" : 'secret:CODE') + '}}" into the "Code" Textbox');
  await step('sent ' + code + '.', async () => {});
  await test.step('sent ' + code + '!', async () => {});
  await pb('click the "Gone" Button', { timeout: 300 });
});
`,
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CODE: 'Kv7-abc-qZ' }),
    /2 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /Kv7-abc|Qz4-xyz/g), []);
  const pages = files.filter(([p]) => /^test-results.*error-context\.md$/.test(p));
  assert.equal(pages.length, 2);
  for (const [, page] of pages)
    for (const s of says) assert.ok(page.includes(`Your code is ${s.replaceAll('X', '******')}`), s);
});

test('a secret of a few digits takes nothing from what PlayBlocks names things by', async (t) => {
  const page = `<label>Code <input></label>${Array.from({ length: 60 }, (_, i) => `<button>Take ${i}</button>`).join('')}`;
  const project = () =>
    freshProject(t, {
      'playwright.config.ts': CONFIG,
      't.spec.ts': spec({
        take: {
          page,
          lines: [
            'enter "{{secret:CODE}}" into the "Code" Textbox',
            'click the "Take 50" Button',
            'click the "Gone" Button',
          ],
        },
      }),
    });
  type Kept = { k: string; d?: { acted?: string }; ref?: string[]; st?: number };
  const run = async (code: string) => {
    const dir = project();
    await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CODE: code }), /1 failed/);
    const files = filesLeft(dir);
    const file = (name: RegExp) => files.find(([p]) => name.test(p))!;
    const [at, log] = file(/^playblocks-results.*log\.jsonl$/);
    const rows = log
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as Kept);
    const frame = rows.filter((e) => e.k === 'frame' && e.d?.acted).at(-1)!;
    assert.ok(files.some(([p]) => p.endsWith(`/frames/${frame.ref![0].slice('frame:'.length)}.json.gz`)));
    const launch = at.split('/')[1];
    return { files, file, launch, acted: frame.d!.acted! };
  };
  // The element's own number, and the year, which is in every launch's name and every moment.
  const { acted } = await run('kestrel-moon');
  const digits = acted.replace(/^n/, '').padStart(3, '0');
  for (const code of [digits, String(new Date().getFullYear())]) {
    const now = await run(code);
    assert.equal(now.acted, acted, `the element, with ${code} masked`);
    assert.ok(
      now.files.some(
        ([p, text]) =>
          p.includes('/frames/') && new RegExp(`data-pb-id=\\\\"${acted}\\\\"[^>]*>Take 50<`).test(text),
      ),
      'and its page has it by that name',
    );
    const record = JSON.parse(now.file(/^playblocks-results.*record\.json$/)[1]) as {
      id: string;
      launch: string;
      startedAt: string;
      attachments: { file?: string }[];
    };
    assert.equal(record.launch, now.launch);
    assert.ok(record.id.startsWith(`${now.launch}/`));
    assert.ok(Date.parse(record.startedAt) > 0);
    const run_ = `playblocks-results/${now.launch}/`;
    for (const { file } of record.attachments)
      if (file)
        assert.ok(
          now.files.some(
            ([p]) =>
              p === run_ + file.replace(/^\.\.\//, '') || p === `${run_}${record.id.split('/')[1]}/${file}`,
          ),
          file,
        );
    for (const f of ['ax.json', 'snapshot.json'])
      JSON.parse(now.file(new RegExp(`^playblocks-results.*diagnosis/${f}$`))[1]);
    assert.match(now.file(/^playblocks-results.*log\.jsonl$/)[1], /enter \\"\{\{secret:CODE\}\}\\"/);
  }
});
