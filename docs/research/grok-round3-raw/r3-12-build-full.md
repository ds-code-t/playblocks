> UNCHECKED. This is Grok Build's full report for session 12, copied as written and trimmed of chat text. Grok Bot did not cross-check it or re-run anything. Every result in it is Grok-only (UNVERIFIED).
> Build's opening note before the report, kept: The stored report is one file: first pass (sections 1–9) then loop 2 (section 10). Pasted in full below. `scripts/gap.mjs` is inlined under G1; the stored report only linked it. Section 1 still says `page.clock.pauseAt` was not tested — that sentence is the loop-1 pass. Section 10 is the run that tested it.

# Chaos engineer, session 12

Date of the runs: 2026-12-05. Locale "now" strings in the log are that evening (for example `Sat Dec 05 2026 16:43:36 GMT-0700`). Report written the same day after a cheap re-run.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+ #1 SMP Tue Jul 21 13:56:45 UTC 2026, x86_64 |
| Browser that ran | Chromium headless shell 156.0.8078.4 (Playwright revision 1248), headless, viewport 900×700 |
| Firefox on disk, not launched | Playwright Firefox revision 1555. `application.ini` says `Version=157.0` (read from `/tmp/pw-browsers/firefox-1555`) |
| WebKit on disk, not launched | Playwright WebKit revision 2370. `playwright-core` `browsers.json` says `browserVersion` 27.2. That label was not read from a running browser |
| Playwright | 1.64.0 (`playwright` and `playwright-core`) |
| Node | v22.23.3 |
| Python | 3.10.22 (not used to drive the browser) |
| Headless or headed | headless only |
| Hardware | 2 CPUs, Intel(R) Xeon(R) Platinum 8481C CPU @ 2.70GHz, MemTotal 4024496 kB, no `/dev/dri` |
| Browsers path | `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers`. Chromium there is a symlink to `/opt/pw-browsers/chromium_headless_shell-1248` |
| Lab | `http://127.0.0.1:8801/f1` and extra page `http://127.0.0.1:8802/clocks` only |

Could not run, and why:

- Firefox and WebKit lenses. Launch failed for missing shared libraries. No package install was attempted (`apt-get` is unsafe on this machine).
- No GPU. `/dev/dri` does not exist.
- F4 desktop apps. No Windows. `import gi` fails (`ModuleNotFoundError: No module named 'gi'`). No `/usr/bin/electron`. No GTK or Qt app was started.
- No public demo page. The hands-on rules say not to hit third-party sites. Local lab only.
- Canvas pixels were not read. `canvasBlank: true` in C18 is a constant in the script.
- `page.clock.pauseAt` was not tested. Only `install` and `fastForward`.

Licence line: Playwright is Apache-2.0. The scripts use Node built-ins (`node:http`, `node:fs`). No other library. No GPL or AGPL.

`data-truth` was not used as a matcher. It was counted, and it was used to find `hdr` and `bottom`, which have no `id`. A scorer was not part of this session.

## 2. Summary

- Faults were injected on replayed copies of the local lab only. REST stubs are outside the page. The observer script is inside it.
- F1 does not check `r.ok`. HTTP 500 with the JSON array still draws 8 rows and sets `__ready` (median 45.5 ms).
- A text 500, bad JSON, or a hang leaves `__ready` unset. The 50 ms timer still runs (16 ticks by the 800 ms timeout).
- `{"ok":true}` sets `__ready`, draws 0 rows, and throws nothing. Ready does not mean the list is real.
- `[]` is a real empty list. Agree, details, Save, and the name field still work.
- Scrolling redraws from the array closed over at load. A second stub is unused until something fetches again.
- The extra page checks `r.ok`. A 500 hits only that slot. A hang leaves that slot pending. A bad shape prints `undefined` and still says ok.
- Deleting `display:none`, absolute, or fixed nodes does not move siblings. Deleting the sticky header shifts flow by 32 px. Deleting `#cv` moves only the bottom text, by 1320 px.
- An open manual popover has a real box and moves nothing when removed. Putting the node back closes it, so a later sweep sees a 0 box.
- Ellipsis is `scrollWidth` 316 against `clientWidth` 80. A long German word overflows (281 against 90) instead of growing. A fixed-height header and an inline span hide the change.
- Locale and time zone change `toLocaleString`, numbers, and the word for "one day ago". `toISOString` does not change. The observer's media events stay at 0.
- `page.clock.install` does not freeze timers or CSS. `fastForward` of 5 s jumps `Date.now` by about 5 s, adds one interval tick, and moves the animation 2 px. Painted text is not rewritten.
- Firefox and WebKit did not launch. The shared server source throws on adjacent template literals; this copy joins with `+`.
- Passing `{timeout}` as the second argument to `waitForFunction` is not a timeout. An earlier run then waited 30 s (median 30039.6 ms) on the text-500 case.
- Loop 2 (same machine, later the same evening): body shape still decides the list, not status. `pauseAt` freezes `__ticks` and `Date.now` and does not freeze the CSS animation. `install` alone still does not freeze. Details are in the Loop 2 rows and in section 10.

## 3. Results table

Median, min, and max are wall-clock ms over 5 runs when a bench is shown. "single" means one run. Tier is `copy` throughout: our lab, replayed or scripts off. The page can see the observer, DOM edits, locale, and `Date`. It cannot see `route.fulfill`.

| # | Claim | Tag | Tier | What the page could notice | Numbers (median, min, max) | Verdict |
|---|---|---|---|---|---|---|
| C0 | Live F1: 8 rows Order 1000–1007, ready, popover open, 31 data-truth, name Ada Lovelace, agree, Large, dialog closed, errors [] | RAN | copy | normal page load; observer not installed on this page | single | held |
| C1 | Replay + prepare, stub of 200 strings | RAN | copy | observer; after scroll, mutation 32, scroll 2, no media | 163.1, 150.5, 188.3 | held |
| C1b | Scroll to 240 redraws Order 1010–1017, api hits on scroll 0. Detail goto-to-ready 45.8 ms (one warm run, not a median) | RAN | copy | scroll and the list redraw | single 45.8 | held |
| C2 | Stub `[]`: ready, 0 rows. Agree, details, Save, name still work | RAN | copy | observer, then the effect clicks | 48.6, 44.5, 49.2 | held |
| C3 | HTTP 500 body `nope`: ready false, 0 rows, ticks 16, pageerror on JSON, console 500 | RAN | copy | console error and pageerror | 825, 824.9, 826.7 | held |
| C4 | HTTP 500 body = the JSON array: ready true, 8 rows, console 500 only | RAN | copy | console 500; list still draws | 45.5, 43.6, 49.7 | held; F1 ignores status |
| C5 | Body `{not json`: ready false, pageerror at position 1, ticks 16 | RAN | copy | pageerror | 828.8, 821.2, 831.4 | held |
| C6 | Body `{"ok":true}`: ready true, 0 rows, errors [] | RAN | copy | nothing extra | 44.5, 41.4, 52.9 | held; ready flag lies |
| C7 | Truncated `["Order 1000"`: ready false, pageerror at position 13, ticks 16 | RAN | copy | pageerror | 823, 820.4, 827.8 | held |
| C8 | Good JSON delayed 1500 ms: ready, 8 rows, ticks 30 | RAN | copy | timer during the wait | 1525.9, 1524.8, 1540.8 | held |
| C9 | Route never fulfills: ready false, errors [], ticks 16 | RAN | copy | promise stays pending | 826.4, 824, 831.8 | held |
| C10 | Scroll to 480 redraws Order 1020–1027 from the closure, not the second stub | RAN | copy | scroll | single | held |
| C11 | Extra page, all calls ok: Hello Ada, Price 1234.5, Orders 200, cache 200:Order 1000 fetches=1 | RAN | copy | its own fetches | single | held |
| C12 | Redraw stays fetches=1. Refetch paints `1:MUTANT fetches=2` | RAN | copy | click and a second fetch | single | held; ignore printed `body` field |
| C13 | Profile 500 only: greet `ERR 500`, price and orders stay ok | RAN | copy | console 500 for that call | single | held |
| C14 | Price hang 600 ms: price stays `price pending`, others ok, no error | RAN | copy | one promise pending | single | held |
| C15 | Items `[]`: Orders 0, cache `0:undefined fetches=1` | RAN | copy | empty payload | single | held |
| C16 | Price `{"ok":true}`: `Price undefined`, state ok | RAN | copy | nothing; no shape check | single | held |
| C17 | Full layout sweep on one replayed copy | RAN | copy | each node is removed and put back | 5.4, 4.6, 12.8 | held, with the popover catch |
| C17b | In-flow deletes move later boxes. `display:none`, glass, under, closed dialog, closed pop, ghost, bottom: no sibling move in that sweep | RAN | copy | DOM edits | inside the 5.4 ms sweep | held |
| C18 | Scripts off: 0 rows, popover not open, header delete still shifts y by 32, nodisp delete moves nothing | RAN | copy | JS off, so the page's own script does not run | single | held; canvas flag is not a measurement |
| C19 | Fixed header does not grow. Save button grows 42 to 444 and does not truncate. Under-glass wraps (height 36 to 46). Inline ghost stays scrollWidth 0 | RAN | copy | text edits | single | held |
| C20 | Ellipsis long: scrollWidth 316, clientWidth 80, height stays 16. German word: 281 vs 90, height 16 (overflow). CJK and spaced words grow height | RAN | copy | text edits | single | held |
| C21 | en-US / Phoenix: loc `7/4/2024, 11:30:00 AM`, num `1,234,567.89`, rel yesterday, lang en-US. iso unchanged. seen all 0. globals only load, pull, paint | RAN | copy | `navigator.language`, Intl, `Date` | single | held |
| C22 | de-DE / Berlin: loc `4.7.2024, 20:30:00`, num `1.234.567,89`, rel gestern, lang de-DE | RAN | copy | same | single | held |
| C23 | ar-EG / Cairo: Eastern Arabic digits in loc, date, and num; rel أمس; lang ar-EG | RAN | copy | same | single | held |
| C24 | ja-JP / Tokyo: loc `2024/7/5 3:30:00` (next calendar day), rel 昨日 | RAN | copy | same | single | held |
| C25 | en-US / Honolulu: loc `7/4/2024, 8:30:00 AM` | RAN | copy | same | single | held |
| C26 | en-US / UTC: loc `7/4/2024, 6:30:00 PM` | RAN | copy | same | single | held |
| C27 | Clock installed at 2020-01-15T12:00:00Z. `#now` is that instant before and after a 2 hour fast-forward. iso stays the 2024 string | RAN | copy | `Date` is replaced; painted text is not updated | single | held |
| C28 | After install, 400 real ms: ticks 0 to 8, Date.now +403, anim x 2 to 56. Then fastForward 5 s: ticks 9, Date.now +5002, anim x 58 | RAN | copy | timers and CSS keep moving in real time | single | held; fastForward is not a scrub |
| C29 | Firefox launch failed (libXcursor, libgtk-3, libgdk-3, libpangocairo, libcairo-gobject, libgdk_pixbuf). WebKit launch failed (libgstreamer, libgtk-4, and others). Lenses were not repeated | RAN | copy | nothing; browsers did not start | n/a | could not run |
| P1 | Open popover box is 520,200,198,34. Delete moves no sibling. Restore closes it and the box becomes 0,0,0,0 | RAN | copy | DOM remove of a top-layer node | single | held; explains C17 `pop` zeros |
| X1 | Adjacent template literals throw. This lab joins HTML pieces with `+` | RAN | copy | n/a (Node, before the page) | single | held |
| X2 | Cheap re-run: empty vs 500-json, three deletes, three locales, ellipsis and the German word | RAN | copy | same as C2, C4, C17, C20, C21–C23 | see cheap log | held the same day |
| X3 | Earlier run passed `{timeout:800}` as the second argument. Text-500 median became 30039.6 ms, ticks 600. The process was then killed | RAN | copy | same fault as C3, much longer | 30039.6, 30028.6, 30048 | measurement bug, not the page |
| L2-1 | Loop 2. 200+array and 500+array: ready, 8 rows, first Order 1000. Header and name unchanged. 500 adds only a console error | RAN | copy | console on the 500; route is outside the page | 61.7 (46.5–152.8) and 45.7 (41–53.4) | held; status is not the switch |
| L2-2 | Loop 2. 200+`[]` and 200+`{"ok":true}`: ready, 0 rows, no pageerror | RAN | copy | nothing beyond the body | 45.3 (38.3–48.3) and 43.8 (41.8–50.5) | held; empty array is not "8 rows" |
| L2-3 | Loop 2. 500+text, malformed, truncated: ready false, 0 rows, ticks 16, pageerror | RAN | copy | pageerror, and console on the text 500 | 822.3, 820, 824.7 | held |
| L2-4 | Loop 2. No clock, 400 real ms: +8 ticks, Date.now +403, anim x +54 | RAN | copy | its own timer and CSS | step 401 (400.7–401.6) | held |
| L2-5 | Loop 2. No clock, 5 real s: +100 ticks, Date.now +5003, anim x +27 (the animation wraps) | RAN | copy | timer and CSS | step 5000.6 (5000.5–5000.9) | held |
| L2-6 | Loop 2. `install` then `pauseAt` the same instant: +0 ticks, Date.now +0, anim x +54 over 400 real ms | RAN | copy | Date is frozen; CSS is not | step 401 (400.2–401.1) | pause freezes timers, not CSS |
| L2-7 | Loop 2. `install` then `fastForward(5000)`: wall ~2.2 ms, Date.now +5001, ticks +1, anim x +0 | RAN | copy | Date jumps; the interval barely fires | step 2.2 (1.6–3.7) | same surprise as C28 |
| L2-8 | Loop 2. `fastForward(5000)` with no prior install: ticks +0, Date.now becomes 5000 or 5001, anim x +2 | RAN | copy | Date is replaced after the interval already started | step 5.6 (5.5–6.6) | not a 5 s scrub |
| L2-9 | Loop 2. Scripts off, 5 runs: canvas 0×0 (`width:auto`) despite attributes 260×40. Host 900×0. Scripts on: canvas 260×40, host 900×21. `shadowRoot` null both ways | RAN | copy | page's own scripts only in the on mode; the probe is `evaluate` | 5 and 5 | held |
| L2-10 | Loop 2. Scripts-off text shuffle, border box. Save 46→554 and ghost 112→565. Header, under, ah, bottom, summary, rows: no change over 2 px | RAN | copy | our `textContent` write; page scripts are off | 4.4 (3.3–15.5) | two of eight moved |
| L2-11 | Loop 2. Click at 500, 1000, and 1500 ms after DOMContentLoaded while the body is held 3 s. All 15 runs hit `DIV.spacer`. Afterward 8 rows, Order 1000, scrollTop 0 | RAN | copy | the click and the delayed body | ~3032–3033 | held |

## 4. Experiments

Versions for every block below, unless a block says otherwise: Linux as in the table, Node v22.23.3, Playwright 1.64.0, Chromium 156.0.8078.4, headless, viewport 900×700, no GPU. Lab servers were already listening on 127.0.0.1:8801 and :8802.

The shared `server.mjs` was not left byte-for-byte. Adjacent template literals are a tagged-template call. The copy in this folder joins those pieces with `+`. The comment at the top of the file says so. Everything else in that file is the shared fixture. `bench.mjs` adds a `samples` array of the five rounded times. Median, min, and max use the shared formula (middle of the sorted five).

HAR from the successful run (`out/f1.har`, 11145 bytes), counted with Python's `json` module:

```
entries 2
GET http://127.0.0.1:8801/f1 200 text/html body 4076
GET http://127.0.0.1:8801/api/items 200 application/json body 2601
```

### 4.0 Complete code

One runner produced C0–C29. It is not split into thirty programs. Each claim's question is below, then the exact `@@` block from `out/run.log`. Do not retype those numbers; they are the file.

`fixtures/server.mjs`:

```js
// Lab fixtures F1, F2, F3 in one file. Node 20+, no dependencies.
//   node server.mjs [port]          (default 8801)
//   /f1                     lab page
//   /f2?rows=50000          lab page + big table (rows up to 200000)
//   /f3                     lab page after edits
//   any of them also take   ?targets=N
//   /api/items              200 items (JSON)
// CHANGE FROM THE SHARED SOURCE: the shared return used adjacent template
// literals. Node parses those as a tagged template and throws
// TypeError: "<!doctype...>" is not a function. Pieces are joined with +.
import { createServer } from 'node:http';
const ITEMS = Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`);

