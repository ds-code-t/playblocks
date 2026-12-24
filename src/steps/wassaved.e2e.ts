// The ledger as one more map, and whether a name was saved, in real runs: a save adds an entry, a reference
// that names the ledger reads it, in this run and a later one, and `saved` is asked of a name in every map, by
// a check, a condition and a loop, with a page and with none.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { runInScope, Scope } from '../data/index.ts';
import { withHands } from '../driver/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import type { DriverHost } from './finder.ts';
import { lineOnSession } from './named.ts';
import { runOnDriver } from './ondriver.ts';

const LEDGER = `import { expect } from '@playwright/test';
import { data, flow, pb, resolve, test } from 'playblocks';

test('a line adds an entry, and only a reference that names the ledger reads it', async ({ page }) => {
  await page.setContent('<table><tr><td>Ada</td></tr><tr><td>Bo</td></tr></table><p role="alert" onclick="this.id = \\'hit\\'">Down: 503</p><h1>a {{service}} b</h1>');
  await pb('ensure "{{ledger: service}}" is not saved');
  await pb('save "slow" to the ledger as "service", then save the Alert to the ledger as "service"');
  expect(resolve('{{ledger: service}} {{ledger: service[0]}} {{ledger: $count(service)}}')).toBe('Down: 503 slow 2');
  expect(data.ledger.get('service')).toBe('Down: 503');
  await pb('ensure "{{ledger: service}}" is "Down: 503", and "{{ledger: service}}" was saved');
  await pb('ensure "{{service}}" is not saved, and "{{ledger: $default(nobody, \\'up\\')}}" is "up"');
  await pb('save every Cell to the ledger as "names"');
  const each = [];
  await pb('for all of {{ledger: names}}:', async () => each.push(resolve('{{$current}}')));
  expect(each).toEqual(['Ada', 'Bo']);
  // What an entry says is words, also where the test has such a name; and it is none of the test's things.
  await pb('save the Heading to the ledger as "braces", then save the Heading as "service"');
  expect(resolve('{{ledger: braces}}')).toBe('a {{service}} b');
  await pb('click {{ledger: service}}');
  await expect(page.locator('#hit')).toHaveText('Down: 503');
  // One with a gap is not saved.
  for (const line of ['save "for {{gone}}" to the ledger as "gap"', 'save "{{gone}}" to the ledger as "gap"'])
    await expect(pb(line)).rejects.toThrow(/needs a value, and \\{\\{gone\\}\\} found nothing/);
  await pb('ensure "{{ledger: gap}}" is not saved');
  // A name with a value in it, and one that turns out a path.
  await pb('save "EU" as "where", then save "up" to the ledger as "service {{where}}"');
  await pb('ensure "{{ledger: {{(\\'service \\' & where)}}}}" is saved');
  await pb('save "a.b" as "where"');
  await expect(pb('save "up" to the ledger as "{{where}}-x"')).rejects.toThrow(/is a path, and the ledger keeps whole/);
});

test('a secret is masked in an entry, and is none', async () => {
  const pin = ['Quokka', '99'].join('-');
  data.set('plain', pin);
  await pb('save "{{plain}}" kept secret as "pin"');
  await pb('save "no such pin {{pin}}" to the ledger as "login"');
  expect(resolve('{{ledger: login}}')).toBe('no such pin ******');
  await expect(pb('save "{{pin}}" to the ledger as "login"')).rejects.toThrow(/keeps no secret, and this value is one/);
  await pb('ensure "{{ledger: $count(login)}}" is "1"');
});

test('one that only a later line tells', async () => {
  data.set('late', ['Wombat', '77'].join('-'));
  await pb('save "pin {{late}} refused" to the ledger as "late"');
  await pb('save "{{late}}" kept secret as "pin"');
});

test('a value that comes to the ledger is waited for', async () => {
  flow('Tell', async () => {
    await new Promise((r) => setTimeout(r, 600));
    await pb('save "done" to the ledger as "told"');
  });
  await pb('run "Tell" in the background, then wait for "{{ledger: told}}", then save it as "got"');
  expect(resolve('{{got}}')).toBe('done');
  await expect(pb('wait for "{{ledger: never}}"', { timeout: 300 })).rejects.toThrow(
    /has no value yet: timed out after 300 ms.*nothing on this computer saved it to the ledger/s,
  );
});
`;

