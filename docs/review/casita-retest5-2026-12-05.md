# Casita retest 5, 2026-12-05

Run on the Casita PC (Windows 11, 100% scale, one screen), 11:34 to 11:56 AM MST.
Main was at c267947. `npm ci` and the build passed.
I read the C11 and C8 notes in the changelog, `docs/design.md` and `docs/review/gaps.md` (G33, G34) first.
No fixtures and no screenshots are committed this round. The only things I looked at were counts, roles, and names from a public wiki page and Bambu Studio's own screens. I printed no window titles of personal apps.

## Short answer

- **C11 works on a real WebView2 app (Bambu Studio) and on a real Electron app (VS Code, once it is started with the flag).** Web elements are found and a click lands.
- **C11 does not work on Unity Hub (Electron).** The graft fails with a Playwright error.
- **C11 does not start for VS Code from PlayBlocks.** PlayBlocks does not see VS Code as Chromium, so it never passes the debugging flag. VS Code now keeps its Electron files in a version folder.
- **Still broken (not touched by these commits):** the Tea cell in spec 45, and `ms-settings:` with Settings open behind a desktop program.
- **Full `npm run test:e2e` on Casita:** 126 tests, 121 pass, 4 skipped, 1 fail. The one failure is one Notepad step in spec 45. It passed on 5 reruns, so I count it as a flake. The timing check passes (161 ms).

## The two failed Windows CI runs

I read the failed-job logs with `gh run view --log-failed`.

| Commit | Failed test | What happened |
|---|---|---|
| 27b1cc5 | "the publish block: a block publishes when it finishes, shown in its footer" (`settings44.e2e.ts:114`) | `page.waitForSelector` timed out after 30 s, waiting for the footer `g[data-end="when this finishes: publish to folder:shared-dashboard"]`. |
| c3339b5 | "the built static site: list, filters, detail, timeline, extra source, live refresh" (`dashboard.e2e.ts:156`) | `page.waitForFunction` timed out after 10 s. |

It is **not the same test**. Both are page timeouts in the new dashboard and publish code, on the Windows runner only. Neither touches the Windows driver or the graft. cf26b35 failed on a different test (a lock test on Node 24, fixed by 7e9dbf3).

On Casita both tests pass (ok 16 and ok 117 in my run, and ok 38 for the other publish test). c267947 is titled "Dashboard live refresh counts finished records; publish footer drawn at once", which reads like a fix for exactly these two waits. So they look like races in the dashboard and publish code, fixed or hidden by c267947. I cannot prove that from one passing run.

## Full `npm run test:e2e` on Casita

It ran 6 minutes 20 seconds. 126 tests: 121 pass, 4 skipped, 1 fail.

- The failure is "the demo consumer project passes, through the public package only". Inside it, spec 45's **Notepad** test failed in 1.3 s at `ensure "{{$APP.title}}" contains "Notepad"`: `$APP.title` was empty. Because Notepad failed first, the run never got to the Tea cell step.
- I reran the Notepad test five more times: three with clean Notepad state, two straight after notepad.e2e.ts (so a restored tab was waiting). All five passed. I could not reproduce it.
- Guess: PlayBlocks attached to a short-lived window of Notepad that had no title yet. That is the same kind of fault as the Bambu Studio splash window below.
- The timing check passes: "first step shown on the page" took 161 ms.
- The publish and dashboard tests all pass here: the static site (16), the shared process (19), the graft test (32), the publish block test (38), and the publish footer test (117).
- A leftover Notepad from that run held the text `hello from PlayBlocks`. I closed it.

## 1. C11 graft on real apps

How it works: PlayBlocks starts the app with a DevTools port (and a WebView2 variable), connects, and puts the app's web pages into the snapshot.

| App | Kind | Result |
|---|---|---|
| **Bambu Studio** | WebView2 | **Works.** See below. |
| **VS Code** | Electron | **Works only with the flag.** PlayBlocks never sets the flag (see below). |
| **Unity Hub** | Electron | **Fails.** `port N not reachable: browserType.connectOverCDP: Protocol error (Browser.setDownloadBehavior): Browser context management is not supported.` Same at 3 s and at 15 s. UI Automation alone sees 12 nodes. |
| **Edge** (msedge.exe, as an app) | Chromium | **Works.** 3 pages grafted, 324 then 685 web elements. A click landed. But see the caution below. |

I did not try Teams, the new Outlook, Widgets or Clipchamp. They are Store apps. PlayBlocks starts programs by path, and a Store app started from its link is started by Explorer, which does not pass on the WebView2 variable. Outlook and Teams would also open personal mail and chats.

### Bambu Studio (WebView2)

