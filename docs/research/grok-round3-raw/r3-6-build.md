````markdown
# Round 3 session 6: Firefox and WebKit

Date: 2026-12-05. Headless. No GPU (`/dev/dri` absent). 2 CPUs.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Linux 6.12.8+, Debian 12 bookworm, x86_64 |
| Node | v22.23.3 |
| Python | 3.10.22 |
| Playwright | 1.64.0 |
| Chromium | 156.0.8078.4, Playwright build v1248. Headless launch used `chrome-headless-shell`, not the full Chrome binary. `--remote-debugging-pipe` |
| Firefox | 157.0, Playwright build v1555. Playwright's own driver uses `-juggler-pipe` |
| WebKit | 27.2, Playwright build v2370. Headless is the WPE MiniBrowser, not GTK |
| Headed | no |
| Viewport | 900 x 700, deviceScaleFactor 1 |
| Pixel tool | pngjs 7.0.0 (MIT) |
| Hardware | no GPU. WebKit needed Mesa llvmpipe and `EGL_PLATFORM=surfaceless` |

Could not run, and why:

- WebKit aborts unless a surfaceless EGL platform exists. Exact line: `Could not create EGL display: no supported platform available. Aborting...` It then ran with software EGL.
- `firefox.launch({ channel: 'moz-firefox' })` failed: `Cannot find Firefox installation for channel 'moz-firefox' at the standard system paths.`
- Branded Firefox, Safari, Windows, and macOS are not on this machine. F4 desktop apps were not run.
- `page.pdf` and `newCDPSession` do not exist on Firefox or WebKit (errors below).

## 2. Summary

- Playwright's Firefox driver is still Juggler on a pipe. Raw WebDriver BiDi is a second socket Firefox opens itself. It does not see into a closed shadow root.
- WebKit's `--remote-debugging-port` speaks Playwright's own protocol (`Playwright.enable` returns `{result:{}}`). It is not CDP. `newCDPSession` is refused on both Firefox and WebKit.
- `page.content({ includeShadow: true })` is the same string as `page.content()` on all three browsers. After the page's `<script>` is removed, "Closed shadow action" is gone. The raw HTML still matches that phrase because the fixture script contains it.
- Chromium CDP `DOM.getDocument` with `pierce: true` does return the closed root (`shadowRootType: "closed"`) and the text node. That path is Chromium-only.
- A registered selector engine does not run in a hidden world here. On all three browsers it sees `window.__ticks`, and the page sees a global the engine writes. A patched `querySelectorAll` is called. The engine can return elements, not a JSON capture. Throwing the JSON, or returning a plain object, becomes an 800 ms timeout. The error text does not contain the payload.
- Read-only Playwright calls (input value, boxes, aria snapshot, `content()`) left the observer at zero. A default screenshot did not: about 4 mutation records per shot on Chromium and Firefox from the caret style. WebKit still mutated with `caret: 'initial'` (2 records on the first shot).
- A static copy (script stripped, value and canvas and adopted CSS patched, popover forced visible, shadow not available) differs from the live viewport by 3.0% of pixels on Chromium and Firefox and 3.3% on WebKit, animation band ignored. Two live shots differ by 0% once that band is ignored.
- `openOrClosedShadowRoot` is `undefined` in the page and in a Firefox BiDi window realm.

## 3. Results table

Observer: installed with `addInitScript` before navigation, then `window.__resetSeen()` after `prepare`, unless a row says the count is a sum of 5 calls.

