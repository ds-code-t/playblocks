# Windows and Chrome workers

The browser end-to-end run on this machine (Windows 11, 24 logical CPUs) is:

`node scripts/e2e-windows-chrome.mjs`

That command runs two phases and a leak check.

1. Every `src/**/*.e2e.ts` file except the two below, at concurrency 8 (`--test-force-exit --test-timeout=300000 --test-skip-pattern firefox`).
2. Then one file at a time: `src/config/consumer.e2e.ts` (the whole consumer demo) and `src/driver-windows/notepad.e2e.ts`. This phase runs only when the first one passed.
3. At the end, whether or not a phase failed, `scripts/check-leaks.ts`, as `npm run test:e2e` runs it: a session host (`host serve`) a test left running, from a test project in the temp folder or from this repository's own CLI, is listed, ended with its browsers, and fails the run.

Concurrency 8 is the fastest stable count for the browser files. Concurrency 12 and 16 are not stable: short waits fail (the arrow joiner's 2 second budget, a 400 ms hover, a recording checked after 200 ms, a button that is hidden for only 400 ms, and a screenshot judged too faint).

The consumer demo and the Notepad file run afterwards because they cannot share that load. The demo's Notepad test and `notepad.e2e.ts` drive one Windows Notepad, so each Notepad test holds the desktop lock until it ends. The demo's faint-button check fails when the other browser files are running at the same time. The check is unchanged. Firefox is skipped by name. WebKit, Linux and macOS are not part of this run.

`npm run test:e2e` stays at concurrency 1, which also keeps these files apart. It is the slow command.

The consumer suite on its own, from `examples/consumer`, is `npx playblocks test --workers 8`. Chrome is already its browser. Do not pass a Playwright project. Two consumer runs at once share port 4791, so run one at a time.

Windows desktop tests need the session's own windows in front. When LockApp holds the foreground they cannot run, and they are not dropped.
