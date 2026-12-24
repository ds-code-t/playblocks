// A kept thing, and `it`, is that very element or nothing. What stood beside it is not it once it is gone; one
// drawn anew beside its twin is no answer to whether it is there; the names its words hold are those of the
// moment it was kept; a part of a map is a thing as a name is; and one that hid is there no more. One that says its
// name still though its state changed may be it, so a test that it is gone never passes with it in sight. One the
// page kept is another once the page drew the next one with it. A list stands in no text. On a page and on a live
// session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** A button that notes its press, with the first word of its row, and then does more. */
const b = (says: string, then = '') =>
  `<button onclick="log.push(this.textContent + ' ' + this.closest('tr, li').textContent.trim().split(' ')[0]);${then}">${says}</button>`;
const rows = (all: [name: string, more: string][]) =>
  `<table aria-label="Orders"><tbody>${all.map(([n, more]) => `<tr><td>${n} </td><td>${more}</td></tr>`).join('')}</tbody></table>`;
const PICKS = rows(['Ada', 'Bo', 'Cy', 'Di', 'Eve'].map((n) => [n, b('Pick')]));
const EDITS = rows([
  ['Milk', `${b('Edit')} ${b('Delete')}`],
  ['Buns', `${b('Edit')} ${b('Delete')}`],
]);
const PAIR = rows([['Shirt', `red ${b('Remove')} blue ${b('Remove')}`]]);
const LIST = '<ul aria-label="Todo"><li>Bread</li><li>Milk</li><li>Milk</li></ul>';
const NAMES = '<table aria-label="Names"><tr><td>Ada Lee</td></tr><tr><td>Bo Ray</td></tr></table>';
const DROP = b('Drop');
const ORDERS = rows([
  ['Milk', `Open</td><td>${DROP}`],
  ['Buns', `Shut</td><td>${DROP}`],
]);

/** What the page does between two lines. */
const js = (does: string) => `js:${does}`;
const FIRST_GONE = js("document.querySelector('tr button').remove()");
const DRAWN = js("for (const x of document.querySelectorAll('tbody, ul')) x.innerHTML = x.innerHTML");
const rowGone = (n: string) =>
  js(`[...document.querySelectorAll('tr')].find((r) => r.textContent.startsWith('${n}')).remove()`);

/** The page writes what is in a place anew, or uses its elements again by their place, as a list with no keys does. */
const writes = (how: 'anew' | 'again', sel: string, html: string) =>
  js(`${how}(document.querySelector('${sel}'), ${JSON.stringify(html).replaceAll('</', '<\\/')})`);
const DRAWS = `
const anew = (at, html) => { at.innerHTML = html; };
const again = (at, html) => {
  const next = at.cloneNode(false);
  next.innerHTML = html;
  const patch = (a, b) => {
    if (a.nodeName !== b.nodeName) return a.replaceWith(b.cloneNode(true));
    if (a.nodeType === 3) return void (a.data = b.data);
    const [was, now] = [[...a.childNodes], [...b.childNodes]];
    now.forEach((n, i) => (was[i] ? patch(was[i], n) : a.append(n.cloneNode(true))));
    was.slice(now.length).forEach((n) => n.remove());
  };
  patch(at, next);
};`;

/** The page, the lines and what the page does between them, and what was pressed, or how the last line fails. */
type Case = [html: string, lines: string[], want: string | RegExp];
const EDIT = 'save the "Edit" Button in the 1st Row as "k"';
const TWIN = 'save the 2nd "Milk" List Item as "k"';
const UNTOLD = /nobody can tell whether {{k}} is there: it could be any of 2 elements/;
const pick = (kept: string, name = 'x'): Case => [
  PICKS,
  [...kept.split(' | '), `click {{${name}}}`, rowGone('Bo'), `click {{${name}}}`],
  /is there no more|found neither/,
];