| # | Claim | Tag | Tier | What the page could notice | Numbers | Verdict |
|---|---|---|---|---|---|---|
| 1 | F1 loads on all three: 8 drawn rows of 200, popover open, 31 `data-truth` in the light DOM, dialog closed, no page errors | RAN | page | the test's own typing | one load each | holds |
| 2 | `content({includeShadow:true})` equals `content()`. Stripped HTML has no closed-shadow text, no canvas words, no typed value. Raw HTML matches the shadow phrase only inside the script | RAN | iso | observer 0 after the 5 `content()` calls | cr 1.4 ms (1.2–2.1); ff 1.8 (1.5–2.0); wk 1.4 (1.3–1.8). 4497 bytes, 3509 stripped | flag does nothing for this closed root, including Chromium |
| 3 | Main world: `shadowRoot` null, `openOrClosedShadowRoot` undefined, `#host` outerHTML is an empty div. Hit on the glass is `#under`. Ghost colour `rgb(255,255,255)` | RAN | page | observer 0 | main evaluate cr 1.6 (1.4–2.6); ff 2.6 (2.2–3.3); wk 2.9 (2.1–3.5) | same on all three |
| 4 | Chromium `DOM.getDocument {pierce:true}` has a closed shadow root on `#host` and a text node "Closed shadow action", separate from the script text | RAN | out | clean 5-shot snapshot bench: mutation 0, media 0, resize 0 | snapshot median 1.9 ms (1.8–3.5), 153 strings | the out-of-page way to read a closed root |
| 5 | `newCDPSession` throws on Firefox and WebKit | RAN | out | not created | exact errors in section 4 | no CDP |
| 6 | Registered selector engine runs in the page world on all three. It reads `__ticks`. The page reads `__fromEngine`. A patched `querySelectorAll` runs once | RAN | page | yes, if it writes or if DOM methods are patched. Read-only `queryAll('*')` : observer 0 | world probe cr 2.5 ms, ff 2.6, wk 3.3. `cap=star` 67 nodes: cr 11.6 (8.6–14.9); ff 28.1 (12.8–37.7); wk 15.3 (9.6–17.6) | not a hidden world |
| 7 | `query()` cannot return a capture object. A plain return and a thrown `PWCAP:` JSON both become a timeout. The timeout text has no payload | RAN | page | observer 0 on the throw attempt | object return 801.8 / 799.5 / 799.9 ms (800 ms timeout) | API returns elements only |
| 8 | `locator.ariaSnapshot()` on all three: length 871, same first 280 chars. Has the typed value, inert button, ghost text, popover button. No "Closed shadow", no "Decorative" | RAN | iso | observer 0 | cr 6.5 (5.3–11.2); ff 14.3 (13.9–19.9); wk 7.8 (6.7–14.7) | parity, and it is not the closed root |
| 9 | `inputValue` / `isChecked` / boxes. `#nodisp` box is null. `#cv` is 120 px tall far down. `#bottom` is ~4900 px down. y differs by font | RAN | iso | observer 0 | cv y: cr 1813, ff 1830, wk 1864. bottom y: 4933, 4950, 4984 | boxes work; positions are not identical |
| 10 | Default `screenshot()` mutates. `caret:'initial'` is quiet on Chromium and Firefox, not on WebKit | RAN | out | cr/ff default: 20 mutations over 5 shots. wk default: 30 over 5. wk first `caret:'initial'` shot: 2. cr/ff initial bench: 0 | shot ms initial: cr 32.2 (30.9–34.5); ff 17.0 (16.5–18.6); wk 30.7 (28.7–33.2) | WebKit still writes a style |
| 11 | Two live shots: 0.048% / 0.029% / 0.048% of pixels differ. 0% if the animation track (x 0–220, y of `#anim`) is ignored | RAN | out | the shots themselves | n=1 pair each | the red square is the noise |
| 12 | Patched static copy vs live, animation ignored: 3.0% Chromium, 3.0% Firefox, 3.3% WebKit (min=max). Shadow text was not in the copy | RAN | copy | the copy is another page | copy build+shot: cr 103.6 (98.1–112.9); ff 307.6 (276.6–323.5); wk 1201.8 (1200.2–1221.9) | close, not equal. Canvas raster and a few full-width bands |
| 13 | `page.pdf` works only on Chromium. 5 calls: beforeprint 5, afterprint 5, mediaChange 7 (not reset between calls) | RAN | out | print events | 7.4 ms (7.1–9.3), 25447 bytes | Firefox and WebKit refuse |
| 14 | `emulateMedia({media:'print'})` fires the print media listener on WebKit only (1). Chromium and Firefox: 0 | RAN | out | WebKit mediaChange 1 | one call | do not assume print media events |
| 15 | `page.waitForResponse('/api/items')` length 200, drawn rows 8, all three | RAN | out | the reload's own script, not the listener | one reload each | the list's true length is in the response |
| 16 | F3: banner, "Save changes", dialog open, value "Ada Lovelace", aria text contains the dialog, all three | RAN | iso | F3's own script | one load each | the open dialog is visible to aria on all three |
| 17 | Playwright Firefox launch argv contains `-juggler-pipe`. Log line: `Juggler listening to the pipe` | RAN | out | none in the page | one launch | Juggler is the driver. Not BiDi |
| 18 | Raw Firefox BiDi: `session.new` works. Window-realm `script.evaluate` sees `shadowRoot` null and `openOrClosedShadowRoot` undefined. `moz:firefox.getFullAXTree` is `unknown command`. Screenshot base64 length 63540 | RAN | out | a normal navigation | create command hit the 8 s timeout; a `contextCreated` event still arrived | BiDi does not pierce a closed root |
| 19 | WebKit `--remote-debugging-port=9333` prints `Playwright listening on ws://localhost:9333`. `Playwright.enable` returns `{"result":{},"id":1}` | RAN | out | none | one launch | not the Web Inspector, not CDP |