function page(variant, rows, targets) {
  const f3 = variant === 'f3';
  const names = { a: 'Alpha', b: 'Beta', c: 'Gamma' };
  const order = f3 ? ['c', 'a', 'b'] : ['a', 'b', 'c'];
  const li = order.map((k) => `<li data-truth="row-${k}"><button data-truth="edit-${k}">Edit</button> ${names[k]}</li>`).join('');
  const extra = Array.from({ length: targets }, (_, i) => {
    return { i, name: f3 && i % 5 === 0 ? `Item ${i} v2` : `Item ${i}` };
  });
  const moved = f3 ? extra.filter((e) => e.i % 7 === 0) : [];
  const kept = f3 ? extra.filter((e) => e.i % 7 !== 0) : extra;
  const many = targets
    ? `<ul id="many">${[...kept, ...moved].map((e) => `<li data-truth="m-${e.i}"><button data-truth="mb-${e.i}">${e.name}</button> label ${e.i}</li>`).join('')}</ul>`
    : '';
  const big = rows
    ? `<table id="big"><tbody>${Array.from({ length: rows }, (_, i) => `<tr><td>Row ${i}</td><td><button>Act ${i}</button></td><td>cell text ${i % 97}</td></tr>`).join('')}</tbody></table>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Lab ${variant}</title>`
    + `<style>`
    + `body{margin:0;font:14px sans-serif}`
    + `header{position:sticky;top:0;background:#246;color:#fff;height:32px;z-index:5}`
    + `@keyframes slide{from{transform:translateX(0)}to{transform:translateX(160px)}}`
    + `#anim{width:30px;height:30px;background:#c33;animation:slide 1.2s linear infinite}`
    + `#vlist{height:160px;overflow:auto;border:1px solid #888;position:relative}`
    + `#vlist .spacer{height:${200 * 24}px} #vlist .row{position:absolute;left:0;right:0;height:24px}`
    + `#stage{position:relative;height:60px}`
    + `#glass{position:absolute;left:600px;top:10px;width:180px;height:40px;pointer-events:none;background:rgba(0,0,0,.08)}`
    + `#under{position:absolute;left:600px;top:10px;width:180px;height:40px}`
    + `#scrollbox{width:200px;height:60px;overflow:auto;border:1px solid #888}`
    + `#cv{content-visibility:auto;contain-intrinsic-size:auto 120px;height:120px;margin-top:1200px}`
    + `#pop{position:fixed;left:520px;top:200px;margin:0}`
    + `</style></head><body>`
    + `<header data-truth="hdr">Composite lab</header>`
    + `${f3 ? '<div id="banner" style="height:50px;background:#fe8" data-truth="banner">New banner</div>' : ''}`
    + `<div id="anim" data-truth="anim"></div>`
    + `<div id="stage"><button id="under" data-truth="under">Under the glass</button><div id="glass" data-truth="glass"></div></div>`
    + `<label>Name <input id="name" data-truth="name"></label> <label><input type="checkbox" id="agree" data-truth="agree"> Agree</label>`
    + `<select id="size" data-truth="size"><option>Small</option><option>Large</option></select>`
    + `<div id="host" data-truth="host"></div>`
    + `<canvas id="cv2" width="260" height="40" data-truth="canvas"></canvas>`
    + `<div aria-hidden="true" id="ah" data-truth="ah">Decorative label</div>`
    + `<span id="ghost" style="color:#fff" data-truth="ghost">Ghostwhite secret</span> <span style="color:rgba(0,0,0,0)" data-truth="clear">Clearink note</span>`
    + `<div id="nodisp" style="display:none" data-truth="nodisp">Hidden panel text</div>`
    + `<div inert data-truth="inert"><button id="inertbtn" data-truth="inertbtn">Inert action</button></div>`
    + `<details id="det" data-truth="det"><summary>More</summary>Details body text</details>`
    + `<div id="scrollbox" data-truth="scrollbox">${Array.from({ length: 12 }, (_, i) => `<div>Scroll line ${i}</div>`).join('')}</div>`
    + `<div id="vlist" data-truth="vlist"><div class="spacer"></div></div>`
    + `<ul id="rows">${li}</ul>`
    + `${many}`
    + `<button id="save" data-truth="save">${f3 ? 'Save changes' : 'Save'}</button>`
    + `<dialog id="dlg" data-truth="dlg"><p>Are you sure?</p><button data-truth="dlg-ok">OK</button></dialog>`
    + `<div id="pop" popover="manual" data-truth="pop">Popover content <button data-truth="pop-btn">Pop action</button></div>`
    + `<section id="cv" data-truth="cv">Content-visibility text, far down</section>`
    + `<p style="margin-top:3000px" data-truth="bottom">Bottom text far below the fold</p>`
    + `${big}`
    + `<script>`
    + `window.__ticks=0; setInterval(()=>window.__ticks++,50);`
    + `const sr=document.getElementById('host').attachShadow({mode:'closed'});`
    + `sr.innerHTML='<button data-truth="shadow-btn">Closed shadow action</button>';`
    + `const cx=document.getElementById('cv2').getContext('2d'); cx.font='22px sans-serif'; cx.fillText('CANVAS TOTAL 42',8,28);`
    + `const sheet=new CSSStyleSheet(); sheet.replaceSync('#save{background:rgb(10,120,60);color:#fff}'); document.adoptedStyleSheets=[sheet];`
    + `document.getElementById('pop').showPopover();`
    + `fetch('/api/items').then(r=>r.json()).then(items=>{`
    + `  const box=document.getElementById('vlist');`
    + `  const draw=()=>{ box.querySelectorAll('.row').forEach(r=>r.remove()); const first=Math.floor(box.scrollTop/24);`
    + `    for(let i=first;i<Math.min(items.length,first+8);i++){const d=document.createElement('div');d.className='row';d.style.top=(i*24)+'px';d.textContent=items[i];box.appendChild(d);} };`
    + `  box.addEventListener('scroll',draw); draw();`
    + `  ${f3 ? "document.getElementById('name').value='Ada Lovelace'; document.getElementById('agree').checked=true; document.getElementById('size').value='Large'; document.getElementById('dlg').showModal();" : ''}`
    + `  window.__ready=true; });`
    + `</script></body></html>`;
}

const port = Number(process.argv[2] || 8801);
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/items') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify(ITEMS));
  }
  if (u.pathname === '/favicon.ico') { r.writeHead(204); return r.end(); }
  const m = u.pathname.match(/^\/(f1|f2|f3)$/);
  if (!m) { r.writeHead(404); return r.end('use /f1 /f2 /f3'); }
  const rows = m[1] === 'f2' ? Math.min(200000, Number(u.searchParams.get('rows') || 50000)) : 0;
  const targets = Math.min(5000, Number(u.searchParams.get('targets') || 0));
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(page(m[1], rows, targets));
}).listen(port, '127.0.0.1', () => console.log(`lab on http://127.0.0.1:${port}/f1 /f2 /f3`));
```

`fixtures/prepare.mjs`:

```js
// The test's own steps on F1/F2: type, tick, choose. (F3 already has its edits and the open dialog.)
export async function prepare(page) {
  await page.waitForFunction(() => window.__ready);
  await page.fill('#name', 'Ada Lovelace');
  await page.check('#agree');
  await page.selectOption('#size', 'Large');
}
export const openModal = (page) => page.evaluate(() => document.getElementById('dlg').showModal());
```

`fixtures/observer.mjs`:

```js
// "What the page could see": install BEFORE page load with  await context.addInitScript(OBSERVER)
// Read with  await page.evaluate(() => window.__seen)  and reset with  window.__resetSeen()  once the page is ready.
export const OBSERVER = () => {
  const zero = () => ({ resize: 0, vvResize: 0, ro: 0, mutation: 0, focus: 0, blur: 0, scroll: 0, beforeprint: 0, afterprint: 0, mediaChange: 0 });
  window.__seen = zero();
  const baseGlobals = new Set(Object.getOwnPropertyNames(window));
  addEventListener('resize', () => window.__seen.resize++);
  window.visualViewport?.addEventListener('resize', () => window.__seen.vvResize++);
  addEventListener('focus', () => window.__seen.focus++, true);
  addEventListener('blur', () => window.__seen.blur++, true);
  addEventListener('scroll', () => window.__seen.scroll++, true);
  addEventListener('beforeprint', () => window.__seen.beforeprint++);
  addEventListener('afterprint', () => window.__seen.afterprint++);
  for (const q of ['print', '(forced-colors: active)', '(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)'])
    matchMedia(q).addEventListener('change', () => window.__seen.mediaChange++);
  document.addEventListener('DOMContentLoaded', () => {
    new ResizeObserver(() => window.__seen.ro++).observe(document.documentElement);
    new MutationObserver((m) => (window.__seen.mutation += m.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  window.__resetSeen = () => Object.assign(window.__seen, zero());
  window.__newGlobals = () => Object.getOwnPropertyNames(window).filter((k) => !baseGlobals.has(k) && !k.startsWith('__'));
};
```

`fixtures/bench.mjs`:

```js
export async function bench(fn, n = 5) {
  const t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); await fn(); t.push(performance.now() - a); }
  t.sort((x, y) => x - y);
  return { median: +t[Math.floor(n / 2)].toFixed(1), min: +t[0].toFixed(1), max: +t[n - 1].toFixed(1), samples: t.map((x) => +x.toFixed(1)) };
}
```

`fixtures/extra-server.mjs` (added page, full source):

```js
// Extra local page for chaos-engineer (not part of F1).
//   node extra-server.mjs [port]     default 8802
//   /clocks     multi-endpoint page + locale/clock text + ellipsis
//   /api/items  200 strings
//   /api/profile  {"name":"Ada"}
//   /api/price    {"amount":1234.5}
// The page checks r.ok. F1 does not. That contrast is the point.
import { createServer } from 'node:http';
const ITEMS = Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`);
const HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Clocks</title>
<style>
body{margin:0;font:14px sans-serif}
#ellip{width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid #888}
#wrap{width:90px;border:1px solid #88a}
#spacer{height:400px}
#flow button{margin-right:8px}
</style></head><body>
<div id="static" data-src="none">STATIC pending</div>
<div id="greet" data-src="profile">greet pending</div>
<div id="price" data-src="price">price pending</div>
<div id="orders" data-src="items">orders pending</div>
<div id="ellip">Short</div>
<div id="wrap">Short words here</div>
<div id="flow">
  <button id="redraw">Redraw</button>
  <button id="refetch">Refetch</button>
  <span id="cache">cache pending</span>
</div>
<p id="iso"></p><p id="loc"></p><p id="date"></p><p id="num"></p>
<p id="rel"></p><p id="tz"></p><p id="lang"></p><p id="now"></p>
<div id="spacer"></div>
<p id="tail">Tail after spacer</p>
<script>
async function load(url, id, map) {
  const el = document.getElementById(id);
  try {
    const r = await fetch(url);
    if (!r.ok) { el.textContent = 'ERR ' + r.status; el.dataset.state = 'err'; return; }
    const j = await r.json();
    el.textContent = map(j);
    el.dataset.state = 'ok';
  } catch (e) {
    el.textContent = 'FAIL ' + (e && e.message);
    el.dataset.state = 'fail';
  }
}
load('/api/profile', 'greet', (j) => 'Hello ' + j.name);
load('/api/price', 'price', (j) => 'Price ' + j.amount);
load('/api/items', 'orders', (j) => 'Orders ' + j.length);
document.getElementById('static').textContent = 'STATIC always';
let cache = null;
let fetches = 0;
async function pull() {
  fetches++;
  const r = await fetch('/api/items');
  cache = await r.json();
  paint();
}
function paint() {
  document.getElementById('cache').textContent = cache ? (cache.length + ':' + cache[0] + ' fetches=' + fetches) : 'empty';
}
document.getElementById('redraw').addEventListener('click', () => paint());
document.getElementById('refetch').addEventListener('click', () => pull());
pull();
const d = new Date('2024-07-04T18:30:00Z');
document.getElementById('iso').textContent = d.toISOString();
document.getElementById('loc').textContent = d.toLocaleString();
document.getElementById('date').textContent = d.toLocaleDateString();
document.getElementById('num').textContent = (1234567.89).toLocaleString();
document.getElementById('rel').textContent = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(-1, 'day');
document.getElementById('tz').textContent = Intl.DateTimeFormat().resolvedOptions().timeZone;
document.getElementById('lang').textContent = navigator.language;
document.getElementById('now').textContent = String(new Date());
window.__clocksReady = true;
</script></body></html>`;

const port = Number(process.argv[2] || 8802);
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/items') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify(ITEMS));
  }
  if (u.pathname === '/api/profile') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify({ name: 'Ada' }));
  }
  if (u.pathname === '/api/price') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify({ amount: 1234.5 }));
  }
  if (u.pathname === '/favicon.ico') { r.writeHead(204); return r.end(); }
  if (u.pathname === '/clocks') {
    r.writeHead(200, { 'content-type': 'text/html' });
    return r.end(HTML);
  }
  r.writeHead(404);
  r.end('use /clocks');
}).listen(port, '127.0.0.1', () => console.log(`extra on http://127.0.0.1:${port}/clocks`));
```

`scripts/run-chaos.mjs`:

```js
// Chaos-engineer session 12. Local fixtures only. Headless Chromium.
import { chromium, firefox, webkit } from 'playwright';
import { writeFileSync } from 'node:fs';
import { prepare } from '../fixtures/prepare.mjs';
import { OBSERVER } from '../fixtures/observer.mjs';
import { bench } from '../fixtures/bench.mjs';

const F1 = 'http://127.0.0.1:8801/f1';
const CLOCKS = 'http://127.0.0.1:8802/clocks';
const HAR = '/workspace/research-chaos/out/f1.har';
const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
const out = [];
const say = (k, v) => { out.push({ k, v }); console.log('\n@@ ' + k + '\n' + JSON.stringify(v, null, 2)); };

const browser = await chromium.launch({ headless: true });
say('chromium-version', browser.version());

async function snapF1(p) {
  return p.evaluate(() => ({
    rows: document.querySelectorAll('#vlist .row').length,
    rowText: [...document.querySelectorAll('#vlist .row')].map((n) => n.textContent),
    ready: window.__ready === true,
    ticks: window.__ticks,
    popover: !!document.getElementById('pop')?.matches(':popover-open'),
    truth: document.querySelectorAll('[data-truth]').length,
    name: document.getElementById('name')?.value,
    agree: document.getElementById('agree')?.checked,
    size: document.getElementById('size')?.value,
    save: document.getElementById('save')?.textContent,
    dlgOpen: document.getElementById('dlg')?.open,
    seen: window.__seen,
    globals: window.__newGlobals ? window.__newGlobals() : null,
  }));
}

function listen(p) {
  const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('requestfailed', (r) => errors.push('reqfail: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  return errors;
}

async function fresh(browserType, opts, routes) {
  const c = await browserType.newContext({ viewport: { width: 900, height: 700 }, ...opts });
  await c.addInitScript(OBSERVER);
  if (routes) await routes(c);
  const p = await c.newPage();
  const errors = listen(p);
  return { c, p, errors };
}

// --- record HAR from the live lab ---
{
  const rec = await browser.newContext({
    viewport: { width: 900, height: 700 },
    recordHar: { path: HAR, content: 'embed' },
  });
  const rp = await rec.newPage();
  const errors = listen(rp);
  await rp.goto(F1);
  await prepare(rp);
  const s = await snapF1(rp);
  say('C0-live-record', { snap: s, errors });
  await rec.close();
}

async function replay(fault, opts = {}) {
  const { c, p, errors } = await fresh(browser, opts, async (ctx) => {
    await ctx.routeFromHAR(HAR, { notFound: 'abort' });
    await ctx.route('**/api/**', (route) => fault(route));
  });
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const ready = await p.waitForFunction(() => window.__ready === true, null, { timeout: opts.readyMs ?? 800 }).then(() => true).catch(() => false);
  const ms = +(performance.now() - t0).toFixed(1);
  if (ready && opts.prepare) await prepare(p);
  if (ready) await p.evaluate(() => window.__resetSeen());
  const snap = await snapF1(p);
  const reqs = [];
  return { c, p, errors, ms, ready, snap, reqs };
}

const good = (route) => route.fulfill({ contentType: 'application/json', body: ITEMS });

// baseline bench
say('C1-baseline-bench', await bench(async () => {
  const r = await replay(good, { prepare: true });
  if (!r.ready || r.snap.rows !== 8) throw new Error('baseline bad ' + JSON.stringify(r.snap));
  await r.c.close();
}));
{
  const r = await replay(good, { prepare: true });
  // scroll should not refetch
  let apiHits = 0;
  r.p.on('request', (req) => { if (req.url().includes('/api/')) apiHits++; });
  await r.p.evaluate(() => { const b = document.getElementById('vlist'); b.scrollTop = 240; b.dispatchEvent(new Event('scroll')); });
  await r.p.waitForTimeout(100);
  const after = await snapF1(r.p);
  say('C1-baseline-detail', {
    ms: r.ms, errors: r.errors, beforeScrollRows: r.snap.rows, after,
    apiHitsOnScroll: apiHits, name: after.name, agree: after.agree, size: after.size,
  });
  await r.c.close();
}

async function once(name, fault, extra) {
  const samples = [];
  let last = null;
  for (let i = 0; i < 5; i++) {
    const r = await replay(fault, { readyMs: extra?.readyMs ?? 800, prepare: false });
    samples.push(r.ms);
    if (i === 4) last = r;
    else await r.c.close();
  }
  samples.sort((a, b) => a - b);
  const med = { median: samples[2], min: samples[0], max: samples[4], samples };
  let effect = null;
  if (extra?.effects && last) {
    effect = await last.p.evaluate(() => {
      const agree = document.getElementById('agree');
      agree.click();
      const det = document.getElementById('det');
      det.open = false;
      det.querySelector('summary').click();
      const saveBefore = document.body.innerHTML.length;
      document.getElementById('save').click();
      const name = document.getElementById('name');
      name.focus();
      name.value = 'typed-without-api';
      return {
        agree: agree.checked,
        detailsOpen: det.open,
        htmlSameAfterSave: document.body.innerHTML.length === saveBefore,
        name: name.value,
        inertDisabled: document.getElementById('inertbtn').matches(':disabled') || document.getElementById('inertbtn').closest('[inert]') !== null,
      };
    });
  }
  const payload = { bench: med, ready: last.ready, snap: last.snap, errors: last.errors, effect };
  say(name, payload);
  await last.c.close();
  return payload;
}

await once('C2-empty', (route) => route.fulfill({ contentType: 'application/json', body: '[]' }), { effects: true });
await once('C3-http500-text', (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'nope' }));
await once('C4-http500-json-array', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: ITEMS }));
await once('C5-malformed', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{not json' }));
await once('C6-wrong-shape', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
await once('C7-truncated', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '["Order 1000"' }));
await once('C8-delay-1500', async (route) => {
  await new Promise((r) => setTimeout(r, 1500));
  await good(route);
}, { readyMs: 6000 });
await once('C9-hang', () => { /* never fulfill */ }, { readyMs: 800 });

// closure: first response sticks; a second route registration cannot change the closed-over list
{
  const { c, p, errors } = await fresh(browser, {}, async (ctx) => {
    await ctx.routeFromHAR(HAR, { notFound: 'abort' });
    let n = 0;
    await ctx.route('**/api/**', async (route) => {
      n++;
      const body = n === 1 ? ITEMS : '["ONLY-ONE"]';
      await route.fulfill({ contentType: 'application/json', body });
    });
  });
  await p.goto(F1);
  await p.waitForFunction(() => window.__ready === true);
  const before = await snapF1(p);
  await p.evaluate(() => {
    const b = document.getElementById('vlist');
    b.scrollTop = 480;
    b.dispatchEvent(new Event('scroll'));
  });
  await p.waitForTimeout(50);
  const after = await snapF1(p);
  say('C10-closure-scroll', {
    errors,
    before: before.rowText,
    after: after.rowText,
    note: 'scroll redraws from the array already in the closure; no second fetch',
  });
  await c.close();
}

// multi-endpoint dependency on /clocks
async function clocksFault(label, which) {
  const { c, p, errors } = await fresh(browser, {}, async (ctx) => {
    await ctx.route('**/api/**', async (route) => {
      const u = route.request().url();
      const hit = which === 'all' ? false : u.includes(which);
      if (!hit) return route.continue();
      if (label.endsWith('empty')) return route.fulfill({ contentType: 'application/json', body: '[]' });
      if (label.endsWith('500')) return route.fulfill({ status: 500, contentType: 'text/plain', body: 'nope' });
      if (label.endsWith('hang')) return; // never
      if (label.endsWith('shape')) return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
      return route.continue();
    });
  });
  await p.goto(CLOCKS);
  await p.waitForTimeout(label.endsWith('hang') ? 600 : 250);
  const snap = await p.evaluate(() => ({
    static: document.getElementById('static').textContent,
    greet: document.getElementById('greet').textContent,
    greetState: document.getElementById('greet').dataset.state || null,
    price: document.getElementById('price').textContent,
    priceState: document.getElementById('price').dataset.state || null,
    orders: document.getElementById('orders').textContent,
    ordersState: document.getElementById('orders').dataset.state || null,
    cache: document.getElementById('cache').textContent,
    iso: document.getElementById('iso').textContent,
    loc: document.getElementById('loc').textContent,
    tz: document.getElementById('tz').textContent,
    lang: document.getElementById('lang').textContent,
  }));
  say(label, { errors: errors.filter((e) => !e.startsWith('reqfail:') || label.endsWith('hang')), snap });
  return { c, p };
}

{
  const r = await clocksFault('C11-clocks-ok', 'all');
  // closure vs refetch
  let body = JSON.stringify(['Order 1000']);
  await r.p.context().unroute('**/api/**').catch(() => {});
  // already loaded. install a new route for later fetches: playwright uses most recent first
  await r.p.context().route('**/api/items', (route) => route.fulfill({ contentType: 'application/json', body: '["MUTANT"]' }));
  await r.p.click('#redraw');
  const afterRedraw = await r.p.textContent('#cache');
  await r.p.click('#refetch');
  await r.p.waitForTimeout(150);
  const afterRefetch = await r.p.textContent('#cache');
  say('C12-redraw-vs-refetch', { afterRedraw, afterRefetch, body });
  await r.c.close();
}
{
  const r = await clocksFault('C13-profile-500', '/api/profile');
  await r.c.close();
}
{
  const r = await clocksFault('C14-price-hang', '/api/price');
  await r.c.close();
}
{
  const r = await clocksFault('C15-items-empty', '/api/items');
  await r.c.close();
}
{
  const r = await clocksFault('C16-price-shape', '/api/price');
  await r.c.close();
}

// layout dependency on a replayed copy
const IDS = ['hdr', 'anim', 'glass', 'under', 'nodisp', 'scrollbox', 'vlist', 'rows', 'save', 'dlg', 'pop', 'cv', 'bottom', 'det', 'host', 'ah', 'ghost'];
async function layoutSweep(p) {
  return p.evaluate(async (ids) => {
    const rect = (id) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    const base = Object.fromEntries(ids.map((id) => [id, rect(id)]));
    const moved = {};
    for (const id of ids) {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) { moved[id] = { missing: true }; continue; }
      const parent = el.parentNode;
      const next = el.nextSibling;
      el.remove();
      const now = Object.fromEntries(ids.map((k) => [k, rect(k)]));
      const changed = [];
      for (const k of ids) {
        if (k === id) continue;
        const a = base[k], b = now[k];
        if (!a && !b) continue;
        if (!a || !b) { changed.push(k + ':vanish-or-appear'); continue; }
        if (Math.abs(a[0] - b[0]) > 1 || Math.abs(a[1] - b[1]) > 1 || Math.abs(a[2] - b[2]) > 1 || Math.abs(a[3] - b[3]) > 1)
          changed.push(k + ':' + a.join(',') + '->' + b.join(','));
      }
      moved[id] = changed;
      parent.insertBefore(el, next);
    }
    return { base, moved };
  }, IDS);
}

{
  const r = await replay(good, { prepare: true });
  say('C17-layout-bench', await bench(async () => { await layoutSweep(r.p); }));
  const sweep = await layoutSweep(r.p);
  say('C17-layout-map', sweep.moved);
  say('C17-layout-base-y', Object.fromEntries(Object.entries(sweep.base).map(([k, v]) => [k, v])));
  await r.c.close();
}

// scripts off (static copy)
{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: false });
  const p = await c.newPage();
  const errors = listen(p);
  await p.goto(F1);
  const info = await p.evaluate((ids) => {
    const rect = (id) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    const rows = document.querySelectorAll('#vlist .row').length;
    const pop = document.getElementById('pop');
    const before = Object.fromEntries(ids.map((id) => [id, rect(id)]));
    const hdr = document.querySelector('[data-truth="hdr"]');
    const hdrNext = hdr.nextSibling;
    const hdrParent = hdr.parentNode;
    hdr.remove();
    const afterHdr = Object.fromEntries(ids.map((id) => [id, rect(id)]));
    hdrParent.insertBefore(hdr, hdrNext);
    const nd = document.getElementById('nodisp');
    const ndNext = nd.nextSibling;
    const ndParent = nd.parentNode;
    nd.remove();
    const afterNd = Object.fromEntries(ids.map((id) => [id, rect(id)]));
    ndParent.insertBefore(nd, ndNext);
    const delta = (a, b) => Object.entries(b).filter(([k, v]) => {
      const u = a[k];
      if (!u || !v) return false;
      return Math.abs(u[1] - v[1]) > 1;
    }).map(([k, v]) => k + ' y ' + a[k][1] + '->' + v[1]);
    return {
      rows,
      popoverOpen: pop.matches(':popover-open'),
      shadowKids: document.getElementById('host').shadowRoot,
      canvasBlank: true,
      deleteHeaderMoves: delta(before, afterHdr),
      deleteNodispMoves: delta(before, afterNd),
    };
  }, IDS);
  say('C18-scripts-off-layout', { errors, info });
  await c.close();
}

// text shuffle / truncation
{
  const r = await replay(good, { prepare: true });
  const text = await r.p.evaluate(() => {
    const probe = (id, next) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      const before = { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, h: Math.round(el.getBoundingClientRect().height) };
      const old = el.textContent;
      el.textContent = next;
      const after = { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, h: Math.round(el.getBoundingClientRect().height) };
      el.textContent = old;
      return {
        before, after,
        trunc: after.sw > after.cw + 1,
        wrap: after.sh > before.sh + 1 || after.h > before.h + 1,
      };
    };
    const long = 'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu';
    const shuffled = 'Mu Kappa Iota Theta Eta Zeta Epsilon Delta Gamma Beta Alpha';
    return {
      headerLong: probe('hdr', long),
      headerShuffle: probe('hdr', shuffled),
      saveLong: probe('save', long),
      underShuffle: probe('under', shuffled),
      ghostLong: probe('ghost', long),
    };
  });
  say('C19-f1-text', text);
  await r.c.close();
}
{
  const { c, p } = await fresh(browser, {});
  await p.goto(CLOCKS);
  await p.waitForTimeout(200);
  const text = await p.evaluate(() => {
    const probe = (id, next) => {
      const el = document.getElementById(id);
      const b = { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight };
      el.textContent = next;
      const a = { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight };
      return { b, a, trunc: a.sw > a.cw + 1, taller: a.sh > b.sh + 1 };
    };
    return {
      ellipsisShort: probe('ellip', 'Hi'),
      ellipsisLong: probe('ellip', 'Ghostwhite secret spilled into the ellipsis box today'),
      wrapLong: probe('wrap', 'one two three four five six seven eight'),
      wrapCjk: probe('wrap', '漢字漢字漢字漢字漢字漢字漢字漢字'),
      wrapLongGerman: probe('wrap', 'Donaudampfschifffahrtsgesellschaftskapitaen'),
    };
  });
  say('C20-ellipsis-wrap', text);
  await c.close();
}

// clocks and locales
async function clockCase(label, opts, clock) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, ...opts });
  await c.addInitScript(OBSERVER);
  const p = await c.newPage();
  const errors = listen(p);
  if (clock?.install) {
    try { await p.clock.install({ time: new Date(clock.install) }); }
    catch (e) { say(label + '-clock-install-error', String(e).split('\n')[0]); }
  }
  await p.goto(CLOCKS);
  await p.waitForFunction(() => window.__clocksReady === true);
  await p.evaluate(() => window.__resetSeen());
  const first = await p.evaluate(() => ({
    iso: document.getElementById('iso').textContent,
    loc: document.getElementById('loc').textContent,
    date: document.getElementById('date').textContent,
    num: document.getElementById('num').textContent,
    rel: document.getElementById('rel').textContent,
    tz: document.getElementById('tz').textContent,
    lang: document.getElementById('lang').textContent,
    now: document.getElementById('now').textContent,
  }));
  let after = null;
  if (clock?.fast) {
    try {
      await p.clock.fastForward(clock.fast);
      after = await p.evaluate(() => document.getElementById('now').textContent);
    } catch (e) { after = 'fast-error ' + String(e).split('\n')[0]; }
  }
  const seen = await p.evaluate(() => window.__seen);
  const globals = await p.evaluate(() => window.__newGlobals());
  say(label, { errors, first, after, seen, globals });
  await c.close();
}

