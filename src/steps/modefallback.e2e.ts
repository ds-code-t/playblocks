// The setting humanMode: under `fallback` a phrase that looks for what a person sees nothing of goes on in
// full mode, however it is hidden and however the line names it, with a warning in the log; what a person
// sees decides wherever there is some of it. Under `full` every phrase that looks for something, a condition
// and a loop too, finds what a person does not see.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const button = (name: string, style = '') =>
  `<button style="${style}" onclick="window.got = '${name}'">${name}</button>`;
const PAGE = `<h1>Orders</h1><section aria-label="Box">${button('Clear', 'opacity:0')}</section>
${button('None', 'display:none')}${button('Unseen', 'visibility:hidden')}
<div style="position:absolute;left:-500px">${button('Off')}</div>
<button aria-label="Hood" onclick="window.got = 'Hood'">x</button>
<p style="opacity:0">Faint words</p>
<section aria-label="Sum">4</section><section aria-label="Sum" style="opacity:0">5</section>
<div inert>${button('Inert')}</div>`;

/** Each line, and what it presses, or how it fails; `null`: it passes and presses nothing. */
const LINES: [line: string, comes: string | null | RegExp][] = [
  ['click the "Clear" Button', 'Clear'],
  ['click the "Clear" Button in the "Box" Section', 'Clear'],
  ['in the "Box" Section, click the 1st "Clear" Button', 'Clear'],
  ['click every "Clear" Button', 'Clear'],
  ['if the "Clear" Button exists, click the "None" Button', 'None'],
  ['click the "Unseen" Button', 'Unseen'],
  ['click the "Off" Button', 'Off'],
  ['click the "Hood" Button', 'Hood'],
  ['ensure the "Faint words" Text exists', null],
  ['verify the "Faint words" Text exists', null],
  ['save the "Faint words" Text as "f", then ensure "{{f}}" is "Faint words"', null],
  ['ensure the "Clear" Button is visible', /is not visible: transparent/],
  ['click the "Nobody" Button', /no Button is called "Nobody"/],
];

const SPEC = `import { writeFileSync } from 'node:fs';
import { log, pb, profile, test } from 'playblocks';
const LINES = ${JSON.stringify(LINES.map(([line]) => line))};

test('modes', async ({ page }) => {
  const seen = {};
  for (const humanMode of ['fallback', 'full'])
    await log(humanMode, async () => {
      profile({ humanMode, waitTime: 400, whenever: { screenshot: 'off' } });
      const run = async (line) => {
        await page.setContent(${JSON.stringify(PAGE)});
        await page.evaluate('window.got = null');
        const e = await pb(line).then(() => undefined, (x) => x.message.split('\\n')[0]);
        seen[humanMode + ': ' + line] = e ?? (await page.evaluate('window.got'));
      };
      for (const line of LINES) await run(line);
      await run('for every "Clear" Button, click it');
      await run('ensure the "Sum" Section contains "5"');
      await run('click the "Inert" Button');
    }, { type: 'container' });
  writeFileSync('seen.json', JSON.stringify(seen));
});
test('soft', async ({ page }) => {
  profile({ humanMode: 'fallback', waitTime: 200 });
  await page.setContent(${JSON.stringify(PAGE)});
  await pb('verify the "Nobody" Text exists');
});
`;

test('what a person sees nothing of is found in full mode, however it is hidden and named; what a person sees decides otherwise', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, timeout: 90_000 });\n",
    'modes.spec.ts': SPEC,
  });
  // The soft check of what is nowhere fails its test, and it alone.
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const seen = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8')) as Record<string, string | null>;
  for (const mode of ['fallback', 'full'])
    for (const [line, comes] of LINES) {
      const came = seen[`${mode}: ${line}`]!;
      if (comes instanceof RegExp) assert.match(came, comes, `${mode}: ${line}`);
      else assert.equal(came, comes, `${mode}: ${line}`);
    }
  // A loop goes over what a person sees, unless all of it is in full mode.
  assert.match(seen['fallback: for every "Clear" Button, click it']!, /nothing to repeat for/);
  assert.equal(seen['full: for every "Clear" Button, click it'], 'Clear');
  // One of the two is seen, and it says 4: that a hidden one says 5 decides nothing.
  assert.match(seen['fallback: ensure the "Sum" Section contains "5"']!, /Sum/);
  assert.match(seen['fallback: click the "Inert" Button']!, /not interactive/);
  const log = filesLeft(join(dir, 'playblocks-results'))
    .filter(([p]) => p.endsWith('/log.jsonl'))
    .map(([, text]) => text)
    .join('');
  assert.match(log, /full mode: a person could not do \\"click the \\"Clear\\" Button\\"/);
});
