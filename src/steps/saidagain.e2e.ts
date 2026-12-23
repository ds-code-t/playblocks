// A secret the test typed that a page says again its own way, in groups, in capitals or in its console,
// or puts into boxes of its own, is in no file of the run; and a field that was cleared holds none, though
// its mask leaves it never empty. Every file a run leaves is read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject, picturesLeft, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { decodePng } from '../select/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";
/** A spec whose tests each open a page of their own and run some lines, the last of which fails. */
const spec = (tests: Record<string, { page: string; lines: string[] }>): string =>
  `import { pb, test } from 'playblocks';
const tests = ${JSON.stringify(tests)};
for (const [name, { page: body, lines }] of Object.entries(tests))
  test(name, async ({ page }) => {
    await page.setContent('<!doctype html><title>Shop</title>' + body);
    for (const line of lines) await pb(line, { timeout: 700 });
  });
`;
/** Whether a picture shows something red. */
const isRed = ([, png]: [string, Buffer]): boolean => {
  const { data } = decodePng(png);
  for (let i = 0; i < data.length; i += 4)
    if (data[i] > 180 && data[i + 1] < 110 && data[i + 2] < 110) return true;
  return false;
};
/** What the run itself wrote: not the copy of the spec in the record, which says what these pages hold. */
const written = ([p]: [string, string]) => !p.endsWith('spec.ts');

test('a long secret with a digit in it is that secret however a page says it again, a short one or a word is not', async (t) => {
  const says = (js: string) =>
    `<label>Key <input id="key"></label><p id="echo">nothing</p><button onclick="const v = key.value; ${js}">Pay</button>`;
  const lines = [
    'enter "{{secret:KEY}}" into the "Key" Textbox',
    'click the "Pay" Button',
    'ensure no "nothing" Text exists',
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
      // The field keeps the digits alone, and the page says them with other signs between.
      'what its field kept of it': {
        page:
          says(
            `const d = v.match(/\\d/g).join(''); echo.title = d; echo.textContent = 'for ' + d.match(/.{1,3}/g).join('. '); console.log('kept ' + d.match(/.{1,5}/g).join('/'))`,
          ) +
          `<script>key.addEventListener('input', () => { key.value = key.value.replace(/\\D/g, '').replace(/(....)(?=.)/g, '$1-'); });</script>`,
        lines: ['enter "{{secret:IBAN}}" into the "Key" Textbox', ...lines.slice(1)],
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
        PLAYBLOCKS_SECRET_IBAN: 'DE89BANK370400440532',
        PLAYBLOCKS_SECRET_WORD: 'kestrelmoon',
      },
    ),
    /5 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /qx7r|p2mk|9vtz|4hwd/gi), []);
  // Ten of its digits: fewer are in a trace's clock times by chance.
  assert.deepEqual(standsIn(files, new RegExp([...'8937040044'].join('\\D{0,3}'), 'g')), []);
  // A line that comes just after the last key may still tell how the secret begins, and goes as a whole.
  for (const [test, said] of [
    ['in-the-console-alone', 'paid with'],
    ['what-its-field-kept', 'kept'],
  ]) {
    const log = files.find(([p]) => p.endsWith('log.jsonl') && p.includes(test))![1];
    assert.match(log, new RegExp(`"console",.*"msg":"(?:${said} \\*{6}|\\[redacted\\])"`));
  }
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

test('nor is it where the page says it again in an attribute, or in cells of a table, however these stand in the markup', async (t) => {
  /** The key in groups as `write` makes markup of them, in red, which nothing else here is. */
  const says = (write: string) =>
    `<label>Key <input id="key"></label><div id="echo" style="font:20px sans-serif">nothing</div><button onclick="
      const g = key.value.toUpperCase().match(/.{1,4}/g); echo.innerHTML = (${write.replaceAll('"', '&quot;')})(g);">Pay</button>`;
  const cells = (between: string, around: string) =>
    `(g) => '<table style="color:#f00"><tr>' + g.map((x) => '<td>${around}' + x + '${around}</td>').join('${between}') + '</tr></table>'`;
  const lines = [
    'enter "{{secret:KEY}}" into the "Key" Textbox',
    'click the "Pay" Button',
    'ensure no "nothing" Text exists',
    'take a screenshot as "after"',
    'ensure the "Key" Textbox is "wrong"',
  ];
  const ways = {
    'in a title': `(g) => '<p title="' + g.join(' ') + '">sent</p>'`,
    'in an attribute nobody reads': `(g) => '<p data-key="' + g.join(' ') + '">sent</p>'`,
    'cells on lines of their own': cells('\\n        ', ''),
    'cells side by side': cells('', ''),
    'cells whose words stand on lines of their own': cells('\\n    ', '\\n      '),
  };
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec(
      Object.fromEntries(Object.entries(ways).map(([way, write]) => [way, { page: says(write), lines }])),
    ),
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_KEY: 'tr4vq9zk2mw7' }),
    /5 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /tr4v|q9zk|2mw7/gi), []);
  for (const attribute of [/title=\\"\*{6}\\"/, /data-key=\\"\*{6}\\"/])
    assert.ok(files.some(([p, text]) => p.includes('/frames/') && attribute.test(text)));
  const pictures = picturesLeft(dir);
  const pictured = pictures.flatMap(([p]) => /^test-results\/([^/]+)\/pb-shots\//.exec(p)?.[1] ?? []);
  assert.equal(new Set(pictured).size, Object.keys(ways).length, pictured.join(' '));
  assert.deepEqual(
    pictures.filter(isRed).map(([p]) => p),
    [],
  );
});

