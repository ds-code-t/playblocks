**What surprised you?**

I expected development builds to be richer than production, and client-rendered roots to be empty with scripts off. Those held.

I did not expect the React container fiber to have neither `.child` nor `.current` on these builds. The return walk from a host element is the one that finds `SaveButton` / `Toolbar` / `App`. That tells you the fiber root is not the obvious starting point; you have to start from a real DOM node and walk up.

I did not expect `displayName` to survive minification while `function.name` does not (unless `keepNames`). Hook state also survived. That is useful: the human-chosen name is still there in production.

I did not expect React 19.3.1’s prod inject object to lack `findFiberByHostInstance` (present in 18.3.1). A late-installed hook sees zero commits. The supported lookup path appears to have changed.

I did not expect Vue’s `__vueParentComponent` and Angular’s `ng.getComponent` to be strictly development-only (or require an explicit prod-devtools flag for Vue). Production Vue still sets `window.__VUE__` and the click still works; the objects simply are not there. Angular prod `ng` is only `ɵcompilerFacade`.

I did not expect component names to beat the accessibility tree so rarely. MUI prod gives `Styled(button)`, not `Button`; the full AX tree already says `button:SAVE` and month/day/year spinbuttons. Angular Material was the only clear win (date was a textbox, list was generic). Pooled it was 2/9. The technology often already exposes a usable role; the framework name is a bonus, not a replacement.

Svelte prod meta is null and Lit class names minify while property keys do not. Those match the “compiled away” expectation, but the completeness of the wipe was still sharper than I guessed.

**What would you push further?**

1. Real Angular AOT (application builder or `ngc`, not a `COMPILED` define). We still do not know whether tag names and any residual debug surface survive a true production emit.

2. The MUI `#save` join that returned `role: none` / `ignored: true` while `getFullAXTree` has `button:SAVE`. That is a concrete fusion bug worth isolating (DOM node id vs AX node id, shadow, or ignored state).

3. Creative thread: React still keeps a `ConfirmDialog` fiber when the dialog is not in the document; Vue does not keep an element for a component that renders nothing. A systematic “exists in framework tree but not in DOM / AX” census across frameworks would show exactly which parts are pure client state.

**What should a second Build loop run?**

```
BUILD LOOP 2 – Session 11 framework-whisperer (loop 1 already ran)
Re-test only where noted. Prefer the same local apps and HARs from loop 1. Measure median of 5 + min/max where timing matters. Observer before load, reset after ready. Tier is copy unless stated. You may go beyond.

1. Angular real AOT residual (re-test FW7 reason: COMPILED define was not ngc)
Question: After a true production AOT emit, do custom element tags stay, does any ng.* debug API remain, and are component class names gone?
Fixture: own Angular app, built with the application builder or ngc (prod configuration).
Method: serve the built assets, load with scripts on, inspect window.ng keys, try ng.getComponent / getDirectives on known hosts, count remaining custom tags, string-scan the main bundle for the original class names.
Measure: presence of getComponent (yes/no), tag list, name strings present in bundle (yes/no).
Stuck: tags remain and getComponent is absent. Failed: getComponent still present or tags stripped.
Tier: copy. Page notice: none. Licence: Angular MIT.

2. MUI AX join isolation (re-test FW13 reason: role none vs full tree button:SAVE)
Question: Why does DOM.querySelector('#save') + backendNodeId join an ignored AX node with role none while getFullAXTree lists button:SAVE?
Fixture: the existing MUI prod page.
Method: in one page, call DOM.querySelector, DOM.describeNode, Accessibility.getFullAXTree, and Accessibility.getPartialAXTree for the same backendNodeId; record role, ignored, name, and parent chain for both paths.
Measure: exact role/ignored values from each API, whether a different node id matches the full-tree button.
Stuck: a reproducible difference with the two node identities. Failed: both paths return the same role.
Tier: copy (out for the CDP calls). Page notice: none. Licence: MUI MIT.

3. Framework-tree vs DOM/AX existence census (new, creative)
Question: Which components exist in the framework internal tree but have no corresponding DOM node or AX node (closed dialogs, null renders, portals)?
Fixture: React 19, Vue 3 (dev), and Lit versions of the small app, dialog closed.
Method: walk the internal tree (return walk or __vueParentComponent or custom element registry), collect names; then collect all DOM elements and all AX nodes; report names present in framework but absent from DOM and from AX.
Measure: list of “framework-only” names, counts.
Stuck: at least one framework-only component reported with its name. Failed: every internal node has a DOM or AX counterpart.
Tier: copy. Page notice: none. Licence: React/Vue/Lit as before.

4. Svelte prod residual beyond __svelte_meta (re-test FW8 reason: parent.file was not re-read)
Question: After production build, is every source path and component tag gone, or do comments, dataset, or other markers remain?
Fixture: existing Svelte 5 prod page.
Method: inspect all elements for __svelte*, dataset, comment nodes, and any remaining loc/file strings; also check window.__svelte.
Measure: meta null (confirm), any other residual markers (list them).
Stuck: meta null and any residual markers catalogued. Failed: unexpected meta still present.
Tier: copy. Page notice: none. Licence: Svelte MIT.

5. Lit / Shoelace shadow vs AX vs innerText consistency (extend FW9/FW16)
Question: For a nested shadow button, does the full AX tree always name it while querySelector and innerText miss it, and is the constructor name still available?
Fixture: existing Lit and bundled Shoelace pages.
Method: for #save inside shadow, record document.querySelector result, shadowRoot.querySelector result, body.innerText contains, full AX role/name, and element.constructor.name.
Measure: which of the four succeed.
Stuck: AX succeeds and at least one of the others fails, with constructor recorded. Failed: all four agree.
Tier: copy. Page notice: none. Licence: Lit BSD-3-Clause, Shoelace MIT.
```

