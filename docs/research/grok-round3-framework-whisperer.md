# Round 3, session 11 (framework whisperer): what React, Vue, Angular, Svelte, Lit and the UI kits leave behind (Grok)

Status: part of the PLA-15 round 3 write-ups, batch 3. Build's report (`r3-11-build2.md`, checked to be session 11) is copied unchanged below. I checked it and the packages it names. **I did not re-run any of its experiments.** The owner stopped the research before I could. Every re-run in section 7 is marked NOT RUN. The raw answers are in `grok-round3-raw/`.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7).

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+ x86_64 |
| Browser | Chrome for Testing 156.0.8078.4, headless shell at `/opt/pw-browsers/chromium_headless_shell-1248/.../chrome-headless-shell` |
| Playwright | 1.64.0 (Apache-2.0). Driver imported from `/workspace/node_modules/playwright` |
| Node | v22.23.3 |
| Python | 3.10.22, not used |
| Headless | yes |
| Hardware | 2 cores, MemTotal 4024496 kB, no `/dev/dri`, no GPU |

Could not run: Firefox and WebKit (not installed). Windows WinForms. No headed display, so GTK, Qt and Electron were not started.

Packages actually installed (npm `version` and `license`): React 18.3.1 MIT, React 19.3.1 MIT, Vue 3.5.47 MIT, `@angular/core` 22.3.2 MIT, `@angular/material` 22.3.2 MIT, Svelte 5.60.2 MIT, Lit 3.3.3 BSD-3-Clause, `@mui/material` 9.6.0 MIT, `@mui/x-date-pickers` 9.19.0 MIT, Vuetify 4.3.6 MIT, `@shoelace-style/shoelace` 2.20.1 MIT, esbuild 0.28.2 MIT, dayjs 1.11.23 MIT, rxjs 7.8.2 Apache-2.0, `@emotion/react` 11.14.0 MIT.

`npm install` needed `--legacy-peer-deps` because the React 18 alias and MUI/Emotion cannot agree on one React. The MUI bundle uses the direct `react@19.3.1`. React 18 is only the `react18` alias. Loop 2 also installed `typescript` 6.0.2 (Apache-2.0; Angular 22 `ngc` requires >=6.0.0 and <6.1.0), `@angular/compiler-cli` 22.3.2 (MIT), and `@babel/core` 8.1.5 (MIT; the linker rejects Babel 7).

### 1b. What I did and did not do

| Item | Value |
|---|---|
| Re-runs | none. NOT RUN (stopped by the owner, 7:46 PM MST). I had installed the dependencies in `rerun/s11` (esbuild 0.28.2, react and react-dom 19.3.1, the React 18 alias, vue 3.5.47, lit 3.3.3, svelte 5.60.2) and ran no script |
| Checked | that this is session 11 and not session 12; every package version and licence Build names (section 6); the internal consistency of the numbers |
| My box | Debian 13, full Chrome 156.0.8078.47, Playwright 1.65.2 (not used for this file) |

## 2. Summary

Checked summary (mine):

- This session asks what a framework leaves on a page that a composite can read: React fibers, Vue instances, Angular debug objects, Svelte meta, Lit properties, and UI-kit class names. All on local copies of one toolbar-list-dialog-date page.
- **Nothing was re-run.** Every result is Grok-only. Only R1 and R2 come with code that is complete, and I did not run them.
- Build's main findings, unverified: dev builds name components; production builds mostly do not (Vue 0 instances, Angular `ng` gone, Svelte meta null), except React `displayName`, Lit property keys and tag names.
- Build's other finding, unverified: the accessibility tree already gives the role and name for MUI, Material and Shoelace. A framework name beat it in 2 of 9 widgets. Build's own bar (50%) failed.
- Build corrected itself in loop 2: the loop 1 "MUI `#save` is role `none`" was wrong (the button is `button` / `SAVE`; `none` is an ancestor). The results table row FW13 still shows the old text. See the cross-check.
- Checked: every package version Build names exists on npm and its licence is as Build says. All 19 are MIT, BSD-3-Clause or Apache-2.0. All are on the ship list. No GPL or AGPL.
- Checked: `r3-11-build2.md` is session 11 (title, FW0 to FW19). It has no session 12 content. The final differs only in wording (5 places).
- Ethics: local fixtures only. Nothing aimed at third-party bot protection.
- Rows: 24 (FW0 to FW18 and L2-1 to L2-5). All UNVERIFIED except L2-4 (the evaluate is shown in full). R1 and R2 are complete scripts with output but are NOT RUN by me.

Build's own summary, unchanged:

- Same toolbar, list, dialog and date field in React 18, React 19, Vue 3, Angular 22, Svelte 5, Lit, plain HTML, MUI, Angular Material, Vuetify and Shoelace. Local only.
- F1 check: 8 rows, popover open, 31 light-DOM truth keys (F3 has 32). Keys were counted, not matched on.
- Scripts off: client roots are empty. React SSR HTML keeps Save and the list. The closed dialog is not in that HTML.
- React's container fiber has no `.child` and no `.current`. The return walk from the button finds SaveButton, Toolbar and App.
- `displayName` survives minify. `function.name` does not, unless `keepNames`. Hook state survives. Handler `.name` stays `onSave` (the prop key).
- React 18 prod inject still has `findFiberByHostInstance`. React 19.3.1 inject does not. A hook installed after load sees 0 commits.
- Vue `__vueParentComponent` is dev-only, unless `__VUE_PROD_DEVTOOLS__`. The hook buffer fills with `perf:*`.
- Angular `ng.getComponent` is dev-only. Prod `ng` is `ɵcompilerFacade`. A `COMPILED` define was not AOT.
- Svelte dev meta: `SaveButton.svelte` line 8. Prod meta is null. Lit prop keys survive minify. `innerText` misses shadow. AX does not.
- MUI's full AX tree says button SAVE and date spinbuttons. Prod fibers say `Styled(button)`, not `Button`. A `#save` join said role `none`. That join is wrong.
- Angular Material's date input is an AX textbox. Dev directives name it a datepicker. Vuetify prod crashed on bare `process`; after a banner, names were gone and `v-*` classes remained.
- Shoelace's published file is a module graph (AX generic). A three-component bundle produced button, dialog and textbox. Fiber reads left the observer at 0.
- Loop 2: AOT keeps tags and drops `window.ng`. MUI `#save` is button `SAVE` when query and the AX tree are read together. React and Vue keep `ConfirmDialog` with no DOM node. Svelte prod keeps empty comments only. Lit's shadow button is in the AX tree and not in `innerText`.

## 3. Results table

Tags in this file:

- **RAN**: the file shows the full code and its exact output, or I ran my own code and show both. A row that has output but only a code fragment is **UNVERIFIED**.
- **UNVERIFIED**: no complete runnable code in the file for that row, or I did not run it. It is Grok-only.
- **HELD** / **DIDN'T HOLD** / **NOT RUN**: my own re-run on the box (section 7).
- No row is tagged SOURCE or IDEA. The file has no outside citations to resolve (checked: no URL other than local ones).

