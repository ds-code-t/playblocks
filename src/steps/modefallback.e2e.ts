// The setting humanMode: under `fallback` a phrase that looks for what a person sees nothing of goes on in
// full mode, however it is hidden and however the line names it, with a warning in the log; what a person
// sees decides wherever there is some of it, its numbers too, and nothing is done twice. Under `full` every
// phrase that looks for something, a condition, a loop and a wait too, finds what a person does not see.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const button = (name: string, style = '') =>
  `<button style="${style}" onclick="got.push('${name}')">${name}</button>`;
/** A row a person sees or not: its Go, and a Hid no person sees. */
const row = (name: string, style = '') =>
  `<tr style="${style}"><td>${name}</td><td>${button('Go').replace("'Go'", `'${name} Go'`)}${button('Hid', 'opacity:0').replace("'Hid'", `'${name} Hid'`)}</td></tr>`;
const PAGE = `<h1>Orders</h1><section aria-label="Box">${button('Clear', 'opacity:0')}</section>
${button('None', 'display:none')}${button('Unseen', 'visibility:hidden')}
<div style="position:absolute;left:-500px">${button('Off')}</div>
<button aria-label="Hood" onclick="got.push('Hood')">x</button>
<p style="opacity:0">Faint words</p>
<section aria-label="Sum">4</section><section aria-label="Sum" style="opacity:0">5</section>
<div inert>${button('Inert')}</div>${button('Seen')}<label>Name <input></label>
<input aria-label="Nick" placeholder="Nick" style="opacity:0">
<table>${row('Ada')}${row('Bo', 'display:none')}${row('Cy')}</table>
<script>onkeydown = (e) => { if (e.key === 'F9') for (const b of document.querySelectorAll('button')) if (b.textContent === 'Seen') b.style.display = 'none'; }</script>`;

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
  // Each of several falls back by itself: what was done is not done again.
  ['click the "Seen" Button and the "None" Button', 'Seen None'],
  ['click the "Seen" Button and the "Hood" Button and the "Clear" Button', 'Seen Hood Clear'],
  ['click the "Seen" Button and the "Nobody" Button', /no Button is called "Nobody"/],
  ['click the "Go" Button in the 1st Row and the "Hid" Button in the 2nd Row', 'Ada Go Cy Hid'],
  ['enter "x" into the "Name" Textbox and the "Nick" Textbox', 'x x'],
  ['click the "Nope" Button or the "None" Button', 'None'],
  // `it`, a kept thing, and several of them, as what a line names.
  ['ensure the "Off" Button exists, then click it', 'Off'],
  ['ensure the "Seen" Button and the "None" Button exist, then click them', 'Seen None'],
  ['click the "Seen" Button, then press "F9", then click it', 'Seen Seen'],
  ['click the "Seen" Button, then press "F9", then ensure it exists', 'Seen'],
  [
    'ensure the "Hood" Button and the "Seen" Button are visible, then press "F9", then click them',
    'Hood Seen',
  ],
  ['click the "Hid" Button in the 2nd Row', 'Cy Hid'],
  ['click the "Hid" Button in the Row containing "Bo"', 'Bo Hid'],
];