**Your final version of the session file.**

```markdown
# Framework whisperer (round 3, session 11) – loop 1

Date: 2026-12-05. Local fixtures only. No PlayBlocks import. Nothing pushed.  
This file is loop 1. A second Build loop is planned (see open questions and the BUILD LOOP 2 brief).

## 1. Title, date, environment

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
`npm install` needed `--legacy-peer-deps` because the React 18 alias and MUI/Emotion cannot agree on one React. The MUI bundle uses the direct `react@19.3.1`. React 18 is only the `react18` alias.

## 2. Summary

- Same toolbar, list, dialog and date field built in React 18, React 19, Vue 3, Angular 22, Svelte 5, Lit, plain HTML, MUI, Angular Material, Vuetify and Shoelace. Local only.
- Scripts off: client roots are empty. React SSR HTML keeps Save and the list. The closed dialog is not in that HTML.
- React container fiber has no `.child` and no `.current`. The return walk from the button finds SaveButton, Toolbar and App. `displayName` survives minify; `function.name` does not unless `keepNames`. Hook state survives.
- React 18 prod inject still has `findFiberByHostInstance`. React 19.3.1 inject does not. A hook installed after load sees 0 commits.
- Vue `__vueParentComponent` is dev-only unless `__VUE_PROD_DEVTOOLS__`. Angular `ng.getComponent` is dev-only. Prod `ng` is `ɵcompilerFacade`.
- Svelte dev meta gives file and line; prod meta is null. Lit prop keys survive minify; class name does not. AX sees through shadow; `innerText` does not.
- Component names rarely beat the AX tree. MUI prod fibers say `Styled(button)`. Full AX tree already says button SAVE and date spinbuttons. Angular Material date/list were the clear wins. Pooled 2/9.
- Vuetify prod crashed on bare `process`; after a banner, component objects were gone and `v-*` classes remained. Shoelace raw file is a module graph; a three-component bundle produced usable elements and AX roles.
- Lens reads left the observer at 0.

## 3. Results table

Median of 5, in ms. Min and max are in section 4. Tier "copy" is our page. Observer was reset after load and stayed at 0 for the reads.

| # | Claim | Tag | Tier | Page could notice | ms | Verdict |
|---|---|---|---|---|---|---|
| FW0 | F1: 8 rows, popover open, 31 truth keys. F3: 32, banner, "Save changes", dialog open, Ada Lovelace. No errors | RAN | out | fixture script | n/a | holds |
| FW1 | Scripts off: CSR root empty. SSR keeps Save and Alpha. Lit leaves lab-app. Angular leaves app-root | RAN | copy | JS disabled | n/a | holds |
| FW2 | Container walk finds 0 `child` false, no `.current`, `altChild` true). Return walk finds SaveButton, Toolbar, App | RAN | copy | fiber read | 2.3–2.6 | holds |
| FW3 | displayName stays. Prod fn Ic/Ac/Nl (18) or dd/Td/Yf (19) unless keepNames. Hooks [false, "2026-12-05"]. onSave src `() => setOpen(true)` vs `()=>n(!0)` or `()=>t(!0)` | RAN | copy | same read | 2.4–2.6 | holds |
| FW4 | Hook before load: React 18 findFiber true both modes. React 19 findFiber false, 1 commit, names listed. Late hook commits 0 | RAN | page on the copy | hook global before load | n/a | holds |
| FW5 | Vue dev found 6 (open false, date 2026-12-05). Prod found 0, flag true, click works. Prod+devtools found 6 | RAN | copy | reads __vueParentComponent | 3.0–3.1 | holds |
| FW6 | Unfiltered Vue hook: 15 perf:*. Filtered: the component names plus app:init 3.5.47 | RAN | page on the copy | hook global before load | n/a | holds |
| FW7 | Angular dev: SaveButton2, 16 context objects. Prod and COMPILED: ng is ɵcompilerFacade only, 14 context numbers, rows []. Tags stay | RAN | copy | dev publishes ng | 3.7 / 3.0 / 2.8 | holds; not AOT |
| FW8 | Svelte dev meta SaveButton.svelte line 8, parent tag Toolbar. Prod meta null | RAN | copy | dev adds $state and other runes | 4.2 / 2.5 | holds |
| FW9 | Lit dev ctor LabApp props open,date. Prod ctor tt, same props. innerText misses Save. AX button:Save and Date:Date | RAN | copy | reads element fields | AX 2.5–2.6 | holds |
| FW10 | No framework fields. Date input AX role Date in en-US and fr-FR. Value stays 2026-12-05 | RAN | copy | locale setting | ~2.0 | holds |
| FW11 | Hydrate against Save!! throws minified #418, then click works. React 18 HTML + React 19 script: no console error. Reuse not measured | RAN | copy | the mismatch error | 2.5 | holds |
| FW12 | SSR script removed: Save and Alpha stay, #dlg absent, click does nothing | RAN | copy | script blocked | 2.2 | holds |
| FW13 | MUI dev: MuiButtonBaseRoot, ButtonBase2, MuiButtonRoot, Button2. Prod: Styled(button), Styled(Component), Xf, c9. Full AX button:SAVE and spinbuttons. #save join role none | RAN | copy | fiber read; AX outside | ~2.5 | holds |
| FW14 | Material AX: button Save, date textbox, list generic. Dev names _MatButton, _MatList, _MatDatepickerInput | RAN | copy | dev window.ng | 6.0 (min 5.4 max 8.1) | date and list only |
| FW15 | Vuetify dev 63 components (VBtn, VList, VDatePickerHeader). Prod: process is not defined. Prod2: found 0, classes v-btn v-list v-picker | RAN | copy | the prod crash | lens 6.9; AX 7.7 | holds |
| FW16 | Raw Shoelace: class-map.js resolve error, AX generic. Bundle: SlButton/SlDialog/SlInput, AX button/dialog/textbox. innerText misses dialog | RAN | copy | module error | AX 2.9 | holds |
| FW17 | Lens reads left observer at 0. New globals empty except framework `devtoolsFormatters` | RAN | copy | observer script | 2.9 | holds |
| FW18 | SaveButton string true in React and Vue prod; SecretBlip false; app-save true in Angular prod; save-button true in Lit prod; VBtn true in Vuetify. Toolbar needle collides with UI text | RAN | out | none | n/a | holds |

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

First lens `probe.mjs`): first `__reactContainer$` or `__reactFiber$`, then `.child`. On our apps the container wins and `.child` is null. Same result for react18-dev, react18-prod, react19-dev, react19-prod, react19-prod-keepnames:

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

React 18 prod inject also had `findFiberByHostInstance`, `findHostInstanceByFiber`, `overrideHookState`, `scheduleUpdate` (20 keys in `out.json`). React 19 prod did not. Components with no `displayName` `SecretBlip`, `ArrowBlip`) show the mangled function name in prod. `__newGlobals` was `[]`. `hookVisible.react` was `"object"`.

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
`parentLoc` is null because the script read `parent.loc`. `follow.mjs` showed the parent keys are `type`, `file`, `line`, `column`, `parent`, `componentTag` (file is directly on the parent). `parent.file` was not re-read, so the parent path is not claimed. The parent tag Toolbar is claimed. `out.json`: seven dev nodes with `__svelte_meta`, six empty comments in both builds, dev globals `$state`, `$effect`, `$derived`, `$inspect`, `$props`, `$bindable`. CDP listeners on the Svelte button were `[]` even though the click opened the dialog.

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

Class scan in both builds `out.json`, first 25): `MuiButtonBase`, `MuiList`, `MuiListItem`, `MuiListItemText`, `MuiTypography`, `MuiFormControl`, `MuiFormLabel`, `MuiPickersInputBase`, `MuiPickersSectionList`. The HTML sample also contains `MuiButton-root`.

Full AX tree `correct.mjs`), both builds, 60 nodes, median 2.2–2.3 ms:

```text
list, button:SAVE, listitem, listitem, listitem, group:Date,
button:Choose date, selected date is Dec 5, 2026,
spinbutton:Month, spinbutton:Day, spinbutton:Year
```

The HAR-replay join of `#save` via `DOM.querySelector` plus `backendNodeId` returned `{"sel":"#save","tag":"BUTTON","role":"none","ignored":true}` and `#date` missing. The full tree has `button:SAVE`. `innerHasSave` was false `innerLen` 61) while `innerHasAlpha` was true, which matches the uppercase name. Click `after` true.

