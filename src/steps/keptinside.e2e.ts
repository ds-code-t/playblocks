// What `contains {{k}}` and `with {{k}}` ask for: a kept thing is that very element, however it was kept and
// whatever others say the same words, and is found nowhere once it is gone; a kept value is looked for in the
// words, and so is the thing's own text. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { NamedElement, nameElement, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const HTML = `<table aria-label="Orders"><tbody>
<tr><td>Ada</td><td><button>Pick</button></td></tr>
<tr><td>Bo</td><td><button>Pick</button></td></tr>
<tr><td>Cy</td><td><button>Only</button></td></tr></tbody></table>
<section aria-label="Side"><p>Pick</p></section>
<p>See the <a href="#">terms</a> now</p>
<p>Mail</p><label>Email <input placeholder="Mail"></label>
<button onclick="hits++">Hit</button>
<button onclick="document.querySelectorAll('tr')[1].cells[1].textContent = 'Pick'">Drop</button>
<button onclick="const [a, b] = document.querySelectorAll('tr'); a.cells[1].append(b.querySelector('button'))">Move</button>
<button onclick="const [a, , c] = document.querySelectorAll('tr'); c.cells[1].textContent = ''; a.cells[1].append(Object.assign(document.createElement('button'), { textContent: 'Only' }))">Swap</button>
<button onclick="document.querySelectorAll('tr button')[1].textContent = 'Taken'">Take</button>
<script>var hits = 0</script>`;

/** The ways a thing is kept: the "Pick" Button of the 2nd Row. */
const KEPT = [
  'save the 2nd "Pick" Button as "k"',
  'click the 2nd "Pick" Button as "k"',
  'ensure the 2nd "Pick" Button is visible as "k"',
  'in the 2nd Row, click the "Pick" Button as "k", then in the Default Context, log "x"',
];
/** What follows, and whether it holds; for a condition, whether what stands behind it is done. */
const AFTER: [line: string, holds: boolean][] = [
  ['ensure the 1st Row contains {{k}}', false],
  ['ensure the 1st Row does not contain {{k}}', true],
  ['ensure exactly 1 Row contains {{k}}', true],
  ['ensure the "Side" Section contains {{k}}', false],
  ['ensure the "Side" Section loosely contains {{k}}', true],
  ['ensure exactly 2 Rows text containing {{k}} exist', true],
  ['ensure the Row with {{k}} contains "Bo"', true],
  ['ensure the 2nd Row contains {{k}}', true],
  ['ensure the 1st Row contains {{k.text}}', true],
  ['ensure the "Side" Section contains "{{k}}"', true],
  ['ensure {{k}} is "Pick"', true],
  ['ensure {{k}} contains "Pi"', true],
  ['ensure "Pick me" contains {{k}}', true],
  ['ensure {{k}} is in the 2nd Row', true],
  ['ensure {{k}} is in the 1st Row', false],
];
/** Lines that keep what they ask about in their own way. */
const LINES: [line: string, holds: boolean][] = [
  // A value is looked for in the words.
  ['save "Bo" as "w", then ensure the 2nd Row contains {{w}}', true],
  ['save "Bo" as "w", then ensure the 1st Row contains {{w}}', false],
  ['save "Bo" as "w", then ensure the 1st Row does not contain {{w}}', true],
  // What a kept thing contains is asked of that thing.
  ['save the 2nd Row as "r", then save the 2nd "Pick" Button as "k", then ensure {{r}} contains {{k}}', true],
  [
    'save the 1st Row as "r", then save the 2nd "Pick" Button as "k", then ensure {{r}} contains {{k}}',
    false,
  ],
  ['save the 1st Row as "r", then save "Ada" as "w", then ensure {{r}} contains {{w}}', true],
  // Each of several is itself.
  [
    'save the 1st "Pick" Button as "a", then save the 2nd "Pick" Button as "b", then ensure the "Orders" Table contains ({{a}} and {{b}})',
    true,
  ],
  [
    'save the 1st "Pick" Button as "a", then save the 2nd "Pick" Button as "b", then ensure the 1st Row contains ({{a}} and {{b}})',
    false,
  ],
  ['save every "Pick" Button as "ks", then ensure the "Side" Section contains any of {{$all(ks)}}', false],
  ['save every "Pick" Button as "ks", then ensure the 2nd Row contains any of {{$all(ks)}}', true],
  // Of the Texts that hold it, one in another, the innermost is meant.
  ['save the "terms" Link as "k", then ensure the Text containing {{k}} contains "now"', true],
  ['save the "terms" Link as "k", then ensure exactly 1 Text contains {{k}}', true],
  // What a thing is called is a text, and every name of it counts.
  ['save the 1st "Mail" Text as "k", then ensure the Textbox whose name contains {{k}} is visible', true],
  // Moved, it is where it is; gone, it is nowhere, and its words are not asked in its place.
  [
    'save the 2nd "Pick" Button as "k", then click the "Move" Button, then ensure the 1st Row contains {{k}}',
    true,
  ],
  [
    'save the 2nd "Pick" Button as "k", then click the "Move" Button, then ensure the 2nd Row contains {{k}}',
    false,
  ],
  [
    'save the 2nd "Pick" Button as "k", then click the "Drop" Button, then ensure the 2nd Row contains {{k}}',
    false,
  ],
  [
    'save the 2nd "Pick" Button as "k", then click the "Drop" Button, then ensure the "Orders" Table does not contain {{k}}',
    true,
  ],
  // Kept by words that fit another by then, that one stands in for it, as for any phrase (`namedFallback`).
  [
    'save the "Only" Button as "k", then click the "Swap" Button, then ensure the 1st Row contains {{k}}',
    true,
  ],
  ['save the "Only" Button as "k", then click the "Swap" Button, then ensure {{k}} is in the 1st Row', true],
  // Beside a value, and in what is read off a thing, it is what it said when it was kept.
  [
    'save "Pick me" as "w", then save the 2nd "Pick" Button as "k", then click the "Take" Button, then ensure {{w}} contains {{k}}',
    true,
  ],
  [
    'save the 2nd "Pick" Button as "k", then click the "Take" Button, then ensure the 1st "Pick" Button\'s label contains {{k}}',
    true,
  ],
  ['save the 2nd "Pick" Button as "k", then ensure the 1st "Pick" Button\'s name contains {{k}}', true],
];

for (const how of ['page', 'session'] as const)
  test(`what is said to be in a thing is the kept thing itself (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    /** Run a line on the page drawn anew: why it failed, if it did. */
    const run = async (line: string, far?: NamedElement): Promise<string | undefined> => {
      await page.goto('about:blank');
      await page.setContent(HTML);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      return withScope('test', 'kept', async () => {
        if (far) nameElement('far', far);
        try {
          await (how === 'page'
            ? runSentence(page, line, { timeout: 500 })
            : runOnDriver(host, line, { timeout: 500 }));
          return undefined;
        } catch (e) {
          const { message, possibleCause = '' } = e as PbError;
          return `${message}\n${possibleCause}`;
        }
      });
    };
    const wrong: string[] = [];
    // One kept in another worker is of a page this one never had: what asks for the thing fails, whichever way it asks.
    const far = new NamedElement({
      type: 'Button',
      description: 'the 2nd "Pick" Button',
      value: 'Pick',
      parts: { text: () => 'Pick' },
    });
    for (const [line, says] of [
      [
        'ensure the 2nd Row contains {{far}}',
        /{{far}} belongs to the page of the test that saved it, and not to this one/,
      ],
      ['ensure the 2nd Row does not contain {{far}}', /{{far\.text}} is what it said/],
      ['ensure the Row with {{far}} is visible', /of the test that saved it/],
      ['click {{far}}', /of the test that saved it/],
      ['ensure {{far}} is visible', /of the test that saved it/],
      ['ensure {{far}} is not visible', /of the test that saved it/],
      ['ensure {{far}} is "Pick"', undefined],
      ['ensure the 1st Row contains {{far.text}}', undefined],
      ['ensure the 2nd Row contains {{far.query}}', undefined],
      ['ensure the 1st Row does not contain {{far.query}}', undefined],
    ] as const) {
      const failed = await run(line, far);
      if (says ? !says.test(failed ?? '') : failed) wrong.push(`${line}\n    ${failed ?? 'it held'}`);
    }
    const all = [
      ...KEPT.flatMap((k) => AFTER.map(([line, so]) => [`${k}, then ${line}`, so] as const)),
      ...LINES,
    ];
    for (const [line, holds] of all) {
      const failed = await run(line);
      if ((failed === undefined) !== holds || (failed && !/: it holds for 0 of 1/.test(failed)))
        wrong.push(`${line}\n    ${failed ?? 'it held'}`);
    }
    for (const kept of KEPT) {
      for (const [row, hits] of [
        ['1st', 0],
        ['2nd', 1],
      ] as const) {
        const line = `${kept}, then if the ${row} Row contains {{k}}, click the "Hit" Button`;
        const failed = await run(line);
        const got = await page.evaluate('hits');
        if (failed || got !== hits) wrong.push(`${line}\n    ${failed ?? ''} pressed ${got} times`);
      }
    }
    // Why not is said: what the things say, or that the kept one is looked for, or is gone.
    for (const [line, says] of [
      ['save "Bo" as "w", then ensure every Row contains {{w}}', /1 of 3; they are "Ada Pick", "Cy Only"/],
      ['ensure the 1st Row contains ("Bo" or "Cy")', /it is "Ada Pick"/],
      ['ensure at most 1 Row contains ("Bo" or "Cy")', /2 of 3; they are "Bo Pick", "Cy Only"/],
      [
        `${KEPT[0]}, then ensure the 1st Row contains {{k}}`,
        /{{k}} itself is looked for; {{k\.text}} is its words/,
      ],
      [
        `${KEPT[0]}, then click the "Drop" Button, then ensure the 2nd Row contains {{k}}`,
        /0 of 1 \({{k}} is there no more\)/,
      ],
    ] as const)
      if (!says.test((await run(line)) ?? '')) wrong.push(`${line}: ${says}`);
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

test('a thing kept in another tab is asked for there alone, where the line says so', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const context = await browser.newContext();
  await context.route('**/*', (r) =>
    r.fulfill({ contentType: 'text/html', body: `${HTML}<a href="/next" target="_blank">Next</a>` }),
  );
  for (const [line, says] of [
    // The same words stand in this tab's 2nd Row, and the thing in the other's.
    ['ensure the 2nd Row contains {{k}}', /nothing says that both are in one place/],
    ['get "a value", then ensure the 2nd Row contains {{k}}', /nothing says that both are in one place/],
    ['ensure the 2nd Row does not contain {{k}}', /nothing says that both are in one place/],
    ['save the 2nd Row as "r", then ensure {{r}} contains {{k}}', /are kept in two browsers or apps/],
    ['enter the 1st Cell text in the Row with {{k}} into the "Email" Textbox', undefined],
    ['in the 1st Tab, ensure the 2nd Row contains {{k}}', undefined],
    ['in the 1st Tab, ensure the 1st Row does not contain {{k}}', undefined],
    ['ensure the 2nd Row contains {{k.text}}', undefined],
  ] as const) {
    const page = await context.newPage();
    await page.goto('https://shop.test/');
    const run = withScope('test', 'tabs', () =>
      runSentence(
        page,
        `save the 2nd "Pick" Button as "k", then click the "Next" Link, then switch to the next Tab, then ${line}`,
        { timeout: 500 },
      ),
    );
    await (says ? assert.rejects(run, says, line) : run);
    for (const p of context.pages()) await p.close();
  }
});