const CASES: Case[] = [
  // Gone, with the next one of its tag in its place.
  ...[FIRST_GONE, `${FIRST_GONE}; ${DRAWN.slice(3)}`].flatMap((gone): Case[] => [
    [EDITS, [EDIT, gone, 'click {{k}}'], /{{k}} is there no more/],
    [EDITS, [EDIT, gone, 'ensure {{k}} is visible'], /holds for 0 of 0 \({{k}} is there no more\)/],
    [EDITS, [EDIT, gone, 'ensure {{k}} is in the 1st Row'], /{{k}} is there no more/],
    [EDITS, [EDIT, gone, 'ensure the 1st Row contains {{k}}'], /is there no more/],
    [EDITS, [EDIT, gone, 'ensure {{k}} does not exist', 'click the 1st "Delete" Button'], 'Delete Milk'],
    [PAIR, ['save the 1st "Remove" Button as "k"', gone, 'click {{k}}'], /it, or another one like it/],
  ]),
  [
    rows([['Milk', `${b('Edit', 'this.remove()')} ${b('Delete')}`]]),
    ['click the 1st "Edit" Button, then click it'],
    /was removed/,
  ],
  // A button that is called something else where it stands is that button.
  [
    EDITS,
    [EDIT, js("document.querySelector('tr button').textContent = 'Save'"), DRAWN, 'click {{k}}'],
    'Save Milk',
  ],
  // A twin of it, drawn anew: whether it is there has no answer; where the page kept the other one, it has.
  ...[
    'ensure the "Todo" List does not contain {{k}}',
    'ensure {{k}} does not exist',
    'ensure {{k}} is not visible',
    'ensure {{k}} exists',
    'if {{k}} exists, click the 1st List Item',
    'click {{k}}',
  ].map((line): Case => [LIST, [TWIN, DRAWN, line], UNTOLD]),
  [LIST, [TWIN, js("document.querySelectorAll('li')[2].remove()"), 'ensure {{k}} does not exist'], ''],
  [
    LIST,
    [
      TWIN,
      DRAWN,
      js("setTimeout(() => { document.querySelector('ul').innerHTML = '<li>Bread</li>'; }, 300)"),
      'ensure {{k}} does not exist',
    ],
    '',
  ],
  ...['ensure it does not exist', 'ensure the "Todo" List does not contain it'].map(
    (line): Case => [
      `<ul aria-label="Todo">${`<li>Milk ${b('Go', "const u = document.querySelector('ul'); u.innerHTML = u.innerHTML")}</li>`.repeat(2)}</ul>`,
      [`click the 2nd "Go" Button, then ${line}`],
      /nobody can tell whether it is there/,
    ],
  ),
  // A row that says its name still, though its state changed, is not gone; one whose name is gone is.
  ...[
    ...['ensure {{k}} does not exist', 'ensure {{k}} is not visible'],
    'ensure the "Orders" Table does not contain {{k}}',
  ].flatMap((line): Case[] =>
    ['the 1st Row', 'the "Drop" Button in the 1st Row'].map((thing) => [
      ORDERS,
      [
        `save ${thing} as "k"`,
        writes('anew', 'tr', `<td>Milk</td><td>Gone</td><td>${DROP}</td>`),
        DRAWN,
        line,
      ],
      /nobody can tell whether {{k}} is there/,
    ]),
  ),
  [ORDERS, ['save the 1st Row as "k"', rowGone('Milk'), DRAWN, 'ensure {{k}} does not exist'], ''],
  // One that has a twin by now.
  ...['ensure {{k}} does not exist', 'ensure the "Todo" List does not contain {{k}}'].map(
    (line): Case => [
      '<ul aria-label="Todo"><li>Milk</li></ul>',
      ['save the "Milk" List Item as "k"', writes('anew', 'ul', '<li>Milk</li><li>Milk</li>'), line],
      UNTOLD,
    ],
  ),
  // Of two alike one was taken and one hid: neither is there.
  [
    LIST,
    [
      TWIN,
      js("document.querySelector('ul').innerHTML = '<li>Bread</li><li hidden>Milk</li>'"),
      'ensure {{k}} does not exist',
    ],
    '',
  ],
  // Whether it is there is asked until the time is up, for a list may be written twice.
  [
    `<ul aria-label="Todo">${`<li>Milk ${b('Go', "const u = this.closest('ul'); u.innerHTML = u.innerHTML; setTimeout(() => { u.innerHTML = '<li>Bread</li>'; }, 250)")}</li>`.repeat(2)}</ul>`,
    ['click the 2nd "Go" Button, then ensure it does not exist'],
    'Go Milk',
  ],
  // The page drew the next one of those beside it with its element, or the same one anew.
  ...(['anew', 'again'] as const).flatMap((how): Case[] => {
    const bar = (...all: string[]) => all.map((t) => b(t)).join(' ');
    const inRow = (inner: string) => `<tr><td>Milk </td><td>${inner}</td></tr>`;
    const tags = (...all: string[]) => all.map((t) => `<li>${t} ${b('x')}</li>`).join('');
    const COPY = 'save the "Copy" Button as "k"';
    return [
      [
        rows([['Milk', bar('Edit', 'Copy', 'Delete')]]),
        [COPY, writes(how, 'tbody', inRow(bar('Edit', 'Delete'))), 'click {{k}}'],
        /there no more|found neither/,
      ],
      [
        `<div>${bar('Edit', 'Copy', 'Delete')}</div>`,
        [COPY, writes(how, 'div', bar('Edit', 'Delete')), 'click {{k}}'],
        /there no more|found neither/,
      ],
      [
        `<div>${bar('Edit', 'Copy', 'Delete')}</div>`,
        [COPY, writes(how, 'div', bar('Edit', 'Delete')), 'ensure {{k}} does not exist'],
        '',
      ],
      [
        `<ul><li>${bar('Edit', 'Copy')}</li></ul>`,
        [COPY, writes(how, 'li', bar('Undo', 'Edit', 'Copy')), 'click {{k}}'],
        'Copy Undo',
      ],
      [
        `<ul>${tags('red', 'blue', 'green')}</ul>`,
        ['save the 3rd "x" Button as "k"', writes(how, 'ul', tags('red', 'green')), 'click {{k}}'],
        'x green',
      ],
      [
        `<ul>${tags('red', 'blue', 'green')}</ul>`,
        ['save the 2nd "x" Button as "k"', writes(how, 'ul', tags('red', 'green')), 'click {{k}}'],
        /there no more/,
      ],
      [
        `<ul><li>Ann ${bar('Follow', 'Mute')}</li></ul>`,
        [
          'save the "Follow" Button as "k"',
          writes(how, 'li', `Ann ${bar('Following', 'Mute')}`),
          'click {{k}}',
        ],
        'Following Ann',
      ],
      [
        PAIR,
        [
          'save the 2nd "Remove" Button as "k"',
          writes(how, 'tbody', `<tr><td>Shirt </td><td>red ${b('Remove')}</td></tr>`),
          'click {{k}}',
        ],
        /there no more/,
      ],
    ];
  }),
  // A cell that holds only a button is told as the button is.
  [
    rows([['Milk', `${b('Edit')}</td><td>${b('Delete')}`]]),
    [EDIT, writes('anew', 'tr', `<td>Milk </td><td>${b('Delete')}</td><td>${b('Undo')}</td>`), 'click {{k}}'],
    /there no more|found neither/,
  ],
  // `the` thing waited for is one; two that show for a moment are looked at again.
  [PICKS, ['wait for the "Pick" Button'], /5 elements match|5 .*match/],
  [
    `<p>${b('Go')}${b('Go')}</p>`,
    [js("setTimeout(() => document.querySelector('button').remove(), 250)"), 'wait for the "Go" Button'],
    '',
  ],
  // A list is looked for in no text by itself: one of `contains` and its `not` would always hold.
  ...[
    'ensure the "Names" Table does not contain {{$all(names)}}',
    'ensure no Row containing {{$all(names)}} exists',
    'wait for no Row containing {{$all(names)}}',
    "ensure the 1st Row's label does not contain {{$all(names)}}",
    'ensure {{note}} does not contain {{$all(names)}}',
    'ensure {{note}} does not start with {{$all(names)}}',
    'if "Ada Lee" does not contain {{$all(names)}}, click the 1st Row',
  ].map(
    (line): Case => [
      NAMES,
      ['save every Cell text as "names"', 'save "Ada Lee, Bo" as "note"', line],
      /\{\{\$all\(names\)\}\} is a list, and no text (contains|starts with) a list/,
    ],
  ),
  ...[
    'ensure the "Names" Table contains all of {{$all(names)}}',
    'ensure the 1st Row contains any of {{$all(names)}}',
    'ensure {{note}} contains any of {{$all(names)}}',
    'ensure "Cy Day" contains none of {{$all(names)}}',
  ].map(
    (line): Case => [NAMES, ['save every Cell text as "names"', 'save "Ada Lee, Bo" as "note"', line], ''],
  ),
  // The names in its words are those of the moment it was kept.
  pick('for every Row as "r", if the 1st Cell in {{r}} is "Bo", save the "Pick" Button in {{r}} as "x"'),
  pick('save the 2nd Row as "r" | save the "Pick" Button in {{r}} as "x" | save the 4th Row as "r"'),
  ...['"{{who}}"', '{{who}}'].map(
    (who): Case => [
      PICKS,
      [
        'save "Bo" as "who"',
        `save the Row containing ${who} as "x"`,
        'save "Eve" as "who"',
        'click the "Pick" Button in {{x.query}}',
      ],
      'Pick Bo',
    ],
  ),
  [
    PICKS,
    [
      'save "Bo" as "m.who"',
      'save the Row containing {{m.who}} as "x"',
      'save "Eve" as "m.who"',
      'click the "Pick" Button in {{x.query}}',
    ],
    'Pick Bo',
  ],
  // A place beside another thing is a place: the next one there is not it.
  ...['below', 'after'].map(
    (at): Case => [
      PICKS,
      [
        `save the 1st Row ${at} the Row containing "Ada" as "x"`,
        rowGone('Bo'),
        'click the "Pick" Button in {{x}}',
      ],
      /{{x}} is there no more/,
    ],
  ),
  [
    rows([
      ['Bo', b('Pick')],
      ['Cy', b('Pick')],
    ]),
    [
      'save the Row below the Row containing "Bo" as "x"',
      js("document.querySelector('tbody').append(document.querySelector('tr').cloneNode(true))"),
      rowGone('Cy'),
      'click the "Pick" Button in {{x}}',
    ],
    /{{x}} is there no more/,
  ],
  // A part of a map, however it is written.
  ...[
    ['m.buyer', 'm.buyer'],
    ['m.`the.buyer`', 'm.`the.buyer`'],
    ['`the.buyer`', '`the.buyer`'],
  ].flatMap(([as, name]): Case[] => [
    pick(`save the 2nd "Pick" Button as "${as}"`, name),
    [
      PICKS,
      [`save the 2nd "Pick" Button as "${as}"`, `ensure the 1st Row contains {{${name}}}`],
      /itself is looked for/,
    ],
    [PICKS, [`save the 2nd Row as "${as}"`, `in {{${name}}}, click the "Pick" Button`], 'Pick Bo'],
  ]),
  [PICKS, ['save every "Pick" Button as "m.all"', 'click {{m.all[1]}}'], 'Pick Bo'],
  // One that hid is there no more, until it shows again.
  ...['ensure it is enabled', 'ensure it exists', 'ensure it is "Hide"', 'click it'].map(
    (line): Case => [
      `<ul><li>One ${b('Hide', 'this.hidden = true')}</li></ul>`,
      [`click the "Hide" Button, then ${line}`],
      /was removed|nothing matches it|is hidden/,
    ],
  ),
  [
    `<ul><li>One ${b('Hide', 'this.hidden = true; setTimeout(() => { this.hidden = false; }, 200)')}</li></ul>`,
    ['click the "Hide" Button, then click it'],
    'Hide One, Hide One',
  ],
];