Median of 5, in ms. Min and max are in section 4. Tier "copy" is our page. Observer was reset after load and stayed at 0 for the reads.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| FW0 | F1: 8 rows, popover open, 31 truth keys. F3: 32, banner, "Save changes", dialog open, Ada Lovelace. No errors | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | out | fixture script | n/a | holds |
| FW1 | Scripts off: CSR root empty. SSR keeps Save and Alpha. Lit leaves lab-app. Angular leaves app-root | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | JS disabled | n/a | holds |
| FW2 | Container walk finds 0 (`child` false, no `.current`, `altChild` true). Return walk finds SaveButton, Toolbar, App | UNVERIFIED (`probe.mjs` not supplied). The reduced app in R2 (section 7) shows the same read with full code and output. NOT RUN by me | copy | fiber read | 2.3–2.6 | holds |
| FW3 | displayName stays. Prod fn Ic/Ac/Nl (18) or dd/Td/Yf (19) unless keepNames. Hooks [false, "2026-12-05"]. onSave src `() => setOpen(true)` vs `()=>n(!0)` or `()=>t(!0)` | UNVERIFIED (`correct.mjs` not supplied). The reduced app in R2 shows `displayName` against `fn` with full code and output. NOT RUN by me | copy | same read | 2.4–2.6 | holds |
| FW4 | Hook before load: React 18 findFiber true both modes. React 19 findFiber false, 1 commit, names listed. Late hook commits 0 | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | page on the copy | hook global before load | n/a | holds |
| FW5 | Vue dev found 6 (open false, date 2026-12-05). Prod found 0, flag true, click works. Prod+devtools found 6 | UNVERIFIED (`probe.mjs` not supplied). The reduced app in R1 (section 7) shows the dev against prod split with full code and output. NOT RUN by me | copy | reads __vueParentComponent | 3.0–3.1 | holds |
| FW6 | Unfiltered Vue hook: 15 perf:*. Filtered: the component names plus app:init 3.5.47 | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | page on the copy | hook global before load | n/a | holds |
| FW7 | Angular dev: SaveButton2, 16 context objects. Prod and COMPILED: ng is ɵcompilerFacade only, 14 context numbers, rows []. Tags stay | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | dev publishes ng | 3.7 / 3.0 / 2.8 | holds; not AOT |
| FW8 | Svelte dev meta SaveButton.svelte line 8, parent tag Toolbar. Prod meta null | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | dev adds $state and other runes | 4.2 / 2.5 | holds |
| FW9 | Lit dev ctor LabApp props open,date. Prod ctor tt, same props. innerText misses Save. AX button:Save and Date:Date | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | reads element fields | AX 2.5–2.6 | holds |
| FW10 | No framework fields. Date input AX role Date in en-US and fr-FR. Value stays 2026-12-05 | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | locale setting | ~2.0 | holds |
| FW11 | Hydrate against Save!! throws minified #418, then click works. React 18 HTML + React 19 script: no console error. Reuse not measured | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | the mismatch error | 2.5 | holds |
| FW12 | SSR script removed: Save and Alpha stay, #dlg absent, click does nothing | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | script blocked | 2.2 | holds |
| FW13 | MUI dev: MuiButtonBaseRoot, ButtonBase2, MuiButtonRoot, Button2. Prod: Styled(button), Styled(Component), Xf, c9. Full AX button:SAVE and spinbuttons. #save join role none | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | fiber read; AX outside | ~2.5 | holds |
| FW14 | Material AX: button Save, date textbox, list generic. Dev names _MatButton, _MatList, _MatDatepickerInput | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | dev window.ng | 6.0 (min 5.4 max 8.1) | date and list only |
| FW15 | Vuetify dev 63 components (VBtn, VList, VDatePickerHeader). Prod: process is not defined. Prod2: found 0, classes v-btn v-list v-picker | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | the prod crash | lens 6.9; AX 7.7 | holds |
| FW16 | Raw Shoelace: class-map.js resolve error, AX generic. Bundle: SlButton/SlDialog/SlInput, AX button/dialog/textbox. innerText misses dialog | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | module error | AX 2.9 | holds |
| FW17 | Lens reads left observer at 0. New globals empty except framework `devtoolsFormatters` | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | observer script | 2.9 | holds |
| FW18 | SaveButton string true in React and Vue prod; SecretBlip false; app-save true in Angular prod; save-button true in Lit prod; VBtn true in Vuetify. Toolbar needle collides with UI text | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | out | none | n/a | holds |
| L2-1 | Real AOT (ngc 22.3.2 + Babel linker). Tags `app-save` stay. `window.ng` is absent. Class name `SaveButton` is gone. `__ngContext__` is a number | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | none on this read | n/a | stuck met |
| L2-2 | Same-session MUI `#save`: query, full AX tree, and partial AX tree all say button `SAVE`, ignored false, backend id 15. Role `none` is an ancestor, not the button | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy / out | CDP only | 10.2 (min 7.4 max 20.8) | loop 1 join not reproduced |
| L2-3 | Dialog closed: React and Vue still have `ConfirmDialog` in the framework tree and not in the DOM or AX. Lit's `<confirm-dialog>` host is in the shadow tree; `#dlg` is not | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | none | n/a | stuck met |
| L2-4 | Svelte prod: meta null, no dataset, seven empty comments, `window.__svelte` is `{v:{}}`. Dev parent file is `svelte/Toolbar.svelte` line 9 | RAN (the evaluate is shown in full, R3 in section 7; the page `dist/svelte-prod.html` is not) · NOT RUN by me | copy | none | n/a | stuck met |
| L2-5 | Lit `#save`: light query and `innerText` miss it, AX says button Save. Host ctor is `SaveButton` in dev and `G` in prod. Shoelace `#save` is a light-DOM `SlButton`; query, innerText, and AX all succeed | UNVERIFIED (`probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `ratio.mjs` and the `dist/` pages were not supplied; output only). NOT RUN by me | copy | none | n/a | Lit stuck met; Shoelace Save does not |

## 4. Experiments

Environment: section 1. First pass `research/fw/probe.mjs`: HAR record, `routeFromHAR` `notFound: 'abort'`, observer before load, reset after ready. File: `results/out.json`. Correction: `correct.mjs` and `mui-fwd.mjs` load `dist/` directly (these apps make no network calls). File: `results/correct.json`.

### FW0. Fixture check

`probe.mjs` opens `/f1`, waits for `window.__ready`, counts `#vlist .row` and `[data-truth]`, then `/f3`. Output:

```text
{"errors":[],"info":{"rows":8,"pop":true,"truthLight":31,"ready":true,"title":"Lab f1"},"seenAfterReset":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"f3":{"truth":32,"banner":true,"save":"Save changes","dialogOpen":true,"name":"Ada Lovelace"},"note":"data-truth counted only as a fixture check, not fed to any matcher"}
```

One more `data-truth` is inside the closed shadow and is not in the 31. It was never given to a matcher.

### FW1, FW11, FW12. Scripts off, blocked bundle, hydrate

`probe.mjs` replayed each HAR with `javaScriptEnabled: false`, and again with `**/*.{js,mjs}` aborted. SSR used `react-dom/server.browser.js` `renderToString`. Mismatch HTML has button text `Save!!`. Cross page is `react18-ssr.html` with the script URL changed to `react19-prod.js`.

```text
react19-dev scripts off: {"hasSave":false,"hasAlpha":false,"hasRootEmptyish":true,"sample":"<body><div id=\"root\"></div><script src=\"react19-dev.js\"></script></body></html>"}
react19-dev bundle aborted: {"innerHasSave":false,"rootHTMLLen":0}
react19-ssr scripts off: {"hasSave":true,"hasAlpha":true,"hasSure":false}
react19-ssr bundle aborted: {"innerHasSave":true,"innerHasAlpha":true,"rootHTMLLen":283}
plain scripts off: {"hasSave":true,"hasAlpha":true,"hasSure":true}
lit-dev scripts off: {"hasSave":false,"sample":"<body><lab-app></lab-app><script src=\"lit-dev.js\"></script></body></html>"}
angular-dev scripts off: {"hasSave":false,"sample":"<body><app-root></app-root><script src=\"angular-dev.js\"></script></body></html>"}
mui-dev scripts off: {"hasSave":false,"hasRootEmptyish":true}
shoelace scripts off: light HTML still contains Save, Alpha, and "Are you sure?"
react19-ssr-noscript click: {"before":false,"after":false} and AX "#dlg" missing, listeners []
react19-ssr-mismatch errors: ["Error: Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the full message or use the non-minified dev environment for full errors and additional helpful warnings."]
react19-ssr-mismatch click: {"before":false,"after":true} text innerHasSave true
crossHydrate: {"recErrors":[],"errors":[],"text":{"save":true,"sample":"ToolbarSavebliparrow\nAlpha\nBeta\nGamma\nDate"}}
```

`hasSure` is false because `ConfirmDialog` returns null while `open` is false, so the dialog is not server HTML. The cross run shows no console error. It does not prove the old DOM was reused.

### FW2 and FW3. React fibers

First lens (`probe.mjs`): first `__reactContainer$` or `__reactFiber$`, then `.child`. On our apps the container wins and `.child` is null. Same result for react18-dev, react18-prod, react19-dev, react19-prod, react19-prod-keepnames:

```text
{"prefixes":["__reactContainer$*","__reactFiber$*","__reactProps$*","__reactEvents$*"],"compCount":0,"comps":[]}
```

MUI's container has `.child`, so that walk returned `compCount` 31, mostly Emotion `Insertion4` / `xz`, then `LocalizationProvider`. Not the button's parents. Those (wrong-root) lens times were still about 2.5–3.8 ms median.

`correct.mjs` `reactDump`: from `#save`, key `__reactFiber$`, follow `.return`. For a function type, record `displayName`, `.name`, up to 3 hook states, and `onClick` / `onSave` name plus `Function.prototype.toString` sliced to 90 chars. Also record container `.current`, `.child`, `alternate.child`.

```text
react18-dev  ms {"n":5,"median":2.6,"min":2.4,"max":8.7}
  button onClick name onSave src "() => setOpen(true)"
  SaveButton / SaveButton  onSave same
  Toolbar / Toolbar
  App / App  hooks [false, "2026-12-05"]
  container {"tag":3,"hasCurrent":false,"child":false,"altChild":true}

react18-prod ms {"n":5,"median":2.6,"min":2.2,"max":7.3}
  onClick src "()=>n(!0)"
  SaveButton / Ic
  Toolbar / Ac
  App / Nl  hooks [false, "2026-12-05"]

react19-dev  ms {"n":5,"median":2.3,"min":2.1,"max":6.3}
  same names as react18-dev, src "() => setOpen(true)", hooks [false, "2026-12-05"]

react19-prod ms {"n":5,"median":2.4,"min":2.3,"max":6.3}
  onClick src "()=>t(!0)"
  SaveButton / dd
  Toolbar / Td
  App / Yf  hooks [false, "2026-12-05"]

react19-prod-keepnames ms {"n":5,"median":2.5,"min":2.1,"max":6.4}
  onClick src "()=>t(!0)"
  SaveButton / SaveButton
  Toolbar / Toolbar
  App / App  hooks [false, "2026-12-05"]
```

`onSave.name` stays `onSave` when the body is `()=>t(!0)`. That name comes from the prop key. Tag 5 host, tag 0 function, tag 3 container. A smaller React 19 bundle (section 7) mangled to `ed` / `fd`, not `dd` / `Yf`. `displayName` did not change. Observer after reset plus 5 walks on react19-dev: all counters 0, `__newGlobals` `[]`, ms `{"n":5,"median":2.9,"min":2.1,"max":2.9}`.

### FW4. React devtools hook

Init script in `probe.mjs` stores `inject` keys and walks `root.current` in `onCommitFiberRoot`.

```text
react18-dev  version 18.3.1 bundleType 1 hasFindFiber true hasFindHost true commits 1
  names ["App","Toolbar","SaveButton","SecretBlip","ArrowBlip","ItemList","ConfirmDialog","DateField"]
react18-prod version 18.3.1 bundleType 0 hasFindFiber true hasFindHost true commits 1
  names ["App","Toolbar","SaveButton","gp","wp","ItemList","ConfirmDialog","DateField"]
react19-dev  version 19.3.1 bundleType 1 hasFindFiber false hasFindHost false commits 1
  names ["App","Toolbar","SaveButton","SecretBlip","ArrowBlip","ItemList","ConfirmDialog","DateField"]
react19-prod version 19.3.1 bundleType 0 hasFindFiber false hasFindHost false commits 1
  names ["App","Toolbar","SaveButton","kS","PS","ItemList","ConfirmDialog","DateField"]
  injectKeys ["bundleType","version","rendererPackageName","currentDispatcherRef","reconcilerVersion"]
late hook on react19-dev, installed after load: {"version":null,"injectKeys":null,"commits":0,"names":null}
```

React 18 prod inject also had `findFiberByHostInstance`, `findHostInstanceByFiber`, `overrideHookState`, `scheduleUpdate` (20 keys in `out.json`). React 19 prod did not. Components with no `displayName` (`SecretBlip`, `ArrowBlip`) show the mangled function name in prod. `__newGlobals` was `[]`. `hookVisible.react` was `"object"`.

### FW5 and FW6. Vue

`probe.mjs` vue lens: every element, dedupe `__vueParentComponent`. `vue-dev.html` lens ms `{"n":5,"median":3.1,"min":2.9,"max":5.3}`:

```text
{"flag":true,"found":6,"comps":[
  {"name":"App","props":[],"setup":{"open":false,"date":"2026-12-05","items":"arr:3"},"tag":"div"},
  {"name":"Toolbar","setup":{"emit":"fn:"},"tag":"div"},
  {"name":"SaveButton","props":["label"],"setup":{"onClick":"fn:onClick"},"tag":"button"},
  {"name":null,"setup":{},"tag":"i"},
  {"name":"ItemList","props":["items"],"tag":"ul"},
  {"name":null,"__name":"DateField","props":["modelValue"],"setup":{"onInput":"fn:onInput"},"tag":"label"}
]}
```

`vue-prod.html`: `{"flag":true,"found":0,"comps":[]}`, lens ms median 3.1 (min 2.2, max 5.0). Click `{"before":false,"after":true}`.

`vue-prod-devtools.html`: found 6, same names, handlers `fn:bound ji` and `fn:n`, lens ms median 3.0 (min 2.7, max 5.3).

Unfiltered hook, 15-slot buffer, `vue-dev.html`: fifteen `perf:start` / `perf:end` and no name. `vue-prod.html`: `{"events":[],"flag":true}`. `vue-prod-devtools.html` did emit the seven `component:added` names plus `app:init` 3.5.47.

`follow.mjs` ignored `perf:*`. `results/follow.json`:

```text
[{"event":"component:added","name":"SaveButton"},{"event":"component:added","name":null},{"event":"component:added","name":"Toolbar"},{"event":"component:added","name":"ItemList"},{"event":"component:added","name":"ConfirmDialog"},{"event":"component:added","name":"DateField"},{"event":"component:added","name":"App"},{"event":"app:init","name":null,"version":"3.5.47"}]
```

The null is the blip. DateField is `__name`, not `name`. Vue dev `__newGlobals`: `["devtoolsFormatters"]`. Prod: `[]`.

### FW7. Angular dev against prod

Angular 22, zoneless `bootstrapApplication`, `Component()(class ...)`, JIT via `@angular/compiler`. One build also defined `COMPILED` true. That is not `ngc`.

`angular-dev.html` lens ms `{"n":5,"median":3.7,"min":3.4,"max":5.9}`. One heap sample `JSHeapUsedSize` 12444492, not a median. `ng` keys included `getComponent`, `getContext`, `getListeners`, `getOwningComponent`, `getHostElement`, `getDirectives`, `applyChanges`, `isSignal`. Context objects 16, numbers 0.

```text
app-root App2 selectors [["app-root"]]
app-toolbar Toolbar2
app-save SaveButton2 selectors [["app-save"]] fields {"clicks":0}
app-blip SecretBlip2
app-list ItemList2 fields {"items":"arr:3"}
app-dialog ConfirmDialog2 fields {"open":"fn:getter"}
app-date DateField2 fields {"date":"fn:getter"}
```

`follow.mjs` `ng.getListeners` / `getOwningComponent`:

```text
{"onButton":[{"name":"click","keys":["element","name","callback","useCapture","type"]}],"onHost":[],"own":"SaveButton2"}
```

The listener is on `<button id="save">`, not on `<app-save>`. CDP `getEventListeners` returned `handler: null`.

`angular-prod.html` lens ms median 3.0 (min 2.5, max 4.5). `ng` keys `["ɵcompilerFacade"]`. Context numbers 14, objects 0, rows `[]`. Globals `["ng"]` only. Click `{"before":false,"after":true}`. `angular-compiled.html`: same single key, context numbers 14, rows `[]`, lens ms median 2.8. Tags `app-save` remain. The string `SaveButton` is absent from `angular-prod.js`. The selector string `app-save` remains. esbuild had already renamed the class to `SaveButton2` in dev.

### FW8. Svelte 5

`correct.mjs` read `#save.__svelte_meta`.

```text
svelte-dev: {"meta":{"loc":{"file":"svelte/SaveButton.svelte","line":8,"column":0},"componentTag":"SaveButton","parentLoc":null,"parentTag":"Toolbar","parentParentLoc":null},"global":"object"}
svelte-prod: {"meta":null,"global":"object"}
```

`parentLoc` is null because the script read `parent.loc`. Loop 2 read `parent.file` on the dev page: `svelte/Toolbar.svelte` line 9, and that object's `componentTag` is `SaveButton` (the component placed there). The grandparent `componentTag` is `Toolbar`, which is what loop 1 called the parent tag. Prod has no meta object, so there is no parent file to read.

### FW9. Lit

```text
dev  {"ctor":"LabApp","props":["open","date"],"open":false,"date":"2026-12-05","shadowText":"Toolbar","bodyInnerHasSave":false,"clicked":false,"bodyInnerLen":0}
prod {"ctor":"tt","props":["open","date"],"open":false,"date":"2026-12-05","shadowText":"Toolbar","bodyInnerHasSave":false,"clicked":false}
dev AX  {"n":5,"median":2.6,"min":2.6,"max":4.3} nodes 52
  roles include button:Save, Date:Date, button:Show date picker Show date picker, spinbutton:Month Month
prod AX median 2.5, same roles
```

`clicked` is false because `lab-app.shadowRoot.querySelector('#save')` does not enter the nested `save-button` shadow. `DOM.querySelector('#save')` also misses it, so the first AX rows say missing. The full tree has the button. `follow.json` pierced one level: inner ctor `SaveButton`, props `["label"]`, `bodyInner` `""`, roles `button:Save`, `button:OK`, `Date:Date`. Bundles: dev 24841 bytes, prod 16583.

### FW10. Plain HTML and the date role

No framework fields. Click `before` false, `after` true. AX `#date` role `Date`. Locale replay:

```text
en-US plain  {"locale":"en-US","value":"2026-12-05"} role Date  axMs median 2.0 (min 1.9, max 2.8)
fr-FR plain  {"locale":"fr-FR","value":"2026-12-05"} role Date  axMs median 1.9 (min 1.8, max 2.8)
en-US react19-dev value 2026-12-05 role Date median 2.0
fr-FR react19-dev value 2026-12-05 role Date median 2.0
```

Angular Material's date input is role `textbox` (FW14). MUI's picker is not a native date input (FW13).

### FW13. MUI names against the accessibility tree

`mui-fwd.mjs`: `.return` from `#save`; for a non-function type read `type.displayName` and `type.render`.

```text
dist/mui-dev.html {"ms":{"n":5,"median":2.6,"min":2.3,"max":17},"chain":[
  {"tag":5,"host":"button"},
  {"tag":11,"typeDisplay":"MuiButtonBaseRoot","renderDisplay":"MuiButtonBase-root","renderName":"MuiButtonBase-root"},
  {"tag":11,"renderName":"ButtonBase2"},
  {"tag":11,"typeDisplay":"MuiButtonRoot","renderDisplay":"MuiButton-root","renderName":"MuiButton-root"},
  {"tag":11,"renderName":"Button2"},
  {"tag":5,"host":"div"},
  {"tag":10,"typeDisplay":"PickerAdapterContext"},
  {"tag":0,"fnDisplay":"LocalizationProvider","fnName":"LocalizationProvider2"},
  {"tag":0,"fnName":"App"}]}

dist/mui-prod.html {"ms":{"n":5,"median":2.4,"min":2.2,"max":14.1},"chain":[
  {"tag":5,"host":"button"},
  {"tag":11,"typeDisplay":"Styled(button)"},
  {"tag":11},
  {"tag":11,"typeDisplay":"Styled(Component)"},
  {"tag":11},
  {"tag":5,"host":"div"},
  {"tag":10},
  {"tag":0,"fnName":"Xf"},
  {"tag":0,"fnName":"c9"}]}
```

Tag 11 is a forward ref. Tag 10 is a context provider. Prod keeps `Styled(button)` and `Styled(Component)` on the object's `.displayName`, not `Button` or `ButtonBase`. This MUI `App` had no `displayName`, so prod is only `c9`.

Class scan in both builds (`out.json`, first 25): `MuiButtonBase`, `MuiList`, `MuiListItem`, `MuiListItemText`, `MuiTypography`, `MuiFormControl`, `MuiFormLabel`, `MuiPickersInputBase`, `MuiPickersSectionList`. The HTML sample also contains `MuiButton-root`.

Full AX tree (`correct.mjs`), both builds, 60 nodes, median 2.2–2.3 ms:

```text
list, button:SAVE, listitem, listitem, listitem, group:Date,
button:Choose date, selected date is Dec 5, 2026,
spinbutton:Month, spinbutton:Day, spinbutton:Year
```

The HAR-replay join of `#save` via `DOM.querySelector` plus `backendNodeId` returned `{"sel":"#save","tag":"BUTTON","role":"none","ignored":true}` and `#date` missing. Loop 2 did not reproduce that. In one CDP session the same backend id is role `button`, name `SAVE`, ignored false. See L2-2. `innerHasSave` was false (`innerLen` 61) while `innerHasAlpha` was true, which matches the uppercase name. Click `after` true.

### FW14. Angular Material

Dev only. No prod build of this library. AX from the HAR replay:

```text
#save button name Save, ignored false
#date input role textbox name Date
#list MAT-LIST role generic
mat-datepicker tag MAT-DATEPICKER, ignored null (no role/name on the joined node)
```

`getComponent`: `_MatButton` (selectors `button[matButton]` and older `mat-button` forms), `_MatList` (`mat-list`), `_MatListItem`. `getDirectives('#date')`:

```text
{"ctor":"_MatInput","selectors":[["input","matInput",""],["textarea","matInput",""]]}
{"ctor":"_MatDatepickerInput","selectors":[["input","matDatepicker",""]]}
```

Date and list: the dev name is a better hint than that AX node. The button is a tie. FW7 says `ng.*` is absent in a prod bundle of this compiler setup. Material itself was not built prod, so those directive names are not claimed for prod. The tag `mat-datepicker` is in the DOM. Lens ms for `ngm-dev.html`: median 6.0, min 5.4, max 8.1.

### FW15. Vuetify

Dev lens ms `{"n":5,"median":6.9,"min":6.2,"max":9.6}`, AX ms `{"n":5,"median":7.7,"min":7.4,"max":12.9}`, 358 nodes, one heap sample 8860048. `found` 63. Names included `App`, `VToolbar`, `VDefaultsProvider`, `VToolbarTitle`, `VBtn`, `VList`, `VListItem`, `VListItemTitle`, `VSheet`, `VPickerTitle`, `VDatePickerHeader`. AX: `#save` button Save, `#list` role list, `#date` missing. Classes `v-toolbar`, `v-btn`, `v-list`, `v-list-item`.

`vuetify-prod.html` error:

```text
ReferenceError: process is not defined
```

Click: `TimeoutError: page.click: Timeout 1500ms exceeded` waiting for `#save`. Empty text. AX 4 nodes, median 0.9 ms.

`vuetify-prod2.js` adds the banner `var process={env:{NODE_ENV:"production"}};`. `correct.mjs`:

```text
{"flag":true,"found":0,"names":[],"classes":["v-toolbar","v-toolbar-title","v-btn","v-list","v-list-item","v-list-item-title","v-sheet","v-picker"],"hasSave":true,"hasAlpha":true,"len":159}
```

No page error. Component objects gone. Classes and text remain. The string scan still finds `VBtn` and `VDatePicker` in the file. They are not on the live objects.

### FW16. Shoelace

`dist/shoelace.js` as one module. Errors:

```text
TypeError: Failed to resolve module specifier "lit/directives/class-map.js". Relative references must start with either "/", "./", or "../".
TypeError: document.getElementById(...).show is not a function
```

Custom elements constructed as `HTMLElement`, `shadow: false`. AX role `generic` for `sl-button`, `sl-dialog`, `sl-input`. `innerHasSave` true, `innerLen` 32. Click `after` false.

`follow.mjs` bundled button, dialog and input (145145 bytes) to `dist/shoelace-bundle.js`. `correct.mjs` on `shoelace2.html`:

```text
rows: sl-button SlButton shadow true; sl-dialog SlDialog shadow text "Are you sure?"; sl-button SlButton; sl-input SlInput shadow text "Date"
open true
bodyHasSure false
lightHasSave true
AX ms {"n":5,"median":2.9,"min":2.5,"max":5.4} nodes 64
roles include button:Save, dialog:Are you sure?, textbox:Date, button:Close, button:OK
```

The constructor matches the AX role. It does not beat it. `body.innerText` misses the dialog text because it is in shadow. Scripts off, the raw page still has the light-DOM words, including "Are you sure?".

### FW17. What the page could see

`fixtures/observer.mjs` before load, `__resetSeen()` after ready, then the lens. Every HAR replay: all ten counters 0. `__newGlobals` was `[]` except `vue-dev`, `angular-dev`, `ngm-dev` and `vuetify-dev`, which reported `devtoolsFormatters` (Angular also `ng` and `ngDevMode`). Those come from the framework, not the lens. Svelte dev also publishes `$state` and the other runes. They do not start with `__`.

### FW18. Strings left in the file

`dist/build-report.json`, exact substring present. `Toolbar` is the visible word too, so it is not used as a name result.

```text
react19-prod:     SaveButton true, SecretBlip false, ArrowBlip false, DateField true
react19-keepnames: SecretBlip true, ArrowBlip true
react18-prod:     SaveButton true, SecretBlip false, DateField true
vue-prod:         SaveButton true, SecretBlip false, DateField true
angular-prod:     SaveButton false, app-save true
svelte-prod:      SaveButton false
lit-prod:         SaveButton false, save-button true
vuetify-prod:     VBtn true, VDatePicker true
ngm-dev:          MatDatepicker true
```

Bytes: react18-dev 1100027, react18-prod 143391, react19-dev 1242403, react19-prod 223407, react19-prod-keepnames 244134, vue-dev 271838, vue-prod 66052, vue-prod-devtools 67188, angular-dev 2390899, angular-prod 962049, angular-compiled 961202, svelte-dev 240206, svelte-prod 72006, lit-dev 24841, lit-prod 16583, mui-dev 2699737, mui-prod 645522, ngm-dev 3903870, vuetify-dev 869549, vuetify-prod 312618, vuetify-prod2 312661, shoelace-bundle 145145.

### L2-1. Angular real AOT

Question: after `ngc` and the linker, do the tags stay, and is `ng.getComponent` gone?

Code: `research/fw/aot/src/app.ts` compiled with `ngc` 22.3.2 (TypeScript 6.0.2, `compilationMode: full`). The emit uses `ɵɵdefineComponent`, not the runtime compiler. esbuild then bundled it with `ngDevMode` defined as `false`. The first bundle, without the linker, did not boot:

```text
Error: JIT compiler unavailable
    at getCompilerFacade
    at ɵɵngDeclareFactory
```

`@angular/common` ships partial `ɵɵngDeclareFactory` calls. Babel 8.1.5 ran `@angular/compiler-cli/linker/babel` on those files (`LINKED_FILES` 11). `/*@__PURE__*/` was stripped so esbuild would not drop `ɵcmp`. That second bundle is the one below. Loop 2 did not install the observer. These are reads of the same kind loop 1 measured at observer 0.

```text
SCAN {"bytes":312544,"atAngularCompiler":false,"ngDeclare":false,"getComponent":true,"SaveButton":false,"SecretBlip":false,"appSave":true,"appRoot":true,"filePath":false}
PAGE {"errors":["log HAS_CMP object"],"info":{"ngType":"undefined","ngKeys":null,"hasGetComponent":false,"hasGetDirectives":false,"ctxType":"number","tags":["app-root","app-toolbar","app-save","app-blip","app-list","app-dialog","app-date"],"hasSave":true,"text":"ToolbarSaveblip Alpha Beta Gamma Date "}}
```

`HAS_CMP object` means `App.ɵcmp` is present. `window.ng` is undefined, so `getComponent` is not a runtime API. A follow-up scan of that file: `getComponent(` false, `getListeners` false, `app.ts` false. The scan hit on `getComponent` was `getComponentDependencies`, not the debug method. `compilerFacade` remains only inside the unused throw helper. Tags and the selector string `app-save` stay. The class name `SaveButton` does not. `__ngContext__` is a number, as in the earlier prod JIT bundle. Stuck bar met: tags remain, `getComponent` absent.

### L2-2. MUI AX join, one session

Question: does `#save` and the full AX tree disagree about the button.

Code: `research/fw/loop2.mjs`. Five times, in one page: `DOM.querySelector('#save')`, `DOM.describeNode`, `Accessibility.getFullAXTree`, `Accessibility.getPartialAXTree` on that node id. Last snapshot:

```text
{"errors":[],"ms":{"n":5,"median":10.2,"min":7.4,"max":20.8},"snap":{"queryNodeId":314,"backendNodeId":15,"described":{"nodeName":"BUTTON","backendNodeId":15,"shadowRootType":null},"sameBackendCount":1,"sameBackend":[{"role":"button","name":"SAVE","ignored":false,"nodeId":"15"}],"saveNodes":[{"role":"button","name":"SAVE","ignored":false,"backendDOMNodeId":15,"sameAsQuery":true},{"role":"StaticText","name":"SAVE","ignored":false,"backendDOMNodeId":16,"sameAsQuery":false},{"role":"InlineTextBox","name":"SAVE","ignored":false,"sameAsQuery":false}],"partial":[{"role":"button","name":"SAVE","ignored":false,"backendDOMNodeId":15},{"role":"StaticText","name":"SAVE","ignored":false,"backendDOMNodeId":16},{"role":"generic","name":"","ignored":false,"backendDOMNodeId":12},{"role":"generic","name":"","ignored":false,"backendDOMNodeId":11},{"role":"none","ignored":true,"backendDOMNodeId":10},{"role":"none","ignored":true,"backendDOMNodeId":4},{"role":"RootWebArea","name":"mui-prod","ignored":false,"backendDOMNodeId":2}],"axNodes":60}}
```

The planning expectation was wrong. There are not two identities for the button. All three APIs say button, name `SAVE`, ignored false, backend id 15. No shadow root. Role `none` / ignored true appears on ancestors (backend ids 10 and 4), not on `#save`. Loop 1's join result is not the result of this re-test. I do not know which ancestor or map overwrite produced it. The stuck bar ("a reproducible difference") failed.

### L2-3. Framework tree versus DOM and AX

Question: which component names exist in the framework tree while the dialog is closed, and are missing from the DOM and from the AX tree.

Code: `research/fw/loop2.mjs`. React walks `alternate.child`. Vue lists `__vueParentComponent` on elements (`onDom`) and also walks `subTree` (`deep`). Lit asks `customElements.get` and walks open shadow roots. AX roles are the non-ignored ones.

```text
react19-dev ids ["root","app","save","blip","arrow","list","date"] hasDlg false
  fibers ["App","Toolbar","SaveButton","SecretBlip","ArrowBlip","ItemList","ConfirmDialog","DateField"]
  AX has button:Save and Date:Date. No dialog role.

vue-dev ids ["root","app","save","blip","list","date"] hasDlg false
  onDom ["App","Toolbar","SaveButton",null,"ItemList","DateField"]
  deep ["Toolbar","SaveButton",null,"ItemList","ConfirmDialog","DateField"]
  AX has button:Save and Date:Date. No dialog role.

lit-dev ids [] hasDlg false
  registry lab-app LabApp, save-button SaveButton, secret-blip SecretBlip, item-list ItemList, confirm-dialog ConfirmDialog, date-field DateField
  pierced ["lab-app","save-button","button#save","secret-blip","item-list","confirm-dialog","date-field"]
  AX has button:Save and Date:Date. No dialog role.
```

Framework-only names: React `ConfirmDialog`, Vue `ConfirmDialog` (in `deep`, not in `onDom`). Lit does not qualify. The `<confirm-dialog>` host is in the shadow tree even though its render is empty (`#dlg` absent). Stuck bar met by React and Vue.

### L2-4. Svelte prod residual

Code: the prod half of `loop2.mjs`, plus `loop2b.mjs` for `window.__svelte.v` and the dev parent file.

```text
prod {"metaOnSave":null,"odd":[],"comments":["\"\"","\"\"","\"\"","\"\"","\"\"","\"\"","\"\""],"globalType":"object","globalKeys":["v"],"htmlHasSvelte":true,"htmlHasSaveButton":false,"htmlHasLoc":false}
bundle {"bytes":72006,"SaveButton":false,"svelteFile":false,"__svelte_meta":true,"Toolbar":true}
__svelte.v {"vType":"object","vKeys":[],"vStr":null}
dev parent {"parentKeys":["type","file","line","column","parent","componentTag"],"parentFile":"svelte/Toolbar.svelte","parentLine":9,"parentTag":"SaveButton"}
```

`htmlHasSvelte` is the script URL `svelte-prod.js`, not a component marker. `Toolbar` in the bundle is the visible word. `__svelte_meta` remains as a string in the runtime, on no element. Residual markers: seven empty comments, and `window.__svelte` whose only key `v` is an empty object. No dataset. No source path. Stuck bar met.

### L2-5. Shadow versus query versus innerText versus AX

Code: `fourWay` in `loop2.mjs`. `DOM.getDocument` was called twice, `pierce: false` and `pierce: true`. `querySelector('#save')` from the document root still returns node id 0 for Lit. A JS walk of open shadow roots finds the inner button.

```text
lit-dev  lightCdp 0 pierceCdp 0
  dom {"lightQuery":false,"shadowQuery":true,"shadowTag":"BUTTON","shadowCtor":"HTMLButtonElement","innerHasSave":false,"innerLen":0}
  AX button:Save ignored false
lit-prod same misses. Host ctor from loop2b: {"hostTag":"SAVE-BUTTON","hostCtor":"G","dlgTag":"CONFIRM-DIALOG","dlgCtor":"X","dlgChild":null}
shoelace2 lightCdp 20 pierceCdp 35
  dom {"lightQuery":true,"lightCtor":"SlButton","shadowQuery":true,"shadowTag":"SL-BUTTON","shadowCtor":"SlButton","innerHasSave":true,"innerLen":29}
  AX button:Save ignored false
```

Lit matches the expectation: AX names the button, light-DOM query and `innerText` do not. The node `#save` is a native `HTMLButtonElement`. The component constructor is on the host: `SaveButton` in dev (L2-3 registry), `G` in prod. `pierce: true` does not make CDP `querySelector` enter shadow roots. Shoelace `#save` is the custom element in light DOM, so query, `innerText`, constructor `SlButton`, and AX all succeed. The expectation that one of them fails is wrong for this Shoelace button. The dialog text is the case loop 1 already measured: `body.innerText` missed "Are you sure?" while AX did not.

## 5. What failed

1. React SSR via `react-dom/server.node.js` (esbuild bundle). Both versions:

```text
Error: Dynamic require of "stream" is not supported
Error: Dynamic require of "util" is not supported
```

Switched the alias to `react-dom/server.browser.js`. The HTML files used above were produced by that browser build. `build-report.json` still records the failed Node attempt and was not rewritten.

2. First React component walk: `compCount` 0 on every non-MUI React page. Cause: `__reactContainer$` has `child: null` and no `.current`. Not a missing fiber. The return walk is the one to keep.

3. `vuetify-prod.js` without a `process` banner. The page error is `ReferenceError: process is not defined`. The bundle contains a bare `process` identifier, not only `process.env.NODE_ENV`, so esbuild `define` of the env string was not enough. The banner fixed the boot. Component objects were still absent.

4. Shoelace `dist/shoelace.js` as a single script. Error text in section FW16. Not a Shoelace bug. It is a module graph. The bundled three-component page is the result that booted.

5. `angular-compiled` with `COMPILED` defined true. It booted, and the debug API was absent, but `ɵcompilerFacade` was still there. This was not an `ngc` emit. Do not treat it as production AOT.

6. CDP `DOM.querySelector('#save')` does not pierce shadow, so Lit's first AX rows say `#save` missing. The full AX tree does contain the button. CDP `getEventListeners` returned `handler: null` for real clicks in React, Vue, Angular and the plain page.

7. Loop 1: MUI `#save` joined to role `none`, ignored true. Loop 2 did not reproduce it. See L2-2. The unlinked AOT bundle threw `JIT compiler unavailable` at `ɵɵngDeclareFactory` until the Babel linker ran. That failed boot is not the L2-1 result.

8. Firefox, WebKit, Windows, GTK, Qt, Electron: not run. No second browser is installed, and there is no display.

9. `follow.mjs` React walk also required `.current` and also got `compCount` 0. Superseded by `correct.mjs`. The MUI class list in `follow.json` is still valid and matches `out.json`.

## 6. Worth keeping

| Lens | Tier on a live app | Cost here | Catch | Licence |
|---|---|---|---|---|
| Scripts off, or the recorded HTML with the bundle aborted | out / copy | one navigation | Tells server HTML from client render. Misses closed dialogs and shadow text | none |
| React `__reactFiber$` `.return`, plus `displayName` | page, free on a copy | ~2.5 ms | Container `.child` is the wrong root on these builds. Prod function names are bundle-specific. `keepNames` is a build flag, not a default | React MIT |
| React 18 `findFiberByHostInstance` | page | not timed apart from the hook | Present in 18.3.1 prod. Absent from the 19.3.1 inject keys we saw | React MIT |
| `__REACT_DEVTOOLS_GLOBAL_HOOK__` before load | page | one commit walk | Must exist before the bundle. React 19 prod inject is a short key list. Late install sees nothing | none (our hook) |
| Vue `__vueParentComponent` | page | ~3 ms | Dev, or prod with the devtools flag. Otherwise flag-only | Vue MIT |
| Vue devtools hook, ignore `perf:*` | page | one navigation | A short buffer fills with perf events if you do not filter | none |
| `ng.getComponent` / `getDirectives` / `getListeners` | page, dev only | ~4 ms on our app, ~6 ms with Material | Gone in the prod bundle. Context becomes a number. Tag names stay | Angular MIT |
| Svelte `__svelte_meta.loc` | page, dev only | included in the 4.2 ms lens | File and line in dev. Nothing in prod except comments and `window.__svelte` | Svelte MIT |
| Lit `constructor.elementProperties` and the tag name | page | AX ~2.5 ms | Property keys survive minify. Class name does not. Do not use `innerText` | Lit BSD-3-Clause |
| Full AX tree | out | ~2–3 ms on these pages, 7.7 ms / 358 nodes on Vuetify dev | Native date role is `Date`. Material date is a textbox. MUI date is spinbuttons. Shadow text is in the tree and not in `innerText` | none (CDP) |
| `Mui*` / `v-*` / `mat-*` class or tag strings | out, on a copy of the DOM | included in the lens | Survive prod when the JS name does not. `Toolbar` as a substring collides with visible text | MUI, Vuetify, Angular Material all MIT |
| Angular tag name after AOT | copy | one navigation | `app-save` stays. `window.ng` does not. Needs the linker, not only `ngc` | Angular MIT |

PlayBlocks may ship MIT, BSD-3-Clause and Apache-2.0. Everything above is in that set. No GPL or AGPL. Playwright (Apache-2.0) is the test runner, not a runtime to ship. On a copy: AX for the role, the framework lens for the library component, scripts-off HTML for what exists before boot. Do not fuse a `role: none` join over a button the full tree already names.

Licence check (mine). I looked up each package and version on the npm registry:

| Package | Version exists on npm | Licence on npm | Matches Build |
|---|---|---|---|
| `react@19.3.1` | yes | MIT | yes |
| `react-dom@19.3.1` | yes | MIT | yes |
| `react@18.3.1 / react-dom@18.3.1 (the `react18` alias)` | yes | MIT | yes |
| `vue@3.5.47` | yes | MIT | yes |
| `@angular/core@22.3.2` | yes | MIT | yes |
| `@angular/material@22.3.2` | yes | MIT | yes |
| `@angular/compiler-cli@22.3.2` | yes | MIT | yes |
| `svelte@5.60.2` | yes | MIT | yes |
| `lit@3.3.3` | yes | BSD-3-Clause | yes |
| `@mui/material@9.6.0` | yes | MIT | yes |
| `@mui/x-date-pickers@9.19.0` | yes | MIT | yes |
| `vuetify@4.3.6` | yes | MIT | yes |
| `@shoelace-style/shoelace@2.20.1` | yes | MIT | yes |
| `esbuild@0.28.2` | yes | MIT | yes |
| `dayjs@1.11.23` | yes | MIT | yes |
| `rxjs@7.8.2` | yes | Apache-2.0 | yes |
| `@emotion/react@11.14.0` | yes | MIT | yes |
| `typescript@6.0.2` | yes | Apache-2.0 | yes |
| `@babel/core@8.1.5` | yes | MIT | yes |

All 19 resolve. No GPL or AGPL. `npm install` needs `--legacy-peer-deps`, as Build says (React 18 alias against MUI and Emotion).

Ethics: nothing in this file visits a third-party site. Nothing is aimed at bot protection.

## 7. Cheapest to re-run

### 7a. My re-runs

| # | Build's id | What would be run | Verdict |
|---|---|---|---|
| R1 | FW5 | Vue dev expando against prod (`vue-lens.mjs`) | NOT RUN (stopped by the owner) |
| R2 | FW2, FW3 | React 19 `displayName` against function name (`react19-names.mjs`) | NOT RUN (stopped by the owner) |
| R3 | L2-4 | Svelte prod residue (needs `dist/svelte-prod.html`, not supplied) | NOT RUN (page missing, and stopped) |
| R4 | L2-5 | Lit shadow button in the AX tree only (needs `dist/lit-dev.html`, not supplied) | NOT RUN (page missing, and stopped) |
| R5 | FW4 | React hook before load: `findFiberByHostInstance` in 18 and 19 | NOT RUN (stopped by the owner) |

### 7b. Build's own cheapest list, unchanged

Four claims, across both loops. R1 and R2 are self-contained and already ran. R3 is the Svelte prod check from `loop2.mjs` (needs `dist/svelte-prod.html`). Chrome path is in section 1.

### R1. Vue dev expando versus prod

Save as `vue-lens.mjs`. Output below is from `node vue-lens.mjs` on this machine.

```js
import * as esbuild from 'esbuild';
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const app = `import { createApp, defineComponent, ref, h } from 'vue';
const Save = defineComponent({ name:'SaveButton', setup(){ return () => h('button', { id:'save' }, 'Save'); } });
const Nameless = defineComponent({ setup(){ return () => h('i', 'blip'); } });
const App = defineComponent({ name:'App', setup(){ const open = ref(false); return () => h('div', [h(Save), h(Nameless)]); } });
createApp(App).mount('#root');`;
const flags = (prod) => ({ 'process.env.NODE_ENV': prod ? '"production"' : '"development"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' });
for (const [name, prod] of [['dev', false], ['prod', true]]) {
  await esbuild.build({ stdin: { contents: app, resolveDir: '/workspace/research/fw', sourcefile: 'vue-app.js' }, bundle: true, format: 'iife', outfile: '/tmp/vue-' + name + '.js', minify: prod, define: flags(prod), logLevel: 'silent' });
}
const files = { '/vue-dev.js': '/tmp/vue-dev.js', '/vue-prod.js': '/tmp/vue-prod.js' };
const pages = { '/dev': 'vue-dev.js', '/prod': 'vue-prod.js' };
const server = createServer((q, res) => {
  if (files[q.url]) { res.setHeader('content-type', 'text/javascript'); return res.end(readFileSync(files[q.url])); }
  const js = pages[q.url];
  if (!js) { res.writeHead(404); return res.end('no'); }
  res.setHeader('content-type', 'text/html');
  res.end('<!doctype html><div id="root"></div><script src="/' + js + '"></script>');
});
await new Promise((r) => server.listen(8821, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell', headless: true });
for (const path of ['/dev', '/prod']) {
  const p = await (await browser.newContext()).newPage();
  await p.goto('http://127.0.0.1:8821' + path);
  await p.waitForSelector('#save');
  const info = await p.evaluate(() => {
    const names = []; const seen = new Set();
    for (const el of document.querySelectorAll('*')) {
      const c = el.__vueParentComponent;
      if (!c || seen.has(c)) continue;
      seen.add(c);
      names.push((c.type && (c.type.name || c.type.__name)) || null);
    }
    return { flag: window.__VUE__ === true, names };
  });
  console.log(path, JSON.stringify(info));
}
await browser.close(); server.close();
```

Output:

```text
/dev {"flag":true,"names":["App","SaveButton",null]}
/prod {"flag":true,"names":[]}
```

The full app in FW5 is the same split with more components (`found` 6 versus 0). This reduced script is what printed the two lines above.

### R2. React 19 displayName versus function name

Save as `react19-names.mjs`. Uses the installed React 19.3.1, not the React 18 alias.

```js
import * as esbuild from 'esbuild';
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const src = `import { useState, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
function SaveButton({ onSave }) { return h('button', { id: 'save', onClick: onSave }, 'Save'); }
SaveButton.displayName = 'SaveButton';
function App() { const [open, setOpen] = useState(false); return h('div', null, h(SaveButton, { onSave: () => setOpen(true) }), open ? h('p', { id: 'dlg' }, 'Are you sure?') : null); }
App.displayName = 'App';
createRoot(document.getElementById('root')).render(h(App));`;
const flags = (prod) => ({ 'process.env.NODE_ENV': prod ? '"production"' : '"development"' });
for (const [name, prod] of [['dev', false], ['prod', true]]) {
  await esbuild.build({ stdin: { contents: src, resolveDir: '/workspace/research/fw', sourcefile: 'app.jsx', loader: 'jsx' }, bundle: true, format: 'iife', outfile: '/tmp/r19-' + name + '.js', minify: prod, define: flags(prod), logLevel: 'silent' });
}
const files = { '/dev.js': '/tmp/r19-dev.js', '/prod.js': '/tmp/r19-prod.js' };
const server = createServer((q, res) => {
  if (files[q.url]) { res.setHeader('content-type', 'text/javascript'); return res.end(readFileSync(files[q.url])); }
  const js = q.url === '/dev' ? '/dev.js' : q.url === '/prod' ? '/prod.js' : null;
  if (!js) { res.writeHead(404); return res.end('no'); }
  res.setHeader('content-type', 'text/html');
  res.end('<!doctype html><div id="root"></div><script src="' + js + '"></script>');
});
await new Promise((r) => server.listen(8824, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell', headless: true });
function dump() {
  const btn = document.getElementById('save');
  let fiber = null;
  for (const k of Object.getOwnPropertyNames(btn)) if (k.startsWith('__reactFiber$')) fiber = btn[k];
  const chain = []; const seen = new Set(); let f = fiber;
  while (f && !seen.has(f) && chain.length < 8) {
    seen.add(f);
    if (typeof f.type === 'function') chain.push({ display: f.type.displayName || null, fn: f.type.name || '' });
    f = f.return;
  }
  const root = document.getElementById('root');
  let child = null, alt = null, current = null;
  for (const k of Object.getOwnPropertyNames(root)) if (k.startsWith('__reactContainer$')) {
    const c = root[k]; current = !!c.current; child = !!c.child; alt = !!(c.alternate && c.alternate.child);
  }
  return { chain, current, child, alt };
}
for (const path of ['/dev', '/prod']) {
  const p = await (await browser.newContext()).newPage();
  await p.goto('http://127.0.0.1:8824' + path);
  await p.waitForSelector('#save');
  console.log(path, JSON.stringify(await p.evaluate(dump)));
}
await browser.close(); server.close();
```

Output:

```text
/dev {"chain":[{"display":"SaveButton","fn":"SaveButton"},{"display":"App","fn":"App"}],"current":false,"child":false,"alt":true}
/prod {"chain":[{"display":"SaveButton","fn":"ed"},{"display":"App","fn":"fd"}],"current":false,"child":false,"alt":true}
```

`ed` / `fd` are this small bundle. The full app in FW3 used `dd` / `Yf`. Both runs agree that `displayName` stays and `.current` is missing.

### R3. Svelte prod leaves comments, not names

The evaluate that `loop2.mjs` actually ran against `dist/svelte-prod.html` (not a shortened rewrite):

```js
const odd = [];
for (const el of document.querySelectorAll('body, body *')) {
  const keys = Object.getOwnPropertyNames(el).filter((k) => /svelte|__|dataset/i.test(k) && k !== 'dataset');
  const ds = el.dataset ? Object.keys(el.dataset) : [];
  if (keys.length || ds.length) odd.push({ tag: el.tagName.toLowerCase(), id: el.id || '', keys, dataset: ds });
  if (odd.length > 20) break;
}
const comments = [];
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
let node;
while ((node = walker.nextNode()) && comments.length < 12) comments.push(JSON.stringify(String(node.data)));
const g = window.__svelte;
const html = document.documentElement.outerHTML;
return {
  metaOnSave: document.getElementById('save') && document.getElementById('save').__svelte_meta || null,
  odd,
  comments,
  globalType: typeof g,
  globalKeys: g && typeof g === 'object' ? Object.keys(g) : null,
  htmlHasSvelte: /svelte/i.test(html),
  htmlHasSaveButton: html.includes('SaveButton'),
  htmlHasLoc: /SaveButton\.svelte/.test(html),
};
```

Output (`results/loop2.json` `svelteProd.info`):

```text
{"metaOnSave":null,"odd":[],"comments":["\"\"","\"\"","\"\"","\"\"","\"\"","\"\"","\"\""],"globalType":"object","globalKeys":["v"],"htmlHasSvelte":true,"htmlHasSaveButton":false,"htmlHasLoc":false}
```

`loop2b.mjs` then printed `{"vType":"object","vKeys":[],"vStr":null}` for `window.__svelte.v`, and on the dev page `{"parentKeys":["type","file","line","column","parent","componentTag"],"parentFile":"svelte/Toolbar.svelte","parentLine":9,"parentTag":"SaveButton"}`. Re-run of `node loop2b.mjs` on 2026-12-05 printed the same three lines (including the Lit prod host ctor in R4).

### R4. Lit shadow button is in the AX tree only

`fourWay` in `loop2.mjs` on `dist/lit-dev.html`. Exact fields from `results/loop2.json`:

```text
{"errors":[],"lightCdp":0,"pierceCdp":0,"saveAx":[{"role":"button","name":"Save","ignored":false},{"role":"StaticText","name":"Save","ignored":false},{"role":"InlineTextBox","name":"Save","ignored":false}],"dom":{"lightQuery":false,"lightCtor":null,"shadowQuery":true,"shadowTag":"BUTTON","shadowCtor":"HTMLButtonElement","innerHasSave":false,"innerLen":0}}
```

`loop2b.mjs` on `dist/lit-prod.html`:

```text
{"hostTag":"SAVE-BUTTON","hostCtor":"G","dlgTag":"CONFIRM-DIALOG","dlgCtor":"X","dlgChild":null}
```

## 8. Open questions

- React 19.3.1's prod inject object had five keys and no `findFiberByHostInstance`. Is the supported lookup now only the commit root?
- Vue `__name` from `@vue/compiler-sfc` versus the `name` option, under a minifier other than esbuild.
- React 18 markup plus a React 19 script produced no console error. Whether the existing DOM was reused was not measured.
- Loop 1's MUI join reported role `none` on `#save`. Loop 2's same-session calls did not. What the HAR replay matched is still unknown.
- Answered in loop 2: AOT tags stay and `window.ng` is absent. Svelte prod has no source path. Dev `parent.file` is `svelte/Toolbar.svelte` line 9.

## 9. Heavy brief, scored after the fact (Build's)

The nine items in the Heavy build brief were already mostly run. Item 8 (internal nodes versus DOM nodes) was not. It is FW19 below. "Stuck" is the brief's pass bar, not a new measurement.

| Brief | Stuck bar | Result | Tag |
|---|---|---|---|
| 1 Plain HTML, scripts off | all four widgets present | Earlier HAR replay: Save, Alpha, and "Are you sure?" all present. Live count in FW19 matches the file: 18 elements, 13 under `body`, all four ids present | RAN, stuck met |
| 2 Lit | tags usable as names | Scripts on: `lab-app`, prod ctor `tt`, props `open`/`date`. Scripts off: empty `<lab-app>` | RAN, stuck met only with scripts on |
| 3 React 19 names in prod | names in both builds | `displayName` yes in prod. `function.name` no, unless `keepNames` | RAN, stuck met for displayName only |
| 4 Vue names in prod | usable names in prod | `found` 0 in prod. Names return only with `__VUE_PROD_DEVTOOLS__` | RAN, stuck failed |
| 5 Angular | names in at least dev | Dev yes (`SaveButton2`, selectors). Prod `ng` is only `ɵcompilerFacade` | RAN, stuck met |
| 6 Svelte 5 | any component identity | Dev: `SaveButton.svelte` line 8. Prod: meta null | RAN, stuck met in dev only |
| 7 Name beats AX on >= 50% of complex widgets | MUI first | MUI 0/3 (button, list, date). AX already says button, list, and month/day/year spinbuttons. Angular Material 2/3 (list was generic, date was a textbox). Shoelace bundle 0/3 (roles already match). Pooled 2/9 | RAN, stuck failed for MUI and for the pool |
| 8 Tree size vs DOM | ratio and a time | FW19 | RAN, stuck met |
| 9 Block the bundle or skip hydration | a visible residual difference | CSR abort leaves an empty root. SSR abort keeps Save and Alpha and omits the closed dialog. Mismatch throws minified #418, then the click works | RAN, stuck met |

## 10. FW19, internal nodes against DOM nodes (Build's)

Question: how many framework nodes per DOM element, and what does the walk cost.

Code: `research/fw/ratio.mjs`. Same Chrome as section 1. Pages loaded from `dist/` (no REST). The timed part is five `page.evaluate` calls. React walk starts at `container.alternate.child` because `.child` is null. Vue walk dedupes `__vueParentComponent` and also counts elements that have `__vnode`.

```text
plain.html            ms {"n":5,"median":2.3,"min":1.5,"max":22.7}
  domAll 18  domBody 13  widgets save,list,dlg,date all true
  react absent  vue inst 0

react19-dev.html      ms {"n":5,"median":3.1,"min":1.8,"max":5.3}
  domAll 19  domBody 14  widgets save true, list true, dlg false, date true
  fibers 21  fn 8  host 12  fwd 0
  names App, Toolbar, SaveButton, SecretBlip, ArrowBlip, ItemList, ConfirmDialog, DateField
  ratio fibers/domBody = 21/14 = 1.5

react19-prod.html     ms {"n":5,"median":1.7,"min":1.4,"max":6.7}
  same 21 / 14 / fn 8 / host 12
  names App, Toolbar, SaveButton, kS, PS, ItemList, ConfirmDialog, DateField

vue-dev.html          ms {"n":5,"median":1.3,"min":1.3,"max":5.1}
  domAll 18  domBody 13  dlg false
  inst 6  named 5  vnodeEls 11  flag true
  names App, Toolbar, SaveButton, null, ItemList, DateField
  ratio inst/domBody = 6/13

vue-prod.html         ms {"n":5,"median":1.3,"min":1.1,"max":5}
  same DOM  inst 0  vnodeEls 0  flag true

vue-prod-devtools.html ms {"n":5,"median":1.3,"min":1.3,"max":5}
  inst 6  named 5  vnodeEls 11  same names as vue-dev

mui-prod.html         ms {"n":5,"median":1.6,"min":1.4,"max":6.5}
  domAll 52  domBody 46  date false (no #date)
  fibers 219  fn 62  host 44  fwd 87
  first names c9, Xf, then xz (Emotion insertions)
  ratio fibers/domBody = 219/46 ≈ 4.8
```

Catches:

- The closed dialog is a React function fiber (`ConfirmDialog` is in the 8) and is not a DOM node (`#dlg` false). The fiber walk sees a component the document does not.
- Vue does the opposite. A component that renders nothing has no element, so `__vueParentComponent` does not list `ConfirmDialog`. The devtools hook in FW6 did. Instance count is "components that own a node", not "components that ran".
- Prod Vue has a full DOM and zero instances. The ratio is 0. The flag `window.__VUE__` is still true.
- MUI's extra fibers are mostly forward refs (87) and Emotion (`xz`), not one fiber per widget. Host fibers (44) are close to the body element count (46).
- The plain page's dialog is in the HTML (`hidden`), so `#dlg` is true. The framework apps omit it until open. That is why scripts-off SSR also lacked `#dlg`.
- The 22.7 ms max on the plain page is the first evaluate. The median is 2.3. These times include the Playwright hop, same as the earlier lens times.

## 11. Cross-check (mine)

1. **Which session.** The file is session 11: title "Framework whisperer (round 3, session 11)", rows FW0 to FW19 and L2-1 to L2-5. It has no mention of session 12 or chaos. The clipboard mix-up did not leave S12 text in it. Build's note on the first line (a loop 2 summary) sits outside the fence and is not part of the report.
2. **Stale row.** In build2, row FW13 still says "`#save` join role none" with the verdict "holds". Loop 2 (L2-2) says that join was not reproduced and the button is `button` / `SAVE`. Heavy's final changes only the verdict ("holds; join corrected by L2-2"). The row's numbers text is still wrong. Trust L2-2.
3. **Arithmetic.** Heavy brief item 7: MUI 0 of 3, Material 2 of 3, Shoelace 0 of 3 gives 2 of 9. Correct. Item 8: 21 React fibers against 14 body elements is 1.5. Correct. `fn 8 + host 12` is 20 of 21 fibers (one is another kind, the root). Not an error.
4. **Wording.** FW19 says the MUI page has "date false (no #date)". FW13 says the MUI AX tree has date spinbuttons. Both can be true: the MUI picker has no `#date`. Not a conflict, but easy to misread.
5. **Environment.** Build: Chrome for Testing 156.0.8078.4 headless shell on a 2-core, 4 GB Debian 12 box. Firefox and WebKit were not installed there, so every row is Chromium only.
6. **Code.** Complete scripts: R1 (`vue-lens.mjs`) and R2 (`react19-names.mjs`). Snippets only: R3 and R4. Not supplied: `probe.mjs`, `correct.mjs`, `follow.mjs`, `loop2.mjs`, `loop2b.mjs`, `mui-fwd.mjs`, `ratio.mjs`, the bundles and `dist/`.
7. **Citations.** One URL in the text (`react.dev/errors/418`, a React error code Build quotes from the minified message). I did not fetch it. Packages all resolve.
8. **Heavy's final** adds nothing.

## Ledger links

All Grok-only and unverified.

- Consistent with M33 (React internal fields give component names and handler names in a replayed copy) and M37 (Vue 3: dev builds give names and state; production keeps handlers and loses the instance). Neither is re-confirmed by this file.
- New, unverified: React 19.3.1's inject object has no `findFiberByHostInstance`; Angular real AOT keeps tag names and drops `window.ng`; Svelte prod keeps only empty comments; Lit's shadow button is in the accessibility tree and not in `innerText`.
- Contradicts nothing in the ledger.
- Claude's later entry G70 summarises this session and is Grok-only. My check adds only that the packages and licences resolve.