const NAMES = `import { expect } from '@playwright/test';
import { flow, pb, resolve, test } from 'playblocks';
const later = (ms) => new Promise((r) => setTimeout(r, ms));

test('whether a name is saved, in the test, a keyed run and the run', async ({ page }) => {
  await pb('save "" as "empty", then save "T-1" to the run as "token"');
  await pb('ensure "{{empty}}" is saved, and "{{run: token}}" is saved, and "{{test: token}}" is not saved');
  await pb('ensure "{{empty}}" and {{token}} are saved');
  await expect(pb('ensure "{{empty}}" and "{{gone}}" are saved', { timeout: 300 })).rejects.toThrow(/1 of 2 did not hold/);
  await expect(pb('ensure "{{gone}}" is saved')).rejects.toThrow(/nothing is saved as \\{\\{gone\\}\\}/);
  await expect(pb('ensure "{{token}}" is not saved')).rejects.toThrow(/\\{\\{token\\}\\} was saved at .* UTC, as "T-1"/);
  // A default and a data file are saved by nobody.
  await pb('ensure "{{users.ada}}" is not saved, and "{{users.ada.name}}" is "Ada"');
  flow('Pay', async () => pb('save "7" as "total"'));
  await pb('run "Pay" as "paid"');
  await pb('ensure "{{paid.total}}" is saved, and "{{paid.nothing}}" is not saved');
  await expect(pb('ensure "{{paid}}" is saved')).rejects.toThrow(/name of what ran.*the "paid" Step is passed/s);
  // One let go is saved no more, and was.
  await pb('forget "empty"');
  await pb('ensure "{{empty}}" is not saved, and "{{empty}}" was saved in the last 1 minute');
  await expect(pb('ensure "{{empty}}" is saved')).rejects.toThrow(/\\{\\{empty\\}\\} was let go/);
  expect(page).toBeTruthy();
});

test('when it was saved', async () => {
  await pb('save "a" as "one"');
  await pb('ensure "{{one}}" was saved');
  // Since the step before, and not before that.
  await expect(pb('ensure "{{one}}" was saved')).rejects.toThrow(/was saved last at .* UTC \\(looked back to/);
  await pb('ensure "{{one}}" was not saved, and "{{one}}" was saved in the last 1 minute');
  await later(1200);
  await pb('ensure "{{one}}" was not saved in the last 1 second');
  await pb('in the last 1 minute, ensure "{{one}}" was saved');
  await expect(pb('ensure "{{none}}" was saved in the last 1 hour')).rejects.toThrow(/nothing is saved as .*looked back/);
  // A part of a value has no time of its own: told only where the whole was not saved either.
  await pb('save {{({"status": "open"})}} as "order"');
  await pb('ensure "{{order.status}}" is saved, and "{{order.nothing}}" is not saved');
  await expect(pb('ensure "{{order.status}}" was saved in the last 1 minute')).rejects.toThrow(/cannot tell when/);
  await later(1200);
  await pb('ensure "{{order.status}}" was not saved in the last 1 second');
});

test('several names in one question are looked at once', async () => {
  await pb('save "a" as "one", then save "b" as "two"');
  const refused = async (line, why) => {
    const e = await pb(line).then(() => undefined, (x) => x);
    expect(e?.message ?? 'it held', line).toMatch(why);
  };
  await refused('ensure "{{one}}" and "{{two}}" were not saved in the last 2 seconds', /: 2 of 2 did not hold$/m);
  await refused('ensure "{{none}}" or "{{nobody}}" is saved', /: none of them held$/m);
  setTimeout(() => void pb('save "T-3" as "later"'), 400);
  await refused('ensure "{{later}}" and "{{one}}" are saved', /: 1 of 2 did not hold$/m);
  await later(500);
  await pb('ensure "{{later}}" and "{{one}}" are saved');
  // What stands beside it is waited for.
  setTimeout(() => void pb('save "c" as "one"'), 400);
  await pb('ensure "{{one}}" is saved and is "c"');
  await refused('ensure "{{one}}" is not saved and is "c"', /did not hold$/m);
});

test('in a condition and a loop', async () => {
  expect(await pb('if "{{flag}}" is saved, return "yes", else return "no"')).toBe('no');
  await pb('save "" as "flag"');
  expect(await pb('if "{{flag}}" is saved, return "yes", else return "no"')).toBe('yes');
  expect(await pb('if "{{flag}}" was not saved in the last 1 minute, return "yes", else return "no"')).toBe('no');
  await pb('save "1" as "n"');
  setTimeout(() => void pb('save "T-2" to the run as "late"'), 900);
  await pb('until "{{run: late}}" is saved, wait for 200 milliseconds');
  expect(resolve('{{run: late}}')).toBe('T-2');
});

test('a name that was a loop\\'s own is over', async ({ page }) => {
  await page.setContent('<table><tr><td>Ada</td></tr></table>');
  await pb('for every Cell as "cell", log "{{cell}}"');
  await expect(pb('ensure "{{cell}}" is not saved')).rejects.toThrow(/was given with \`as\`/);
});
`;