/** Lines a number or a place counts in, or that say one of several: what each presses under `fallback` and under `full`. */
const COUNTED: [line: string, fallback: string | null | RegExp, full: string | null][] = [
  ['click the 3rd "Go" Button', /nothing matches Button "Go" #3/, 'Bo Go'],
  ['click the last "Go" Button', 'Cy Go', 'Bo Go'],
  ['in the 3rd Row, click the "Go" Button', /nothing matches Row #3/, 'Bo Go'],
  ['save the 3rd Row as "r"', /nothing matches Row #3/, null],
  ['if the 3rd "Go" Button exists, click the "Seen" Button', null, 'Seen'],
  ['click the "Hid" Button in the 3rd Row', /nothing matches Button "Hid", in Row #3/, 'Bo Hid'],
  ['click the "Hid" Button in the last Row', 'Cy Hid', 'Bo Hid'],
  ['for every Row, click the "Hid" Button in it', 'Ada Hid Cy Hid', 'Ada Hid Cy Hid Bo Hid'],
  ['click the "Clear" Button or the "Seen" Button', 'Seen', 'Clear'],
  ['wait for the "None" Button', /did not appear/, null],
  ['wait for 3 "Go" Buttons', /did not appear/, null],
  ['wait for no "None" Button', null, null],
];

const SPEC = `import { writeFileSync } from 'node:fs';
import { log, pb, profile, test } from 'playblocks';
const LINES = ${JSON.stringify([...LINES, ...COUNTED].map(([line]) => line))};
/** What the page got: each press, and what is typed. */
const GOT = "[...got, ...[...document.querySelectorAll('input')].map((x) => x.value)].filter(Boolean).join(' ') || null";

test('modes', async ({ page }) => {
  const seen = {};
  for (const humanMode of ['fallback', 'full'])
    await log(humanMode, async () => {
      profile({ humanMode, waitTime: 400, whenever: { screenshot: 'off' } });
      const run = async (line) => {
        await page.setContent(${JSON.stringify(PAGE)});
        await page.evaluate('window.got = []');
        const e = await pb(line).then(() => undefined, (x) => x.message.split('\\n')[0]);
        const got = await page.evaluate(GOT);
        seen[humanMode + ': ' + line] = e ?? got;
        if (e) seen[humanMode + ', failed: ' + line] = got;
      };
      for (const line of LINES) await run(line);
      await run('for every "Clear" Button, click it');
      await run('ensure the "Sum" Section contains "5"');
      await run('click the "Inert" Button');
      for (const hide of ["style.display = 'none'", 'style.opacity = 0']) {
        await page.setContent(${JSON.stringify(PAGE)});
        await page.evaluate('window.got = []');
        await pb('save the "Seen" Button as "s"');
        await page.evaluate("document.querySelectorAll('button').forEach((b) => b.textContent === 'Seen' && (b." + hide + '))');
        const e = await pb('ensure {{s}} exists, then click {{s}}').then(() => undefined, (x) => x.message.split('\\n')[0]);
        seen[humanMode + ', kept, ' + hide] = e ?? (await page.evaluate(GOT));
      }
    }, { type: 'container' });
  writeFileSync('seen.json', JSON.stringify(seen));
});
test('soft', async ({ page }) => {
  profile({ humanMode: 'fallback', waitTime: 200 });
  await page.setContent(${JSON.stringify(PAGE)});
  await pb('verify the "Nobody" Text exists');
});
test('strict', async ({ page }) => {
  profile({ waitTime: 200 });
  await page.setContent(${JSON.stringify(PAGE)});
  await page.evaluate('window.got = []');
  await pb('save the "Seen" Button as "s"');
  await page.evaluate("document.querySelectorAll('button').forEach((b) => b.textContent === 'Seen' && (b.style.opacity = 0))");
  const why = await pb('click {{s}}').then(() => undefined, (x) => x.message.split('\\n')[0]);
  writeFileSync('strict.json', JSON.stringify([why, await page.evaluate(GOT)]));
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
  const comes = (mode: string, line: string, want: string | null | RegExp) => {
    const came = seen[`${mode}: ${line}`]!;
    if (want instanceof RegExp) assert.match(String(came), want, `${mode}: ${line}`);
    else assert.equal(came, want, `${mode}: ${line}`);
  };
  for (const mode of ['fallback', 'full']) {
    for (const [line, want] of LINES) comes(mode, line, want);
    assert.equal(seen[`${mode}, failed: click the "Seen" Button and the "Nobody" Button`], 'Seen');
    // A kept thing that hid since is that very thing, out of sight.
    assert.equal(seen[`${mode}, kept, style.display = 'none'`], 'Seen');
    assert.equal(seen[`${mode}, kept, style.opacity = 0`], 'Seen');
  }
  for (const [line, fallback, full] of COUNTED) {
    comes('fallback', line, fallback);
    comes('full', line, full);
  }
  // In strict a person cannot press it, kept or not.
  const [why, got] = JSON.parse(readFileSync(join(dir, 'strict.json'), 'utf8')) as (string | null)[];
  assert.match(why!, /\{\{s\}\} is hidden \(transparent\): a person cannot see it/);
  assert.equal(got, null);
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