test('nor is it in fields of its own, one for each group or each letter of it', async (t) => {
  /** The key put into boxes, a group in each, in red, which nothing else here is. */
  const says = (parts: string) =>
    `<label>Key <input id="key"></label><p id="echo">nothing</p><div id="boxes" style="color:#f00"></div><button onclick="
      const v = key.value.toUpperCase(); key.value = ''; echo.textContent = 'sent';
      for (const [i, part] of (${parts}).entries()) {
        const box = document.createElement('input');
        box.setAttribute('aria-label', 'Part ' + (i + 1));
        box.style = 'font:20px sans-serif;color:#f00;width:80px';
        box.value = part;
        boxes.append(box);
      }">Pay</button>`;
  const lines = [
    'enter "{{secret:KEY}}" into the "Key" Textbox',
    'click the "Pay" Button',
    'ensure no "nothing" Text exists',
    'take a screenshot as "after"',
    'ensure the 2nd Textbox is "wrong"',
  ];
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec({
      'by groups': { page: says('v.match(/.{1,4}/g)'), lines },
      'by letters': { page: says('[...v]'), lines },
      // A code whose digits the page takes one box each, as they are typed.
      'typed on': {
        page: `<div style="color:#f00">${[1, 2, 3, 4, 5, 6]
          .map(
            (n) =>
              `<input aria-label="Digit ${n}" maxlength="1" style="font:20px sans-serif;color:#f00;caret-color:#000;width:20px" oninput="this.nextElementSibling?.focus()">`,
          )
          .join('')}</div>`,
        lines: [
          'click the 1st Textbox',
          'enter "{{secret:CODE}}"',
          'take a screenshot as "after"',
          'ensure the 6th Textbox is "wrong"',
        ],
      },
    }),
  });
  await assert.rejects(
    runTests(
      dir,
      {},
      { ...process.env, PLAYBLOCKS_SECRET_KEY: 'tr4vq9zk2mw7', PLAYBLOCKS_SECRET_CODE: '482193' },
    ),
    /3 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /tr4v|q9zk|2mw7/gi), []);
  // Nor letter by letter, whatever a file writes between two of them.
  const letters = [...'TR4VQ9ZK2MW7'].join('[^A-Z0-9]{1,400}?');
  assert.deepEqual(standsIn(files, new RegExp(letters, 'g')), []);
  assert.deepEqual(standsIn(files, /4 8 2 1 9 3|"4"[^0-9]+"8"[^0-9]+"2"[^0-9]+"1"[^0-9]+"9"[^0-9]+"3"/g), []);
  // The boxes are there, three, twelve and six of them, each covered.
  const covered = files.flatMap(([p, text]) =>
    p.includes('/frames/') ? [text.split('data-pb-value=\\"******\\"').length - 1] : [],
  );
  for (const n of [3, 12, 6]) assert.ok(covered.includes(n), `${n} boxes: ${covered}`);
  const red = picturesLeft(dir).filter(isRed);
  assert.deepEqual(
    red.map(([p]) => p),
    [],
  );
});

test('nor where a part of it stands in each of several controls, attributes or lines, in a frame too, or in an address', async (t) => {
  /** The key in groups as `write` makes markup of them. */
  const says = (write: string) =>
    `<label>Key <input id="key"></label><div id="echo">nothing</div><button onclick="
      const g = key.value.toUpperCase().match(/.{1,4}/g); echo.innerHTML = (${write.replaceAll('"', '&quot;')})(g);">Pay</button>`;
  const ways = {
    'a button each': `(g) => g.map((x) => '<button>' + x + '</button>').join(' ')`,
    // Words that a style draws: no text of the page holds them.
    'a drawn button each': `(g) => '<style>' + g.map((x, i) => '.k' + i + '::after { content: "' + x + '" }').join(' ') + '</style>' + g.map((x, i) => '<button aria-label="Part ' + i + '" class="k' + i + '"></button>').join(' ')`,
    'a picture each': `(g) => g.map((x) => '<img width=20 height=20 alt="' + x + '">').join(' ')`,
    'an attribute each': `(g) => '<p data-a="' + g[0] + '" title="' + g[1] + '" data-c="' + g[2] + '">sent</p>'`,
    'the address of a link': `(g) => '<a href="#' + g.join('%20') + '">to it</a>'`,
    'lines in a frame': `(g) => '<iframe srcdoc="' + g.map((x) => '<p>' + x + '</p>').join('') + '"></iframe>'`,
  };
  const lines = [
    'enter "{{secret:KEY}}" into the "Key" Textbox',
    'click the "Pay" Button',
    'wait for the "nothing" Text to disappear',
    'click the 1st Text',
    'ensure the "Key" Textbox is "wrong"',
  ];
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': spec(
      Object.fromEntries(Object.entries(ways).map(([way, write]) => [way, { page: says(write), lines }])),
    ),
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_KEY: 'tr4vq9zk2mw7' }),
    /6 failed/,
  );
  const files = filesLeft(dir).filter(written);
  assert.deepEqual(standsIn(files, /tr4v|q9zk|2mw7/gi), []);
});