const LATER = `import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';
test('a later run asks what earlier ones said', async () => {
  expect(resolve('{{ledger: service}}')).toBe('Down: 503');
  await pb('ensure "{{ledger: service}}" was saved in the last 1 hour');
  await pb('ensure "{{ledger: old}}" was not saved in the last 1 hour, and "{{ledger: old}}" is saved');
  await expect(pb('ensure "{{ledger: old}}" was saved in the last 1 hour')).rejects.toThrow(
    /\\{\\{ledger: old\\}\\} was saved last at 2026-01-02 03:04:05 UTC/,
  );
  await expect(pb('ensure "{{ledger: serivce}}" is saved')).rejects.toThrow(/no run on this computer saved it/);
  await pb('if "{{ledger: service}}" was saved in the last 1 hour, pass the test with "service down"');
  await pb('fail the step with "not here"');
});
`;

test('the ledger as a map, and whether a name was saved', { timeout: 240_000 }, async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'data/users/ada.yaml': 'name: Ada\n',
    'ledger.spec.ts': LEDGER,
    'names.spec.ts': NAMES,
  });
  await runTests(dir, {});
  // The run's one file holds each entry with the test and the flow it came from.
  const runs = join(dir, '.playblocks', 'ledger', 'runs');
  const [file] = readdirSync(runs);
  const lines = readFileSync(join(runs, file), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.deepEqual(
    lines.filter((l) => l.key === 'service').map((l) => l.text),
    ['slow', 'Down: 503'],
  );
  assert.equal(lines.find((l) => l.key === 'told').flow, 'Tell');
  assert.equal(lines.find((l) => l.key === 'login').test, 'a secret is masked in an entry, and is none');
  assert.equal(lines.find((l) => l.key === 'late').text, 'pin ****** refused');
  assert.ok(lines.every((l) => !/Quokka|Wombat/.test(JSON.stringify(l))));
  // The record says where each went.
  const results = join(dir, 'playblocks-results');
  const logs = (readdirSync(results, { recursive: true }) as string[])
    .filter((f) => f.endsWith('log.jsonl'))
    .map((f) => readFileSync(join(results, f), 'utf8'))
    .join('\n');
  assert.match(logs, /save service to ledger/);
  // Another machine's run, as publishing brings it back, and a later run here.
  const shared = join(dir, '.playblocks', 'ledger', 'shared');
  if (!existsSync(shared)) mkdirSync(shared);
  writeFileSync(
    join(shared, 'far.jsonl'),
    '{"id":"far/1","key":"old","text":"slow","at":"2026-01-02T03:04:05.000Z"}\n',
  );
  writeFileSync(join(dir, 'ledger.spec.ts'), LATER);
  writeFileSync(join(dir, 'names.spec.ts'), '');
  await runTests(dir, { args: ['ledger.spec.ts'] } as never);
});

test('the same on a live session, which has no step before', async (t) => {
  const cwd = process.cwd();
  process.chdir(tempDir(t, 'pb-ledger-'));
  t.after(() => process.chdir(cwd));
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<p role="alert">Down: 503</p><label>Note <input></label>');
  const driver = new BrowserDriver(page);
  const h: DriverHost = {
    driver,
    kind: 'browser',
    cwd: process.cwd(),
    page,
    snap: async () => (h.last = new Snapshot(await driver.snapshot())),
    input: (fn) => withHands(page, fn),
  };
  const session = new Scope('worker', 'a session');
  const run = (line: string) =>
    runInScope(lineOnSession(session, line), () => runOnDriver(h, line, { timeout: 600 }));
  await run('ensure "{{ledger: service}}" is not saved');
  await run(
    'save the Alert to the ledger as "service", then enter "{{ledger: service}}" into the "Note" Textbox',
  );
  assert.equal(await page.getByLabel('Note').inputValue(), 'Down: 503');
  await run('ensure "{{ledger: service}}" was saved in the last 1 minute');
  await assert.rejects(
    run('ensure "{{ledger: service}}" was not saved in the last 1 minute'),
    /as "Down: 503"/,
  );
  await assert.rejects(run('ensure "{{ledger: service}}" was saved'), /no test runs here/);
  await assert.rejects(
    run('ensure "{{ledger: service}}" and "{{ledger: service}}" were not saved in the last 1 second'),
    /2 of 2 did not hold$/m,
  );
  // A name a line gave stays what it is where the ledger has one spelt the same.
  await run('ensure the "Note" Textbox is visible as "note"');
  await run('save "x" to the ledger as "note"');
  await run('clear {{note}}');
  assert.equal(await page.getByLabel('Note').inputValue(), '');
});
