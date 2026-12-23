// A failure in one line an agent can act on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failureText, runTiming } from './runner.ts';

test('a failure names what was expected, what was there, a close name, and the sentence', () => {
  const message = [
    'Error: \u001b[2mexpect(\u001b[22mlocator).toHaveValue(expected) failed',
    '',
    "Locator:  getByRole('textbox')",
    'Expected: \u001b[32m"A-78"\u001b[39m',
    'Received: \u001b[31m"A-77"\u001b[39m',
    'Timeout:  800ms',
  ].join('\n');
  assert.equal(
    failureText({ message }, 'failed', 'ensure the "Code" Textbox is "A-78"'),
    'Error: expect(locator).toHaveValue(expected) failed; Expected: "A-78"; Received: "A-77"; in "ensure the "Code" Textbox is "A-78""',
  );
  const missing = [
    'Error: expect(locator).toBeDisabled() failed',
    'Expected: disabled',
    'Error: element(s) not found',
    'Did you mean "Archive"? Nothing on the page is named "Archived".',
  ].join('\n');
  const t = failureText({ message: missing, stack: 'Error\n    at /p/tests/a.spec.ts:7:3' }, 'failed');
  assert.match(t, /Did you mean "Archive"\?/);
  assert.match(t, /the element was not found/);
  assert.match(t, /at tests\/a\.spec\.ts:7/);
  // A message of one long word stands in front of the stack's own lines.
  const long = `Error: ${'a/b.c'.repeat(60_000)}\n    at f (C:\\p\\tests\\b.spec.ts:9:3)`;
  const t0 = performance.now();
  assert.match(
    failureText({ message: 'Error: no', stack: long }, 'failed'),
    /^Error: no; at tests\/b\.spec\.ts:9$/,
  );
  assert.ok(performance.now() - t0 < 1000, `${performance.now() - t0} ms`);
  // A long value is told by its beginning: the report holds the whole.
  const reply = 'word '.repeat(200_000);
  const said = [
    failureText({ message: `Error: no\n\nExpected: "x"\nReceived: "${reply}"` }, 'failed'),
    failureText({ message: `Error: ${reply}` }, 'failed'),
  ];
  assert.match(said[0], /^Error: no; Expected: "x"; Received: "word .* word…$/);
  assert.match(said[1], /^Error: word .* word…$/);
  assert.ok(said[0].length < 600 && said[1].length < 2100, said.map((x) => x.length).join(' '));
});

test('Playwright exiting without a report says why, with a fix for a missing package', async () => {
  const { noReport } = await import('./runner.ts');
  const out = [
    'node:internal/modules/package_json_reader:255',
    "Error: Cannot find module '@playwright/test'",
    'Require stack:',
    '- /p/playwright.config.ts',
    '    at Module._resolveFilename (node:internal/modules/cjs/loader:1225:15)',
    '    at Module._load (node:internal/modules/cjs/loader:1051:27)',
    '    at Object.<anonymous> (/p/playwright.config.ts:1:1)',
  ].join('\n');
  const e = noReport(1, out);
  assert.match(e.message, /Cannot find module '@playwright\/test'/);
  assert.equal(e.possibleCause, 'it may not be installed in this project (npm i -D @playwright/test)');
  assert.match(noReport(2, 'Error: boom\nmore').possibleCause ?? '', /npx playwright test/);
});

test('a report whose tests could not load is a configuration error, not "0 failed, 0 passed"', async () => {
  const { loadError } = await import('./runner.ts');
  const noTests = { stats: { expected: 0, unexpected: 0, flaky: 0, skipped: 0 } };
  // Playwright's own report when a spec imports a package that is not installed.
  const missing = loadError(
    {
      ...noTests,
      errors: [
        {
          message:
            "Error: Cannot find package '@playwright/test' imported from /p/tests/a.spec.ts\n\n   at a.spec.ts:1",
        },
      ],
    },
    1,
  );
  assert.equal(missing?.code, 'E_CONFIG');
  assert.match(missing!.message, /could not load the tests: Error: Cannot find package '@playwright\/test'/);
  assert.equal(missing!.possibleCause, 'it may not be installed in this project (npm i -D @playwright/test)');
  // Another package: its own install line.
  const other = loadError({ ...noTests, errors: [{ message: "Error: Cannot find module 'left-pad'" }] }, 1);
  assert.equal(other!.possibleCause, 'it may not be installed in this project (npm i -D left-pad)');
  // A syntax error in a spec: the message, and how to see more.
  const syntax = loadError(
    { ...noTests, errors: [{ message: 'SyntaxError: Unexpected token (3:4)' }, { message: 'Error: two' }] },
    1,
  );
  assert.match(syntax!.message, /SyntaxError: Unexpected token \(3:4\) \(and 1 more\)/);
  assert.match(syntax!.possibleCause ?? '', /npx playwright test/);
  // Nothing ran, nothing said: still not a pass.
  const none = loadError(noTests, 1);
  assert.equal(none?.code, 'E_CONFIG');
  assert.match(none!.message, /no tests ran/);
  // One file failed to load while others ran: the counts are kept.
  const part = loadError({ stats: { expected: 2, unexpected: 1 }, errors: [{ message: 'Error: boom' }] }, 1);
  assert.match(part!.message, /the rest ran: 1 failed, 2 passed/);
  // What a test left running, refused while no test ran: Playwright lists it there too, and skips the next test.
  const late = {
    message: 'PbError: the step at a.spec.ts:4 did not run: its test "Pay" was over\nPossible …',
  };
  const test = (status: string, expectedStatus: string, ran = true) => ({
    ...{ title: status, file: 'a.spec.ts', line: 1 },
    tests: [{ status, expectedStatus, results: ran ? [{ status }] : [] }],
  });
  const suites = [
    {
      specs: [test('expected', 'passed'), test('skipped', 'skipped'), test('skipped', 'passed', false)],
      suites: [{ specs: [test('skipped', 'passed')] }],
    },
  ];
  const left = loadError({ stats: { expected: 1, skipped: 3 }, errors: [late], suites }, 1);
  assert.equal(left!.code, 'E_STATE');
  assert.equal(
    left!.message,
    'what a test left running stopped between two tests: PbError: the step at a.spec.ts:4 did not run: its test "Pay" was over; 0 failed, 1 passed, 2 did not run',
  );
  // A file that does not load comes first.
  const both = loadError({ stats: { expected: 1 }, errors: [late, { message: 'Error: boom' }], suites }, 1);
  assert.match(both!.message, /could not load the tests: Error: boom/);
  // A normal run: nothing to say.
  assert.equal(loadError({ stats: { expected: 3, unexpected: 1 }, errors: [] }, 1), undefined);
});

test('a missing @playwright/test at CLI start is E_CONFIG with the install line', async () => {
  const { toErrorInfo } = await import('../registry/index.ts');
  const e = Object.assign(
    new Error(
      "Cannot find package '@playwright/test' imported from /p/node_modules/playblocks/dist/driver-browser/driver.js",
    ),
    { code: 'ERR_MODULE_NOT_FOUND' },
  );
  const info = toErrorInfo(e);
  assert.equal(info.code, 'E_CONFIG');
  assert.equal(info.cause, 'it may not be installed in this project (npm i -D @playwright/test)');
  const sub = Object.assign(new Error("Cannot find module 'playwright-core/lib/server'"), {
    code: 'MODULE_NOT_FOUND',
  });
  assert.equal(toErrorInfo(sub).code, 'E_CONFIG');
  // Another missing module is still an internal error.
  const other = Object.assign(new Error("Cannot find module './gone.js'"), { code: 'ERR_MODULE_NOT_FOUND' });
  assert.equal(toErrorInfo(other).code, 'E_INTERNAL');
});

test('a web server that did not start says what it printed; a missing spec file is named', async () => {
  const { loadError } = await import('./runner.ts');
  const noTests = { stats: { expected: 0, unexpected: 0 } };
  const out = [
    'Running 3 tests using 1 worker',
    '[WebServer] node:events:497',
    '[WebServer]       throw er; // Unhandled error event',
    '[WebServer] Error: listen EADDRINUSE: address already in use 127.0.0.1:47123',
    '',
  ].join('\n');
  const e = loadError(
    {
      ...noTests,
      errors: [{ message: 'Error: Process from config.webServer was not able to start. Exit code: 1' }],
    },
    1,
    out,
  );
  assert.match(
    e!.message,
    /was not able to start\. Exit code: 1 \(.*EADDRINUSE: address already in use 127\.0\.0\.1:47123\)/,
  );
  const gone = loadError({ ...noTests, errors: [{ message: 'Error: No tests found' }] }, 1, '', [
    'tests/nothing-here.spec.ts',
  ]);
  assert.match(gone!.message, /No tests found \(not found: tests\/nothing-here\.spec\.ts\)/);
});

test('runTiming splits a run into start, first test, setup, tests and after', () => {
  const at = (ms: number) => new Date(1_000_000 + ms).toISOString();
  const report = {
    stats: { startTime: at(1500) },
    suites: [
      {
        specs: [
          {
            title: 'a',
            file: 'a.spec.ts',
            line: 1,
            tests: [
              {
                results: [
                  {
                    status: 'passed',
                    startTime: at(4000),
                    duration: 3000,
                    steps: [{ title: 'Before Hooks', duration: 1200 }, { title: 'x' }],
                  },
                ],
              },
            ],
          },
        ],
        suites: [
          {
            specs: [
              {
                title: 'b',
                file: 'a.spec.ts',
                line: 2,
                tests: [{ results: [{ status: 'passed', startTime: at(7000), duration: 500 }] }],
              },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(runTiming(report as never, 1_000_000, 1_000_000 + 9000), {
    totalMs: 9000,
    startMs: 1500,
    toFirstTestMs: 2500,
    firstSetupMs: 1200,
    testsMs: 3500,
    afterMs: 1500,
  });
  // No report details: only the whole time.
  assert.deepEqual(runTiming({}, 0, 42), { totalMs: 42 });
});

test("a failure's Possible cause: line stays in the CLI's text, as Did you mean does", () => {
  const message =
    'PbError: the element is not shown yet: a person would first click the "Two" Tab\nPossible cause: the test does not click the "Two" Tab first, and the setting reveal keeps steps from doing it on their own (reveal: { select: true } would allow it)';
  assert.match(
    failureText({ message }, 'failed'),
    /Possible cause: the test does not click the "Two" Tab first.*reveal: \{ select: true \} would allow it/,
  );
});
