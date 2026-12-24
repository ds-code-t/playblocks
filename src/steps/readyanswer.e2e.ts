// The answer a line has ready for the Dialog its phrase opens, on Chrome: it is given to that one, however late it
// opens; where none does the line fails; and no line leaves an answer behind for a Dialog that opens later.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { Envelope } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

async function open(t: TestContext): Promise<Page> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  return browser.newPage();
}

const PAGE = `<button onclick="did('A')">A</button><button onclick="did('ask', confirm('Sure?'))">Ask</button>
  <button onclick="did('late'); setTimeout(() => did(confirm('Late?')), 300)">Late</button>
  <button onclick="did('name', prompt('Name?'))">Name</button><button onclick="did('delete', confirm('Delete all?'))">Delete</button>
  <button onclick="did('nick', prompt('Nick?', 'Bo'))">Nick</button><button onclick="did('one', confirm('One?')); did('two', confirm('Two?'))">Twice</button>
  <button onclick="did('slow', confirm('Slow?')); for (const t = Date.now(); Date.now() - t < 1500; );">Slow</button>
  <button class="drop" onclick="did('d1', confirm('1st?'))">Drop</button><button class="drop" onclick="did('d2'); setTimeout(() => did(confirm('2nd?')), 200)">Drop</button><button class="drop" onclick="did('d3', confirm('3rd?'))">Drop</button>
  <button onclick="did('q1')">Quiet</button><button onclick="did('q2', confirm('Quiet?'))">Quiet</button>
  <script>window.all = []; var did = (...x) => all.push(...x.map(String));</script>`;
const NONE = /no dialog opened to accept/;

/** Each line, what the page was told, and how it fails. */
const LINES: [line: string, told: string, fails?: RegExp][] = [
  ['click the "Ask" Button, then accept the Dialog', 'ask true'],
  ['click the "Late" Button, then accept the Dialog, then click the "A" Button', 'late true A'],
  ['click the "A" Button -> click the "Late" Button, then accept the Dialog', 'A late true'],
  [
    'click the "Name" Button -> click the "Name" Button, then answer "Ava" to the Dialog',
    'name null name Ava',
  ],
  // The last of several is the one that is answered, whatever stands in front of the phrase or after it.
  ['click the "Ask" Button 2 times, then accept the Dialog', 'ask false ask true'],
  ['verify click the "Ask" Button 2 times, then accept the Dialog', 'ask false ask true'],
  ['try click the "Ask" Button 2 times, then accept the Dialog', 'ask false ask true'],
  ['click the "Ask" Button 2 times or click the "A" Button, then accept the Dialog', 'ask false ask true'],
  ['click the "Nope" Button or click the "Ask" Button, then accept the Dialog', 'ask true'],
  [
    'click the "A" Button -> try click the "Ask" Button 2 times, then accept the Dialog',
    'A ask false ask true',
  ],
  ['2 times, click the "Ask" Button, then accept the Dialog', 'ask true ask true'],
  // A prompt accepted with nothing typed keeps the text it has.
  ['click the "Nick" Button, then accept the Dialog', 'nick Bo'],
  ['click the "Nick" Button, then answer "" to the Dialog', 'nick '],
  // Two that one press opens after each other have their answers in turn.
  ['click the "Twice" Button, then accept the Dialog, then dismiss the Dialog', 'one true two false'],
  ['click the "Twice" Button, then accept the Dialog, then click the "A" Button', 'one true two false A'],
  [
    'click the "Twice" Button, then dismiss the Dialog, then accept the Dialog, then click the "A" Button',
    'one false two true A',
  ],
  ['click the "Ask" Button, then accept the Dialog, then accept the Dialog', 'ask true', NONE],
  // Each of several things a phrase is on has its own.
  ['click every "Drop" Button, then accept the Dialog', 'd1 true d2 true d3 true'],
  ['click the 1st "Drop" Button and the 3rd "Drop" Button, then accept the Dialog', 'd1 true d3 true'],
  [
    'ensure the 1st "Drop" Button and the 2nd "Drop" Button are visible, then click them, then accept the Dialog',
    'd1 true d2 true',
  ],
  ['click every "Quiet" Button, then accept the Dialog', 'q1', NONE],
  ['click the "Ask" Button and the "Twice" Button, then accept the Dialog', 'ask true one true two false'],
  // Another that is tried has answers of its own, whatever the first was given.
  [
    'click the "Slow" Button or click the "Twice" Button, then accept the Dialog, then dismiss the Dialog',
    'slow true one true two false',
  ],
  ['click the "Slow" Button or click the "A" Button, then accept the Dialog', 'slow true A', NONE],
  // One that failed after its Dialog was answered says so: the answer is given, and the line goes on.
  ['try click the "Slow" Button, then accept the Dialog, then click the "A" Button', 'slow true A'],
  // None opened, or another phrase's.
  ['click the "A" Button, then accept the Dialog, then click the "Ask" Button', 'A', NONE],
  ['click the "A" Button -> click the "A" Button, then accept the Dialog', 'A A', NONE],
  ['click the "Ask" Button -> click the "A" Button, then accept the Dialog', 'ask false A', NONE],
  ['click the "Nope" Button or click the "A" Button, then accept the Dialog', 'A', NONE],
  ['try click the "Nope" Button, then accept the Dialog', '', NONE],
  // The phrase that was to open it failed.
  ['click the "Nope" Button, then accept the Dialog', '', /no Button is called "Nope"/],
  ['try: click the "Nope" Button, then accept the Dialog', ''],
];