### FW14. Angular Material

Dev only. No prod build of this library. AX from the HAR replay:

```text
#save button name Save, ignored false
#date input role textbox name Date
#list MAT-LIST role generic
mat-datepicker tag MAT-DATEPICKER, ignored null (no role/name on the joined node)
```
`getComponent`: `_MatButton` (selectors `button[matButton]` and older `mat-button` forms), `_MatList` `mat-list`), `_MatListItem`. `getDirectives('#date')`:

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

7. MUI `#save` joined to an AX node with `role: none` and `ignored: true`. The full tree on the same page has `button:SAVE`. The join is the failure.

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

PlayBlocks may ship MIT, BSD-3-Clause and Apache-2.0. Everything above is in that set. No GPL or AGPL. Playwright (Apache-2.0) is the test runner, not a runtime to ship. On a copy: AX for the role, the framework lens for the library component, scripts-off HTML for what exists before boot. Do not fuse a `role: none` join over a button the full tree already names.

## 7. Cheapest to re-run

Two scripts ran in this session. Run from `/workspace/research/fw`. Chrome path is in section 1. The date-role numbers are in FW10.

### R1. Vue dev expando versus prod

Save as `vue-lens.mjs`. Output below is from `node vue-lens.mjs` on this machine.

```js
import * as esbuild from 'esbuild';
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const app = `import { createApp, defineComponent, ref, h } from 'vue';`
`const Save = defineComponent({ name:'SaveButton', setup(){ return () => h('button', { id:'save' }, 'Save'); } });`
`const Nameless = defineComponent({ setup(){ return () => h('i', 'blip'); } });`
`const App = defineComponent({ name:'App', setup(){ const open = ref(false); return () => h('div', [h(Save), h(Nameless)]); } });`
`createApp(App).mount('#root');`;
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

The full app in FW5 is the same split with more components `found` 6 versus 0). This reduced script is what printed the two lines above.

### R2. React 19 displayName versus function name

Save as `react19-names.mjs`. Uses the installed React 19.3.1, not the React 18 alias.

```js
import * as esbuild from 'esbuild';
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const src = `import { useState, createElement as h } from 'react';`
`import { createRoot } from 'react-dom/client';`
`function SaveButton({ onSave }) { return h('button', { id: 'save', onClick: onSave }, 'Save'); }`
`SaveButton.displayName = 'SaveButton';`
`function App() { const [open, setOpen] = useState(false); return h('div', null, h(SaveButton, { onSave: () => setOpen(true) }), open ? h('p', { id: 'dlg' }, 'Are you sure?') : null); }`
`App.displayName = 'App';`
`createRoot(document.getElementById('root')).render(h(App));`;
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