/** On a page alone, whose past is kept: one that hid stood there all the same. */
const HID: Case[] = [
  'ensure it was "Hide"',
  'ensure {{k}} was visible',
  'ensure the 1st List Item contained {{k}}',
].map(
  (line): Case => [
    `<ul><li>One ${b('Hide', 'this.hidden = true')}</li></ul>`,
    [
      'ensure the 1st List Item was visible in the last 1 minute',
      'save the "Hide" Button as "k"',
      `click {{k}}, then ${line} in the last 1 minute`,
    ],
    'Hide One',
  ],
);

for (const how of ['page', 'session'] as const)
  test(`a kept thing, and it, is that element or nothing (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const [html, lines, want] of how === 'page' ? [...CASES, ...HID] : CASES) {
      await page.goto('about:blank');
      await page.setContent(`<script>const log = [];${DRAWS}</script>${html}`);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const got = await withScope('test', 'kept', async () => {
        for (const line of lines)
          try {
            if (line.startsWith('js:')) await page.evaluate(line.slice(3));
            else if (how === 'page') await runSentence(page, line, { timeout: 800 });
            else await runOnDriver(host, line, { timeout: 800 });
          } catch (e) {
            return `${(e as PbError).message}${line === lines.at(-1) ? '' : ` (at ${line})`}`;
          }
        return ((await page.evaluate('log')) as string[]).join(', ');
      });
      if (typeof want === 'string' ? got !== want : !want.test(got) || got.includes('(at '))
        wrong.push(`${lines.join(' | ')}\n    ${got}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });
