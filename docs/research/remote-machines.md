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

## The layer cut and the two open checks (investigation, Claude, 2026-12-06 afternoon; first item of the remote build)

### Where to cut the layers for the machine server

Read in the code as it stands:

- `src/driver/types.ts` defines `Driver` (snapshot, find, act, reveal, wait, screenshot, close). For desktops it is implemented once, by `WindowsDriver` (`src/driver-windows/driver.ts`), for every platform: it turns the platform's accessibility tree into the canonical tree, merges sources, keeps refs, finds and scores, and works out human input. Below it sits `UiaBackend` (`src/driver-windows/backend.ts`): the raw calls on one window (attach, tree, click, move, drag, wheel, type, keys, value, setValue, focus, resize, screenshot, OCR, paste, front, hasFocus, mainWindow, windowInfo, windowShot, close). PowerShell and the helper (Windows), JXA (Mac) and AT-SPI (Linux) are its backends.
- Element types, profiles, sentences, custom blocks, the human view and identity live in `src/steps`, `src/snapshot` and `src/describe`, above `Driver`.
- The capture sources under a desktop app are the backend's tree, its picture, its OCR, and an embedded app's DevTools port (the graft, `graftPlan` in what was `src/steps/graft.ts`).
- Browsers: Playwright's own protocol is the lowest layer there; PlayBlocks' browser driver and the snapshot engine already work through Playwright from outside.

**The cut:** the machine runs `UiaBackend` (the raw desktop driver), the graft's launch side and DevTools port (the capture source), and Playwright's own server. Everything from `WindowsDriver` up runs on the initiator. `RemoteUiaBackend` is a `UiaBackend` whose calls cross the wire, so the desktop driver, the composite and every step work unchanged. The graft's launch side moved to `src/driver-windows/graftplan.ts` (re-exported from steps) so the machine can run it; an app's DevTools port is reached through a tunnel the server opens only for ports of apps that session launched.

### Does a run-wide map exist?

Yes: the run store (`src/data/runstore.ts`, since 2026-12-02), a file with a lock in the results folder, shared by every worker of a run on one computer, read-write, with the usual saving rules (unique/single, constant, keep N with roll, ignore or error, rules, secret). It is not reachable from another computer. Acted on: it can now be held elsewhere (`PLAYBLOCKS_RUN_MAP`: the machine's own server, which holds it for the initiator while the initiator serves it, else for the run itself), with the same read and write-under-lock calls; and the ordered linked map is a new kind in every read-write map.

### Is one shared path selector used everywhere?

No. Templates read paths through JSONata (names after the first matched exactly); `parsePath` and `walk` (`src/data/path.ts`) served saves and deltas; but `keys.show`, `keys.write`, the `key:` source, the app version reader and the hints split paths on dots themselves (so `orders[0]` or `["a.b"]` broke there), and only the first name of a tree path ignored letter case. Acted on: `selectPath` and `pathHead` (path.ts) are the one selector below a file, `selectTreePath` and `canonicalTreeNames` (tree.ts) the one selector for names in the tree (extension, case, spaces and punctuation ignored at every level), and templates' plain paths go through the same name matching. The tree's clash rule follows the same comparison, checked at load (`runsetup`) and before a push (`playblocks data.names --install` writes the hook).