## 8. Open questions

- React 19.3.1's prod inject object had five keys and no `findFiberByHostInstance`. Is the supported lookup now only the commit root, or a method we did not see because our hook is not the real extension?
- A real Angular AOT emit (`ngc` or the application builder), not a `COMPILED` define. Do tag names stay and do `ng.getComponent` stay gone?
- Svelte prod: `parent.file` was not re-read. Is every source path gone, or only `__svelte_meta`?
- Why `DOM.describeNode` on MUI `#save` joined an ignored AX node with role `none` while `getFullAXTree` has `button:SAVE`.
- Vue `__name` from `@vue/compiler-sfc` versus the `name` option, under a minifier other than esbuild.
- React 18 markup plus a React 19 script produced no console error. Whether the existing DOM was reused was not measured.
- `body.innerText` misses open shadow in Lit, Shoelace and (for the dialog string) the plain page's hidden dialog. Worth a standing rule next to AX, not another framework.
- Framework-only nodes (React ConfirmDialog fiber present while dialog not in DOM; Vue null-render components absent from DOM walk). Systematic census not yet run.

## 9. Internal tree vs DOM (additional measurement from Build)

| Page | DOM under body | Framework nodes | Ratio | Walk median of 5 |
|---|---|---|---|---|
| React 19 dev and prod | 14 | 21 fibers (8 function, 12 host) | 1.5 | 3.1 ms / 1.7 ms |
| Vue 3 dev | 13 | 6 instances, 11 `__vnode` elements | 0.46 | 1.3 ms |
| Vue 3 prod | 13 | 0 instances | 0 | 1.3 ms |
| MUI prod | 46 | 219 fibers (62 function, 44 host, 87 forward refs) | 4.8 | 1.6 ms |

Two catches. React still has a `ConfirmDialog` fiber when `#dlg` is not in the document. Vue does not: a component that renders nothing has no element, so the DOM walk misses it even though the devtools hook saw it. MUI's extra fibers are mostly forward refs and Emotion, not one node per widget. Host fibers (44) sit next to the 46 DOM elements.
```