## 4. Experiments

Fixture server: the supplied `server.mjs` on `127.0.0.1:8801`. Checked first: F1, all three browsers, `rows: 8`, `first: "Order 1000"`, `popoverOpen: true`, `truth: 31`, `dialogOpen: false`, `pageErrors: []`.

`data-truth` was not used as a matcher. It is still inside `content()` and inside the Chromium string table. The "has" checks below strip `<script>` only. They do not strip the attribute.

### 4.1 includeShadow does not reveal the closed root

```js
import { chromium, firefox, webkit } from '/workspace/node_modules/playwright/index.mjs';
import { prepare } from '/tmp/lab/prepare.mjs';
const strip = (h) => h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const out = {};
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch({ headless: true });
  const page = await (await browser.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  await page.goto('http://127.0.0.1:8801/f1');
  await page.waitForFunction(() => window.__ready);
  await prepare(page);
  const flagged = await page.content({ includeShadow: true });
  const plain = await page.content();
  const bare = strip(flagged);
  out[name] = {
    version: browser.version(),
    same: flagged === plain,
    bareHasShadow: bare.includes('Closed shadow action'),
    rawHasShadow: flagged.includes('Closed shadow action'),
    bareHasCanvasWords: bare.includes('CANVAS TOTAL'),
    bareHasValue: bare.includes('Ada Lovelace'),
    host: await page.locator('#host').evaluate((el) => el.outerHTML),
  };
  await browser.close();
}
console.log(JSON.stringify(out, null, 2));
```

Output:

```json
{
  "chromium": {
    "version": "156.0.8078.4",
    "same": true,
    "bareHasShadow": false,
    "rawHasShadow": true,
    "bareHasCanvasWords": false,
    "bareHasValue": false,
    "host": "<div id=\"host\" data-truth=\"host\"></div>"
  },
  "firefox": {
    "version": "157.0",
    "same": true,
    "bareHasShadow": false,
    "rawHasShadow": true,
    "bareHasCanvasWords": false,
    "bareHasValue": false,
    "host": "<div id=\"host\" data-truth=\"host\"></div>"
  },
  "webkit": {
    "version": "27.2",
    "same": true,
    "bareHasShadow": false,
    "rawHasShadow": true,
    "bareHasCanvasWords": false,
    "bareHasValue": false,
    "host": "<div id=\"host\" data-truth=\"host\"></div>"
  }
}
```

Catch: searching the raw HTML for the shadow label is a false hit. The fixture script contains that string.

The 5-run `content()` times and the zero observer are from the same call in the suite (`/tmp/lab/run.mjs`), after `prepare` and `__resetSeen`:

- Chromium: median 1.4, min 1.2, max 2.1. notice all zeros, globals `[]`.
- Firefox: 1.8, 1.5, 2.0. notice all zeros.
- WebKit: 1.4, 1.3, 1.8. notice all zeros.

### 4.2 Selector engine is the page world

