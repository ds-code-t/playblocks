# Remote machines (VDIs) for running tests (research, held)

Dan, voice, 2026-12-06 03:00 to 03:33: research overnight, talk in the morning. Nothing here is locked; the points Dan said in the call are marked "(Dan)", everything else is a proposal.

## What Dan described

- A small utility, not part of the Workbench, that makes it simple to run tests on many VDIs. (Dan)
- Each VDI is known by its **machine name**, the one thing that survives a rebuild in his corporate setup; IP and the browsers present are details that may change, with their history. (Dan)
- The moment a test connects to a machine, the machine is registered if it is new and linked to the run's log entry, the same linking pattern as everything else. (Dan)
- The dashboard (local or the GitHub Pages one) treats a machine as one more entity: which tests ran there, failure rates, and a click shows whether it is online now. (Dan)
- The connection setup is its own simple page, not Blockly: a list with plus and minus, each entry a template (human name, address, port, tags, proxy entry). A name like "Machines", avoiding "dashboard". (Dan)
- "Run on" is a setting with inheritance scope at any level, naming a category or tags ("Windows 11 with Edge") rather than one machine; whatever opens a browser or app under it goes to a matching machine. (Dan)
- Control: a machine with too many failures stops getting work; maybe shut down. The list of machines could live on a GitHub page and be inherited, like the dashboards, with load balancing and per-machine statistics. (Dan)

## What Playwright already gives

- **A browser server on each machine.** `npx playwright run-server --port <port> --host 0.0.0.0` serves browsers over Playwright's own protocol; a test connects with `connectOptions: { wsEndpoint }` (Playwright Test) or `browserType.connect()`. Launch options such as `headless` and `channel` are set on the server side when connecting remotely, and `run-server` accepts launch options sent in a header by the client. ([run-server options](https://github.com/microsoft/playwright/issues/26482), [Playwright docs commit adding run-server](https://code.gitlink.org.cn/kyfx/playwright/commit/e4413f208927d86e47184e6c9007badc8234ee5a), [Vitest on run-server launch options](https://vitest.dev/guide/browser/playwright))
- **Versions must match.** The connecting Playwright and the server's must share major and minor version (1.2.3 works with 1.2.x). ([Playwright BrowserType.connect](https://playwright.dev/docs/api/class-browsertype)) This is the most common failure, so the startup script pins the version.
- **The test machine's network.** `exposeNetwork: '<loopback>'` lets a remote browser reach the test machine's localhost (a dev server). ([Microsoft Playwright Testing: local apps](https://learn.microsoft.com/en-us/azure/playwright-testing/how-to-test-local-applications))
- **Sharding** splits a suite across machines (`--shard=1/4`), each writing a blob report merged later with `merge-reports`. ([Playwright sharding](https://playwright.dev/docs/test-sharding)) This is for whole runner processes on each machine, not for browsers served remotely; PlayBlocks' run records already merge per test.

## What Playwright does not give

- No "what are you" question: the server does not report the machine name, the OS or the installed browsers. Connecting once gives the browser and version (and the OS from a blank page's user agent); the machine name has to come from the machine.
- No status, queue or shutdown command, and no discovery of machines on the network.
- **Desktop apps.** `run-server` serves browsers only. A Windows app on a VDI needs PlayBlocks itself on that machine: either the whole test runs there (shard to it), or PlayBlocks' agent host runs there and the test drives the app through it. This is the larger piece of work and decides the shape of the utility.

## Proposal

1. **The machine side: one startup script** (PowerShell on Windows, shell elsewhere), copied once. It installs the pinned Playwright version and browsers if missing, starts `run-server` on a fixed port, restarts it if it stops, and serves a tiny info note beside it (`/pb-info`: machine name, OS, browsers and versions, tags, Playwright version, a machine ID for setups where names are not stable). Optional: an authenticated control port with three commands (stop taking work, restart the server, clear browser data). Powering machines on and off stays with the VDI platform (Citrix, VMware, Azure Virtual Desktop), usually in the admins' hands.
2. **The list of machines** is data, like the proxy map: name, address, port, tags, proxy entry, notes. It can live locally, in the project, or on a shared page (GitHub Pages) and be inherited, the way the dashboards are. A "Machines" page edits it (plus, minus, a form per entry) and shows each machine's state.
3. **Run on** (setting, any scope): `{ runOn: 'tag:windows11 edge' }` or a name. When a step or the test opens a browser, PlayBlocks picks a healthy matching machine, connects, and records the machine on the run (name, address at the time, browser and version).
4. **Health and load.** Before handing out work, a quick check (the server answers, the version matches, the network doctor's checks for that machine's proxy). Load: least busy first, from PlayBlocks' own records of what it sent where. A machine whose recent failure rate stands out against the same tests elsewhere is benched automatically and shown as benched; the dashboard keeps the history.
5. **The dashboard** gets a Machines entity: runs per machine, failures per machine compared with the same tests on other machines (so a sick machine stands out from a broken test), online now, last seen.

## Questions for the morning

1. Desktop apps on VDIs: should whole tests run on the machine (simplest, uses sharding), or should a test on one machine drive apps on others through PlayBlocks' agent host?
2. Where the list of machines lives first: the project's files, the local dashboard, or a shared GitHub page?
3. Should benching be automatic by default, and what counts as "too many failures" (for example, three failures in a row of tests that pass elsewhere)?
4. Is an authenticated control port on each machine acceptable to your admins, or should control stay to "stop sending work"?
