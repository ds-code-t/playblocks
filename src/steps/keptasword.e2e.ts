// A kept element is itself in a line and never words of it: what counts or picks, in front of one, is refused
// with the way to say it, where its words would be read as the name of a type that nothing has, and a check
// that none is there would hold. A text that a reference puts where a type stands is refused the same way. On a
// page and on a live session alike, and in a line that a reference holds or that is filled whole.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<ul aria-label="Todo"><li>Bread</li><li>Milk</li></ul>
<table aria-label="Orders"><tbody>${['Ada', 'Bo']
  .map(
    (n) => `<tr><td>${n} </td><td><button onclick="log.textContent += 'Pick ${n}'">Pick</button></td></tr>`,
  )
  .join('')}</tbody></table>
<label>Note <input></label><p id="log"></p>`;

/** The lines, and how the last one fails: what it says, then what it advises; nothing where it holds. */
type Case = [lines: string[], says?: RegExp, advises?: string];
const KEPT = 'save the 1st List Item as "b"';
const TEXT = 'save the 1st List Item text as "b"';
const ROW = 'save the 2nd Row as "r"';
const IT = /{{b}} holds a kept element, which cannot stand here/;
const NO_TYPE = /{{b}} stands here for a type, and no element type is called "Bread"/;
const GONE = "js:document.querySelector('li').remove()";
const LATER = `js:setTimeout(() => { ${GONE.slice(3)} }, 200)`;

const CASES: Case[] = [
  ...[
    ['wait for no {{b}}', 'wait for none of {{b}}'],
    ['ensure no {{b}} exists', 'ensure none of {{b}} exists'],
    ['ensure no {{b}} is visible', 'ensure none of {{b}} is visible'],
    ['verify no {{b}} exists', 'verify none of {{b}} exists'],
    ['ensure every {{b}} is visible', 'ensure all of {{b}} is visible'],
    ['click every {{b}}', 'click all of {{b}}'],
    ['for every {{b}}, click it', 'for all of {{b}}, click it'],
    ['click the {{b}}', 'click {{b}}'],
  ].flatMap(([line, instead]): Case[] => [
    [[KEPT, line], IT, instead],
    [[KEPT, GONE, line], IT, instead],
    [['save every List Item as "b"', line], IT, instead],
  ]),
  [
    [KEPT, 'ensure no {{b.query}} exists'],
    /{{b.query}} holds a kept element/,
    'ensure none of {{b.query}} exists',
  ],
  // What is advised says it.
  ...['ensure none of {{b}} exists', 'ensure none of {{b}} is visible'].flatMap((line): Case[] => [
    [[KEPT, line], /holds for 1 of 1/],
    [[KEPT, GONE, line]],
  ]),
  [[KEPT, 'wait for none of {{b}}'], /timed out/],
  [[KEPT, LATER, 'wait for none of {{b}}']],
  // A line that a reference holds.
  [[KEPT, 'save "ensure no" as "how"', '{{how}} {{b}} exists'], IT, 'ensure none of {{b}} exists'],
  // A text in the place of a type.
  [[TEXT, 'ensure no {{b}} exists'], NO_TYPE],
  [[TEXT, 'wait for no {{b}}'], NO_TYPE],
  [[KEPT, 'ensure no {{b.text}} exists'], /no element type is called "Bread"/],
  [['save "Terms and Conditions" as "b"', 'ensure no {{b}} exists'], /no element type is called "Terms"/],
  [
    ['save "Buton" as "b"', 'ensure no "Pick" {{b}} exists'],
    /called "Buton"/,
    'ensure no "Pick" Button exists',
  ],
  [['save "Card" as "b"', 'ensure no X {{b}} exists'], /no element type is called "X Card"/],
  [[TEXT, 'ensure no "{{b}}" Text exists'], /holds for 1 of 1/],
  [['save "Button" as "b"', 'ensure no "Drop" {{b}} exists']],
  [['save "Button" as "b"', 'ensure no "Pick" {{b}} exists'], /holds for 2 of 2/],
  // Beside a reference that is a word, a kept thing is that thing.
  ...['not', ''].map(
    (neg): Case => [
      [ROW, `save "${neg}" as "neg"`, 'ensure the "Pick" Button in {{r}} is {{neg}} visible'],
      neg ? /is visible/ : undefined,
    ],
  ),
  [[ROW, 'save "Button" as "k"', 'ensure no "Pick" {{k}} in {{r}} exists'], /holds for 1 of 1/],
  [
    [
      ROW,
      'save "Button" as "k"',
      'click the "Pick" {{k}} in {{r}}, then ensure the "Pick Bo" Text is visible',
      'ensure no "Pick Ada" Text exists',
    ],
  ],
  // What a line has in quotes stays as it is written.
  [
    [
      'save "Textbox" as "k"',
      'enter "a  b" into the "Note" {{k}}',
      'ensure the "Note" Textbox value literally equals "a  b"',
    ],
  ],
];

for (const how of ['page', 'session'] as const)
  test(`a kept element is never words of a line (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const [lines, says, advises] of CASES) {
      await page.goto('about:blank');
      await page.setContent(PAGE);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const e = await withScope('test', 'kept', async () => {
        for (const line of lines)
          try {
            if (line.startsWith('js:')) await page.evaluate(line.slice(3));
            else if (how === 'page') await runSentence(page, line, { timeout: 500 });
            else await runOnDriver(host, line, { timeout: 500 });
          } catch (e) {
            if (line === lines.at(-1)) return e as PbError;
            return new Error(`at ${line}: ${(e as Error).message}`);
          }
        return undefined;
      });
      const got = e?.message ?? 'it holds';
      const told = (e as PbError | undefined)?.candidates?.[0];
      if ((says ? !says.test(got) || got.startsWith('at ') : e) || (advises && told !== advises))
        wrong.push(`${lines.join(' | ')}\n    ${got}\n    advises ${told}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

const SPEC = `import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

test('a line that a reference holds, or that is filled whole', async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE)});
  await pb('save the 1st List Item as "b"');
  const refused = (line: string, opts = {}) =>
    expect(pb(line, opts)).rejects.toThrow(/{{b}} holds a kept element, which cannot stand here/);
  data.set('line', 'ensure no {{b}} exists');
  for (const line of ['ensure no {{b}} exists', '{{line}}']) {
    await refused(line);
    await refused(line, { dynamic: true });
  }
  // It is that element where a line filled whole has one, and its words in quotes.
  await pb('save "ensure" as "how"');
  await pb('{{how}} {{b}} is the 1st List Item', { dynamic: true });
  await pb('{{how}} the "{{b}}" List Item is visible', { dynamic: true });
  await page.evaluate(() => document.querySelector('li')!.remove());
  await pb('{{how}} {{b}} does not exist', { dynamic: true });
  // A name no type has, in a line written elsewhere, is that line's own.
  data.set('line', 'ensure no X Card exists');
  await pb('{{line}}');
  await pb('{{line}}', { dynamic: true });
});
`;

test('a kept element is never words of a line in a test: one a reference holds, one filled whole', {
  timeout: 120_000,
}, async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ testDir: 'tests', workers: 1 });\n",
    'tests/line.spec.ts': SPEC,
  });
  const s = await runTests(dir, {}, { ...process.env });
  assert.equal(s.failed, 0, JSON.stringify(s));
  assert.equal(s.passed, 1);
});