```js
import { chromium, firefox, webkit, selectors } from '/workspace/node_modules/playwright/index.mjs';
import { OBSERVER } from '/tmp/lab/observer.mjs';
import { prepare } from '/tmp/lab/prepare.mjs';
await selectors.register('cap2', () => ({
  query() { return null; },
  queryAll(root, selector) {
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    const view = doc.defaultView;
    view.__fromEngine = (view.__fromEngine || 0) + 1;
    const host = doc.getElementById('host');
    doc.documentElement.setAttribute('data-probe', JSON.stringify({
      seen: typeof view.__seen,
      ticks: view.__ticks,
      from: view.__fromEngine,
      shadow: host && host.shadowRoot === null,
      oc: typeof (host && host.openOrClosedShadowRoot),
    }));
    return [doc.documentElement];
  },
}));
const out = {};
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await context.addInitScript(OBSERVER);
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:8801/f1');
  await page.waitForFunction(() => window.__ready);
  await prepare(page);
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  const n = await page.locator('cap2=probe').count();
  const ms = +(performance.now() - t0).toFixed(1);
  const probe = await page.evaluate(() => ({
    attr: document.documentElement.getAttribute('data-probe'),
    fromEngine: window.__fromEngine ?? null,
    globals: window.__newGlobals(),
    seen: window.__seen,
  }));
  out[name] = { version: browser.version(), n, ms, probe };
  await browser.close();
}
console.log(JSON.stringify(out, null, 2));
```

Output (exact):

```json
{
  "chromium": {
    "version": "156.0.8078.4",
    "n": 1,
    "ms": 2.5,
    "probe": {
      "attr": "{\"seen\":\"object\",\"ticks\":2,\"from\":1,\"shadow\":true,\"oc\":\"undefined\"}",
      "fromEngine": 1,
      "globals": [],
      "seen": { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 1, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }
    }
  },
  "firefox": {
    "version": "157.0",
    "n": 1,
    "ms": 2.6,
    "probe": {
      "attr": "{\"seen\":\"object\",\"ticks\":9,\"from\":1,\"shadow\":true,\"oc\":\"undefined\"}",
      "fromEngine": 1,
      "globals": [],
      "seen": { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 1, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }
    }
  },
  "webkit": {
    "version": "27.2",
    "n": 1,
    "ms": 3.3,
    "probe": {
      "attr": "{\"seen\":\"object\",\"ticks\":2,\"from\":1,\"shadow\":true,\"oc\":\"undefined\"}",
      "fromEngine": 1,
      "globals": [],
      "seen": { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 1, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }
    }
  }
}
```

`__newGlobals` hides names that start with `__`, so it missed `__fromEngine`. `page.evaluate` still read it as `1`. The one mutation is `setAttribute`.

Hook, same three browsers. The engine calls `doc.querySelectorAll('div')`. The page had replaced `Document.prototype.querySelectorAll` with a counter.

Output: `{"chromium":{"n":1,"hookedQuerySelectorAllCalls":1},"firefox":{"n":1,"hookedQuerySelectorAllCalls":1},"webkit":{"n":1,"hookedQuerySelectorAllCalls":1}}`

Returning a capture failed. Engine `query` either returned `{not:'an element'}` or threw `Error('PWCAP:'+json)`. `elementHandle({timeout:800})` on all three:

`TimeoutError: locator.elementHandle: Timeout 800ms exceeded.` plus `waiting for locator('cap=obj')`. Times 801.8, 799.5, 799.9 ms. Observer stayed 0. The `PWCAP:` string was not in the error. A 600 ms `cap=dump` throw was the same kind of timeout, no payload.

`page.$$('cap=star')` did return elements. Count 67, matching `querySelectorAll('*').length` from the main world. Times above. Observer 0. That is a node list, not boxes or styles.

### 4.3 Chromium pierce, and the other two refuse CDP

Five `DOMSnapshot.captureSnapshot` calls after reset, computed style `color` only:

```json
{"i":0,"ms":2.2,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":1,"ms":1.8,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":2,"ms":1.9,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":3,"ms":3.5,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":4,"ms":1.8,"strings":153,"media":0,"mutation":0,"resize":0}
```

median 1.9, min 1.8, max 3.5.

`DOM.getDocument {depth:-1, pierce:true}` walk, one Chromium page. Exact hits:

```json
"cdpHits": [
  { "name": "BUTTON", "shadow": "closed", "value": "", "childNames": ["#text"] },
  { "name": "#text", "shadow": "closed", "value": "Closed shadow action", "childNames": [] },
  { "name": "#text", "shadow": null, "value": "window.__ticks=0; setInterval(()=>window.__ticks++,50);const sr=document.getElem", "childNames": [] }
],
"shadowRoots": [
  { "type": "closed", "name": "DIV", "id": ["id", "host", "data-truth", "host"] }
]
```