await clockCase('C21-locale-en-phoenix', { locale: 'en-US', timezoneId: 'America/Phoenix' });
await clockCase('C22-locale-de-berlin', { locale: 'de-DE', timezoneId: 'Europe/Berlin' });
await clockCase('C23-locale-ar-cairo', { locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
await clockCase('C24-locale-ja-tokyo', { locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await clockCase('C25-locale-honolulu', { locale: 'en-US', timezoneId: 'Pacific/Honolulu' });
await clockCase('C26-locale-utc', { locale: 'en-US', timezoneId: 'UTC' });
await clockCase('C27-clock-install', { locale: 'en-US', timezoneId: 'UTC' }, { install: '2020-01-15T12:00:00Z', fast: '02:00:00' });

// F1 ticks vs CSS animation under clock
{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.clock.install({ time: new Date('2020-01-15T12:00:00Z') });
  await p.goto(F1);
  // fetch still needs the lab; this context is NOT replayed, it hits the live server. That is ok for clock behavior.
  await p.waitForFunction(() => window.__ready === true, { timeout: 5000 }).catch(() => {});
  const a = await p.evaluate(() => ({
    ticks: window.__ticks,
    now: Date.now(),
    x: Math.round(document.getElementById('anim').getBoundingClientRect().x),
  }));
  await p.waitForTimeout(400); // real time
  const b = await p.evaluate(() => ({
    ticks: window.__ticks,
    now: Date.now(),
    x: Math.round(document.getElementById('anim').getBoundingClientRect().x),
  }));
  await p.clock.fastForward('00:00:05');
  const d = await p.evaluate(() => ({
    ticks: window.__ticks,
    now: Date.now(),
    x: Math.round(document.getElementById('anim').getBoundingClientRect().x),
  }));
  say('C28-f1-clock-vs-anim', { a, b, afterFastForward5s: d, ticksMovedInReal400ms: b.ticks - a.ticks, animMovedInReal400ms: b.x !== a.x, animMovedOnFastForward: d.x !== b.x });
  await c.close();
}

// firefox / webkit if the binary is installed
for (const [name, type] of [['firefox', firefox], ['webkit', webkit]]) {
  try {
    const b = await type.launch({ headless: true });
    const ver = b.version();
    const c = await b.newContext({ viewport: { width: 900, height: 700 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await c.route('**/api/**', (route) => {
      const u = route.request().url();
      if (u.includes('/api/items')) return route.fulfill({ status: 500, contentType: 'text/plain', body: 'nope' });
      return route.continue();
    });
    const p = await c.newPage();
    const errors = listen(p);
    await p.goto(F1);
    await p.waitForTimeout(500);
    const f1 = await p.evaluate(() => ({
      rows: document.querySelectorAll('#vlist .row').length,
      ready: window.__ready === true,
      popover: !!document.getElementById('pop')?.matches(':popover-open'),
      truth: document.querySelectorAll('[data-truth]').length,
    }));
    await p.goto(CLOCKS);
    await p.waitForTimeout(400);
    const clocks = await p.evaluate(() => ({
      greet: document.getElementById('greet').textContent,
      orders: document.getElementById('orders').textContent,
      price: document.getElementById('price').textContent,
      loc: document.getElementById('loc').textContent,
      num: document.getElementById('num').textContent,
      tz: document.getElementById('tz').textContent,
      lang: document.getElementById('lang').textContent,
      iso: document.getElementById('iso').textContent,
    }));
    let clockErr = null;
    try {
      const c2 = await b.newContext();
      const p2 = await c2.newPage();
      await p2.clock.install({ time: new Date('2020-01-15T12:00:00Z') });
      await p2.setContent('<p id="n"></p><script>document.getElementById("n").textContent=new Date().toISOString()</script>');
      clockErr = await p2.textContent('#n');
      await c2.close();
    } catch (e) { clockErr = 'ERR ' + String(e).split('\n')[0]; }
    say('C29-' + name, { version: ver, errors: errors.slice(0, 8), f1, clocks, clockSample: clockErr });
    await b.close();
  } catch (e) {
    say('C29-' + name + '-FAIL', String(e).split('\n').slice(0, 12).join('\n'));
  }
}

await browser.close();
writeFileSync('/workspace/research-chaos/out/results.json', JSON.stringify(out, null, 2));
console.log('\nWROTE results', out.length);
```

How that run was started: `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers node scripts/run-chaos.mjs` from `/workspace/research-chaos`, with both servers up. Exit was 0. The log ends with `WROTE results 35`.

### 4.1 Claims from that log

#### chromium-version

Question: What Chromium build did Playwright launch for the main run?

Code: `scripts/run-chaos.mjs` above. This claim is the `chromium-version` print.

Output from `out/run.log`:

```text
@@ chromium-version
"156.0.8078.4"
```

#### C0-live-record

Question: Does the live lab match the fixture check before any fault (8 of 200 rows, popover open, form prepared, 31 data-truth nodes, dialog closed, no page errors)? The recording page did not get the observer, so `seen` is omitted (`JSON.stringify` drops undefined) and `globals` is null.

Code: `scripts/run-chaos.mjs` above. This claim is the `C0-live-record` print.

Output from `out/run.log`:

```text
@@ C0-live-record
{
  "snap": {
    "rows": 8,
    "rowText": [
      "Order 1000",
      "Order 1001",
      "Order 1002",
      "Order 1003",
      "Order 1004",
      "Order 1005",
      "Order 1006",
      "Order 1007"
    ],
    "ready": true,
    "ticks": 2,
    "popover": true,
    "truth": 31,
    "name": "Ada Lovelace",
    "agree": true,
    "size": "Large",
    "save": "Save",
    "dlgOpen": false,
    "globals": null
  },
  "errors": []
}
```

#### C1-baseline-bench

Question: What does a replayed copy plus prepare cost, median of 5, when `/api/items` is stubbed with the 200-string array? The bench throws if rows is not 8, and it did not throw.

Code: `scripts/run-chaos.mjs` above. This claim is the `C1-baseline-bench` print.

Output from `out/run.log`:

```text
@@ C1-baseline-bench
{
  "median": 163.1,
  "min": 150.5,
  "max": 188.3,
  "samples": [
    150.5,
    151,
    163.1,
    166,
    188.3
  ]
}
```

#### C1-baseline-detail

Question: After that replay, does scrolling the virtual list refetch, and what can the page see? The request counter was attached after load, so it counts only the scroll. `__resetSeen()` ran before the scroll.

Code: `scripts/run-chaos.mjs` above. This claim is the `C1-baseline-detail` print.

Output from `out/run.log`:

```text
@@ C1-baseline-detail
{
  "ms": 45.8,
  "errors": [],
  "beforeScrollRows": 8,
  "after": {
    "rows": 8,
    "rowText": [
      "Order 1010",
      "Order 1011",
      "Order 1012",
      "Order 1013",
      "Order 1014",
      "Order 1015",
      "Order 1016",
      "Order 1017"
    ],
    "ready": true,
    "ticks": 4,
    "popover": true,
    "truth": 31,
    "name": "Ada Lovelace",
    "agree": true,
    "size": "Large",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 0,
      "mutation": 32,
      "focus": 0,
      "blur": 0,
      "scroll": 2,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "apiHitsOnScroll": 0,
  "name": "Ada Lovelace",
  "agree": true,
  "size": "Large"
}
```

#### C2-empty

Question: If the stub returns `[]`, which parts of F1 still work? Effects (click agree, open details, click Save, type the name) ran only on the 5th sample.

Code: `scripts/run-chaos.mjs` above. This claim is the `C2-empty` print.

Output from `out/run.log`:

```text
@@ C2-empty
{
  "bench": {
    "median": 48.6,
    "min": 44.5,
    "max": 49.2,
    "samples": [
      44.5,
      46.2,
      48.6,
      49.1,
      49.2
    ]
  },
  "ready": true,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": true,
    "ticks": 0,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 0,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [],
  "effect": {
    "agree": true,
    "detailsOpen": true,
    "htmlSameAfterSave": true,
    "name": "typed-without-api",
    "inertDisabled": true
  }
}
```

#### C3-http500-text

Question: If `/api/items` returns HTTP 500 with body `nope`, does F1 become ready? Timeout for `__ready` is 800 ms (3-argument `waitForFunction`).

Code: `scripts/run-chaos.mjs` above. This claim is the `C3-http500-text` print.

Output from `out/run.log`:

```text
@@ C3-http500-text
{
  "bench": {
    "median": 825,
    "min": 824.9,
    "max": 826.7,
    "samples": [
      824.9,
      825,
      825,
      826.4,
      826.7
    ]
  },
  "ready": false,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": false,
    "ticks": 16,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 1,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [
    "console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
    "pageerror: Unexpected token 'o', \"nope\" is not valid JSON"
  ],
  "effect": null
}
```

#### C4-http500-json-array

Question: If the same 500 returns the JSON array of 200 strings, does F1 still draw? F1 never checks `r.ok`.

Code: `scripts/run-chaos.mjs` above. This claim is the `C4-http500-json-array` print.

Output from `out/run.log`:

```text
@@ C4-http500-json-array
{
  "bench": {
    "median": 45.5,
    "min": 43.6,
    "max": 49.7,
    "samples": [
      43.6,
      45.2,
      45.5,
      46.6,
      49.7
    ]
  },
  "ready": true,
  "snap": {
    "rows": 8,
    "rowText": [
      "Order 1000",
      "Order 1001",
      "Order 1002",
      "Order 1003",
      "Order 1004",
      "Order 1005",
      "Order 1006",
      "Order 1007"
    ],
    "ready": true,
    "ticks": 0,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 0,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [
    "console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"
  ],
  "effect": null
}
```

#### C5-malformed

Question: If the body is `{not json` with status 200, what error does the page get, and is `__ready` set?

Code: `scripts/run-chaos.mjs` above. This claim is the `C5-malformed` print.

Output from `out/run.log`:

```text
@@ C5-malformed
{
  "bench": {
    "median": 828.8,
    "min": 821.2,
    "max": 831.4,
    "samples": [
      821.2,
      825,
      828.8,
      829.3,
      831.4
    ]
  },
  "ready": false,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": false,
    "ticks": 16,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 1,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [
    "pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"
  ],
  "effect": null
}
```

#### C6-wrong-shape

Question: If the body is `{"ok":true}` (valid JSON, wrong shape), does the page throw, and does `__ready` lie?

Code: `scripts/run-chaos.mjs` above. This claim is the `C6-wrong-shape` print.

Output from `out/run.log`:

```text
@@ C6-wrong-shape
{
  "bench": {
    "median": 44.5,
    "min": 41.4,
    "max": 52.9,
    "samples": [
      41.4,
      44.4,
      44.5,
      47.2,
      52.9
    ]
  },
  "ready": true,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": true,
    "ticks": 0,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 0,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [],
  "effect": null
}
```

#### C7-truncated

Question: If the body is a truncated array `["Order 1000"`, is `__ready` set?

Code: `scripts/run-chaos.mjs` above. This claim is the `C7-truncated` print.

Output from `out/run.log`:

```text
@@ C7-truncated
{
  "bench": {
    "median": 823,
    "min": 820.4,
    "max": 827.8,
    "samples": [
      820.4,
      822.2,
      823,
      824.6,
      827.8
    ]
  },
  "ready": false,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": false,
    "ticks": 16,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 1,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [
    "pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"
  ],
  "effect": null
}
```

#### C8-delay-1500

Question: If a good JSON array is delayed 1500 ms, do rows appear, and did the 50 ms timer run during the wait? Ready timeout for this case is 6000 ms.

Code: `scripts/run-chaos.mjs` above. This claim is the `C8-delay-1500` print.

Output from `out/run.log`:

```text
@@ C8-delay-1500
{
  "bench": {
    "median": 1525.9,
    "min": 1524.8,
    "max": 1540.8,
    "samples": [
      1524.8,
      1525.1,
      1525.9,
      1536,
      1540.8
    ]
  },
  "ready": true,
  "snap": {
    "rows": 8,
    "rowText": [
      "Order 1000",
      "Order 1001",
      "Order 1002",
      "Order 1003",
      "Order 1004",
      "Order 1005",
      "Order 1006",
      "Order 1007"
    ],
    "ready": true,
    "ticks": 30,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 0,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [],
  "effect": null
}
```

#### C9-hang

Question: If the route never fulfills, is there a page error, and does the timer keep going until the 800 ms ready timeout?

Code: `scripts/run-chaos.mjs` above. This claim is the `C9-hang` print.

Output from `out/run.log`:

```text
@@ C9-hang
{
  "bench": {
    "median": 826.4,
    "min": 824,
    "max": 831.8,
    "samples": [
      824,
      824.9,
      826.4,
      827.6,
      831.8
    ]
  },
  "ready": false,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": false,
    "ticks": 16,
    "popover": true,
    "truth": 31,
    "name": "",
    "agree": false,
    "size": "Small",
    "save": "Save",
    "dlgOpen": false,
    "seen": {
      "resize": 0,
      "vvResize": 0,
      "ro": 1,
      "mutation": 0,
      "focus": 0,
      "blur": 0,
      "scroll": 0,
      "beforeprint": 0,
      "afterprint": 0,
      "mediaChange": 0
    },
    "globals": []
  },
  "errors": [],
  "effect": null
}
```

#### C10-closure-scroll

Question: After a good first response, does scrolling use a second stub body (`["ONLY-ONE"]`) or the array already closed over?

Code: `scripts/run-chaos.mjs` above. This claim is the `C10-closure-scroll` print.

Output from `out/run.log`:

```text
@@ C10-closure-scroll
{
  "errors": [],
  "before": [
    "Order 1000",
    "Order 1001",
    "Order 1002",
    "Order 1003",
    "Order 1004",
    "Order 1005",
    "Order 1006",
    "Order 1007"
  ],
  "after": [
    "Order 1020",
    "Order 1021",
    "Order 1022",
    "Order 1023",
    "Order 1024",
    "Order 1025",
    "Order 1026",
    "Order 1027"
  ],
  "note": "scroll redraws from the array already in the closure; no second fetch"
}
```

#### C11-clocks-ok

Question: On the extra page (it checks `r.ok`; F1 does not), what does each slot say when all three calls succeed? Single run, not a median of 5.

Code: `scripts/run-chaos.mjs` above. This claim is the `C11-clocks-ok` print.

Output from `out/run.log`:

```text
@@ C11-clocks-ok
{
  "errors": [],
  "snap": {
    "static": "STATIC always",
    "greet": "Hello Ada",
    "greetState": "ok",
    "price": "Price 1234.5",
    "priceState": "ok",
    "orders": "Orders 200",
    "ordersState": "ok",
    "cache": "200:Order 1000 fetches=1",
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "tz": "UTC",
    "lang": "en-US"
  }
}
```

#### C12-redraw-vs-refetch

Question: Does Redraw reuse the first payload, and does Refetch see a later stub? The printed `body` field is the unused local `JSON.stringify(['Order 1000'])`. The route that was actually registered is `["MUTANT"]` (see the runner). Trust the painted text, not that field.

Code: `scripts/run-chaos.mjs` above. This claim is the `C12-redraw-vs-refetch` print.

Output from `out/run.log`:

```text
@@ C12-redraw-vs-refetch
{
  "afterRedraw": "200:Order 1000 fetches=1",
  "afterRefetch": "1:MUTANT fetches=2",
  "body": "[\"Order 1000\"]"
}
```

#### C13-profile-500

Question: If only `/api/profile` returns 500, do price and orders stay ok? Single run.

Code: `scripts/run-chaos.mjs` above. This claim is the `C13-profile-500` print.

Output from `out/run.log`:

```text
@@ C13-profile-500
{
  "errors": [
    "console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"
  ],
  "snap": {
    "static": "STATIC always",
    "greet": "ERR 500",
    "greetState": "err",
    "price": "Price 1234.5",
    "priceState": "ok",
    "orders": "Orders 200",
    "ordersState": "ok",
    "cache": "200:Order 1000 fetches=1",
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "tz": "UTC",
    "lang": "en-US"
  }
}
```

#### C14-price-hang

Question: If only `/api/price` never answers, what is left on screen after 600 ms? Single run.

Code: `scripts/run-chaos.mjs` above. This claim is the `C14-price-hang` print.

Output from `out/run.log`:

```text
@@ C14-price-hang
{
  "errors": [],
  "snap": {
    "static": "STATIC always",
    "greet": "Hello Ada",
    "greetState": "ok",
    "price": "price pending",
    "priceState": null,
    "orders": "Orders 200",
    "ordersState": "ok",
    "cache": "200:Order 1000 fetches=1",
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "tz": "UTC",
    "lang": "en-US"
  }
}
```

#### C15-items-empty

Question: If `/api/items` is `[]` on the extra page, what do orders and the cache line say? Single run.

Code: `scripts/run-chaos.mjs` above. This claim is the `C15-items-empty` print.

Output from `out/run.log`:

```text
@@ C15-items-empty
{
  "errors": [],
  "snap": {
    "static": "STATIC always",
    "greet": "Hello Ada",
    "greetState": "ok",
    "price": "Price 1234.5",
    "priceState": "ok",
    "orders": "Orders 0",
    "ordersState": "ok",
    "cache": "0:undefined fetches=1",
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "tz": "UTC",
    "lang": "en-US"
  }
}
```

#### C16-price-shape

Question: If `/api/price` returns `{"ok":true}`, does the extra page notice the missing `amount`? It checks `r.ok` only. Single run.

Code: `scripts/run-chaos.mjs` above. This claim is the `C16-price-shape` print.

Output from `out/run.log`:

```text
@@ C16-price-shape
{
  "errors": [],
  "snap": {
    "static": "STATIC always",
    "greet": "Hello Ada",
    "greetState": "ok",
    "price": "Price undefined",
    "priceState": "ok",
    "orders": "Orders 200",
    "ordersState": "ok",
    "cache": "200:Order 1000 fetches=1",
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "tz": "UTC",
    "lang": "en-US"
  }
}
```

#### C17-layout-bench

Question: How long is one full delete-and-restore sweep of the tracked nodes, median of 5, on one replayed copy?

Code: `scripts/run-chaos.mjs` above. This claim is the `C17-layout-bench` print.

Output from `out/run.log`:

```text
@@ C17-layout-bench
{
  "median": 5.4,
  "min": 4.6,
  "max": 12.8,
  "samples": [
    4.6,
    5.3,
    5.4,
    6.3,
    12.8
  ]
}
```

#### C17-layout-map

Question: Which tracked boxes move by more than 1 px when each node is removed and then put back? This sweep ran after the bench, so the manual popover had already been closed by an earlier remove/restore (see the later popover check). `dlg` starts closed. `data-truth` is only a locator for nodes with no id (`hdr`, `bottom`).

Code: `scripts/run-chaos.mjs` above. This claim is the `C17-layout-map` print.

Output from `out/run.log`:

```text
@@ C17-layout-map
{
  "hdr": [
    "anim:0,32,30,30->0,0,30,30",
    "glass:600,72,180,40->600,40,180,40",
    "under:600,72,180,40->600,40,180,40",
    "scrollbox:0,277,202,62->0,245,202,62",
    "vlist:0,339,900,162->0,307,900,162",
    "rows:0,515,900,63->0,483,900,63",
    "save:0,592,46,21->0,560,46,21",
    "cv:0,1813,900,120->0,1781,900,120",
    "bottom:0,4933,900,16->0,4901,900,16",
    "det:0,261,900,16->0,229,900,16",
    "host:0,144,900,21->0,112,900,21",
    "ah:0,208,900,16->0,176,900,16",
    "ghost:0,224,112,16->0,192,112,16"
  ],
  "anim": [
    "glass:600,72,180,40->600,42,180,40",
    "under:600,72,180,40->600,42,180,40",
    "scrollbox:0,277,202,62->0,247,202,62",
    "vlist:0,339,900,162->0,309,900,162",
    "rows:0,515,900,63->0,485,900,63",
    "save:0,592,46,21->0,562,46,21",
    "cv:0,1813,900,120->0,1783,900,120",
    "bottom:0,4933,900,16->0,4903,900,16",
    "det:0,261,900,16->0,231,900,16",
    "host:0,144,900,21->0,114,900,21",
    "ah:0,208,900,16->0,178,900,16",
    "ghost:0,224,112,16->0,194,112,16"
  ],
  "glass": [],
  "under": [],
  "nodisp": [],
  "scrollbox": [
    "vlist:0,339,900,162->0,277,900,162",
    "rows:0,515,900,63->0,453,900,63",
    "save:0,592,46,21->0,530,46,21",
    "cv:0,1813,900,120->0,1751,900,120",
    "bottom:0,4933,900,16->0,4871,900,16"
  ],
  "vlist": [
    "rows:0,515,900,63->0,353,900,63",
    "save:0,592,46,21->0,430,46,21",
    "cv:0,1813,900,120->0,1651,900,120",
    "bottom:0,4933,900,16->0,4771,900,16"
  ],
  "rows": [
    "save:0,592,46,21->0,501,46,21",
    "cv:0,1813,900,120->0,1722,900,120",
    "bottom:0,4933,900,16->0,4842,900,16"
  ],
  "save": [
    "cv:0,1813,900,120->0,1778,900,120",
    "bottom:0,4933,900,16->0,4898,900,16"
  ],
  "dlg": [],
  "pop": [],
  "cv": [
    "bottom:0,4933,900,16->0,3613,900,16"
  ],
  "bottom": [],
  "det": [
    "scrollbox:0,277,202,62->0,261,202,62",
    "vlist:0,339,900,162->0,323,900,162",
    "rows:0,515,900,63->0,499,900,63",
    "save:0,592,46,21->0,576,46,21",
    "cv:0,1813,900,120->0,1797,900,120",
    "bottom:0,4933,900,16->0,4917,900,16"
  ],
  "host": [
    "scrollbox:0,277,202,62->0,237,202,62",
    "vlist:0,339,900,162->0,299,900,162",
    "rows:0,515,900,63->0,475,900,63",
    "save:0,592,46,21->0,552,46,21",
    "cv:0,1813,900,120->0,1773,900,120",
    "bottom:0,4933,900,16->0,4893,900,16",
    "det:0,261,900,16->0,221,900,16",
    "ah:0,208,900,16->0,168,900,16",
    "ghost:0,224,112,16->0,184,112,16"
  ],
  "ah": [
    "scrollbox:0,277,202,62->0,245,202,62",
    "vlist:0,339,900,162->0,307,900,162",
    "rows:0,515,900,63->0,483,900,63",
    "save:0,592,46,21->0,560,46,21",
    "cv:0,1813,900,120->0,1781,900,120",
    "bottom:0,4933,900,16->0,4901,900,16",
    "det:0,261,900,16->0,229,900,16",
    "ghost:0,224,112,16->260,192,112,16"
  ],
  "ghost": []
}
```

#### C17-layout-base-y

Question: What boxes did that post-bench sweep record as the baseline? `pop` is 0 because the popover was already closed. Do not read this as the open-popover box.

Code: `scripts/run-chaos.mjs` above. This claim is the `C17-layout-base-y` print.

Output from `out/run.log`:

```text
@@ C17-layout-base-y
{
  "hdr": [
    0,
    0,
    900,
    32
  ],
  "anim": [
    0,
    32,
    30,
    30
  ],
  "glass": [
    600,
    72,
    180,
    40
  ],
  "under": [
    600,
    72,
    180,
    40
  ],
  "nodisp": [
    0,
    0,
    0,
    0
  ],
  "scrollbox": [
    0,
    277,
    202,
    62
  ],
  "vlist": [
    0,
    339,
    900,
    162
  ],
  "rows": [
    0,
    515,
    900,
    63
  ],
  "save": [
    0,
    592,
    46,
    21
  ],
  "dlg": [
    0,
    0,
    0,
    0
  ],
  "pop": [
    0,
    0,
    0,
    0
  ],
  "cv": [
    0,
    1813,
    900,
    120
  ],
  "bottom": [
    0,
    4933,
    900,
    16
  ],
  "det": [
    0,
    261,
    900,
    16
  ],
  "host": [
    0,
    144,
    900,
    21
  ],
  "ah": [
    0,
    208,
    900,
    16
  ],
  "ghost": [
    0,
    224,
    112,
    16
  ]
}
```

#### C18-scripts-off-layout

Question: With JavaScript disabled, does CSS layout still move siblings when the header is deleted, and do script-built pieces exist? `canvasBlank: true` is a hardcoded constant in the runner, not a pixel read. `host.shadowRoot` is null for a closed shadow even when the shadow exists, so null here does not by itself prove absence.

Code: `scripts/run-chaos.mjs` above. This claim is the `C18-scripts-off-layout` print.

Output from `out/run.log`:

```text
@@ C18-scripts-off-layout
{
  "errors": [],
  "info": {
    "rows": 0,
    "popoverOpen": false,
    "shadowKids": null,
    "canvasBlank": true,
    "deleteHeaderMoves": [
      "anim y 32->0",
      "glass y 72->40",
      "under y 72->40",
      "scrollbox y 213->181",
      "vlist y 275->243",
      "rows y 451->419",
      "save y 528->496",
      "cv y 1749->1717",
      "bottom y 4869->4837",
      "det y 197->165",
      "host y 144->112",
      "ah y 144->112",
      "ghost y 160->128"
    ],
    "deleteNodispMoves": []
  }
}
```

#### C19-f1-text

Question: On F1, which long or shuffled strings wrap or truncate? `trunc` means scrollWidth > clientWidth + 1. `wrap` means the height grew.

Code: `scripts/run-chaos.mjs` above. This claim is the `C19-f1-text` print.

Output from `out/run.log`:

```text
@@ C19-f1-text
{
  "headerLong": {
    "before": {
      "sw": 900,
      "cw": 900,
      "sh": 32,
      "ch": 32,
      "h": 32
    },
    "after": {
      "sw": 900,
      "cw": 900,
      "sh": 32,
      "ch": 32,
      "h": 32
    },
    "trunc": false,
    "wrap": false
  },
  "headerShuffle": {
    "before": {
      "sw": 900,
      "cw": 900,
      "sh": 32,
      "ch": 32,
      "h": 32
    },
    "after": {
      "sw": 900,
      "cw": 900,
      "sh": 32,
      "ch": 32,
      "h": 32
    },
    "trunc": false,
    "wrap": false
  },
  "saveLong": {
    "before": {
      "sw": 42,
      "cw": 42,
      "sh": 17,
      "ch": 17,
      "h": 21
    },
    "after": {
      "sw": 444,
      "cw": 444,
      "sh": 17,
      "ch": 17,
      "h": 21
    },
    "trunc": false,
    "wrap": false
  },
  "underShuffle": {
    "before": {
      "sw": 176,
      "cw": 176,
      "sh": 36,
      "ch": 36,
      "h": 40
    },
    "after": {
      "sw": 176,
      "cw": 176,
      "sh": 46,
      "ch": 36,
      "h": 40
    },
    "trunc": false,
    "wrap": true
  },
  "ghostLong": {
    "before": {
      "sw": 0,
      "cw": 0,
      "sh": 0,
      "ch": 0,
      "h": 16
    },
    "after": {
      "sw": 0,
      "cw": 0,
      "sh": 0,
      "ch": 0,
      "h": 16
    },
    "trunc": false,
    "wrap": false
  }
}
```

#### C20-ellipsis-wrap

Question: On the extra page, does an ellipsis box, a wrapping box, CJK, and one long German word behave differently?

Code: `scripts/run-chaos.mjs` above. This claim is the `C20-ellipsis-wrap` print.

Output from `out/run.log`:

```text
@@ C20-ellipsis-wrap
{
  "ellipsisShort": {
    "b": {
      "sw": 80,
      "cw": 80,
      "sh": 16,
      "ch": 16
    },
    "a": {
      "sw": 80,
      "cw": 80,
      "sh": 16,
      "ch": 16
    },
    "trunc": false,
    "taller": false
  },
  "ellipsisLong": {
    "b": {
      "sw": 80,
      "cw": 80,
      "sh": 16,
      "ch": 16
    },
    "a": {
      "sw": 316,
      "cw": 80,
      "sh": 16,
      "ch": 16
    },
    "trunc": true,
    "taller": false
  },
  "wrapLong": {
    "b": {
      "sw": 90,
      "cw": 90,
      "sh": 32,
      "ch": 32
    },
    "a": {
      "sw": 90,
      "cw": 90,
      "sh": 48,
      "ch": 48
    },
    "trunc": false,
    "taller": true
  },
  "wrapCjk": {
    "b": {
      "sw": 90,
      "cw": 90,
      "sh": 48,
      "ch": 48
    },
    "a": {
      "sw": 90,
      "cw": 90,
      "sh": 54,
      "ch": 54
    },
    "trunc": false,
    "taller": true
  },
  "wrapLongGerman": {
    "b": {
      "sw": 90,
      "cw": 90,
      "sh": 54,
      "ch": 54
    },
    "a": {
      "sw": 281,
      "cw": 90,
      "sh": 16,
      "ch": 16
    },
    "trunc": true,
    "taller": false
  }
}
```

#### C21-locale-en-phoenix

Question: With locale en-US and time zone America/Phoenix, which strings move? The fixed instant is `2024-07-04T18:30:00Z`. `rel` is `format(-1, "day")`, so the word is "one day before now", not a comparison of that instant to today. Observer was reset after load.

Code: `scripts/run-chaos.mjs` above. This claim is the `C21-locale-en-phoenix` print.

Output from `out/run.log`:

```text
@@ C21-locale-en-phoenix
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 11:30:00 AM",
    "date": "7/4/2024",
    "num": "1,234,567.89",
    "rel": "yesterday",
    "tz": "America/Phoenix",
    "lang": "en-US",
    "now": "Sat Dec 05 2026 16:43:36 GMT-0700 (Mountain Standard Time)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C22-locale-de-berlin

Question: Same fixed instant, locale de-DE, time zone Europe/Berlin.

Code: `scripts/run-chaos.mjs` above. This claim is the `C22-locale-de-berlin` print.

Output from `out/run.log`:

```text
@@ C22-locale-de-berlin
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "4.7.2024, 20:30:00",
    "date": "4.7.2024",
    "num": "1.234.567,89",
    "rel": "gestern",
    "tz": "Europe/Berlin",
    "lang": "de-DE",
    "now": "Sun Dec 06 2026 00:43:36 GMT+0100 (Mitteleuropäische Normalzeit)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C23-locale-ar-cairo

Question: Same fixed instant, locale ar-EG, time zone Africa/Cairo. Digits below are copied from the log.

Code: `scripts/run-chaos.mjs` above. This claim is the `C23-locale-ar-cairo` print.

Output from `out/run.log`:

```text
@@ C23-locale-ar-cairo
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "٤‏/٧‏/٢٠٢٤، ٩:٣٠:٠٠ م",
    "date": "٤‏/٧‏/٢٠٢٤",
    "num": "١٬٢٣٤٬٥٦٧٫٨٩",
    "rel": "أمس",
    "tz": "Africa/Cairo",
    "lang": "ar-EG",
    "now": "Sun Dec 06 2026 01:43:36 GMT+0200 (توقيت شرق أوروبا الرسمي)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C24-locale-ja-tokyo

Question: Same fixed instant, locale ja-JP, time zone Asia/Tokyo. 18:30 UTC is the next calendar day in Tokyo.

Code: `scripts/run-chaos.mjs` above. This claim is the `C24-locale-ja-tokyo` print.

Output from `out/run.log`:

```text
@@ C24-locale-ja-tokyo
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "2024/7/5 3:30:00",
    "date": "2024/7/5",
    "num": "1,234,567.89",
    "rel": "昨日",
    "tz": "Asia/Tokyo",
    "lang": "ja-JP",
    "now": "Sun Dec 06 2026 08:43:37 GMT+0900 (日本標準時)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C25-locale-honolulu

Question: Same fixed instant, locale en-US, time zone Pacific/Honolulu.

Code: `scripts/run-chaos.mjs` above. This claim is the `C25-locale-honolulu` print.

Output from `out/run.log`:

```text
@@ C25-locale-honolulu
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 8:30:00 AM",
    "date": "7/4/2024",
    "num": "1,234,567.89",
    "rel": "yesterday",
    "tz": "Pacific/Honolulu",
    "lang": "en-US",
    "now": "Sat Dec 05 2026 13:43:37 GMT-1000 (Hawaii-Aleutian Standard Time)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C26-locale-utc

Question: Same fixed instant, locale en-US, time zone UTC.

Code: `scripts/run-chaos.mjs` above. This claim is the `C26-locale-utc` print.

Output from `out/run.log`:

```text
@@ C26-locale-utc
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "date": "7/4/2024",
    "num": "1,234,567.89",
    "rel": "yesterday",
    "tz": "UTC",
    "lang": "en-US",
    "now": "Sat Dec 05 2026 23:43:37 GMT+0000 (Coordinated Universal Time)"
  },
  "after": null,
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C27-clock-install

Question: If `page.clock.install` is set to 2020-01-15T12:00:00Z and then fast-forwarded 2 hours, does the already painted `#now` change? `iso` and `loc` come from `new Date("2024-07-04T18:30:00Z")`, not from `new Date()`.

Code: `scripts/run-chaos.mjs` above. This claim is the `C27-clock-install` print.

Output from `out/run.log`:

```text
@@ C27-clock-install
{
  "errors": [],
  "first": {
    "iso": "2024-07-04T18:30:00.000Z",
    "loc": "7/4/2024, 6:30:00 PM",
    "date": "7/4/2024",
    "num": "1,234,567.89",
    "rel": "yesterday",
    "tz": "UTC",
    "lang": "en-US",
    "now": "Wed Jan 15 2020 12:00:00 GMT+0000 (Coordinated Universal Time)"
  },
  "after": "Wed Jan 15 2020 12:00:00 GMT+0000 (Coordinated Universal Time)",
  "seen": {
    "resize": 0,
    "vvResize": 0,
    "ro": 0,
    "mutation": 0,
    "focus": 0,
    "blur": 0,
    "scroll": 0,
    "beforeprint": 0,
    "afterprint": 0,
    "mediaChange": 0
  },
  "globals": [
    "load",
    "pull",
    "paint"
  ]
}
```

#### C28-f1-clock-vs-anim

Question: On live F1 (not a replay; the lab answers `/api/items`), does `clock.install` freeze the 50 ms timer and the CSS animation, and does `fastForward("00:00:05")` scrub them? `animMovedOnFastForward` is true for a 2 px move, not a 5 s scrub. The ready wait here is the 2-argument form (`{timeout:5000}` is the page-function argument, not the timeout). The page became ready anyway.

Code: `scripts/run-chaos.mjs` above. This claim is the `C28-f1-clock-vs-anim` print.

Output from `out/run.log`:

```text
@@ C28-f1-clock-vs-anim
{
  "a": {
    "ticks": 0,
    "now": 1579089600049,
    "x": 2
  },
  "b": {
    "ticks": 8,
    "now": 1579089600452,
    "x": 56
  },
  "afterFastForward5s": {
    "ticks": 9,
    "now": 1579089605454,
    "x": 58
  },
  "ticksMovedInReal400ms": 8,
  "animMovedInReal400ms": true,
  "animMovedOnFastForward": true
}
```

#### C29-firefox-FAIL

Question: Can Playwright launch the downloaded Firefox and repeat the lenses?

Code: `scripts/run-chaos.mjs` above. This claim is the `C29-firefox-FAIL` print.

Output from `out/run.log`:

```text
@@ C29-firefox-FAIL
"Error: browserType.launch: \n╔══════════════════════════════════════════════════════╗\n║ Host system is missing dependencies to run browsers. ║\n║ Missing libraries:                                   ║\n║     libXcursor.so.1                                  ║\n║     libgtk-3.so.0                                    ║\n║     libgdk-3.so.0                                    ║\n║     libpangocairo-1.0.so.0                           ║\n║     libcairo-gobject.so.2                            ║\n║     libgdk_pixbuf-2.0.so.0                           ║\n╚══════════════════════════════════════════════════════╝"
```

#### C29-webkit-FAIL

Question: Can Playwright launch the downloaded WebKit and repeat the lenses?

Code: `scripts/run-chaos.mjs` above. This claim is the `C29-webkit-FAIL` print.

Output from `out/run.log`:

```text
@@ C29-webkit-FAIL
"Error: browserType.launch: \n╔══════════════════════════════════════════════════════╗\n║ Host system is missing dependencies to run browsers. ║\n║ Missing libraries:                                   ║\n║     libgstreamer-1.0.so.0                            ║\n║     libgtk-4.so.1                                    ║\n║     libpangocairo-1.0.so.0                           ║\n║     libgdk_pixbuf-2.0.so.0                           ║\n║     libcairo-gobject.so.2                            ║\n║     libgraphene-1.0.so.0                             ║\n║     libxslt.so.1                                     ║\n║     libevent-2.1.so.7                                ║"

WROTE results 35
```

### 4.2 X1 Adjacent templates

Question: does the shared fixture's `return \`...\`\n\`...\`` form throw before any HTML is served?

Code that was run (a minimal pair of adjacent templates, not the whole page function):

```js
node --input-type=module -e '
const s = "return \`<!doctype html>\`\n\`<style>\`";
try { new Function(s)(); } catch (e) { console.log(e.name + ": " + e.message); }
'
```

Output:

```
TypeError: "<!doctype html>" is not a function
```

Catch: the lab file joins with `+` so the server can start. Do not treat an unmodified copy of the shared source as something that returns the page.

### 4.3 P1 Popover box, after the main log

Question: the saved C17 baseline says `pop` is `[0,0,0,0]`. Is that the open popover, or a node that an earlier remove/restore already closed?

First check, replayed copy, before any delete. Code:

```js
import { chromium } from 'playwright';
import { prepare } from './fixtures/prepare.mjs';
const F1 = 'http://127.0.0.1:8801/f1';
const HAR = '/workspace/research-chaos/out/f1.har';
const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
const b = await chromium.launch({ headless: true });
const c = await b.newContext({ viewport: { width: 900, height: 700 } });
await c.routeFromHAR(HAR, { notFound: 'abort' });
await c.route('**/api/**', (route) => route.fulfill({ contentType: 'application/json', body: ITEMS }));
const p = await c.newPage();
await p.goto(F1);
await p.waitForFunction(() => window.__ready === true, null, { timeout: 3000 });
await prepare(p);
const s = await p.evaluate(() => {
  const pop = document.getElementById('pop');
  const r = pop.getBoundingClientRect();
  return {
    open: pop.matches(':popover-open'),
    pop: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
    htmlHasShow: document.documentElement.innerHTML.includes('showPopover'),
  };
});
console.log('REPLAY', JSON.stringify(s));
await b.close();
```

Output:

```
REPLAY {"open":true,"pop":[520,200,198,34],"htmlHasShow":true}
```

Same environment. A live (not replayed) load on the same evening printed `{"open":true,"pop":[520,200,197.84375,34],"offset":[198,34],"dlgOpen":false,"dlg":[0,0,0,0],"display":"block","content":"Popover content Pop action"}`. The closed dialog is a real 0 box. The open popover is not.

Second check: one sweep that removes every tracked node and puts it back, then reads `pop`. Same imports, HAR, and launch as the first check. The page function and the print:

```js
const IDS = ['hdr','anim','glass','under','nodisp','scrollbox','vlist','rows','save','dlg','pop','cv','bottom','det','host','ah','ghost'];
const before = await p.evaluate(() => {
  const pop = document.getElementById('pop');
  const r = pop.getBoundingClientRect();
  return { open: pop.matches(':popover-open'), pop: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
});
await p.evaluate(async (ids) => {
  const rect = (id) => {
    const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const basePop = rect('pop');
  for (const id of ids) {
    const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
    const parent = el.parentNode;
    const next = el.nextSibling;
    el.remove();
    parent.insertBefore(el, next);
  }
  const pop = document.getElementById('pop');
  return { basePopDuring: basePop, afterOpen: pop.matches(':popover-open'), after: rect('pop') };
}, IDS).then((x) => console.log('SWEEP', JSON.stringify({ before, afterOneSweep: x })));
```

Output:

```
SWEEP {"before":{"open":true,"pop":[520,200,198,34]},"afterOneSweep":{"basePopDuring":[520,200,198,34],"afterOpen":false,"after":[0,0,0,0]}}
```

Third check: delete only the open popover and list other boxes that move by more than 1 px, then put it back. Same setup. The page function:

```js
const out = await p.evaluate((ids) => {
  const rect = (id) => {
    const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const base = Object.fromEntries(ids.map((id) => [id, rect(id)]));
  const el = document.getElementById('pop');
  const parent = el.parentNode;
  const next = el.nextSibling;
  el.remove();
  const now = Object.fromEntries(ids.map((id) => [id, rect(id)]));
  const changed = [];
  for (const k of ids) {
    if (k === 'pop') continue;
    const a = base[k], b = now[k];
    if (!a || !b) { changed.push(k + ':null'); continue; }
    if (Math.abs(a[0]-b[0])>1 || Math.abs(a[1]-b[1])>1 || Math.abs(a[2]-b[2])>1 || Math.abs(a[3]-b[3])>1)
      changed.push(k + ':' + a.join(',') + '->' + b.join(','));
  }
  parent.insertBefore(el, next);
  return { basePop: base.pop, changed, restored: rect('pop'), openAfter: document.getElementById('pop').matches(':popover-open') };
}, IDS);
console.log(JSON.stringify(out));
```

Output:

```
{"basePop":[520,200,198,34],"changed":[],"restored":[0,0,0,0],"openAfter":false}
```

Catch: C17's saved map was taken after five sweeps. Those sweeps close `popover="manual"` by removing the node. Deleting the open popover moves no sibling (it is fixed, in the top layer). The in-flow numbers in C17 still match a later fresh page: header removal moves `bottom` from 4933 to 4901 (see the cheap log).

### 4.4 X3 Swallowed timeout

Question: what happens if `{timeout:800}` is passed as the second argument of `waitForFunction`?

The earlier file `out/run-30s.log` is that run. It uses the same faults. It was killed later (`Target page, context or browser has been closed`) during C7, so it is not the source for C7–C29. The C3 block is the timeout bug. Exact excerpt:

```
@@ C3-http500-text
{
  "bench": {
    "median": 30039.6,
    "min": 30028.6,
    "max": 30048,
    "samples": [
      30028.6,
      30031,
      30039.6,
      30042,
      30048
    ]
  },
  "ready": false,
  "snap": {
    "rows": 0,
    "rowText": [],
    "ready": false,
    "ticks": 600,
```

The snap continues with popover true, truth 31, seen.ro 1, and the same two errors as the fixed run (`console` 500, and `pageerror: Unexpected token 'o', "nope" is not valid JSON`). Ticks 600 is 30 s at 50 ms, not 800 ms. The successful log's C3 is the one to keep (median 825, ticks 16).

The killed run ended with:

```
page.evaluate: Target page, context or browser has been closed
    at snapF1 (/workspace/research-chaos/scripts/run-chaos.mjs:19:12)
    at replay (/workspace/research-chaos/scripts/run-chaos.mjs:79:22)
    at async once (/workspace/research-chaos/scripts/run-chaos.mjs:111:15)
    at async file:///workspace/research-chaos/scripts/run-chaos.mjs:151:1 {
  log: []
}

Node.js v22.23.3
```

That stack is from killing the process, not from the page.

### 4.5 X2 Cheap re-run

Question: do the four cheapest claims still hold a few minutes later, against the same servers?

Code: `scripts/cheap.mjs` (full source below). Started as `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers node scripts/cheap.mjs` from `/workspace/research-chaos`. Exit 0.

```js
// Three cheap re-runs. Needs lab on :8801 and extra on :8802.
// PLAYWRIGHT_BROWSERS_PATH must point at chromium_headless_shell.
import { chromium } from 'playwright';
const F1 = 'http://127.0.0.1:8801/f1';
const CLOCKS = 'http://127.0.0.1:8802/clocks';
const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
const browser = await chromium.launch({ headless: true });

async function fault(body, status = 200) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await c.route('**/api/**', (route) => route.fulfill({ status, contentType: 'application/json', body }));
  const p = await c.newPage();
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  const ready = await p.waitForFunction(() => window.__ready === true, null, { timeout: 800 }).then(() => true).catch(() => false);
  const ms = Math.round(performance.now() - t0);
  const rows = await p.locator('#vlist .row').count();
  await c.close();
  return { ms, ready, rows };
}
const empty = [];
const json500 = [];
for (let i = 0; i < 5; i++) {
  empty.push(await fault('[]'));
  json500.push(await fault(ITEMS, 500));
}
console.log('EMPTY', JSON.stringify(empty));
console.log('JSON500', JSON.stringify(json500));

{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto(F1);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 3000 });
  const y = async () => p.evaluate(() => ({
    bottom: Math.round(document.querySelector('[data-truth="bottom"]').getBoundingClientRect().y),
    save: Math.round(document.getElementById('save').getBoundingClientRect().y),
  }));
  const base = await y();
  await p.evaluate(() => document.getElementById('nodisp').remove());
  const noDisp = await y();
  await p.evaluate(() => document.querySelector('[data-truth="hdr"]').remove());
  const noHdr = await y();
  await p.evaluate(() => document.getElementById('cv').remove());
  const noCv = await y();
  console.log('LAYOUT', JSON.stringify({ base, noDisp, noHdr, noCv }));
  await c.close();
}

for (const opts of [
  { locale: 'en-US', timezoneId: 'America/Phoenix' },
  { locale: 'de-DE', timezoneId: 'Europe/Berlin' },
  { locale: 'ar-EG', timezoneId: 'Africa/Cairo' },
]) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, ...opts });
  const p = await c.newPage();
  await p.goto(CLOCKS);
  await p.waitForFunction(() => window.__clocksReady === true);
  const t = await p.evaluate(() => ({
    iso: document.getElementById('iso').textContent,
    loc: document.getElementById('loc').textContent,
    num: document.getElementById('num').textContent,
    rel: document.getElementById('rel').textContent,
    tz: document.getElementById('tz').textContent,
    lang: document.getElementById('lang').textContent,
  }));
  console.log('LOCALE', opts.locale, opts.timezoneId, JSON.stringify(t));
  await c.close();
}

{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto(CLOCKS);
  const t = await p.evaluate(() => {
    const ell = document.getElementById('ellip');
    const wrap = document.getElementById('wrap');
    ell.textContent = 'Ghostwhite secret spilled into the ellipsis box today';
    wrap.textContent = 'Donaudampfschifffahrtsgesellschaftskapitaen';
    return {
      ell: { sw: ell.scrollWidth, cw: ell.clientWidth },
      word: { sw: wrap.scrollWidth, cw: wrap.clientWidth, sh: wrap.scrollHeight },
    };
  });
  console.log('TEXT', JSON.stringify(t));
  await c.close();
}
await browser.close();
```

Output (`out/cheap.log`):

```text
EMPTY [{"ms":58,"ready":true,"rows":0},{"ms":45,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0}]
JSON500 [{"ms":48,"ready":true,"rows":8},{"ms":48,"ready":true,"rows":8},{"ms":49,"ready":true,"rows":8},{"ms":44,"ready":true,"rows":8},{"ms":48,"ready":true,"rows":8}]
LAYOUT {"base":{"bottom":4933,"save":592},"noDisp":{"bottom":4933,"save":592},"noHdr":{"bottom":4901,"save":560},"noCv":{"bottom":3581,"save":560}}
LOCALE en-US America/Phoenix {"iso":"2024-07-04T18:30:00.000Z","loc":"7/4/2024, 11:30:00 AM","num":"1,234,567.89","rel":"yesterday","tz":"America/Phoenix","lang":"en-US"}
LOCALE de-DE Europe/Berlin {"iso":"2024-07-04T18:30:00.000Z","loc":"4.7.2024, 20:30:00","num":"1.234.567,89","rel":"gestern","tz":"Europe/Berlin","lang":"de-DE"}
LOCALE ar-EG Africa/Cairo {"iso":"2024-07-04T18:30:00.000Z","loc":"٤‏/٧‏/٢٠٢٤، ٩:٣٠:٠٠ م","num":"١٬٢٣٤٬٥٦٧٫٨٩","rel":"أمس","tz":"Africa/Cairo","lang":"ar-EG"}
TEXT {"ell":{"sw":316,"cw":80},"word":{"sw":281,"cw":90,"sh":16}}
```

Read of that output, not new measurements: empty-array times 58, 45, 43, 43, 43 (all ready, 0 rows). JSON-500 times 48, 48, 49, 44, 48 (all ready, 8 rows). Layout base bottom 4933, save 592. After deleting `#nodisp`, the same. After also deleting the header, bottom 4901 and save 560 (minus 32). After also deleting `#cv`, bottom 3581 and save 560. 4901 − 3581 = 1320, the same gap as C17's cv-only delete (4933 to 3613). Locales match C21–C23 (this script does not print `now`). Ellipsis 316 vs 80. German word 281 vs 90, scrollHeight 16.

## 5. What failed

- Unmodified adjacent templates: `TypeError: "<!doctype html>" is not a function`. Fixed by joining with `+`. The server log after that is `lab on http://127.0.0.1:8801/f1 /f2 /f3`.
- `waitForFunction(fn, {timeout})` does not set the timeout. The 30 s medians are that mistake. The 3-argument form (`fn, null, {timeout}`) is what the successful run uses, except C28, which still uses the 2-argument form and happened to become ready first.
- Firefox:

```
Error: browserType.launch: 
╔══════════════════════════════════════════════════════╗
║ Host system is missing dependencies to run browsers. ║
║ Missing libraries:                                   ║
║     libXcursor.so.1                                  ║
║     libgtk-3.so.0                                    ║
║     libgdk-3.so.0                                    ║
║     libpangocairo-1.0.so.0                           ║
║     libcairo-gobject.so.2                            ║
║     libgdk_pixbuf-2.0.so.0                           ║
╚══════════════════════════════════════════════════════╝
```

- WebKit, same launch, message truncated in the log after `libevent-2.1.so.7`. Libraries named: `libgstreamer-1.0.so.0`, `libgtk-4.so.1`, `libpangocairo-1.0.so.0`, `libgdk_pixbuf-2.0.so.0`, `libcairo-gobject.so.2`, `libgraphene-1.0.so.0`, `libxslt.so.1`, `libevent-2.1.so.7`.
- No `apt-get`. An earlier attempt on a previous machine broke the dynamic linker. It was not retried.
- F4: `ModuleNotFoundError: No module named 'gi'`. No Electron binary. No Windows, so no WinForms.
- C12's JSON field `body` is not the stub that was sent. The page text `1:MUTANT fetches=2` is the result.
- C18 `canvasBlank: true` is not a failure of the canvas. It was never measured. Do not cite it.
- C18 `shadowKids: null` does not prove there is no shadow. Closed mode hides `shadowRoot` even when scripts ran. Rows 0 and popover closed are the evidence that the script did not run.
- The layout sweep's saved `pop` box is a false zero caused by the sweep itself.
- Public demo: not run.
- `clock.pauseAt`: not run.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Status-blind vs `r.ok`, one route at a time | copy | about 45 ms when ready, about 825 ms when the ready wait is 800 ms | F1 draws on a 500 if the body parses. The extra page does not | none (Playwright Apache-2.0) |
| Hang vs throw vs `[]` vs wrong shape | copy | same | Wrong shape sets `__ready` and draws nothing. A hang has no pageerror | none |
| Closure vs refetch | copy | one scroll, under 1 s | A scroll is not a new dependency. Refetch is | none |
| Delete map: `display:none` and fixed/absolute vs in-flow vs `content-visibility` | copy | 5.4 ms median for the whole sweep | Removing a manual popover closes it. Measure the open box first. `content-visibility:auto` still takes 1320 px here (1200 margin + 120 height) until the node is removed | none |
| Ellipsis `scrollWidth` and an unbreakable word | copy | one evaluate | Inline boxes and fixed-height headers lie. Do not use them as the truncation test | none |
| Locale and time zone on a live `Intl` read | copy | one navigation | `toISOString` is stable. The calendar day can change (Tokyo). `format(-1,'day')` is not "is this date yesterday". No media event | none |
| Do not trust `page.clock.fastForward` to drive CSS or every timer | copy | under 1 s | `install` did not pause. 5 s of virtual time was +1 tick and +2 px. Painted strings stay as first written | none |

PlayBlocks can ship Playwright (Apache-2.0). Nothing in this session needs a GPL or AGPL library. PySide6 (LGPL) and PyQt (GPL) were not used. GTK was not installed.

For a composite: a copy can grow a data-dependency lens (which call, which node, whether `ready` is a lie), a layout lens (who moves when this node is gone), and a locale lens (which strings are unstable for identity). Keep them lazy. Do not fuse the closed-popover 0 box into the main map.

## 7. Cheapest to re-run

All five need Linux, Node, Playwright, Chromium, and `PLAYWRIGHT_BROWSERS_PATH` pointed at a Chromium build. Start `node fixtures/server.mjs 8801` and `node fixtures/extra-server.mjs 8802`. They finish together in well under two minutes. No third-party URL.

1. Empty array vs HTTP 500 with the JSON array. Code: `scripts/cheap.mjs` above (the `fault` loop). Output lines:

```
EMPTY [{"ms":58,"ready":true,"rows":0},{"ms":45,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0},{"ms":43,"ready":true,"rows":0}]
JSON500 [{"ms":48,"ready":true,"rows":8},{"ms":48,"ready":true,"rows":8},{"ms":49,"ready":true,"rows":8},{"ms":44,"ready":true,"rows":8},{"ms":48,"ready":true,"rows":8}]
```

2. Layout of `bottom` and `save` after removing `#nodisp`, the header, and `#cv`, in that order. Same script. Output line:

```
LAYOUT {"base":{"bottom":4933,"save":592},"noDisp":{"bottom":4933,"save":592},"noHdr":{"bottom":4901,"save":560},"noCv":{"bottom":3581,"save":560}}
```

3. Three locales on the extra page. Same script. Output:

```
LOCALE en-US America/Phoenix {"iso":"2024-07-04T18:30:00.000Z","loc":"7/4/2024, 11:30:00 AM","num":"1,234,567.89","rel":"yesterday","tz":"America/Phoenix","lang":"en-US"}
LOCALE de-DE Europe/Berlin {"iso":"2024-07-04T18:30:00.000Z","loc":"4.7.2024, 20:30:00","num":"1.234.567,89","rel":"gestern","tz":"Europe/Berlin","lang":"de-DE"}
LOCALE ar-EG Africa/Cairo {"iso":"2024-07-04T18:30:00.000Z","loc":"٤‏/٧‏/٢٠٢٤، ٩:٣٠:٠٠ م","num":"١٬٢٣٤٬٥٦٧٫٨٩","rel":"أمس","tz":"Africa/Cairo","lang":"ar-EG"}
```

4. Ellipsis and the long German word. Same script. Output:

```
TEXT {"ell":{"sw":316,"cw":80},"word":{"sw":281,"cw":90,"sh":16}}
```

5. Open popover delete moves nothing, and restore closes it. Code and output are in section 4.3 (the third check). Output again:

```
{"basePop":[520,200,198,34],"changed":[],"restored":[0,0,0,0],"openAfter":false}
```

That fifth one also needs the HAR at `out/f1.har` from a recording of `/f1`, or the same record step as in the runner. Claims 1–4 do not need a HAR. They hit the live lab and stub with `route`.

## 8. Open questions

- Whether `page.clock.pauseAt` (not `install`) freezes the 50 ms timer here. Not tested. An older note said virtual time pauses timers but not CSS. This run's `install` paused neither.
- Whether full Chrome (not the headless shell) gives the popover a different box, or fires different events on locale change. Not tested.
- Whether Firefox and WebKit match C4 (status ignored) and C21–C24 (locale and the Tokyo date). Binaries are on disk. Libraries are not. No apt was run.
- Whether a copy of `ld.so` plus the missing `.so` files, without `apt-get`, could launch Firefox here. Not tried.
- HAR route order: the stub is registered after `routeFromHAR`, and Playwright tries the newest route first. A stub registered first would not win. Not varied.
- F4 on a machine with GTK or Windows. Not tried here.
- A public demo with dates in the page, to see if the locale lens finds unstable strings outside this fixture. Not tried. Hands-on rules kept this run on 127.0.0.1.
- Pixel read of the canvas with scripts on and off. Not done. Do not use C18's `canvasBlank` flag.

## 9. Brief gaps (same day, after the main log)

The brief's four questions were already mostly answered by sections 4–8. This section is only what that log did not contain: a scripts-off deletion map, a 2 s delay (the brief asked for 2 s; the main log used 1.5 s), and a click while `/api/items` is held for 3 s. Firefox, WebKit, F4, and any public URL were not retried.

Ignored on purpose: another full fault matrix (C2–C9), another locale sweep (C21–C26), another text shuffle (C19–C20). Those stay as logged.

### G1 Scripts-off layout map

Question: on a static copy (the page's own scripts disabled), which tracked boxes move by more than 1 px when one of 16 nodes is removed? Each removal is a fresh document. `data-truth` is only the locator for `hdr` and `bottom`.

Full `scripts/gap.mjs` (the stored report only linked this file). `rectFn` is unused. Ran as `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers node scripts/gap.mjs` from `/workspace/research-chaos`. Chromium 156.0.8078.4, headless, viewport 900×700, no GPU. Exit 0.

```js
// Gaps from the session-12 brief that the main log did not cover.
// 1) scripts-off layout map (page's own scripts disabled)
// 2) delay 2000 ms on /api/items (the brief's delay, vs the 1500 ms already logged)
// 3) click the virtual list at 1s while fulfill is held 3s
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const F1 = 'http://127.0.0.1:8801/f1';
const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
const SAMPLE = ['hdr', 'anim', 'save', 'name', 'agree', 'host', 'cv2', 'dlg', 'vlist', 'bottom', 'nodisp', 'scrollbox', 'det', 'glass', 'under', 'ah'];
const TRACK = ['hdr', 'anim', 'glass', 'under', 'nodisp', 'scrollbox', 'vlist', 'rows', 'save', 'name', 'agree', 'dlg', 'pop', 'cv', 'bottom', 'det', 'host', 'ah', 'ghost', 'cv2'];

const browser = await chromium.launch({ headless: true });

function rectFn() {
  return (ids) => {
    const rect = (id) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    return Object.fromEntries(ids.map((id) => [id, rect(id)]));
  };
}

async function staticOnce(drop) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: false });
  const p = await c.newPage();
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  const out = await p.evaluate(({ drop, track }) => {
    const rect = (id) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    const base = Object.fromEntries(track.map((id) => [id, rect(id)]));
    const el = document.getElementById(drop) || document.querySelector('[data-truth="' + drop + '"]');
    if (!el) return { missing: true, base };
    el.remove();
    const now = Object.fromEntries(track.map((id) => [id, rect(id)]));
    const changed = [];
    for (const k of track) {
      if (k === drop) continue;
      const a = base[k], b = now[k];
      if (!a && !b) continue;
      if (!a || !b) { changed.push(k + ':vanish-or-appear'); continue; }
      if (Math.abs(a[0] - b[0]) > 1 || Math.abs(a[1] - b[1]) > 1 || Math.abs(a[2] - b[2]) > 1 || Math.abs(a[3] - b[3]) > 1)
        changed.push(k + ':' + a.join(',') + '->' + b.join(','));
    }
    return { base, changed, rows: document.querySelectorAll('#vlist .row').length };
  }, { drop, track: TRACK });
  const ms = +(performance.now() - t0).toFixed(1);
  await c.close();
  return { ms, ...out };
}

const map = {};
const sampleTimes = [];
for (const id of SAMPLE) {
  const r = await staticOnce(id);
  sampleTimes.push(r.ms);
  map[id] = r.changed;
  if (id === 'hdr') console.log('STATIC_HDR_BASE', JSON.stringify(r.base));
}
console.log('STATIC_MAP', JSON.stringify(map));
console.log('STATIC_SAMPLE_MS', JSON.stringify(sampleTimes));

const hdrTimes = [];
for (let i = 0; i < 5; i++) hdrTimes.push((await staticOnce('hdr')).ms);
hdrTimes.sort((a, b) => a - b);
console.log('STATIC_HDR_BENCH', JSON.stringify({ median: hdrTimes[2], min: hdrTimes[0], max: hdrTimes[4], samples: hdrTimes }));

async function delay2s() {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await c.route('**/api/**', async (route) => {
    await new Promise((r) => setTimeout(r, 2000));
    await route.fulfill({ contentType: 'application/json', body: ITEMS });
  });
  const p = await c.newPage();
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  const ready = await p.waitForFunction(() => window.__ready === true, null, { timeout: 8000 }).then(() => true).catch(() => false);
  const ms = +(performance.now() - t0).toFixed(1);
  const rows = await p.locator('#vlist .row').count();
  const ticks = await p.evaluate(() => window.__ticks);
  await c.close();
  return { ms, ready, rows, ticks };
}
const d2 = [];
for (let i = 0; i < 5; i++) d2.push(await delay2s());
console.log('DELAY2S', JSON.stringify(d2));

async function race() {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await c.route('**/api/items', async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.fulfill({ contentType: 'application/json', body: ITEMS });
  });
  const p = await c.newPage();
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => {
    window.__hit = null;
    document.addEventListener('click', (e) => {
      const t = e.target;
      window.__hit = { tag: t.tagName, id: t.id || '', cls: String(t.className || ''), text: (t.textContent || '').slice(0, 80) };
    }, true);
  });
  await p.waitForTimeout(1000);
  const at1s = await p.evaluate(() => {
    const box = document.getElementById('vlist').getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + 30;
    const el = document.elementFromPoint(x, y);
    return {
      ready: window.__ready === true,
      rows: document.querySelectorAll('#vlist .row').length,
      ticks: window.__ticks,
      x, y,
      fromPoint: el ? { tag: el.tagName, id: el.id || '', cls: String(el.className || '') } : null,
    };
  });
  await p.mouse.click(at1s.x, at1s.y);
  const hit = await p.evaluate(() => window.__hit);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 8000 });
  const after = await p.evaluate(() => ({
    ready: window.__ready === true,
    rows: document.querySelectorAll('#vlist .row').length,
    row0: document.querySelector('#vlist .row')?.textContent || null,
    scrollTop: document.getElementById('vlist').scrollTop,
    name: document.getElementById('name').value,
  }));
  const ms = +(performance.now() - t0).toFixed(1);
  await c.close();
  return { ms, at1s: { ready: at1s.ready, rows: at1s.rows, ticks: at1s.ticks, fromPoint: at1s.fromPoint }, hit, after };
}
const races = [];
for (let i = 0; i < 5; i++) races.push(await race());
console.log('RACE', JSON.stringify(races));

await browser.close();
writeFileSync('/workspace/research-chaos/out/gap-done.txt', 'ok\n');
```

Exact output (`out/gap.log`):

```text
STATIC_HDR_BASE {"hdr":[0,0,900,32],"anim":[0,32,30,30],"glass":[600,72,180,40],"under":[600,72,180,40],"nodisp":[0,0,0,0],"scrollbox":[0,213,202,62],"vlist":[0,275,900,162],"rows":[0,451,900,63],"save":[0,528,46,21],"name":[41,123,177,21],"agree":[226,125,13,13],"dlg":[0,0,0,0],"pop":[0,0,0,0],"cv":[0,1749,900,120],"bottom":[0,4869,900,16],"det":[0,197,900,16],"host":[0,144,900,0],"ah":[0,144,900,16],"ghost":[0,160,112,16],"cv2":[0,144,0,0]}
STATIC_MAP {"hdr":["anim:0,32,30,30->0,0,30,30","glass:600,72,180,40->600,40,180,40","under:600,72,180,40->600,40,180,40","scrollbox:0,213,202,62->0,181,202,62","vlist:0,275,900,162->0,243,900,162","rows:0,451,900,63->0,419,900,63","save:0,528,46,21->0,496,46,21","name:41,123,177,21->41,91,177,21","agree:226,125,13,13->226,93,13,13","cv:0,1749,900,120->0,1717,900,120","bottom:0,4869,900,16->0,4837,900,16","det:0,197,900,16->0,165,900,16","host:0,144,900,0->0,112,900,0","ah:0,144,900,16->0,112,900,16","ghost:0,160,112,16->0,128,112,16","cv2:0,144,0,0->0,112,0,0"],"anim":["glass:600,72,180,40->600,42,180,40","under:600,72,180,40->600,42,180,40","scrollbox:0,213,202,62->0,183,202,62","vlist:0,275,900,162->0,245,900,162","rows:0,451,900,63->0,421,900,63","save:0,528,46,21->0,498,46,21","name:41,123,177,21->41,93,177,21","agree:226,125,13,13->226,95,13,13","cv:0,1749,900,120->0,1719,900,120","bottom:0,4869,900,16->0,4839,900,16","det:0,197,900,16->0,167,900,16","host:0,144,900,0->0,114,900,0","ah:0,144,900,16->0,114,900,16","ghost:0,160,112,16->0,130,112,16","cv2:0,144,0,0->0,114,0,0"],"save":["cv:0,1749,900,120->0,1714,900,120","bottom:0,4869,900,16->0,4834,900,16"],"name":["agree:226,125,13,13->45,125,13,13"],"agree":[],"host":["cv2:0,144,0,0->340,125,0,16"],"cv2":[],"dlg":[],"vlist":["rows:0,451,900,63->0,289,900,63","save:0,528,46,21->0,366,46,21","cv:0,1749,900,120->0,1587,900,120","bottom:0,4869,900,16->0,4707,900,16"],"bottom":[],"nodisp":[],"scrollbox":["vlist:0,275,900,162->0,213,900,162","rows:0,451,900,63->0,389,900,63","save:0,528,46,21->0,466,46,21","cv:0,1749,900,120->0,1687,900,120","bottom:0,4869,900,16->0,4807,900,16"],"det":["scrollbox:0,213,202,62->0,197,202,62","vlist:0,275,900,162->0,259,900,162","rows:0,451,900,63->0,435,900,63","save:0,528,46,21->0,512,46,21","cv:0,1749,900,120->0,1733,900,120","bottom:0,4869,900,16->0,4853,900,16"],"glass":[],"under":[],"ah":["scrollbox:0,213,202,62->0,197,202,62","vlist:0,275,900,162->0,259,900,162","rows:0,451,900,63->0,435,900,63","save:0,528,46,21->0,512,46,21","cv:0,1749,900,120->0,1733,900,120","bottom:0,4869,900,16->0,4853,900,16","det:0,197,900,16->0,181,900,16","ghost:0,160,112,16->0,144,112,16","cv2:0,144,0,0->0,144,0,16"]}
STATIC_SAMPLE_MS [114.7,33.7,29.3,30.2,46.5,22.5,26.7,31.4,24.1,37.1,25.8,26.4,26.1,30,27.2,26.1]
STATIC_HDR_BENCH {"median":26.1,"min":25.2,"max":29.1,"samples":[25.2,25.8,26.1,26.2,29.1]}
DELAY2S [{"ms":2044.7,"ready":true,"rows":8,"ticks":41},{"ms":2033.7,"ready":true,"rows":8,"ticks":40},{"ms":2039.9,"ready":true,"rows":8,"ticks":40},{"ms":2024.6,"ready":true,"rows":8,"ticks":40},{"ms":2027.2,"ready":true,"rows":8,"ticks":40}]
RACE [{"ms":3044,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3032.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3043.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3030.4,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3046.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}}]
```

Read of that output: header removal shifts every in-flow box up by 32 px (bottom 4869→4837). `#nodisp`, `#glass`, `#under`, `#dlg`, `#bottom`, and `#cv2` move nobody. Deleting `#agree` moves nobody. Deleting `#name` moves only the checkbox (x 226→45). Deleting `#save` moves only `#cv` and the bottom text (both by 35 px). Deleting `#vlist` moves the following blocks up by 162 px. Deleting `#scrollbox` moves them up by 62. Deleting `#det` or `#ah` moves them up by 16.

The 16 fresh-document times sum to 557.8 ms (Python `sum` of the logged `STATIC_SAMPLE_MS`). That includes navigation. Header-only, still including navigation, median of 5: 26.1 ms (min 25.2, max 29.1).

A second run, on one already loaded scripts-off page, deleted and restored all 16 and timed only that sweep. Code:

```js
import { chromium } from "playwright";
const F1 = "http://127.0.0.1:8801/f1";
const b = await chromium.launch({ headless: true });
const c = await b.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: false });
const p = await c.newPage();
await p.goto(F1, { waitUntil: "domcontentloaded" });
const box = await p.locator("#cv2").boundingBox();
const t0 = performance.now();
for (let i = 0; i < 5; i++) {
  const a = performance.now();
  await p.evaluate(() => {
    const ids = ["hdr","anim","save","name","agree","host","cv2","dlg","vlist","bottom","nodisp","scrollbox","det","glass","under","ah"];
    const track = ["hdr","anim","glass","under","nodisp","scrollbox","vlist","rows","save","name","agree","dlg","pop","cv","bottom","det","host","ah","ghost","cv2"];
    const rect = (id) => {
      const el = document.getElementById(id) || document.querySelector('[data-truth="' + id + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    for (const drop of ids) {
      const base = Object.fromEntries(track.map((id) => [id, rect(id)]));
      const el = document.getElementById(drop) || document.querySelector('[data-truth="' + drop + '"]');
      const parent = el.parentNode, next = el.nextSibling;
      el.remove();
      const now = Object.fromEntries(track.map((id) => [id, rect(id)]));
      parent.insertBefore(el, next);
      void base; void now;
    }
  });
  console.log("SWEEP_MS", +(performance.now() - a).toFixed(1));
}
console.log("CANVAS_BOX", JSON.stringify(box));
console.log("ALL5_PLUS", +(performance.now() - t0).toFixed(1));
await b.close();
```

Output:

```text
SWEEP_MS 6.9
SWEEP_MS 6.7
SWEEP_MS 3.9
SWEEP_MS 3.4
SWEEP_MS 7
CANVAS_BOX {"x":0,"y":144,"width":0,"height":0}
ALL5_PLUS 29.8
```

Median of those five sweeps is 6.7 ms (min 3.4, max 7). The map is cheap. The page's own scripts did not run. The probe is Playwright `evaluate`, so it is not "the page noticed nothing" in a strict sense. The page's own listeners did not.

Catch: with JavaScript disabled, `#cv2` lays out at 0×0 even though the attributes are `width="260"` `height="40"`. Computed style was `width: auto; height: auto; clientWidth: 0`. A one-element page, same shell:

```js
import { chromium } from "playwright";
const html = "<!doctype html><canvas id=c width=260 height=40></canvas>";
const b = await chromium.launch({ headless: true });
for (const js of [true, false]) {
  const c = await b.newContext({ javaScriptEnabled: js });
  const p = await c.newPage();
  await p.setContent(html);
  const s = await p.evaluate(() => {
    const el = document.getElementById("c");
    const r = el.getBoundingClientRect();
    return { w: getComputedStyle(el).width, h: getComputedStyle(el).height, bw: Math.round(r.width), bh: Math.round(r.height) };
  });
  console.log(js ? "JS_ON" : "JS_OFF", JSON.stringify(s));
  await c.close();
}
await b.close();
```

Output:

```text
JS_ON {"w":"260px","h":"40px","bw":260,"bh":40}
JS_OFF {"w":"auto","h":"auto","bw":0,"bh":0}
```

With the lab's own scripts enabled, after `__ready`, Playwright's `boundingBox` on `#cv2` was `{"x":0,"y":165,"width":260,"height":40}`. Do not build a scripts-off layout map from the canvas box in this headless shell. The host is also 900×0 here, because the closed shadow is never attached. Deleting that empty host only moved the 0-size canvas.

### G2 Delay of 2 s

Question: the brief asked for a 2 s delay on `/api/items`. The main log's delay was 1.5 s (C8, median 1525.9, ticks 30). Same stub, 2 s, five runs, 3-argument ready wait.

Code: `delay2s` in `scripts/gap.mjs`. Output line from the same log:

```text
DELAY2S [{"ms":2044.7,"ready":true,"rows":8,"ticks":41},{"ms":2033.7,"ready":true,"rows":8,"ticks":40},{"ms":2039.9,"ready":true,"rows":8,"ticks":40},{"ms":2024.6,"ready":true,"rows":8,"ticks":40},{"ms":2027.2,"ready":true,"rows":8,"ticks":40}]
```

Median 2033.7 ms, min 2024.6, max 2044.7. Ready, 8 rows. Ticks 40 or 41 (the 50 ms timer ran during the wait). Same pattern as C8. Nothing else was snapshotted on this pass; C2 already showed the form does not depend on the list.

### G3 Click at 1 s during a 3 s hold

Question: if the list is not drawn yet, does a click in the virtual list hit a row, a loading state, or something else? There is no loading element in F1. The HTML spacer is the only child until the fetch resolves.

Code: `race` in `scripts/gap.mjs`. Five runs. Output line:

```text
RACE [{"ms":3044,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3032.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3043.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3030.4,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}},{"ms":3046.9,"at1s":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"hit":{"tag":"DIV","id":"","cls":"spacer","text":""},"after":{"ready":true,"rows":8,"row0":"Order 1000","scrollTop":0,"name":""}}]
```

Median 3043.9 ms, min 3030.4, max 3046.9. All five: at 1 s, `__ready` false, 0 rows, 20 ticks, `elementFromPoint` is `DIV.spacer`. The click target is the same spacer, text empty. After the body arrives: 8 rows, first text `Order 1000`, `scrollTop` 0, name still empty. The click did not select a later row and did not scroll. The listener that recorded `__hit` is ours, added after load. F1's own script has no click handler on that list.

### What this changes

The brief's expectations held. Faults empty or delay the rows; the header, popover, and form do not follow the list. Layout deletion on a static copy is sparse (0 nodes, or the following in-flow boxes, not a page-wide cascade). The surprises that did show up are not cascades: `__ready` is a lie on a wrong-shaped JSON body (C6), a manual popover closes when removed and put back (section 4.3), and a scripts-off canvas has a 0 box in this shell. Firefox and WebKit still did not launch, so no browser diff was measured.

## 10. Loop 2

Same environment as section 1. Chromium printed `156.0.8078.4` at the start of this run. Headless, viewport 900×700, no GPU. `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers`. Lab on 127.0.0.1:8801. HAR replay for the shape matrix only (`out/f1.har`). Firefox and WebKit were not retried.

Loop 1 numbers are not replaced. Nothing in C0–C29, P1, or X1–X3 was wrong. Two readings need a narrower sentence, not a new measurement of the old run:

- C28 and the summary say `install` does not freeze the timer. That is still true. Loop 2 shows `pauseAt` does freeze `__ticks` and `Date.now`. `install` is not `pauseAt`. The Playwright source (read, not run) has `inject()` call `controller.resume()`, and `pauseAt` is what clears real-time sync. Tag that source note SOURCE.
- C19 said the inline ghost's `scrollWidth` and `clientWidth` stay 0, so that truncation probe is blind. Loop 2 did not repeat `scrollWidth`. It measured `getBoundingClientRect`. The ghost's border box went from width 112 to 565. Both can be true. C19 is not retracted.

### L2 code

Question for the whole file: the five loop-2 items in `scripts/loop2.mjs`. One process, exit 0, about 94 s.

```js
// Loop 2. Local lab only. Headless Chromium.
import { chromium } from 'playwright';

const F1 = 'http://127.0.0.1:8801/f1';
const HAR = '/workspace/research-chaos/out/f1.har';
const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
const EPOCH = '2020-01-15T12:00:00Z';

function med(nums) {
  const s = [...nums].sort((a, b) => a - b);
  return { median: s[2], min: s[0], max: s[4], samples: nums };
}

const browser = await chromium.launch({ headless: true });
console.log('CHROMIUM', browser.version());

async function shapeOnce(spec) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await c.routeFromHAR(HAR, { notFound: 'abort' });
  await c.route('**/api/**', (route) => route.fulfill({
    status: spec.status,
    contentType: spec.type,
    body: spec.body,
  }));
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  const ready = await p.waitForFunction(() => window.__ready === true, null, { timeout: 800 }).then(() => true).catch(() => false);
  const ms = +(performance.now() - t0).toFixed(1);
  const snap = await p.evaluate(() => ({
    rows: document.querySelectorAll('#vlist .row').length,
    first: document.querySelector('#vlist .row')?.textContent || null,
    ready: window.__ready === true,
    ticks: window.__ticks,
    popover: !!document.getElementById('pop')?.matches(':popover-open'),
    header: document.querySelector('[data-truth="hdr"]')?.textContent || null,
    name: document.getElementById('name').value,
  }));
  await c.close();
  return { ms, ready, ...snap, errors };
}

const SHAPES = [
  { name: '200-array', status: 200, type: 'application/json', body: ITEMS },
  { name: '500-array', status: 500, type: 'application/json', body: ITEMS },
  { name: '200-empty', status: 200, type: 'application/json', body: '[]' },
  { name: '200-object', status: 200, type: 'application/json', body: '{"ok":true}' },
  { name: '500-text', status: 500, type: 'text/plain', body: 'nope' },
  { name: '200-malformed', status: 200, type: 'application/json', body: '{not json' },
  { name: '200-truncated', status: 200, type: 'application/json', body: '["Order 1000"' },
];

for (const spec of SHAPES) {
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await shapeOnce(spec));
  console.log('SHAPE', spec.name, JSON.stringify({
    ms: med(runs.map((r) => r.ms)),
    ready: runs.map((r) => r.ready),
    rows: runs.map((r) => r.rows),
    first: runs.map((r) => r.first),
    ticks: runs.map((r) => r.ticks),
    popover: runs.map((r) => r.popover),
    header: runs.map((r) => r.header),
    name: runs.map((r) => r.name),
    errors: runs.map((r) => r.errors),
  }));
}

async function readMotion(p) {
  return p.evaluate(() => ({
    ticks: window.__ticks,
    now: Date.now(),
    x: Math.round(document.getElementById('anim').getBoundingClientRect().x),
  }));
}

async function clockRun(kind) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  const wall0 = performance.now();
  if (kind === 'install-pause') {
    await p.clock.install({ time: new Date(EPOCH) });
    await p.clock.pauseAt(new Date(EPOCH));
  } else if (kind === 'install-ff') {
    await p.clock.install({ time: new Date(EPOCH) });
  }
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 8000 });
  const a = await readMotion(p);
  const step0 = performance.now();
  if (kind === 'none-400' || kind === 'install-pause') await p.waitForTimeout(400);
  else if (kind === 'real-5s') await p.waitForTimeout(5000);
  else if (kind === 'install-ff' || kind === 'ff-only') await p.clock.fastForward(5000);
  const stepMs = +(performance.now() - step0).toFixed(1);
  const b = await readMotion(p);
  const wallMs = +(performance.now() - wall0).toFixed(1);
  await c.close();
  return {
    stepMs,
    wallMs,
    a,
    b,
    dTicks: b.ticks - a.ticks,
    dNow: b.now - a.now,
    dX: b.x - a.x,
  };
}

for (const kind of ['none-400', 'real-5s', 'install-pause', 'install-ff', 'ff-only']) {
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await clockRun(kind));
  console.log('CLOCK', kind, JSON.stringify({
    stepMs: med(runs.map((r) => r.stepMs)),
    dTicks: med(runs.map((r) => r.dTicks)),
    dNow: med(runs.map((r) => r.dNow)),
    dX: med(runs.map((r) => r.dX)),
    runs,
  }));
}

async function geom(js) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: js });
  const p = await c.newPage();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  if (js) await p.waitForFunction(() => window.__ready === true, null, { timeout: 5000 });
  const s = await p.evaluate(() => {
    const box = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        cssW: cs.width, cssH: cs.height,
      };
    };
    const host = document.getElementById('host');
    const canvas = document.getElementById('cv2');
    return {
      host: box('host'),
      canvas: box('cv2'),
      canvasAttr: { w: canvas.getAttribute('width'), h: canvas.getAttribute('height') },
      shadowRoot: host.shadowRoot,
      hostLightChildren: host.childElementCount,
    };
  });
  await c.close();
  return s;
}

for (const js of [false, true]) {
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await geom(js));
  console.log('GEOM', js ? 'scripts-on' : 'scripts-off', JSON.stringify(runs));
}

{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: false });
  const p = await c.newPage();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  const times = [];
  let last = null;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    last = await p.evaluate(() => {
      const specs = [
        ['hdr', '[data-truth="hdr"]'],
        ['under', '#under'],
        ['save', '#save'],
        ['ah', '#ah'],
        ['ghost', '#ghost'],
        ['bottom', '[data-truth="bottom"]'],
        ['summary', '#det summary'],
        ['rows', '#rows'],
      ];
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
      };
      const long = 'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi';
      const out = [];
      for (const [name, sel] of specs) {
        const el = document.querySelector(sel);
        const parent = el.parentElement;
        const before = box(el);
        const beforeP = box(parent);
        const old = el.textContent;
        el.textContent = long;
        const afterLong = box(el);
        const afterLongP = box(parent);
        el.textContent = 'X';
        const afterShort = box(el);
        el.textContent = old;
        const changed = (a, b) => Math.abs(a[2] - b[2]) > 2 || Math.abs(a[3] - b[3]) > 2;
        out.push({
          name,
          before, afterLong, afterShort,
          longChanged: changed(before, afterLong),
          shortChanged: changed(before, afterShort),
          parentLongChanged: changed(beforeP, afterLongP),
        });
      }
      return out;
    });
    times.push(+(performance.now() - t0).toFixed(1));
  }
  console.log('SHUFFLE', JSON.stringify({ ms: med(times), nodes: last }));
  await c.close();
}

async function raceAt(waitMs) {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await c.route('**/api/items', async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.fulfill({ contentType: 'application/json', body: ITEMS });
  });
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const t0 = performance.now();
  await p.goto(F1, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(waitMs);
  const at = await p.evaluate(() => {
    const box = document.getElementById('vlist').getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + 30;
    const el = document.elementFromPoint(x, y);
    return {
      ready: window.__ready === true,
      rows: document.querySelectorAll('#vlist .row').length,
      ticks: window.__ticks,
      x, y,
      fromPoint: el ? { tag: el.tagName, id: el.id || '', cls: String(el.className || '') } : null,
    };
  });
  await p.mouse.click(at.x, at.y);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 8000 });
  const after = await p.evaluate(() => ({
    rows: document.querySelectorAll('#vlist .row').length,
    first: document.querySelector('#vlist .row')?.textContent || null,
    scrollTop: document.getElementById('vlist').scrollTop,
  }));
  const ms = +(performance.now() - t0).toFixed(1);
  await c.close();
  return { ms, at: { ready: at.ready, rows: at.rows, ticks: at.ticks, fromPoint: at.fromPoint }, after, errors };
}

for (const waitMs of [500, 1000, 1500]) {
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await raceAt(waitMs));
  console.log('RACE', waitMs, JSON.stringify({
    ms: med(runs.map((r) => r.ms)),
    runs,
  }));
}

await browser.close();
console.log('LOOP2_DONE');
```

Command: `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers node scripts/loop2.mjs` from `/workspace/research-chaos`.

### L2 output

Exact `out/loop2.log`:

```text
CHROMIUM 156.0.8078.4
SHAPE 200-array {"ms":{"median":61.7,"min":46.5,"max":152.8,"samples":[152.8,61.7,49.4,46.5,64.3]},"ready":[true,true,true,true,true],"rows":[8,8,8,8,8],"first":["Order 1000","Order 1000","Order 1000","Order 1000","Order 1000"],"ticks":[2,0,0,0,0],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[[],[],[],[],[]]}
SHAPE 500-array {"ms":{"median":45.7,"min":41,"max":53.4,"samples":[41,42.8,45.7,46.1,53.4]},"ready":[true,true,true,true,true],"rows":[8,8,8,8,8],"first":["Order 1000","Order 1000","Order 1000","Order 1000","Order 1000"],"ticks":[0,0,0,0,0],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)"]]}
SHAPE 200-empty {"ms":{"median":45.3,"min":38.3,"max":48.3,"samples":[46.8,44.7,48.3,38.3,45.3]},"ready":[true,true,true,true,true],"rows":[0,0,0,0,0],"first":[null,null,null,null,null],"ticks":[0,0,0,0,0],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[[],[],[],[],[]]}
SHAPE 200-object {"ms":{"median":43.8,"min":41.8,"max":50.5,"samples":[50.5,47.8,43.8,41.8,43.1]},"ready":[true,true,true,true,true],"rows":[0,0,0,0,0],"first":[null,null,null,null,null],"ticks":[0,0,0,0,0],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[[],[],[],[],[]]}
SHAPE 500-text {"ms":{"median":822.3,"min":820.6,"max":826.5,"samples":[826.5,821.1,822.3,822.4,820.6]},"ready":[false,false,false,false,false],"rows":[0,0,0,0,0],"first":[null,null,null,null,null],"ticks":[16,16,16,16,16],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)","pageerror: Unexpected token 'o', \"nope\" is not valid JSON"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)","pageerror: Unexpected token 'o', \"nope\" is not valid JSON"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)","pageerror: Unexpected token 'o', \"nope\" is not valid JSON"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)","pageerror: Unexpected token 'o', \"nope\" is not valid JSON"],["console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)","pageerror: Unexpected token 'o', \"nope\" is not valid JSON"]]}
SHAPE 200-malformed {"ms":{"median":820,"min":818.7,"max":823.6,"samples":[818.7,819.8,820.7,820,823.6]},"ready":[false,false,false,false,false],"rows":[0,0,0,0,0],"first":[null,null,null,null,null],"ticks":[16,16,16,16,16],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[["pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"],["pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"],["pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"],["pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"],["pageerror: Expected property name or '}' in JSON at position 1 (line 1 column 2)"]]}
SHAPE 200-truncated {"ms":{"median":824.7,"min":821.5,"max":827.8,"samples":[821.5,827.8,824.2,824.7,826.9]},"ready":[false,false,false,false,false],"rows":[0,0,0,0,0],"first":[null,null,null,null,null],"ticks":[16,16,16,16,16],"popover":[true,true,true,true,true],"header":["Composite lab","Composite lab","Composite lab","Composite lab","Composite lab"],"name":["","","","",""],"errors":[["pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"],["pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"],["pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"],["pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"],["pageerror: Expected ',' or ']' after array element in JSON at position 13 (line 1 column 14)"]]}
CLOCK none-400 {"stepMs":{"median":401,"min":400.7,"max":401.6,"samples":[401.1,401,400.7,400.9,401.6]},"dTicks":{"median":8,"min":8,"max":8,"samples":[8,8,8,8,8]},"dNow":{"median":403,"min":402,"max":404,"samples":[404,402,403,403,404]},"dX":{"median":54,"min":54,"max":56,"samples":[56,56,54,54,54]},"runs":[{"stepMs":401.1,"wallMs":451.6,"a":{"ticks":0,"now":1796518960364,"x":2},"b":{"ticks":8,"now":1796518960768,"x":58},"dTicks":8,"dNow":404,"dX":56},{"stepMs":401,"wallMs":449.4,"a":{"ticks":0,"now":1796518960847,"x":2},"b":{"ticks":8,"now":1796518961249,"x":58},"dTicks":8,"dNow":402,"dX":56},{"stepMs":400.7,"wallMs":448,"a":{"ticks":0,"now":1796518961324,"x":2},"b":{"ticks":8,"now":1796518961727,"x":56},"dTicks":8,"dNow":403,"dX":54},{"stepMs":400.9,"wallMs":446.8,"a":{"ticks":0,"now":1796518961807,"x":2},"b":{"ticks":8,"now":1796518962210,"x":56},"dTicks":8,"dNow":403,"dX":54},{"stepMs":401.6,"wallMs":447.9,"a":{"ticks":0,"now":1796518962292,"x":2},"b":{"ticks":8,"now":1796518962696,"x":56},"dTicks":8,"dNow":404,"dX":54}]}
CLOCK real-5s {"stepMs":{"median":5000.6,"min":5000.5,"max":5000.9,"samples":[5000.9,5000.5,5000.7,5000.5,5000.6]},"dTicks":{"median":100,"min":100,"max":100,"samples":[100,100,100,100,100]},"dNow":{"median":5003,"min":5003,"max":5004,"samples":[5003,5003,5003,5004,5003]},"dX":{"median":27,"min":27,"max":29,"samples":[27,27,27,29,27]},"runs":[{"stepMs":5000.9,"wallMs":5048.2,"a":{"ticks":0,"now":1796518962774,"x":2},"b":{"ticks":100,"now":1796518967777,"x":29},"dTicks":100,"dNow":5003,"dX":27},{"stepMs":5000.5,"wallMs":5048.2,"a":{"ticks":0,"now":1796518967854,"x":2},"b":{"ticks":100,"now":1796518972857,"x":29},"dTicks":100,"dNow":5003,"dX":27},{"stepMs":5000.7,"wallMs":5063.7,"a":{"ticks":0,"now":1796518972960,"x":2},"b":{"ticks":100,"now":1796518977963,"x":29},"dTicks":100,"dNow":5003,"dX":27},{"stepMs":5000.5,"wallMs":5053.3,"a":{"ticks":0,"now":1796518978047,"x":2},"b":{"ticks":100,"now":1796518983051,"x":31},"dTicks":100,"dNow":5004,"dX":29},{"stepMs":5000.6,"wallMs":5049.9,"a":{"ticks":0,"now":1796518983134,"x":2},"b":{"ticks":100,"now":1796518988137,"x":29},"dTicks":100,"dNow":5003,"dX":27}]}
CLOCK install-pause {"stepMs":{"median":401,"min":400.2,"max":401.1,"samples":[401.1,401,400.2,401,400.7]},"dTicks":{"median":0,"min":0,"max":0,"samples":[0,0,0,0,0]},"dNow":{"median":0,"min":0,"max":0,"samples":[0,0,0,0,0]},"dX":{"median":54,"min":54,"max":56,"samples":[54,54,54,54,56]},"runs":[{"stepMs":401.1,"wallMs":463.9,"a":{"ticks":0,"now":1579089600000,"x":2},"b":{"ticks":0,"now":1579089600000,"x":56},"dTicks":0,"dNow":0,"dX":54},{"stepMs":401,"wallMs":460,"a":{"ticks":0,"now":1579089600000,"x":2},"b":{"ticks":0,"now":1579089600000,"x":56},"dTicks":0,"dNow":0,"dX":54},{"stepMs":400.2,"wallMs":458.8,"a":{"ticks":0,"now":1579089600000,"x":2},"b":{"ticks":0,"now":1579089600000,"x":56},"dTicks":0,"dNow":0,"dX":54},{"stepMs":401,"wallMs":473.6,"a":{"ticks":0,"now":1579089600000,"x":2},"b":{"ticks":0,"now":1579089600000,"x":56},"dTicks":0,"dNow":0,"dX":54},{"stepMs":400.7,"wallMs":467.9,"a":{"ticks":0,"now":1579089600000,"x":0},"b":{"ticks":0,"now":1579089600000,"x":56},"dTicks":0,"dNow":0,"dX":56}]}
CLOCK install-ff {"stepMs":{"median":2.2,"min":1.6,"max":3.7,"samples":[2.8,2,2.2,1.6,3.7]},"dTicks":{"median":1,"min":1,"max":1,"samples":[1,1,1,1,1]},"dNow":{"median":5001,"min":5001,"max":5002,"samples":[5002,5001,5001,5001,5002]},"dX":{"median":0,"min":0,"max":2,"samples":[2,0,0,0,2]},"runs":[{"stepMs":2.8,"wallMs":75.2,"a":{"ticks":0,"now":1579089600060,"x":2},"b":{"ticks":1,"now":1579089605062,"x":4},"dTicks":1,"dNow":5002,"dX":2},{"stepMs":2,"wallMs":69.5,"a":{"ticks":0,"now":1579089600057,"x":2},"b":{"ticks":1,"now":1579089605058,"x":2},"dTicks":1,"dNow":5001,"dX":0},{"stepMs":2.2,"wallMs":64.7,"a":{"ticks":0,"now":1579089600051,"x":4},"b":{"ticks":1,"now":1579089605052,"x":4},"dTicks":1,"dNow":5001,"dX":0},{"stepMs":1.6,"wallMs":53.6,"a":{"ticks":0,"now":1579089600043,"x":2},"b":{"ticks":1,"now":1579089605044,"x":2},"dTicks":1,"dNow":5001,"dX":0},{"stepMs":3.7,"wallMs":54.5,"a":{"ticks":0,"now":1579089600042,"x":0},"b":{"ticks":1,"now":1579089605044,"x":2},"dTicks":1,"dNow":5002,"dX":2}]}
CLOCK ff-only {"stepMs":{"median":5.6,"min":5.5,"max":6.6,"samples":[5.5,5.6,5.9,6.6,5.6]},"dTicks":{"median":0,"min":0,"max":0,"samples":[0,0,0,0,0]},"dNow":{"median":-1796518986426,"min":-1796518986592,"max":-1796518986259,"samples":[-1796518986259,-1796518986347,-1796518986426,-1796518986507,-1796518986592]},"dX":{"median":2,"min":2,"max":2,"samples":[2,2,2,2,2]},"runs":[{"stepMs":5.5,"wallMs":52.2,"a":{"ticks":0,"now":1796518991260,"x":2},"b":{"ticks":0,"now":5001,"x":4},"dTicks":0,"dNow":-1796518986259,"dX":2},{"stepMs":5.6,"wallMs":52.5,"a":{"ticks":0,"now":1796518991347,"x":2},"b":{"ticks":0,"now":5000,"x":4},"dTicks":0,"dNow":-1796518986347,"dX":2},{"stepMs":5.9,"wallMs":50,"a":{"ticks":0,"now":1796518991427,"x":2},"b":{"ticks":0,"now":5001,"x":4},"dTicks":0,"dNow":-1796518986426,"dX":2},{"stepMs":6.6,"wallMs":49.9,"a":{"ticks":0,"now":1796518991508,"x":2},"b":{"ticks":0,"now":5001,"x":4},"dTicks":0,"dNow":-1796518986507,"dX":2},{"stepMs":5.6,"wallMs":49.4,"a":{"ticks":0,"now":1796518991593,"x":2},"b":{"ticks":0,"now":5001,"x":4},"dTicks":0,"dNow":-1796518986592,"dX":2}]}
GEOM scripts-off [{"host":{"x":0,"y":144,"w":900,"h":0,"cssW":"900px","cssH":"0px"},"canvas":{"x":0,"y":144,"w":0,"h":0,"cssW":"auto","cssH":"auto"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":0,"cssW":"900px","cssH":"0px"},"canvas":{"x":0,"y":144,"w":0,"h":0,"cssW":"auto","cssH":"auto"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":0,"cssW":"900px","cssH":"0px"},"canvas":{"x":0,"y":144,"w":0,"h":0,"cssW":"auto","cssH":"auto"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":0,"cssW":"900px","cssH":"0px"},"canvas":{"x":0,"y":144,"w":0,"h":0,"cssW":"auto","cssH":"auto"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":0,"cssW":"900px","cssH":"0px"},"canvas":{"x":0,"y":144,"w":0,"h":0,"cssW":"auto","cssH":"auto"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0}]
GEOM scripts-on [{"host":{"x":0,"y":144,"w":900,"h":21,"cssW":"900px","cssH":"21px"},"canvas":{"x":0,"y":165,"w":260,"h":40,"cssW":"260px","cssH":"40px"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":21,"cssW":"900px","cssH":"21px"},"canvas":{"x":0,"y":165,"w":260,"h":40,"cssW":"260px","cssH":"40px"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":21,"cssW":"900px","cssH":"21px"},"canvas":{"x":0,"y":165,"w":260,"h":40,"cssW":"260px","cssH":"40px"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":21,"cssW":"900px","cssH":"21px"},"canvas":{"x":0,"y":165,"w":260,"h":40,"cssW":"260px","cssH":"40px"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0},{"host":{"x":0,"y":144,"w":900,"h":21,"cssW":"900px","cssH":"21px"},"canvas":{"x":0,"y":165,"w":260,"h":40,"cssW":"260px","cssH":"40px"},"canvasAttr":{"w":"260","h":"40"},"shadowRoot":null,"hostLightChildren":0}]
SHUFFLE {"ms":{"median":4.4,"min":3.3,"max":15.5,"samples":[15.5,4.4,3.5,5.7,3.3]},"nodes":[{"name":"hdr","before":[0,0,900,32],"afterLong":[0,0,900,32],"afterShort":[0,0,900,32],"longChanged":false,"shortChanged":false,"parentLongChanged":false},{"name":"under","before":[600,72,180,40],"afterLong":[600,72,180,40],"afterShort":[600,72,180,40],"longChanged":false,"shortChanged":false,"parentLongChanged":false},{"name":"save","before":[0,481,46,21],"afterLong":[0,481,554,21],"afterShort":[0,481,25,21],"longChanged":true,"shortChanged":true,"parentLongChanged":false},{"name":"ah","before":[0,144,900,16],"afterLong":[0,144,900,16],"afterShort":[0,144,900,16],"longChanged":false,"shortChanged":false,"parentLongChanged":false},{"name":"ghost","before":[0,160,112,16],"afterLong":[0,160,565,16],"afterShort":[0,160,9,16],"longChanged":true,"shortChanged":true,"parentLongChanged":false},{"name":"bottom","before":[0,4822,900,16],"afterLong":[0,4822,900,16],"afterShort":[0,4822,900,16],"longChanged":false,"shortChanged":false,"parentLongChanged":false},{"name":"summary","before":[0,197,900,16],"afterLong":[0,197,900,16],"afterShort":[0,197,900,16],"longChanged":false,"shortChanged":false,"parentLongChanged":false},{"name":"rows","before":[0,451,900,16],"afterLong":[0,451,900,16],"afterShort":[0,451,900,16],"longChanged":false,"shortChanged":false,"parentLongChanged":false}]}
RACE 500 {"ms":{"median":3033.4,"min":3030.7,"max":3044.8,"samples":[3037.2,3032.6,3030.7,3033.4,3044.8]},"runs":[{"ms":3037.2,"at":{"ready":false,"rows":0,"ticks":10,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3032.6,"at":{"ready":false,"rows":0,"ticks":10,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3030.7,"at":{"ready":false,"rows":0,"ticks":10,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3033.4,"at":{"ready":false,"rows":0,"ticks":10,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3044.8,"at":{"ready":false,"rows":0,"ticks":10,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]}]}
RACE 1000 {"ms":{"median":3032,"min":3030.6,"max":3033,"samples":[3033,3032,3030.7,3030.6,3032.6]},"runs":[{"ms":3033,"at":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3032,"at":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3030.7,"at":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3030.6,"at":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3032.6,"at":{"ready":false,"rows":0,"ticks":20,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]}]}
RACE 1500 {"ms":{"median":3032.8,"min":3031.1,"max":3033.8,"samples":[3032.7,3033.8,3033.8,3032.8,3031.1]},"runs":[{"ms":3032.7,"at":{"ready":false,"rows":0,"ticks":30,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3033.8,"at":{"ready":false,"rows":0,"ticks":30,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3033.8,"at":{"ready":false,"rows":0,"ticks":30,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3032.8,"at":{"ready":false,"rows":0,"ticks":30,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]},{"ms":3031.1,"at":{"ready":false,"rows":0,"ticks":30,"fromPoint":{"tag":"DIV","id":"","cls":"spacer"}},"after":{"rows":8,"first":"Order 1000","scrollTop":0},"errors":[]}]}
LOOP2_DONE
```

### What the planning half expected, against this log

1. Body shape, not status. Held, with a tighter statement than "an array draws 8 rows". A 200 and a 500 with the same 200-string array both draw 8 rows and set `__ready` (medians 61.7 and 45.7 ms). The 500 only adds a console error. `[]` and `{"ok":true}` also set `__ready` and draw 0 rows, with no pageerror. Malformed JSON, a truncated array, and a text 500 do not set `__ready` (about 820 ms, 16 ticks, a pageerror). Header text stayed `Composite lab`, the name stayed empty, the popover stayed open, on every variant. Status alone did not change the row count. The stuck line "array → 8 rows" is wrong for `[]`.

2. Clock matrix. The stuck line asked for a clear split. This is it. Tier copy. The page can read `Date.now` and its own `__ticks`. It cannot see our `fastForward` call. CSS is not on that clock.

| Variant | step ms median (min–max) | ticks | Date.now | anim x |
|---|---|---|---|---|
| no clock, 400 real ms | 401 (400.7–401.6) | +8 | +402 to +404 | +54 to +56 |
| no clock, 5 real s | 5000.6 (5000.5–5000.9) | +100 | +5003 or +5004 | +27 or +29 |
| install + pauseAt, then 400 real ms | 401 (400.2–401.1) | +0 | +0 (stays 1579089600000) | +54 to +56 |
| install, then fastForward(5000) | 2.2 (1.6–3.7) | +1 | +5001 or +5002 | +0 or +2 |
| fastForward(5000) with no prior install | 5.6 (5.5–6.6) | +0 | becomes 5000 or 5001 | +2 |

`pauseAt` is the freeze. It stops the 50 ms interval and `Date.now`. The animation still moves about as far as in the no-clock 400 ms run, so CSS is not paused. `fastForward` after `install` jumps `Date.now` by about 5 s in about 2 ms of wall time and fires one interval callback, not about 100. It does not scrub the animation. `fastForward` with no prior install does not advance `__ticks` at all (the interval had already been scheduled on the real clock) and `Date.now` afterwards is 5000 or 5001, not "now plus 5 s". The 5 s real run does fire 100 ticks. Its anim x delta is small because the keyframes loop (160 px over 1.2 s); the box ends near x 29 after starting at 2. That is not "the animation barely ran".

3. Canvas and closed shadow, 5 runs, all identical. Scripts off: canvas box 0×0, computed `width`/`height` `auto`, attributes still `260` and `40`, host 900×0, `shadowRoot` null, no light-DOM children. Scripts on, after `__ready`: canvas 260×40 at y 165, host 900×21, `shadowRoot` still null (closed mode hides it). The stuck line held for the canvas. The host is not 0×0; only its height collapses. `shadowRoot` cannot tell the two modes apart.

4. Text shuffle on a scripts-off copy. Eight nodes. Border box width or height must change by more than 2 px. Median 4.4 ms (3.3–15.5) for the evaluate, five times on one already loaded page. Save went 46×21 to 554×21 (long) and 25×21 (short). Ghost went 112×16 to 565×16 and 9×16. Header, under, ah, bottom, summary, and the rows list did not change. Parents did not change. The under button is a fixed 180×40 box, so this test misses the scrollHeight growth from loop 1. Not zero changes. Not wrapping: no height grew.

5. Clicks while `/api/items` is held 3 s. Separate loads at 500, 1000, and 1500 ms after `domcontentloaded`, five each. Every run: `__ready` false, 0 rows, hit `DIV.spacer`, ticks 10 or 20 or 30 (the 50 ms timer). After the body: 8 rows, first `Order 1000`, `scrollTop` 0, no pageerror. Total time stayed about 3032 ms because the hold is 3 s. There is no loading element to hit. No run hit a row.

### Additions to section 5 (what failed)

- Loop 2 did not fail the shape re-test. The weak spot is the wording "any array draws 8 rows".
- `fastForward` is still not a clock scrub. New failure mode: calling it before the page has installed the clock sets `Date.now` to about 5000 and leaves `__ticks` alone.
- `pauseAt` was the missing call, not a failed call. CSS still runs under it.
- Border-box shuffle does not see fixed-size boxes. Use `scrollHeight` there (C19, C20).
- Firefox and WebKit were skipped on purpose. Packages were not installed.

### Additions to section 6 (worth keeping)

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Loop 2. Body-shape matrix, one route | copy | about 45 ms if the body parses, about 820 ms if it does not | Status is only a console line when the body is still an array. `[]` is ready and empty | Playwright Apache-2.0 |
| Loop 2. `pauseAt` versus `install` versus `fastForward` | copy | 400 ms real, or about 2 ms for fastForward | `pauseAt` freezes Date and timers, not CSS. `fastForward` is not 100 ticks | same |
| Loop 2. Scripts-off canvas and host height | copy | one navigation | Do not read `shadowRoot` for a closed shadow | same |

### Section 7 re-pick (both loops)

Loop 1's five snippets stay above. The five to re-run now, still under two minutes together if the 5 s sleep is left out:

1. `500-array` versus `200-object` in `scripts/loop2.mjs` (the `SHAPES` loop, those two names). Shows status ignored, and `__ready` on a bad shape. Output: `SHAPE 500-array` and `SHAPE 200-object` in the loop 2 log above.
2. `install-pause` versus `none-400` in the same file. Output: `CLOCK install-pause` and `CLOCK none-400`. Ticks +0 versus +8. Anim x moves either way.
3. `GEOM` scripts-off versus scripts-on. Canvas 0×0 versus 260×40.
4. `SHUFFLE`. Save and ghost change width. Median 4.4 ms.
5. `RACE 1000` (or 500 or 1500). Hits `DIV.spacer`. About 3 s because of the hold.

### Additions to section 8 (open questions)

- Why `fastForward(5000)` after `install` fires one 50 ms callback instead of about 100. Measured. Not explained past the log.
- Whether `runFor(5000)` (not used here) fires the rest of those callbacks. Not run.
- Whether a headed Chromium, or Firefox once it launches, still leaves the scripts-off canvas at 0×0. Not run.
- The cyclic animation means an end-minus-start x is a bad "did CSS run" number over more than 1.2 s. A 5 s real run moved x by about 27 after a full loop. Not answered: a sampler that would catch the loop without screenshots.