- Opening took 6.3 s. UI Automation saw **1 node**. The whole window came through the graft.
- 9 pages were grafted: 5 with content (a start page, a side bar, a model page, a wiki page and a release-note page) and 4 blank pages (`about:blank`).
- The tree had 985 nodes at 3 s and 1,440 nodes at 18 s (the release-note page loaded by itself).
- 67 links, buttons and text boxes were findable. Names came through, for example "Language", "Project information", "software".
- `click the "software" Link` worked through the page. The page went from `.../release-note-2-9-2` to `.../en/software`. Focusing a text box worked too.
- **Odd:** all 67 controls are level "reachable", none "visible". Because of that, `ensure the "software" Link is visible` fails after 7 s with `... but it has text "software" and is reachable`. All the pages are stacked at the same place and each one reports itself as shown, so one covers another. Bambu keeps several web views in one window. Elements on the page that is really on top should count as visible.
- **Odd:** the page numbers (`w0`, `w1`, ...) change from run to run. The release-note page was `w5` in one run and `w1` in the next. A test that writes a `w5n189` ref by hand would break. Names are fine.
- **Odd:** after a restart, the first window PlayBlocks attached to was a splash window that was gone 3 s later. Its tree was empty. Native steps then failed: a screenshot said "Windows did not bring the session's window to the front (process 32328 has it)". The click through the graft did not need the window, so it worked. At the time of the first open, the real window was already named "Untitled - BambuStudio" and could be told to the front with the Alt tap. PlayBlocks tested the window it had found 3 s earlier (class `wxWindowNR`, now gone). I checked: right after the open, the root window handle was already invalid (`IsWindow` false).
- After `close the App`, Bambu Studio was **still running**. The step closes the window, but not the app. I stopped it by hand.
- Bambu Studio created its settings folder (`%APPDATA%\BambuStudio`) on the first run. I did not delete it, because I cannot tell what was there before.

### VS Code: no flag

- With PlayBlocks the snapshot shows only the UI Automation source: 14 nodes at 3 s, then 175. No `cdp` line, no error. The port never opened.
- Cause: `chromiumApp()` in `src/steps/graft.ts` looks for `resources/app.asar` or for `icudtl.dat` and `resources.pak` next to the program. VS Code's new layout has only `Code.exe` and a `bin` folder next to it. Its Electron files are one level down, in a folder named by the commit hash (`<hash>\resources.pak`, `icudtl.dat`, `resources\`). So `chromiumApp()` says false and `graftPlan()` returns no args.
- Proof: I started VS Code by hand with `--remote-debugging-port` and the port answered at 3 s. When I gave the same flags through `WindowsDriver` with `graft = { port }`, the graft worked: 799 nodes from the VS Code window, 792 of them web elements. It also shows that Electron works with Playwright's `connectOverCDP`, so the Unity Hub failure is specific to that Electron build.
- Fix idea: also look one folder down for `resources.pak` and `icudtl.dat`.

### Unity Hub: connection error

- The port answered, but Playwright's `connectOverCDP` stopped on `Browser.setDownloadBehavior`. Unity Hub's Electron is older than VS Code's and does not support that call.
- Fix idea: when this error comes up, fall back to connecting to each page target directly (or skip that call), and say so in the `cdp` source note.

### Edge: caution

Edge started with a temporary profile still **signed in with the Windows account** and tried to sync: a "sync-confirmation-dialog" page was grafted and an extension page opened by itself. I only read counts and public page names. I closed Edge, stopped all 16 of its processes that stayed running after the window closed, and deleted the temporary profile. I will not run Edge as an app on this PC again. Dan may want to look at his Microsoft account's device list for a new "Edge" device.

## 2. C8 (paint order, unnamed controls)

C8 lives in the browser capture. On Windows it only runs through the graft, so I checked it on the Bambu Studio pages.

- One button got a name from the accessibility tree (`data-pb-from="name=ax-browser"` shows once).
- Two icon buttons (a search toggle and a round floating button) stay unnamed. Their markup has no text and no label. They may have no accessible name either. I did not check Chromium's own tree for them.
- The `ax-browser` source is **not listed** in the grafted snapshot's `sources` (only `uia` and `cdp`). The graft copies the page's HTML but not its sources.
- No top-layer dialogs were open, so `data-pb-top` was 0. Paint order was not exercised.

## 3. Items from before

| Item | Result | Evidence |
|---|---|---|
| Tea cell in stock spec 45 | **still broken** | `ensure the "Tea" Cell is visible`: "nothing matches it" after 5.3 s. Everything before it passes (picture step 259 ms, Lists tab, Orders table). Nothing in these commits touched `uia.ts`. The cause is the same as in retest 4: Custom elements have an empty type word, so `Row 0` and `Item Row 0` are never read as row and cell. The raw tree is in `docs/review/casita-retest4/testapp-orders-raw-tree.txt`. |
| `ms-settings:` with Settings open behind a desktop program | **still broken** | The Test App was in front, Settings open behind. 2 of 2 runs fail after 15.7 s, "started but showed no window in 15 s". |

## 5. Publish block and local dashboard

They pass in the full e2e run on Casita (tests 16, 19, 38, 72 and 117). I did not run anything beyond that.

## New

1. VS Code is not treated as Chromium (its Electron files moved into a version folder).
2. Unity Hub: `connectOverCDP` fails on `Browser.setDownloadBehavior`.
3. WebView2 apps with several stacked views: every control is "reachable", never "visible".
4. Grafted page numbers (`w0`, `w1`, ...) are not stable between runs.
5. An app with a splash window: attach can bind to the splash and then fail all native steps.
6. `close the App` closes the window but leaves Bambu Studio running. Chrome-based apps (Edge) leave their background processes too.
7. One empty `$APP.title` for Notepad inside the full e2e run. Not reproduced.

## Cleanup

Removed from Casita: my scratch folder, the temporary Edge profile, and the scratch spec and app file. The checkout is clean at c267947.
No Notepad, Test App, Bambu Studio, Unity Hub, VS Code or Edge process of mine is left. The Settings window is open as before (pid 40012).
Left behind: Bambu Studio's settings folder in `%APPDATA%` (made by my first launch). Notepad `.bak` drafts were not touched.