(User-agent shadows on input, select, option, and details were also in that list.) Snapshot string window around the shadow text: `"host", "closed", "shadow-btn", "Closed shadow action", "CANVAS", "cv2", "width"`. "CANVAS TOTAL" is not its own string. It only appears if you join the whole table, because the script text is in the table too.

Firefox: `Error: browserContext.newCDPSession: CDP session is only available in Chromium`

WebKit: the same error.

### 4.4 Juggler, raw BiDi, WebKit port

Playwright Firefox launch line (DEBUG=pw:browser):

`/opt/pw-browsers/firefox-1555/firefox/firefox -no-remote -headless -profile ... -juggler-pipe -silent`

Next line: `Juggler listening to the pipe`

The bundle still contains a BiDi Firefox driver, used only when `channel` starts with `moz-`. That channel is not installed. Error starts: `browserType.launch: Cannot find Firefox installation for channel 'moz-firefox' at the standard system paths.`

Raw BiDi, Firefox binary started with `--remote-debugging-port=0 --headless`, not through Playwright. Log: `WebDriver BiDi listening on ws://127.0.0.1:46429`. Connect to `ws://127.0.0.1:46429/session` (the URL without `/session` failed). `session.new` returned browserName firefox, browserVersion 157.0, moz:headless true, moz:buildID 20261002045257.

`browsingContext.create` returned `{timeout: "browsingContext.create"}` at 8 s. A `browsingContext.contextCreated` event had already given context `3d204bbe-c305-4145-aa1a-d4e7f1dc2af7`. `browsingContext.navigate` to F1 succeeded. `script.evaluate` result value included `"ready": true`, `"rows": 8`, `"shadow": null`, `"ocType": "undefined"`, `"ocHtml": null`. `script.getRealms` listed one realm, type `window`. `moz:firefox.getFullAXTree` returned `{type:"error", error:"unknown command", message:"moz:firefox.getFullAXTree"}`. `browsingContext.captureScreenshot` returned data length 63540.

WebKit direct: `MiniBrowser --remote-debugging-port=9333 --headless --no-startup-window`. Stdout: `Playwright listening on ws://localhost:9333`. WebSocket send `{id:1, method:"Playwright.enable", params:{}}` received `{"result":{},"id":1}`. `webkit.connectOverCDP('http://127.0.0.1:9333')` on an earlier run: `TypeError: browserType.connectOverCDP: fetch failed`.

### 4.5 Aria, boxes, screenshots, copy, pdf, network, F3

Same suite, observer reset before each group. Aria head (first 280 chars) was identical on all three and the length was 871. It includes `textbox "Name": Ada Lovelace`, `checkbox "Agree" [checked]`, `option "Large" [selected]`, `Ghostwhite secret`, `button "Inert action"`, `Pop action`. It does not include `Closed shadow` or `Decorative`.

Boxes (px): glass and the button under it both `x:600, y:72, w:180, h:40` on all three. `#nodisp` null. `#cv` height 120 at y 1813 / 1830 / 1864. Bottom text y 4933 / 4950 / 4984, height 16 / 17 / 16. Main-world `elementFromPoint` on the glass returned `"under"` on all three.

Canvas clip non-white pixels: Chromium 1196 of 10400, Firefox 1309, WebKit 1309. `toDataURL` length 4082 / 3890 / 3158. The words are not in the stripped HTML.

Screenshots, sums over 5 calls unless noted:

| | default ms | initial ms | default mutations (5) | initial mutations |
|---|---|---|---|---|
| Chromium | 32.8 (30.3–33.8) | 32.2 (30.9–34.5) | 20 | 0 |
| Firefox | 18.6 (17.2–41.7) | 17.0 (16.5–18.6) | 20 | 0 |
| WebKit | 30.7 (29.5–32.9) | 30.7 (28.7–33.2) | 30 | 10, and the first single initial shot was 2 |

Live pair, any channel more than 24: Chromium 0.048% (0% ignoring anim), Firefox 0.029% (0%), WebKit 0.048% (0%).

Copy: strip scripts, set the input value and checked and selected attributes, replace the canvas with an `<img>` of `toDataURL()`, append the adopted CSS, force `#pop{display:block}`. Shadow HTML was not available, so it was not injected. Five pairs, animation band ignored: Chromium median 3% (min 3, max 3) in 103.6 ms; Firefox 3% in 307.6 ms; WebKit 3.3% in 1201.8 ms. One Chromium band list (bad pixel clusters, anim area skipped) started at y 210–339 (6572 px, full width), y 479–514 (2584), y 144–171 (1877, x 0–201, the canvas).