test('an answer is given to the Dialog its phrase opens, or the line fails, and none is left ready', async (t) => {
  const page = await open(t);
  const told = () => page.evaluate('all.splice(0).join(" ")');
  for (const [line, does, fails] of LINES) {
    await page.setContent(PAGE);
    const run = runSentence(page, line, { timeout: 700 });
    if (fails) await assert.rejects(run, { message: fails }, line);
    else await run;
    assert.equal(await told(), does, line);
    // One that opens later has no answer: it is dismissed, as any that no line speaks of.
    await runSentence(page, 'click the "Delete" Button', { timeout: 700 });
    assert.equal(await told(), 'delete false', `after ${line}`);
  }
  // It is waited for once, as long as the step has.
  const start = Date.now();
  await assert.rejects(
    runSentence(page, 'click the "A" Button, then accept the Dialog', { timeout: 1500 }),
    NONE,
  );
  assert.ok(Date.now() - start < 2800, `${Date.now() - start} ms`);
});

test('on a session a line that fails takes its answer back', async (t) => {
  const page = await open(t);
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page, { timeout: 300 }), process.cwd(), page);
  for (const line of [
    'click the "Nope" Button, then accept the Dialog',
    'click the "A" Button -> click the "Nope" Button, then accept the Dialog',
    'click the "A" Button, then accept the Dialog',
    'try click the "Nope" Button, then accept the Dialog',
  ]) {
    await assert.rejects(runOnDriver(host, line, { timeout: 300 }), line);
    assert.equal(host.answers?.ready, false, line);
  }
});

test('on a live session a phrase done several times has the Dialogs before the last dismissed, as in a test', {
  timeout: 90_000,
}, async (t) => {
  const cwd = tempDir(t, 'pb-readyanswer-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(PAGE);
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const started = await cli('session', 'start', `http://127.0.0.1:${port}/`);
  assert.ok(started.ok, JSON.stringify(started.err));
  for (const line of [
    'click the "Ask" Button 3 times, then accept the Dialog',
    'try click the "Ask" Button 3 times, then accept the Dialog',
  ]) {
    const r = await cli('step', line, '--timeout', '3000');
    assert.ok(r.ok, JSON.stringify(r.err));
    const told = await cli('eval', '() => all.splice(0).join(" ")', '--mode', 'full');
    assert.equal(
      (told.items?.[0] as { value?: string } | undefined)?.value,
      'ask false ask false ask true',
      line,
    );
  }
});