`page.pdf`: Chromium median 7.4 ms (7.1–9.3), 25447 bytes. Over the 5 calls with no reset: beforeprint 5, afterprint 5, mediaChange 7, resize 0. Firefox and WebKit: `Error: page.pdf: PDF generation is only supported for Headless Chromium`.

`emulateMedia({media:'print'})` after a reset: Chromium mediaChange 0, Firefox 0, WebKit 1.

Network: response JSON length 200, `#vlist .row` count 8, sample `Order 1000`, all three.

F3: `banner`, `Save changes`, `gammaFirst`, `dialogOpen`, value `Ada Lovelace`, aria head contains `New banner` and the dialog test passed (`/dialog|Are you sure/`), all three. No page errors.

Adopted stylesheet text, read from the main world on all three: `#save { background: rgb(10, 120, 60); color: rgb(255, 255, 255); }`.

## 5. What failed

- WebKit first launch: `Could not create EGL display: no supported platform available. Aborting...` then `browser.newPage: Target page, context or browser has been closed`. Fixed by Mesa's `libEGL_mesa.so.0`, `__EGL_VENDOR_LIBRARY_FILENAMES` (the json is not in `/usr/share/glvnd` by default), `LIBGL_ALWAYS_SOFTWARE=1`, `EGL_PLATFORM=surfaceless`. The WPE wrapper replaces `LD_LIBRARY_PATH` with its own `lib` and `sys/lib`.
- `#bottom` is not an id in the fixture. `locator('#bottom')` waited 30 s on all three and aborted the first suite. The element is the paragraph whose text is "Bottom text far below the fold".
- Selector `query` throw and non-element return: timeout, payload dropped. See 4.2.
- `browsingContext.create` on raw BiDi: 8 s timeout. Navigation still worked from the contextCreated event.
- `moz:firefox.getFullAXTree`: `unknown command`.
- `channel: 'moz-firefox'`: installation not found.
- `connectOverCDP` against the WebKit port: `fetch failed`.
- `page.pdf` and `newCDPSession` on Firefox and WebKit: errors in section 4.
- An early `dpkg-deb -x` of library packages onto `/` broke `/usr/bin/head` (`cannot execute: required file not found`) and the machine was replaced. Later extracts went only to `/opt/browser-libs` plus an `ldconfig` path. Do not unpack debs onto `/`.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `inputValue`, `isChecked`, `boundingBox`, `ariaSnapshot`, `content()` | iso | 1–15 ms on F1 | closed shadow and canvas ink are missing. `includeShadow` did not add this closed root on any browser, including Chromium. Aria drops aria-hidden and the closed button, and keeps inert and white-on-white text | Playwright Apache-2.0. Can ship |
| Response listener for `/api/items` | out | one reload | gives 200, the DOM shows 8 | Playwright Apache-2.0 |
| Chromium CDP `DOM.getDocument pierce` and `DOMSnapshot` | out | snapshot ~2 ms | string table also holds script text and `data-truth`. Strip both before search or matching. Firefox and WebKit have no CDP | browser, not a library |
| `screenshot({caret:'initial'})` | out | ~20–35 ms | quiet on Chromium and Firefox. WebKit still recorded 2 mutations on one shot. Default screenshot is about 4 mutations on Chromium and Firefox | Playwright Apache-2.0 |
| Raw Firefox BiDi `script.evaluate` and `captureScreenshot` | out | a socket | does not pierce closed shadow. Not what Playwright's Firefox driver uses | Firefox, MPL, research-only if linked |
| Selector engine as a hidden capture | do not use for that | — | same world as the page. Returns nodes only | — |
| pngjs for the pixel count | copy | cheap | threshold was any channel over 24 | MIT. Can ship |

Playwright itself is Apache-2.0. pngjs is MIT. Both are in the ship list. Firefox (MPL) and the WebKit binary are research-only if you were to ship them. No GPL or AGPL library was used. PySide and PyQt were not used.

## 7. Cheapest to re-run

Needs the fixture server on `127.0.0.1:8801`, Playwright 1.64, and the three browsers. WebKit also needs the EGL environment from section 5 or it will abort. Each block was run as written.

### 7.1 includeShadow, all three

Code and output are section 4.1. Under a minute.

### 7.2 Selector world

Code and output are section 4.2. Under a minute.

### 7.3 Patched querySelectorAll sees the engine

```js
import { chromium, firefox, webkit, selectors } from '/workspace/node_modules/playwright/index.mjs';
await selectors.register('cap3', () => ({
  query() { return null; },
  queryAll(root) {
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    doc.querySelectorAll('div');
    return [doc.documentElement];
  },
}));
const out = {};
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch({ headless: true });
  const page = await (await browser.newContext()).newPage();
  await page.goto('http://127.0.0.1:8801/f1');
  await page.waitForFunction(() => window.__ready);
  await page.evaluate(() => {
    window.__q = 0;
    const orig = Document.prototype.querySelectorAll;
    Document.prototype.querySelectorAll = function () { window.__q++; return orig.apply(this, arguments); };
  });
  const n = await page.locator('cap3=x').count();
  const q = await page.evaluate(() => window.__q);
  out[name] = { n, hookedQuerySelectorAllCalls: q };
  await browser.close();
}
console.log(JSON.stringify(out));
```

Output:

```json
{"chromium":{"n":1,"hookedQuerySelectorAllCalls":1},"firefox":{"n":1,"hookedQuerySelectorAllCalls":1},"webkit":{"n":1,"hookedQuerySelectorAllCalls":1}}
```

### 7.4 Chromium snapshot, five times

```js
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { OBSERVER } from '/tmp/lab/observer.mjs';
import { prepare } from '/tmp/lab/prepare.mjs';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
await context.addInitScript(OBSERVER);
const page = await context.newPage();
await page.goto('http://127.0.0.1:8801/f1');
await page.waitForFunction(() => window.__ready);
await prepare(page);
const cdp = await context.newCDPSession(page);
const times = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const a = performance.now();
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['color'] });
  times.push(performance.now() - a);
  const seen = await page.evaluate(() => window.__seen);
  console.log(JSON.stringify({ i, ms: +times.at(-1).toFixed(1), strings: snap.strings.length, media: seen.mediaChange, mutation: seen.mutation, resize: seen.resize }));
}
times.sort((x,y)=>x-y);
console.log('median', +times[2].toFixed(1), 'min', +times[0].toFixed(1), 'max', +times[4].toFixed(1));
await browser.close();
```

Output:

```text
{"i":0,"ms":2.2,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":1,"ms":1.8,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":2,"ms":1.9,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":3,"ms":3.5,"strings":153,"media":0,"mutation":0,"resize":0}
{"i":4,"ms":1.8,"strings":153,"media":0,"mutation":0,"resize":0}
median 1.9 min 1.8 max 3.5
```

### 7.5 Juggler line

```js
import { firefox } from '/workspace/node_modules/playwright/index.mjs';
const b = await firefox.launch({ headless: true });
const p = await b.newPage();
await p.setContent('<h1>j</h1>');
console.log(JSON.stringify({ v: b.version(), t: await p.textContent('h1') }));
await b.close();
```

Run with `DEBUG=pw:browser`. Exact lines:

```text
<launching> /opt/pw-browsers/firefox-1555/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-Cuc5f2 -juggler-pipe -silent
[out] Juggler listening to the pipe
```

Stdout: `{"v":"157.0","t":"j"}`

## 8. Open questions

- Does a later Playwright put custom selector engines back in the utility world? 1.64 did not, on these three builds.
- Chromium `page.content({includeShadow:true})` failed this closed root. Is that only closed roots, or open roots too? Not tested. An open root was not in the fixture.
- Firefox BiDi `browsingContext.create` timed out while `contextCreated` still fired. Is that a missing `userContext`, or this headless build? `browser.createUserContext` itself succeeded and was passed in.
- WebKit's 2 mutations on `screenshot({caret:'initial'})` were not identified. The nodes that changed were not recorded.
- The 3% copy gap was not reduced. Forcing the popover with `display:block` and swapping the canvas for an image are the likely bands. No second patch set was measured.
- Juggler has no public TCP port here (`-juggler` as an argument is rejected: `Use the port parameter instead of -juggler argument`). Whether a Playwright port option still exposes Juggler was not tried.
- `openOrClosedShadowRoot` from a Firefox chrome-privileged realm was not found. The only BiDi realm type returned was `window`.
````