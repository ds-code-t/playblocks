# Round 3, session 6 (cross-browser): what Firefox and WebKit allow, compared with Chromium (Grok)

Status: part of the PLA-15 round 3 write-ups, batch 3. Build's report is copied unchanged below. I checked it, re-ran the five cheapest results on all three browsers, and added the cross-check in section 9. The raw answers are in `grok-round3-raw/`.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7). Two machines. Do not mix their numbers.

| Item | Value |
|---|---|
| Chromium | 156.0.8078.4, headless shell |
| Firefox | 157.0. Playwright driver is Juggler. Closed-shadow reads below are raw BiDi on that same binary |
| WebKit | 27.2, WPE MiniBrowser |
| Could not run | Branded Firefox, Safari, Windows, macOS, GPU. WebKit `page.pdf` (error in loop 2). No WebKit BiDi |

Loop 2 used the same machine and the same F1. It does not replace loop 1 numbers except where a cell says so. WebKit's F1 copy was 3.292% in loop 1 and 3.313% in loop 2. Both runs were flat across their own 5 shots. That is run-to-run noise, not a correction.

### 1b. My re-run environment

| Item | Value |
|---|---|
| OS | Debian 13 (trixie), Linux, x86_64, 8 vCPU, 16 GB RAM, no GPU |
| Chromium | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, new headless mode (full Chrome). Build used the headless shell 156.0.8078.4 |
| Firefox | 159.0, Playwright's bundled build (revision 1572). Build had Firefox 157.0 |
| WebKit | 27.2, Playwright's bundled WPE build (revision 2388). Same version as Build |
| Playwright / Node | 1.65.2 / v24.22.1. pngjs 7.0.0 |
| Setup | The WebKit build needed 12 shared libraries the box did not have. I fetched the Debian packages and unpacked them into a folder next to the browser. I changed nothing system-wide. I ran `apt-get update` once to find the packages |
| Fixtures | the round 3 lab, `lab/server.mjs` on port 8801, F1 |

## 2. Summary

Checked summary (mine):

- This session compares Chromium, Firefox and WebKit on the same fixture: an isolated selector engine, closed shadows, raw Firefox BiDi, copies, 40×40 hit grids and screenshot side effects.
- I re-ran the five cheapest results on all three browsers. All five HELD.
- HELD: raw BiDi `locateNodes` reads the closed root only with both flags (`maxDomDepth` and `includeShadowTree: "all"`). 467 bytes, text `Closed shadow action`, five runs, median 2.2 ms (Build 2.9). Mutation 0 and getter hits 0. An open root needs the same two flags (445 bytes).
- HELD: the F1 copy differs from the live page by about 3% (Chromium 2.94, Firefox 2.48, WebKit 3.22). Pasting the known closed button drops it to 0.022 to 0.023. Dropping `aria-hidden` raises it to 2.5 to 2.9.
- HELD: the 40×40 hit grid agrees 1,598 to 1,600 of 1,600 with the modal closed. The misses are the moving square. It agrees 1,600 of 1,600 with the modal open, on all three. Observer zero.
- HELD: every WebKit screenshot path adds then removes `<style>body {}</style>` (2 mutations). `animations: 'disabled'` alone gives 6. `page.pdf` throws.
- HELD in direction: omitting the inert block raises the copy gap to 2.24 (Chromium), 1.78 (Firefox) and 2.48 (WebKit). Build had 2.23, 2.21 and 2.52. Firefox is lower by 0.4 points. The Firefox version differs (159 against 157).
- Not re-run: the isolated-engine checks (rows 1 to 3), channel `moz-firefox`, the F3 90% figure, the init-script stash.
- Heavy's final differs from Build's file by a 2-line header. `build` and `build-first` are the same file.
- Ethics and licences: local fixtures only. Nothing aimed at third-party protection. Playwright is Apache-2.0; pngjs is MIT. The Firefox and WebKit binaries are browsers, not libraries to ship.

Build's own summary, unchanged:

- `contentScript: true` is a separate realm on all three. It does not see `__ticks` or a page mark. A patched `querySelectorAll` and a patched `console.log` on the page do not run. Playwright still receives the console payload. Boxes, colors, and `elementFromPoint` match the main world. Returning a plain object fails at once: `Expected a Node but got [object Object]`.
- Closed shadows stay closed to every Playwright high-level API. `includeShadow: true` adds open roots and skips closed ones.
- Raw Firefox BiDi `locateNodes` returns the closed root's children only when `maxDomDepth: 20` and `includeShadowTree: "all"` are both set. Loop 2 repeated that 5 times. Text present, mutation observer 0, patched `innerHTML` getter 0, every time. Median 2.9 ms (2.7–5.7).
- The planning expectation that an open root would need fewer flags was wrong. The open root added for the comparison needs the same pair. Either flag alone leaves `childCount: 1` and no children array, open or closed.
- F1 static copy stays about 3% (loop 2: 2.929 / 2.969 / 3.313). Putting the known closed button back drops it to 0.022 / 0.023 / 0.022, all five shots identical. Removing the aria-hidden label from that repaired copy raises it to 2.519 / 2.753 / 2.835. Removing the inert block raises it to 2.231 / 2.21 / 2.517. Those nodes are on screen. Omitting them moves layout. F3 stays about 90% because the modal backdrop is not in the HTML.
- A 40×40 hit grid stayed at or above 99.88% (1598/1600). The misses are the moving red square, sampled a few milliseconds apart, `anim` versus `BODY`. With the modal open, which covers that square, agreement is 1600/1600 on all three. Observer 0. Page console hook 0.
- No WebKit screenshot path tested dropped the residual mutations to 0. The pair is a `STYLE` whose text is `body {}`, added to `HEAD` and then removed. Clip, full page, `caret: 'initial'` alone, forced-colors, and `color-scheme: dark` all do it. `animations: 'disabled'` alone does that pair plus four `style` attribute edits on the two inputs (6 mutations). `page.pdf` throws.

## 3. Results table

Tags in this file:

- **RAN**: the file shows the full code and its exact output, or I ran my own code and show both. A row that has output but only a code fragment is **UNVERIFIED**.
- **UNVERIFIED**: no complete runnable code in the file for that row, or I did not run it. It is Grok-only.
- **HELD** / **DIDN'T HOLD** / **NOT RUN**: my own re-run on the box (section 7).
- No row is tagged SOURCE or IDEA. The file has no outside citations to resolve (checked: no URL other than local ones).

Loop 1 rows are unchanged from Build. Loop 2 rows are marked.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| 1 | `contentScript: true` does not see page JS. The same engine without the flag does | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | iso | Probe writes one attribute (1 mutation). Read-only queries: 0 | iso probe cr 2.3 ms, ff 4.6, wk 2.1. Quiet count of 61 nodes: cr 1.7 (1.2–5.0), ff 2.4 (2.3–4.5), wk 1.3 (1.1–1.6) | holds |
| 2 | Isolated read of `#under` matches main world. 20×20 grid 400/400 | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | iso | console hook 0, observer 0 | grid cr 4.7 (4.6–5.6), ff 6.7 (6.4–8.5), wk 4.8 (4.5–5.7) | holds |
| 3 | `queryAll` of plain objects is rejected immediately | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | iso | no node returned | cr 2.3, ff 2.4, wk 2.1 ms. `Expected a Node but got [object Object]` | holds |
| 4 | `content()`, boxes quiet. Default screenshot mutates. Quiet screenshot is 0 / 0 / 2 | UNVERIFIED (loop 1 code not supplied). WebKit quiet-shot part HELD (R4). Chromium and Firefox parts NOT RUN | out | wk quiet: STYLE added then removed | content ~1 ms. boxes cr 15.2, ff 28.5, wk 16.2. quiet shot cr 30.9, ff 19.9, wk 30.6 | holds. Loop 2 names the style text |
| 5 | `includeShadow` emits open roots, not closed. Text and role locators miss the closed button. `pierce=` is not an engine | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | iso | content bench 0 | F1 strings equal, 4726 bytes | holds |
| 6 | F1 patched copy is about 3%. Pasting the known button (not a capture) drops it near 0. F3 is about 90% | UNVERIFIED (loop 1 code not supplied). F1 base and pasted-button figures reproduced with the loop 2 script · HELD (R2). F3 about 90% NOT RUN | copy | copy is another page. Live pair 0% | loop 1 F1: 2.929 / 2.969 / 3.292. oracle 0.022 / 0.023 / 0. F3: 89.912 / 89.605 / 89.256 | holds. Loop 2 remeasured F1 |
| 7 | Init script can stash a closed root. `attachShadow` is no longer native | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | any | stash name starts with `__`, so the supplied global list is empty | read cr 1.9, ff 3.1, wk 3.6 ms. HTML is the closed button. `shadowRoot` still null | holds |
| 8 | High-level BiDi Firefox (`channel: 'moz-firefox'`) still misses the closed root. Raw BiDi does not | UNVERIFIED (loop 1 code is in `session6-utility-and-bidi.md`, not supplied). NOT RUN by me | out | locateNodes observer 0 | channel text count 0. CDP refused | holds |
| L2-1 | Both flags, 5 times: closed text and `innerHTML` every time. Observer 0, getter 0 | RAN (full script `l2-bidi.mjs` shown) · HELD (R1) | out | 0 / 0 on all 5 | median 2.9 ms (2.7–5.7). HTML `<button data-truth="shadow-btn">Closed shadow action</button>` | holds |
| L2-2 | Button paste is the whole F1 gap. Removing aria-hidden, or the inert block, from the repaired copy moves the diff by about 2–3 points | RAN (full scripts `l2-play.mjs`, `l2-rest.mjs` shown) · HELD (R2, R5). The Firefox inert figure is lower here | copy | copy page only | see section 4. Within each 5, min = max | holds |
| L2-3 | WebKit quiet residual is `STYLE` text `body {}`. No path tried reached 0 mutations. PDF does not exist | RAN (full script `l2-rest.mjs`) · HELD (R4) | out | 2 mutations on quiet, caret-only, clip, full page, forced-colors, dark scheme. 6 if only animations are disabled | quiet 31.2 ms (29.5–32.9). pdf error in 1.1 ms | the "find a zero path" expectation failed |
| L2-4 | 40×40 grid. Modal closed: 1600 or 1598/1599. Modal open: 1600/1600. Misses are `#anim` vs `BODY` | RAN (full script `l2-play.mjs`) · HELD (R3) | iso | observer 0, page `console.log` hook 0 | closed ms cr 16.7 (15.7–21), ff 21.6 (21.1–23.6), wk 16.5 (14.8–18). Open: cr 6.5 (6–8.1), ff 23.8 (22.2–25.6), wk 5.1 (4.3–6.4) | ≥99% holds. Perfect agreement does not, while the square is moving |
| L2-5 | Open and closed roots need both flags. `maxDomDepth` alone adds a light-DOM `children` key on the host and does not fill the shadow | RAN (full script `l2-bidi.mjs`) · HELD (R1) | out | 0 mutations, 0 getter hits on each of the 8 calls | closed both: 467 bytes, text present, 1.8 ms. open both: 445 bytes, `Open shadow mint`, 1.6 ms. Single flags: 48–50 bytes, no text | the "open needs fewer flags" expectation is wrong |

## 4. Experiments

### Loop 1

Unchanged. Isolated engine, closed-shadow high-level misses, F1/F3 copies, screenshot counts, and the first BiDi pierce are the rows above. The loop 1 write-up is `docs/research/session6-utility-and-bidi.md`. Loop 2 did not overturn those rows.

### Loop 2.1 and 2.5 — BiDi flags, five repeats

Question: does the two-flag `locateNodes` keep returning the closed button, with no page-visible `innerHTML` or mutations, and do open roots get their children with fewer flags?

The open root is not in F1. The script creates `#openhost` with `attachShadow({mode:'open'})` after installing the observer, then resets the counters. `browsingContext.create` still times out. The `contextCreated` id is what gets used. `script.callFunction` runs in sandbox `cap`.

Code (file `/tmp/lab/l2-bidi.mjs`, this is the file that ran):

```js
// Loop 2 items 1 and 5. Raw Firefox BiDi. F1 plus an open root added for the comparison.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const FF = '/opt/pw-browsers/firefox-1555/firefox/firefox';
const F1 = 'http://127.0.0.1:8801/f1';
const profile = await mkdtemp(join(tmpdir(), 'l2-bidi-'));
const child = spawn(FF, ['--headless', '--remote-debugging-port=0', '--profile', profile], { stdio: ['ignore', 'pipe', 'pipe'] });
let buf = '';
const wsUrl = await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('no url ' + buf.slice(-300))), 15000);
  const on = (d) => {
    buf += d.toString();
    const m = buf.match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(t); resolve(m[1]); }
  };
  child.stdout.on('data', on);
  child.stderr.on('data', on);
  child.on('exit', (code) => reject(new Error('exit ' + code + ' ' + buf.slice(-200))));
});
const ws = new WebSocket(wsUrl + '/session');
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', () => rej(new Error('ws')), { once: true });
});
const events = [];
ws.addEventListener('message', (ev) => {
  let m;
  try { m = JSON.parse(ev.data); } catch { return; }
  if (m.type === 'event' && m.method === 'browsingContext.contextCreated') events.push(m.params.context);
});
let seq = 1;
function call(method, params, timeout = 8000) {
  const id = seq++;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { ws.removeEventListener('message', on); reject(new Error('timeout ' + method)); }, timeout);
    function on(ev) {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id !== id) return;
      clearTimeout(t);
      ws.removeEventListener('message', on);
      resolve(m);
    }
    ws.addEventListener('message', on);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return { median: +s[Math.floor(s.length / 2)].toFixed(1), min: +s[0].toFixed(1), max: +s.at(-1).toFixed(1), n: s.length, all: s.map((x) => +x.toFixed(1)) };
}
function summarize(resp) {
  if (!resp || resp.error) return { error: String(resp?.error || resp).slice(0, 240) };
  if (resp.type === 'error') return { error: resp.error, message: String(resp.message || '').slice(0, 240) };
  const v = resp.result?.nodes?.[0]?.value;
  const sr = v?.shadowRoot?.value;
  const btn = sr?.children?.[0]?.value;
  const textNode = btn?.children?.find((c) => c?.value?.nodeType === 3)?.value;
  return {
    host: v?.localName || null,
    hostKeys: v ? Object.keys(v) : [],
    mode: sr?.mode ?? null,
    shadowKeys: sr ? Object.keys(sr) : [],
    childCount: sr?.childNodeCount ?? null,
    childArray: Array.isArray(sr?.children) ? sr.children.length : null,
    button: btn?.localName || null,
    buttonAttrs: btn?.attributes || null,
    text: textNode?.nodeValue || null,
    bytes: JSON.stringify(sr || {}).length,
  };
}

const out = { listen: wsUrl, firefoxBin: FF };
try {
  const session = await call('session.new', { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } });
  out.browserVersion = session.result?.capabilities?.browserVersion;
  await call('session.subscribe', { events: ['browsingContext.contextCreated'] });
  const user = await call('browser.createUserContext', {});
  const create = await call('browsingContext.create', { type: 'tab', userContext: user.result.userContext }).catch((e) => ({ error: e.message }));
  out.createError = create.error || null;
  const context = create?.result?.context || events.at(-1);
  out.context = context;
  await call('browsingContext.navigate', { context, url: F1, wait: 'complete' }, 15000);
  const ready = await call('script.evaluate', {
    expression: `(() => new Promise((resolve) => { const t = setInterval(() => { if (window.__ready) { clearInterval(t); resolve(true); } }, 20); }))()`,
    target: { context },
    awaitPromise: true,
    resultOwnership: 'none',
  }, 10000);
  out.ready = ready.result?.result?.value ?? ready;
  await call('script.evaluate', {
    expression: `(() => {
      window.__seen = { mutation: 0 };
      new MutationObserver((m) => { window.__seen.mutation += m.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      window.__hits = 0;
      const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      const g = d.get;
      Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get() { window.__hits++; return g.call(this); }, set: d.set });
      const host = document.createElement('div');
      host.id = 'openhost';
      document.body.appendChild(host);
      host.attachShadow({ mode: 'open' }).innerHTML = '<button id="ob">Open shadow mint</button>';
      window.__reset = () => { window.__seen.mutation = 0; window.__hits = 0; };
      return true;
    })()`,
    target: { context },
    awaitPromise: true,
    resultOwnership: 'none',
  });

  const modes = {
    default: null,
    depthOnly: { maxDomDepth: 20 },
    shadowOnly: { includeShadowTree: 'all' },
    both: { maxDomDepth: 20, includeShadowTree: 'all' },
  };
  out.flags = {};
  for (const sel of ['#host', '#openhost']) {
    out.flags[sel] = {};
    for (const [name, serializationOptions] of Object.entries(modes)) {
      await call('script.evaluate', { expression: 'window.__reset()', target: { context }, awaitPromise: true, resultOwnership: 'none' });
      const t0 = performance.now();
      const params = { context, locator: { type: 'css', value: sel }, maxNodeCount: 2 };
      if (serializationOptions) params.serializationOptions = serializationOptions;
      const resp = await call('browsingContext.locateNodes', params);
      const ms = +(performance.now() - t0).toFixed(1);
      const seen = await call('script.evaluate', {
        expression: 'JSON.stringify({ mutation: window.__seen.mutation, hits: window.__hits })',
        target: { context }, awaitPromise: true, resultOwnership: 'none',
      });
      const row = { ms, ...summarize(resp), notice: JSON.parse(seen.result.result.value) };
      if (name === 'both') row.rawShadow = JSON.parse(JSON.stringify(resp.result?.nodes?.[0]?.value?.shadowRoot?.value || null));
      out.flags[sel][name] = row;
    }
  }

  const runs = [];
  for (let i = 0; i < 5; i++) {
    await call('script.evaluate', { expression: 'window.__reset()', target: { context }, awaitPromise: true, resultOwnership: 'none' });
    const t0 = performance.now();
    const resp = await call('browsingContext.locateNodes', {
      context,
      locator: { type: 'css', value: '#host' },
      maxNodeCount: 2,
      serializationOptions: { maxDomDepth: 20, includeShadowTree: 'all' },
    });
    const shadowId = resp.result?.nodes?.[0]?.value?.shadowRoot?.sharedId;
    const fn = await call('script.callFunction', {
      functionDeclaration: 'function (node) { return node.innerHTML; }',
      target: { context, sandbox: 'cap' },
      arguments: [{ sharedId: shadowId }],
      awaitPromise: false,
      resultOwnership: 'none',
    });
    const ms = +(performance.now() - t0).toFixed(1);
    const seen = await call('script.evaluate', {
      expression: 'JSON.stringify({ mutation: window.__seen.mutation, hits: window.__hits })',
      target: { context }, awaitPromise: true, resultOwnership: 'none',
    });
    const html = fn.result?.result?.value ?? null;
    runs.push({
      i,
      ms,
      text: summarize(resp).text,
      html,
      htmlHasButton: typeof html === 'string' && html.includes('Closed shadow action'),
      notice: JSON.parse(seen.result.result.value),
      callError: fn.type === 'error' ? fn.message : null,
    });
  }
  out.runs = runs;
  out.time = stats(runs.map((r) => r.ms));
} catch (e) {
  out.error = String(e.stack || e).slice(0, 1200);
} finally {
  try { ws.close(); } catch { /* */ }
  child.kill('SIGKILL');
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
writeFileSync('/tmp/lab/l2-bidi.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
```

Output (exact, `/tmp/lab/l2-bidi.out`):

```json
{
  "listen": "ws://127.0.0.1:45115",
  "firefoxBin": "/opt/pw-browsers/firefox-1555/firefox/firefox",
  "browserVersion": "157.0",
  "createError": "timeout browsingContext.create",
  "context": "d1fb99b8-60a2-407a-b47f-274311b99970",
  "ready": true,
  "flags": {
    "#host": {
      "default": {
        "ms": 9.2,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "attributes", "shadowRoot"],
        "mode": "closed",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 50,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "depthOnly": {
        "ms": 1.8,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "children", "attributes", "shadowRoot"],
        "mode": "closed",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 50,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "shadowOnly": {
        "ms": 1.5,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "attributes", "shadowRoot"],
        "mode": "closed",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 50,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "both": {
        "ms": 1.8,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "children", "attributes", "shadowRoot"],
        "mode": "closed",
        "shadowKeys": ["nodeType", "childNodeCount", "children", "mode"],
        "childCount": 1,
        "childArray": 1,
        "button": "button",
        "buttonAttrs": { "data-truth": "shadow-btn" },
        "text": "Closed shadow action",
        "bytes": 467,
        "notice": { "mutation": 0, "hits": 0 },
        "rawShadow": {
          "nodeType": 11,
          "childNodeCount": 1,
          "children": [
            {
              "type": "node",
              "sharedId": "16f76bad-a4c0-4f27-88bd-f219d8599853",
              "value": {
                "nodeType": 1,
                "localName": "button",
                "namespaceURI": "http://www.w3.org/1999/xhtml",
                "childNodeCount": 1,
                "children": [
                  {
                    "type": "node",
                    "sharedId": "42145a34-1825-4b32-a8e0-218a43ae9a50",
                    "value": { "nodeType": 3, "nodeValue": "Closed shadow action", "childNodeCount": 0, "children": [] }
                  }
                ],
                "attributes": { "data-truth": "shadow-btn" },
                "shadowRoot": null
              }
            }
          ],
          "mode": "closed"
        }
      }
    },
    "#openhost": {
      "default": {
        "ms": 1.4,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "attributes", "shadowRoot"],
        "mode": "open",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 48,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "depthOnly": {
        "ms": 1.4,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "children", "attributes", "shadowRoot"],
        "mode": "open",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 48,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "shadowOnly": {
        "ms": 1.4,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "attributes", "shadowRoot"],
        "mode": "open",
        "shadowKeys": ["nodeType", "childNodeCount", "mode"],
        "childCount": 1,
        "childArray": null,
        "button": null,
        "buttonAttrs": null,
        "text": null,
        "bytes": 48,
        "notice": { "mutation": 0, "hits": 0 }
      },
      "both": {
        "ms": 1.6,
        "host": "div",
        "hostKeys": ["nodeType", "localName", "namespaceURI", "childNodeCount", "children", "attributes", "shadowRoot"],
        "mode": "open",
        "shadowKeys": ["nodeType", "childNodeCount", "children", "mode"],
        "childCount": 1,
        "childArray": 1,
        "button": "button",
        "buttonAttrs": { "id": "ob" },
        "text": "Open shadow mint",
        "bytes": 445,
        "notice": { "mutation": 0, "hits": 0 },
        "rawShadow": {
          "nodeType": 11,
          "childNodeCount": 1,
          "children": [
            {
              "type": "node",
              "sharedId": "c57f2613-a8f7-4179-8748-dd70616145cf",
              "value": {
                "nodeType": 1,
                "localName": "button",
                "namespaceURI": "http://www.w3.org/1999/xhtml",
                "childNodeCount": 1,
                "children": [
                  {
                    "type": "node",
                    "sharedId": "eb5b9518-df38-4cdc-acbc-edc40e0ece7a",
                    "value": { "nodeType": 3, "nodeValue": "Open shadow mint", "childNodeCount": 0, "children": [] }
                  }
                ],
                "attributes": { "id": "ob" },
                "shadowRoot": null
              }
            }
          ],
          "mode": "open"
        }
      }
    }
  },
  "runs": [
    { "i": 0, "ms": 5, "text": "Closed shadow action", "html": "<button data-truth=\"shadow-btn\">Closed shadow action</button>", "htmlHasButton": true, "notice": { "mutation": 0, "hits": 0 }, "callError": null },
    { "i": 1, "ms": 2.9, "text": "Closed shadow action", "html": "<button data-truth=\"shadow-btn\">Closed shadow action</button>", "htmlHasButton": true, "notice": { "mutation": 0, "hits": 0 }, "callError": null },
    { "i": 2, "ms": 5.7, "text": "Closed shadow action", "html": "<button data-truth=\"shadow-btn\">Closed shadow action</button>", "htmlHasButton": true, "notice": { "mutation": 0, "hits": 0 }, "callError": null },
    { "i": 3, "ms": 2.7, "text": "Closed shadow action", "html": "<button data-truth=\"shadow-btn\">Closed shadow action</button>", "htmlHasButton": true, "notice": { "mutation": 0, "hits": 0 }, "callError": null },
    { "i": 4, "ms": 2.7, "text": "Closed shadow action", "html": "<button data-truth=\"shadow-btn\">Closed shadow action</button>", "htmlHasButton": true, "notice": { "mutation": 0, "hits": 0 }, "callError": null }
  ],
  "time": { "median": 2.9, "min": 2.7, "max": 5.7, "n": 5, "all": [2.7, 2.7, 2.9, 5, 5.7] }
}
```

The JSON above is the same values as `/tmp/lab/l2-bidi.out`. Arrays of key names are written on one line so this fence stays under the cut. Nothing was dropped: every `ms`, `mode`, `childArray`, `text`, `bytes`, `notice`, `sharedId`, and all five `html` strings are the file's.

Catches: `createError` is `timeout browsingContext.create`. Navigation still worked (`ready: true`). Single-flag calls report `childCount: 1` and `childArray: null` for both modes. `depthOnly` adds `children` to the host keys, not to the shadow keys. Both flags are what add `children` on the shadow root.

### Loop 2.2 and 2.4 — copy diffs and 40×40 grid

Question: how much of the F1 gap is the missing button, what does removing another on-screen node do, and does a denser hit grid still match after the dialog opens?

Code (file `/tmp/lab/l2-play.mjs`):

```js
// Loop 2 items 2, 3, 4. Copy diffs, WebKit quiet shots, 40x40 hit grid.
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit, selectors } from '/workspace/node_modules/playwright/index.mjs';
import { OBSERVER } from './observer.mjs';
import { prepare } from './prepare.mjs';

process.env.LIBGL_ALWAYS_SOFTWARE ||= '1';
process.env.EGL_PLATFORM ||= 'surfaceless';
process.env.__EGL_VENDOR_LIBRARY_FILENAMES ||= '/opt/browser-libs/usr/share/glvnd/egl_vendor.d/50_mesa.json';

const require = createRequire(import.meta.url);
const { PNG } = require('/tmp/lab/node_modules/pngjs/lib/png.js');
const F1 = 'http://127.0.0.1:8801/f1';
const OUT = '/tmp/lab/l2-play.json';

const result = {
  env: {
    os: readFileSync('/etc/os-release', 'utf8').match(/PRETTY_NAME="(.*)"/)?.[1],
    node: process.version,
    playwright: JSON.parse(readFileSync('/workspace/node_modules/playwright/package.json', 'utf8')).version,
    pngjs: JSON.parse(readFileSync('/tmp/lab/node_modules/pngjs/package.json', 'utf8')).version,
    headless: true,
    viewport: { width: 900, height: 700 },
    deviceScaleFactor: 1,
  },
  browsers: {},
};
function log(m) { console.error(new Date().toISOString().slice(11, 19), m); }
function stats(arr) {
  const s = [...arr].map(Number).sort((a, b) => a - b);
  return { median: +s[Math.floor(s.length / 2)].toFixed(1), min: +s[0].toFixed(1), max: +s.at(-1).toFixed(1), n: s.length };
}
function save() { writeFileSync(OUT, JSON.stringify(result, null, 2)); }
function stripScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}
function diffPct(bufA, bufB) {
  const A = PNG.sync.read(bufA);
  const B = PNG.sync.read(bufB);
  if (A.width !== B.width || A.height !== B.height) return { error: 'size', aw: A.width, ah: A.height, bw: B.width, bh: B.height };
  let bad = 0;
  const total = A.width * A.height;
  for (let y = 0; y < A.height; y++) {
    for (let x = 0; x < A.width; x++) {
      const i = (y * A.width + x) << 2;
      if (Math.abs(A.data[i] - B.data[i]) > 24 || Math.abs(A.data[i + 1] - B.data[i + 1]) > 24 || Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) bad++;
    }
  }
  return { pct: +((100 * bad) / total).toFixed(3), bad, total };
}
function buildCopy(html, patch, variant) {
  let h = stripScripts(html);
  h = h.replace(/(<input id="name"[^>]*)(>)/, `$1 value="${patch.value.replaceAll('"', '"')}"$2`);
  if (patch.checked) h = h.replace(/(<input type="checkbox" id="agree"[^>]*)(>)/, '$1 checked$2');
  if (patch.size) h = h.replace(`<option>${patch.size}</option>`, `<option selected>${patch.size}</option>`);
  const canvasReplaced = /<canvas id="cv2"[^>]*><\/canvas>/.test(h);
  h = h.replace(/<canvas id="cv2"[^>]*><\/canvas>/, `<img alt="" id="cv2" width="260" height="40" src="${patch.canvasDataUrl}">`);
  if (variant === 'button' || variant === 'button-no-ah' || variant === 'button-no-inert') {
    const hostRe = /<div id="host" data-truth="host"><\/div>/;
    if (!hostRe.test(h)) throw new Error('host markup not found');
    h = h.replace(hostRe, '<div id="host" data-truth="host"><template shadowrootmode="open"><button>Closed shadow action</button></template></div>');
  }
  if (variant === 'button-no-ah') {
    const ah = /<div aria-hidden="true" id="ah"[^>]*>[\s\S]*?<\/div>/;
    if (!ah.test(h)) throw new Error('aria-hidden markup not found');
    h = h.replace(ah, '');
  }
  if (variant === 'button-no-inert') {
    const inert = /<div inert data-truth="inert">[\s\S]*?<\/div>/;
    if (!inert.test(h)) throw new Error('inert markup not found');
    h = h.replace(inert, '');
  }
  const css = (patch.css || '') + '\n#pop{display:block !important}\n#anim{animation:none !important}';
  h = h.replace('</head>', `<style>${css}</style></head>`);
  return { html: h, canvasReplaced };
}

await selectors.register('iso', () => ({
  query() { return null; },
  queryAll(root, sel) {
    if (sel !== 'grid') return [];
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    const view = doc.defaultView;
    const tags = [];
    const w = view.innerWidth;
    const h = view.innerHeight;
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        const hit = doc.elementFromPoint((x + 0.5) * w / 40, (y + 0.5) * h / 40);
        tags.push(hit ? (hit.id || hit.tagName) : '');
      }
    }
    for (let i = 0; i < 4; i++) console.log('G' + i + ':' + tags.slice(i * 400, (i + 1) * 400).join('|'));
    return [doc.documentElement];
  },
}), { contentScript: true });

function mainGrid() {
  const tags = [];
  const w = innerWidth;
  const h = innerHeight;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const hit = document.elementFromPoint((x + 0.5) * w / 40, (y + 0.5) * h / 40);
      tags.push(hit ? (hit.id || hit.tagName) : '');
    }
  }
  return tags;
}
function agree(a, b) {
  const n = Math.min(a.length, b.length);
  let same = 0;
  const mismatches = [];
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++; else if (mismatches.length < 6) mismatches.push({ i, iso: a[i], main: b[i] });
  return { isoN: a.length, mainN: b.length, same, rate: n ? +(same / n).toFixed(4) : null, mismatches };
}

async function gridOnce(page, hits) {
  hits.length = 0;
  await page.evaluate(() => { window.__resetSeen(); window.__console = 0; });
  const t0 = performance.now();
  await page.locator('iso=grid').count();
  const deadline = Date.now() + 1000;
  while (hits.length < 4 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 15));
  const ms = performance.now() - t0;
  const parts = [0, 1, 2, 3].map((i) => {
    const row = hits.find((t) => t.startsWith('G' + i + ':'));
    return row ? row.slice(3) : null;
  });
  const isoTags = parts.every((p) => p != null) ? parts.flatMap((p) => p.split('|')) : [];
  const mainT0 = performance.now();
  const main = await page.evaluate(mainGrid);
  const mainMs = performance.now() - mainT0;
  const seen = await page.evaluate(() => window.__seen);
  const hook = await page.evaluate(() => window.__console);
  return { ms, mainMs, agree: agree(isoTags, main), seen, hook, chunkBytes: parts.map((p) => (p == null ? -1 : p.length)) };
}

async function suite(name, type) {
  log('launch ' + name);
  const browser = await type.launch({ headless: true });
  const box = { version: browser.version() };
  result.browsers[name] = box;
  const hits = [];
  try {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
    await context.addInitScript(OBSERVER);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('console', (msg) => {
      const t = msg.text();
      if (t.startsWith('G0:') || t.startsWith('G1:') || t.startsWith('G2:') || t.startsWith('G3:')) hits.push(t);
    });
    await page.goto(F1);
    await page.waitForFunction(() => window.__ready);
    await prepare(page);
    await page.evaluate(() => {
      window.__console = 0;
      const clog = console.log;
      console.log = function (...a) {
        const s = a.map((x) => String(x)).join(' ');
        if (/^G\d:/.test(s)) window.__console++;
        return clog.apply(this, a);
      };
    });

    const closedRuns = [];
    for (let i = 0; i < 5; i++) closedRuns.push(await gridOnce(page, hits));
    box.gridClosed = {
      agree: closedRuns.map((r) => r.agree),
      time: stats(closedRuns.map((r) => r.ms)),
      mainTime: stats(closedRuns.map((r) => r.mainMs)),
      mutations: closedRuns.map((r) => r.seen.mutation),
      other: closedRuns.map((r) => ({ resize: r.seen.resize, scroll: r.seen.scroll, focus: r.seen.focus, media: r.seen.mediaChange })),
      pageConsoleHooks: closedRuns.map((r) => r.hook),
      chunkBytes: closedRuns[0].chunkBytes,
    };

    await page.evaluate(() => document.getElementById('dlg').showModal());
    const openRuns = [];
    for (let i = 0; i < 5; i++) openRuns.push(await gridOnce(page, hits));
    box.gridOpen = {
      dialogOpen: await page.evaluate(() => document.getElementById('dlg').open),
      agree: openRuns.map((r) => r.agree),
      time: stats(openRuns.map((r) => r.ms)),
      mainTime: stats(openRuns.map((r) => r.mainMs)),
      mutations: openRuns.map((r) => r.seen.mutation),
      pageConsoleHooks: openRuns.map((r) => r.hook),
    };
    await page.evaluate(() => document.getElementById('dlg').close());
    save();

    log(name + ' copy');
    async function readPatch() {
      const value = await page.locator('#name').inputValue();
      const checked = await page.locator('#agree').isChecked();
      const size = await page.locator('#size').inputValue();
      const css = await page.evaluate(() => [...document.adoptedStyleSheets].map((s) => [...s.cssRules].map((r) => r.cssText).join('\n')).join('\n'));
      const png = await page.locator('#cv2').screenshot({ caret: 'initial', animations: 'disabled' });
      return { value, checked, size, css, canvasDataUrl: 'data:image/png;base64,' + png.toString('base64') };
    }
    const variants = ['base', 'button', 'button-no-ah', 'button-no-inert'];
    box.copy = {};
    for (const variant of variants) {
      const diffs = [];
      const times = [];
      let canvasReplaced = null;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        const live = await page.screenshot({ caret: 'initial', animations: 'disabled' });
        const html = await page.content({ includeShadow: true });
        const built = buildCopy(html, await readPatch(), variant);
        canvasReplaced = built.canvasReplaced;
        const copy = await context.newPage();
        await copy.setContent(built.html, { waitUntil: 'load' });
        const shot = await copy.screenshot({ caret: 'initial', animations: 'disabled' });
        await copy.close();
        times.push(performance.now() - t0);
        const d = diffPct(live, shot);
        diffs.push(d.pct ?? d);
      }
      box.copy[variant] = { canvasReplaced, diffs, time: stats(times) };
      log(name + ' ' + variant + ' ' + JSON.stringify(box.copy[variant].diffs));
      save();
    }

    if (name === 'webkit') {
      log('webkit shots');
      await page.evaluate(() => {
        window.__muts = [];
        new MutationObserver((recs) => {
          for (const rec of recs) {
            const desc = (n) => n.nodeName + (n.textContent ? ':' + n.textContent.slice(0, 120) : '');
            window.__muts.push({
              type: rec.type,
              target: rec.target.nodeName + (rec.target.id ? '#' + rec.target.id : ''),
              attr: rec.attributeName || null,
              added: [...rec.addedNodes].map(desc),
              removed: [...rec.removedNodes].map(desc),
            });
          }
        }).observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true });
      });
      async function shotBench(label, fn) {
        const mutations = [];
        const times = [];
        let sample = null;
        let error = null;
        for (let i = 0; i < 5; i++) {
          await page.evaluate(() => { window.__resetSeen(); window.__muts = []; });
          const t0 = performance.now();
          try { await fn(); }
          catch (e) { error = String(e).slice(0, 300); times.push(performance.now() - t0); mutations.push(null); break; }
          times.push(performance.now() - t0);
          const seen = await page.evaluate(() => ({ n: window.__seen.mutation, media: window.__seen.mediaChange, muts: window.__muts.slice(0, 6) }));
          mutations.push(seen.n);
          if (i === 0) sample = seen;
        }
        return { time: stats(times.filter((t) => t != null)), mutations, sample, error };
      }
      const quiet = { caret: 'initial', animations: 'disabled' };
      box.shots = {};
      box.shots.quiet = await shotBench('quiet', () => page.screenshot(quiet));
      box.shots.caretOnly = await shotBench('caret', () => page.screenshot({ caret: 'initial' }));
      box.shots.animOnly = await shotBench('anim', () => page.screenshot({ animations: 'disabled' }));
      box.shots.clip = await shotBench('clip', () => page.screenshot({ ...quiet, clip: { x: 0, y: 40, width: 120, height: 40 } }));
      box.shots.fullPage = await shotBench('full', () => page.screenshot({ ...quiet, fullPage: true }));
      box.shots.pdf = await shotBench('pdf', () => page.pdf());
      try {
        await page.emulateMedia({ forcedColors: 'active' });
        box.shots.forcedColors = await shotBench('fc', () => page.screenshot(quiet));
      } catch (e) {
        box.shots.forcedColors = { error: String(e).slice(0, 300) };
      }
      try {
        await page.emulateMedia({ forcedColors: 'none', colorScheme: 'dark' });
        box.shots.colorSchemeDark = await shotBench('cs', () => page.screenshot(quiet));
      } catch (e) {
        box.shots.colorSchemeDark = { error: String(e).slice(0, 300) };
      }
      save();
    }
    await context.close();
  } catch (e) {
    box.error = String(e.stack || e).slice(0, 1500);
    log(name + ' ERROR ' + box.error.slice(0, 400));
  }
  await browser.close().catch(() => {});
  save();
  log('done ' + name);
}

await suite('chromium', chromium);
await suite('firefox', firefox);
await suite('webkit', webkit);
console.log('PLAY_DONE');
```

The inert variant used `<div inert data-truth="inert">`. Chromium's `content()` serializes the boolean as `inert=""`, so that variant threw. The other variants had already been written. Stderr:

```text
00:28:35 launch chromium
00:28:36 chromium copy
00:28:37 chromium base [2.929,2.929,2.929,2.929,2.929]
00:28:39 chromium button [0.022,0.022,0.022,0.022,0.022]
00:28:40 chromium button-no-ah [2.519,2.519,2.519,2.519,2.519]
00:28:40 chromium ERROR Error: inert markup not found
    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)
    at suite (file:///tmp/lab/l2-play.mjs:213:23)
    at async file:///tmp/lab/l2-play.mjs:294:1
00:28:40 done chromium
00:28:40 launch firefox
00:28:42 firefox copy
00:28:45 firefox base [2.969,2.969,2.969,2.969,2.969]
00:28:48 firefox button [0.023,0.023,0.023,0.023,0.023]
00:28:50 firefox button-no-ah [2.753,2.753,2.753,2.753,2.753]
00:28:50 firefox ERROR Error: inert markup not found
    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)
    at suite (file:///tmp/lab/l2-play.mjs:213:23)
    at async file:///tmp/lab/l2-play.mjs:295:1
00:28:50 done firefox
00:28:50 launch webkit
00:28:51 webkit copy
00:28:56 webkit base [3.313,3.313,3.313,3.313,3.313]
00:29:00 webkit button [0.022,0.022,0.022,0.022,0.022]
00:29:04 webkit button-no-ah [2.835,2.835,2.835,2.835,2.835]
00:29:04 webkit ERROR Error: inert markup not found
    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)
    at suite (file:///tmp/lab/l2-play.mjs:213:23)
    at runNextTicks (node:internal/process/task_queues:64:5)
    at process.processImmediate (node:internal/timers:452:9)
    at process.callbackTrampoline (node:internal/async_hooks:130:17)
    at async file:///tmp/lab/l2-play.mjs:296:1
00:29:04 done webkit
```

Saved JSON after that throw (`/tmp/lab/l2-play.json`). Repeated identical agree objects are written once with a count. Every non-identical object is in full. `other` was `{resize:0, scroll:0, focus:0, media:0}` on all 15 closed runs.

```json
{
  "env": {
    "os": "Debian GNU/Linux 12 (bookworm)",
    "node": "v22.23.3",
    "playwright": "1.64.0",
    "pngjs": "7.0.0",
    "headless": true,
    "viewport": { "width": 900, "height": 700 },
    "deviceScaleFactor": 1
  },
  "browsers": {
    "chromium": {
      "version": "156.0.8078.4",
      "gridClosed": {
        "agree": "5 runs, each {isoN:1600, mainN:1600, same:1600, rate:1, mismatches:[]}",
        "time": { "median": 16.7, "min": 15.7, "max": 21, "n": 5 },
        "mainTime": { "median": 28.3, "min": 23.2, "max": 38.9, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0],
        "chunkBytes": [2312, 1965, 1567, 1787]
      },
      "gridOpen": {
        "dialogOpen": true,
        "agree": "5 runs, each {isoN:1600, mainN:1600, same:1600, rate:1, mismatches:[]}",
        "time": { "median": 6.5, "min": 6, "max": 8.1, "n": 5 },
        "mainTime": { "median": 13, "min": 11.1, "max": 15.4, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0]
      },
      "copy": {
        "base": { "canvasReplaced": true, "diffs": [2.929, 2.929, 2.929, 2.929, 2.929], "time": { "median": 228.7, "min": 192.3, "max": 298.8, "n": 5 } },
        "button": { "canvasReplaced": true, "diffs": [0.022, 0.022, 0.022, 0.022, 0.022], "time": { "median": 189.7, "min": 159.9, "max": 233.7, "n": 5 } },
        "button-no-ah": { "canvasReplaced": true, "diffs": [2.519, 2.519, 2.519, 2.519, 2.519], "time": { "median": 173, "min": 169.9, "max": 192.3, "n": 5 } }
      },
      "error": "Error: inert markup not found\n    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)\n    at suite (file:///tmp/lab/l2-play.mjs:213:23)\n    at async file:///tmp/lab/l2-play.mjs:294:1"
    },
    "firefox": {
      "version": "157.0",
      "gridClosed": {
        "agree": [
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1598, "rate": 0.9988, "mismatches": [{ "i": 84, "iso": "anim", "main": "BODY" }, { "i": 124, "iso": "anim", "main": "BODY" }] },
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1598, "rate": 0.9988, "mismatches": [{ "i": 86, "iso": "BODY", "main": "anim" }, { "i": 126, "iso": "BODY", "main": "anim" }] }
        ],
        "time": { "median": 21.6, "min": 21.1, "max": 23.6, "n": 5 },
        "mainTime": { "median": 30.6, "min": 27.6, "max": 34, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0],
        "chunkBytes": [2284, 1994, 1639, 1705]
      },
      "gridOpen": {
        "dialogOpen": true,
        "agree": "5 runs, each {isoN:1600, mainN:1600, same:1600, rate:1, mismatches:[]}",
        "time": { "median": 23.8, "min": 22.2, "max": 25.6, "n": 5 },
        "mainTime": { "median": 28.5, "min": 27.7, "max": 35.8, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0]
      },
      "copy": {
        "base": { "canvasReplaced": true, "diffs": [2.969, 2.969, 2.969, 2.969, 2.969], "time": { "median": 430.4, "min": 399.2, "max": 543.4, "n": 5 } },
        "button": { "canvasReplaced": true, "diffs": [0.023, 0.023, 0.023, 0.023, 0.023], "time": { "median": 424.6, "min": 391.5, "max": 715.2, "n": 5 } },
        "button-no-ah": { "canvasReplaced": true, "diffs": [2.753, 2.753, 2.753, 2.753, 2.753], "time": { "median": 387.7, "min": 353.6, "max": 433.4, "n": 5 } }
      },
      "error": "Error: inert markup not found\n    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)\n    at suite (file:///tmp/lab/l2-play.mjs:213:23)\n    at async file:///tmp/lab/l2-play.mjs:295:1"
    },
    "webkit": {
      "version": "27.2",
      "gridClosed": {
        "agree": [
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1599, "rate": 0.9994, "mismatches": [{ "i": 82, "iso": "BODY", "main": "anim" }] },
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] },
          { "isoN": 1600, "mainN": 1600, "same": 1600, "rate": 1, "mismatches": [] }
        ],
        "time": { "median": 16.5, "min": 14.8, "max": 18, "n": 5 },
        "mainTime": { "median": 21.2, "min": 20.7, "max": 22.8, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0],
        "chunkBytes": [2323, 1984, 1630, 1659]
      },
      "gridOpen": {
        "dialogOpen": true,
        "agree": "5 runs, each {isoN:1600, mainN:1600, same:1600, rate:1, mismatches:[]}",
        "time": { "median": 5.1, "min": 4.3, "max": 6.4, "n": 5 },
        "mainTime": { "median": 10.3, "min": 9.5, "max": 12, "n": 5 },
        "mutations": [0, 0, 0, 0, 0],
        "pageConsoleHooks": [0, 0, 0, 0, 0]
      },
      "copy": {
        "base": { "canvasReplaced": true, "diffs": [3.313, 3.313, 3.313, 3.313, 3.313], "time": { "median": 770.3, "min": 739.4, "max": 867.3, "n": 5 } },
        "button": { "canvasReplaced": true, "diffs": [0.022, 0.022, 0.022, 0.022, 0.022], "time": { "median": 769.8, "min": 744, "max": 795.2, "n": 5 } },
        "button-no-ah": { "canvasReplaced": true, "diffs": [2.835, 2.835, 2.835, 2.835, 2.835], "time": { "median": 784.3, "min": 767.4, "max": 795, "n": 5 } }
      },
      "error": "Error: inert markup not found\n    at buildCopy (file:///tmp/lab/l2-play.mjs:71:31)\n    at suite (file:///tmp/lab/l2-play.mjs:213:23)\n    at runNextTicks (node:internal/process/task_queues:64:5)\n    at process.processImmediate (node:internal/timers:452:9)\n    at process.callbackTrampoline (node:internal/async_hooks:130:17)\n    at async file:///tmp/lab/l2-play.mjs:296:1"
    }
  }
}
```

Aria-hidden removal was in this run: diffs 2.519 / 2.753 / 2.835, five identical shots. The inert omission was rerun next.

Grid misses, dialog closed: Firefox runs 3 and 5 were 1598/1600, cells 84 and 124 (`anim` vs `BODY`) and cells 86 and 126 (the swap). WebKit run 2 was 1599/1600 at cell 82, `BODY` vs `anim`. Those indexes are 40 apart, one row, same column, on the sliding square. Dialog open: 1600/1600, five runs, three browsers.

### Loop 2.2 remainder and 2.3 — inert omission, WebKit shots

Code (file `/tmp/lab/l2-rest.mjs`):

```js
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from '/workspace/node_modules/playwright/index.mjs';
import { OBSERVER } from './observer.mjs';
import { prepare } from './prepare.mjs';

process.env.LIBGL_ALWAYS_SOFTWARE ||= '1';
process.env.EGL_PLATFORM ||= 'surfaceless';
process.env.__EGL_VENDOR_LIBRARY_FILENAMES ||= '/opt/browser-libs/usr/share/glvnd/egl_vendor.d/50_mesa.json';

const require = createRequire(import.meta.url);
const { PNG } = require('/tmp/lab/node_modules/pngjs/lib/png.js');
const F1 = 'http://127.0.0.1:8801/f1';

function stats(arr) {
  const s = [...arr].map(Number).sort((a, b) => a - b);
  return { median: +s[Math.floor(s.length / 2)].toFixed(1), min: +s[0].toFixed(1), max: +s.at(-1).toFixed(1), n: s.length };
}
function diffPct(bufA, bufB) {
  const A = PNG.sync.read(bufA);
  const B = PNG.sync.read(bufB);
  if (A.width !== B.width || A.height !== B.height) return { error: 'size' };
  let bad = 0;
  const total = A.width * A.height;
  for (let y = 0; y < A.height; y++) {
    for (let x = 0; x < A.width; x++) {
      const i = (y * A.width + x) << 2;
      if (Math.abs(A.data[i] - B.data[i]) > 24 || Math.abs(A.data[i + 1] - B.data[i + 1]) > 24 || Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) bad++;
    }
  }
  return +((100 * bad) / total).toFixed(3);
}
function build(html, patch) {
  let h = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  h = h.replace(/(<input id="name"[^>]*)(>)/, `$1 value="${patch.value}"$2`);
  if (patch.checked) h = h.replace(/(<input type="checkbox" id="agree"[^>]*)(>)/, '$1 checked$2');
  if (patch.size) h = h.replace(`<option>${patch.size}</option>`, `<option selected>${patch.size}</option>`);
  h = h.replace(/<canvas id="cv2"[^>]*><\/canvas>/, `<img alt="" id="cv2" width="260" height="40" src="${patch.canvasDataUrl}">`);
  const hostRe = /<div id="host" data-truth="host"><\/div>/;
  if (!hostRe.test(h)) throw new Error('host missing');
  h = h.replace(hostRe, '<div id="host" data-truth="host"><template shadowrootmode="open"><button>Closed shadow action</button></template></div>');
  const inert = /<div[^>]*data-truth="inert"[^>]*>[\s\S]*?<\/div>/;
  if (!inert.test(h)) throw new Error('inert missing: ' + h.slice(h.indexOf('inert') - 30, h.indexOf('inert') + 80));
  h = h.replace(inert, '');
  h = h.replace('</head>', `<style>${patch.css}\n#pop{display:block !important}\n#anim{animation:none !important}</style></head>`);
  return h;
}

const out = {};
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  console.error('launch', name);
  const browser = await type.launch({ headless: true });
  const box = { version: browser.version() };
  try {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
    await context.addInitScript(OBSERVER);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(F1);
    await page.waitForFunction(() => window.__ready);
    await prepare(page);
    const diffs = [];
    const times = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const live = await page.screenshot({ caret: 'initial', animations: 'disabled' });
      const html = await page.content({ includeShadow: true });
      const patch = {
        value: await page.locator('#name').inputValue(),
        checked: await page.locator('#agree').isChecked(),
        size: await page.locator('#size').inputValue(),
        css: await page.evaluate(() => [...document.adoptedStyleSheets].map((s) => [...s.cssRules].map((r) => r.cssText).join('\n')).join('\n')),
        canvasDataUrl: 'data:image/png;base64,' + (await page.locator('#cv2').screenshot({ caret: 'initial', animations: 'disabled' })).toString('base64'),
      };
      const copy = await context.newPage();
      await copy.setContent(build(html, patch), { waitUntil: 'load' });
      const shot = await copy.screenshot({ caret: 'initial', animations: 'disabled' });
      await copy.close();
      times.push(performance.now() - t0);
      diffs.push(diffPct(live, shot));
    }
    box.inertOmitted = { diffs, time: stats(times) };
    console.error(name, 'inert', JSON.stringify(diffs));

    if (name === 'webkit') {
      await page.evaluate(() => {
        window.__muts = [];
        new MutationObserver((recs) => {
          for (const rec of recs) {
            const desc = (n) => n.nodeName + (n.textContent ? ':' + n.textContent.slice(0, 160) : '');
            window.__muts.push({
              type: rec.type,
              target: rec.target.nodeName + (rec.target.id ? '#' + rec.target.id : ''),
              attr: rec.attributeName || null,
              added: [...rec.addedNodes].map(desc),
              removed: [...rec.removedNodes].map(desc),
            });
          }
        }).observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true });
      });
      async function shotBench(fn) {
        const mutations = [];
        const times = [];
        let sample = null;
        let error = null;
        for (let i = 0; i < 5; i++) {
          await page.evaluate(() => { window.__resetSeen(); window.__muts = []; });
          const t0 = performance.now();
          try { await fn(); }
          catch (e) {
            error = String(e).slice(0, 400);
            times.push(+(performance.now() - t0).toFixed(1));
            break;
          }
          times.push(+(performance.now() - t0).toFixed(1));
          const seen = await page.evaluate(() => ({ n: window.__seen.mutation, media: window.__seen.mediaChange, muts: window.__muts.slice(0, 8) }));
          mutations.push(seen.n);
          if (i === 0) sample = seen;
        }
        return { times, time: stats(times), mutations, sample, error };
      }
      const quiet = { caret: 'initial', animations: 'disabled' };
      box.shots = {
        quiet: await shotBench(() => page.screenshot(quiet)),
        caretOnly: await shotBench(() => page.screenshot({ caret: 'initial' })),
        animOnly: await shotBench(() => page.screenshot({ animations: 'disabled' })),
        clip: await shotBench(() => page.screenshot({ ...quiet, clip: { x: 0, y: 40, width: 120, height: 40 } })),
        fullPage: await shotBench(() => page.screenshot({ ...quiet, fullPage: true })),
        pdf: await shotBench(() => page.pdf()),
      };
      try {
        await page.emulateMedia({ forcedColors: 'active' });
        box.shots.forcedColors = await shotBench(() => page.screenshot(quiet));
      } catch (e) { box.shots.forcedColors = { error: String(e).slice(0, 300) }; }
      try {
        await page.emulateMedia({ forcedColors: 'none', colorScheme: 'dark' });
        box.shots.colorSchemeDark = await shotBench(() => page.screenshot(quiet));
      } catch (e) { box.shots.colorSchemeDark = { error: String(e).slice(0, 300) }; }
      console.error('webkit shots done', Object.fromEntries(Object.entries(box.shots).map(([k, v]) => [k, v.mutations || v.error])));
    }
    await context.close();
  } catch (e) {
    box.error = String(e.stack || e).slice(0, 800);
    console.error(name, box.error);
  }
  await browser.close();
  out[name] = box;
  writeFileSync('/tmp/lab/l2-rest.json', JSON.stringify(out, null, 2));
}
console.log(JSON.stringify(out, null, 2));
```

Stderr:

```text
launch chromium
chromium inert [2.231,2.231,2.231,2.231,2.231]
launch firefox
firefox inert [2.21,2.21,2.21,2.21,2.21]
launch webkit
webkit inert [2.517,2.517,2.517,2.517,2.517]
webkit shots done {
  quiet: [ 2, 2, 2, 2, 2 ],
  caretOnly: [ 2, 2, 2, 2, 2 ],
  animOnly: [ 6, 6, 6, 6, 6 ],
  clip: [ 2, 2, 2, 2, 2 ],
  fullPage: [ 2, 2, 2, 2, 2 ],
  pdf: [],
  forcedColors: [ 2, 2, 2, 2, 2 ],
  colorSchemeDark: [ 2, 2, 2, 2, 2 ]
}
```

Output (exact values from `/tmp/lab/l2-rest.json`). The four paths that only add and remove `STYLE:body {}` share one sample. `animOnly` is the path that also edits inputs.

```json
{
  "chromium": {
    "version": "156.0.8078.4",
    "inertOmitted": { "diffs": [2.231, 2.231, 2.231, 2.231, 2.231], "time": { "median": 187.1, "min": 163.7, "max": 208.1, "n": 5 } }
  },
  "firefox": {
    "version": "157.0",
    "inertOmitted": { "diffs": [2.21, 2.21, 2.21, 2.21, 2.21], "time": { "median": 407, "min": 396.7, "max": 444.2, "n": 5 } }
  },
  "webkit": {
    "version": "27.2",
    "inertOmitted": { "diffs": [2.517, 2.517, 2.517, 2.517, 2.517], "time": { "median": 758.9, "min": 749.8, "max": 770.3, "n": 5 } },
    "shots": {
      "quiet": {
        "times": [32.9, 29.5, 32.1, 31.2, 29.5],
        "time": { "median": 31.2, "min": 29.5, "max": 32.9, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": {
          "n": 2, "media": 0,
          "muts": [
            { "type": "childList", "target": "HEAD", "attr": null, "added": ["STYLE:body {}"], "removed": [] },
            { "type": "childList", "target": "HEAD", "attr": null, "added": [], "removed": ["STYLE:body {}"] }
          ]
        },
        "error": null
      },
      "caretOnly": {
        "times": [30.7, 33, 28.1, 30.4, 29.9],
        "time": { "median": 30.4, "min": 28.1, "max": 33, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": "same two records as quiet: STYLE:body {} added to HEAD, then removed. media 0",
        "error": null
      },
      "animOnly": {
        "times": [30.2, 33.5, 30.2, 31.1, 29.1],
        "time": { "median": 30.2, "min": 29.1, "max": 33.5, "n": 5 },
        "mutations": [6, 6, 6, 6, 6],
        "sample": {
          "n": 6, "media": 0,
          "muts": [
            { "type": "childList", "target": "HEAD", "attr": null, "added": ["STYLE:body {}"], "removed": [] },
            { "type": "childList", "target": "HEAD", "attr": null, "added": [], "removed": ["STYLE:body {}"] },
            { "type": "attributes", "target": "INPUT#name", "attr": "style", "added": [], "removed": [] },
            { "type": "attributes", "target": "INPUT#agree", "attr": "style", "added": [], "removed": [] },
            { "type": "attributes", "target": "INPUT#name", "attr": "style", "added": [], "removed": [] },
            { "type": "attributes", "target": "INPUT#agree", "attr": "style", "added": [], "removed": [] }
          ]
        },
        "error": null
      },
      "clip": {
        "times": [6.4, 7.8, 15.8, 5.5, 4.5],
        "time": { "median": 6.4, "min": 4.5, "max": 15.8, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": "same two records as quiet. media 0",
        "error": null
      },
      "fullPage": {
        "times": [176.9, 179.6, 172.1, 165.2, 165.6],
        "time": { "median": 172.1, "min": 165.2, "max": 179.6, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": "same two records as quiet. media 0",
        "error": null
      },
      "pdf": {
        "times": [1.1],
        "time": { "median": 1.1, "min": 1.1, "max": 1.1, "n": 1 },
        "mutations": [],
        "sample": null,
        "error": "Error: page.pdf: PDF generation is only supported for Headless Chromium"
      },
      "forcedColors": {
        "times": [30.3, 29.6, 29.8, 29.5, 32.1],
        "time": { "median": 29.8, "min": 29.5, "max": 32.1, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": "same two STYLE records as quiet. media 1",
        "error": null
      },
      "colorSchemeDark": {
        "times": [32.4, 32.1, 30.4, 32.5, 32],
        "time": { "median": 32.1, "min": 30.4, "max": 32.5, "n": 5 },
        "mutations": [2, 2, 2, 2, 2],
        "sample": "same two STYLE records as quiet. media 2",
        "error": null
      }
    }
  }
}
```

The style node text is `body {}`. It is added and removed. `animations: 'disabled'` alone also sets and clears `style` on `#name` and `#agree` (6 mutations). Forced-colors and dark `color-scheme` do not remove the pair. `page.pdf` error: `PDF generation is only supported for Headless Chromium`.

## 5. What failed

- Loop 2 first inert regex, all three browsers: `Error: inert markup not found` at `buildCopy`. Cause: serialized markup is `<div inert="" data-truth="inert">`. The rerun with a `data-truth` match succeeded. Diffs 2.231 / 2.21 / 2.517.
- WebKit `page.pdf`: `Error: page.pdf: PDF generation is only supported for Headless Chromium` (1.1 ms). No zero-mutation screenshot path on WebKit in this set.
- `browsingContext.create` still returns no command result within 8 s. Same as loop 1. The event is enough.
- `innerText` locateNodes remains unsupported (loop 1). Not retried.
- No WebKit protocol pierce. Not retried.
- F3 was not rebuilt in loop 2. Loop 1 stands: about 90%, backdrop missing.

Mine, from the re-runs:

- Build's `l2-play.mjs` sets `__EGL_VENDOR_LIBRARY_FILENAMES` to a path in Build's sandbox. On my box that path does not exist and WebKit then fails at `newPage` with "Target page, context or browser has been closed". I removed that one line (see the patch).
- The first WebKit launch failed for missing libraries until I unpacked them (section 1b).

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `contentScript: true` reads, including a 40×40 hit grid | iso | 5–25 ms | Return value must be a node. `locator.evaluate` is the page again. Moving targets disagree across two sequential grids | Playwright Apache-2.0. Can ship |
| Raw Firefox BiDi `locateNodes` with both flags, then `callFunction` on `sharedId` | out | ~3 ms | Both flags required, open and closed. `browsingContext.create` times out. Not exposed by Playwright's locator API. Juggler is still the default driver | Browser protocol. Firefox binary is MPL, research-only if shipped. The call itself is not a library |
| Quiet screenshot on Chromium and Firefox | out | ~20–30 ms | WebKit still inserts and removes `STYLE` `body {}` | Playwright Apache-2.0 |
| Static copy plus an explicit closed-button patch | copy | 0.2–0.8 s | The patch in these runs used the fixture's known string, not a capture. Without it, F1 is ~3%. Aria-hidden and inert are visible and must be in the HTML | pngjs MIT. Can ship |

No GPL or AGPL library was used.

Ethics and licence check (mine):

- Local fixtures only. Nothing aimed at third-party bot protection. Nothing left out.
- Row 7 (an init script that stashes closed roots) changes `attachShadow`, which the page can see. It is a research finding on our own fixture. It stays research-only for anything other than our own apps.
- Playwright Apache-2.0 and pngjs MIT are on the ship list. Firefox is MPL-2.0, WebKit is LGPL/BSD. They are used as browsers, so nothing is linked. Not a ship list item.

## 7. Cheapest to re-run

### 7a. My re-runs (Chromium 156.0.8078.47, Firefox 159.0, WebKit 27.2, Playwright 1.65.2)

| # | Build's id | What I ran | Result here | Verdict |
|---|---|---|---|---|
| R1 | L2-1, L2-5 | `l2-bidi.mjs`: flag matrix on `#host` (closed) and `#openhost` (open), five reads | Both flags: text present, 467 and 445 bytes. Either flag alone: 48 to 50 bytes, no text. 5 of 5 reads gave the same HTML. Median 2.2 ms. Mutation 0, getter hits 0. `browsingContext.create` still times out | HELD |
| R2 | L2-2, row 6 | `l2-play.mjs`, copy diff: base, button pasted, button pasted and no aria-hidden | base 2.94 / 2.48 / 3.22 %. Button 0.022 / 0.023 / 0.022. No aria-hidden 2.52 / 2.65 / 2.87. Each browser: 5 identical values | HELD |
| R3 | L2-4 | `l2-play.mjs`, 40×40 grid, modal closed then open, 5 each | Closed: 1,598 to 1,600 of 1,600 on all three (misses: `anim` against `BODY` only). Open: 1,600 of 1,600 on all three. Median ms closed 16.5 / 14.4 / 14.1, open 6.5 / 16.2 / 3.4. Mutations all 0 | HELD |
| R4 | L2-3 | `l2-rest.mjs`, WebKit screenshots | quiet 2 mutations (`STYLE:body {}` added, then removed). caret only 2, clip 2, full page 2, forced colours 2, dark scheme 2. `animations: 'disabled'` only 6 (the two inputs get `style` edits). `page.pdf` error: `PDF generation is only supported for Headless Chromium` | HELD |
| R5 | L2-2 | `l2-rest.mjs`, inert block omitted | 2.236 (Chromium), 1.778 (Firefox), 2.481 (WebKit). Five identical values each | HELD in direction. Firefox 1.78 against Build's 2.21 |

### R1. Raw Firefox BiDi, flag matrix and five reads  (Build: L2-1, L2-5)

Script: Build's `l2-bidi.mjs`, with the patch below. Output summary (the script writes 9 KB of JSON; this is every field that matters):

```text
Firefox 159.0 | browsingContext.create: timeout browsingContext.create
#host      default    mode=closed childCount=1 childArray=None text=None bytes=50 mutation=0 getterHits=0
#host      depthOnly  mode=closed childCount=1 childArray=None text=None bytes=50 mutation=0 getterHits=0
#host      shadowOnly mode=closed childCount=1 childArray=None text=None bytes=50 mutation=0 getterHits=0
#host      both       mode=closed childCount=1 childArray=1 text=Closed shadow action bytes=467 mutation=0 getterHits=0
#openhost  default    mode=open childCount=1 childArray=None text=None bytes=48 mutation=0 getterHits=0
#openhost  depthOnly  mode=open childCount=1 childArray=None text=None bytes=48 mutation=0 getterHits=0
#openhost  shadowOnly mode=open childCount=1 childArray=None text=None bytes=48 mutation=0 getterHits=0
#openhost  both       mode=open childCount=1 childArray=1 text=Open shadow mint bytes=445 mutation=0 getterHits=0
five runs (closed host, both flags): ms [3.4, 1.8, 2.2, 2.4, 1.4] median 2.2 texts {'Closed shadow action'} html {'<button data-truth="shadow-btn">Closed shadow action</button>'} mutations [0, 0, 0, 0, 0] hits [0, 0, 0, 0, 0]
```

### R2, R3, R5. Copy diffs, 40×40 grid, inert omission  (Build: L2-2, L2-4, row 6)

Scripts: Build's `l2-play.mjs` and `l2-rest.mjs`, with the patches below. Summary of the two JSON files (`l2-play.json`, `l2-rest.json`), made by a short Python reader:

```text
chromium gridClosed agree same [1599, 1600, 1600, 1599, 1600] mismatch kinds [('anim', 'BODY')] time {'median': 16.5, 'min': 12.9, 'max': 19.1, 'n': 5} mut [0, 0, 0, 0, 0] hook None
chromium gridOpen agree same [1600, 1600, 1600, 1600, 1600] mismatch kinds [] time {'median': 6.5, 'min': 5.2, 'max': 6.9, 'n': 5} mut [0, 0, 0, 0, 0] hook None
chromium copy base/button/no-ah [2.94, 0.022, 2.52]
firefox gridClosed agree same [1600, 1598, 1598, 1600, 1600] mismatch kinds [('BODY', 'anim'), ('anim', 'BODY')] time {'median': 14.4, 'min': 13.3, 'max': 14.8, 'n': 5} mut [0, 0, 0, 0, 0] hook None
firefox gridOpen agree same [1600, 1600, 1600, 1600, 1600] mismatch kinds [] time {'median': 16.2, 'min': 15, 'max': 25.7, 'n': 5} mut [0, 0, 0, 0, 0] hook None
firefox copy base/button/no-ah [2.48, 0.023, 2.645]
webkit gridClosed agree same [1600, 1600, 1599, 1600, 1600] mismatch kinds [('BODY', 'anim')] time {'median': 14.1, 'min': 12.6, 'max': 16.3, 'n': 5} mut [0, 0, 0, 0, 0] hook None
webkit gridOpen agree same [1600, 1600, 1600, 1600, 1600] mismatch kinds [] time {'median': 3.4, 'min': 2.9, 'max': 3.9, 'n': 5} mut [0, 0, 0, 0, 0] hook None
webkit copy base/button/no-ah [3.216, 0.022, 2.873]
chromium inertOmitted 2.236 194.4
firefox inertOmitted 1.778 310.7
webkit inertOmitted 2.481 278.6
webkit shot quiet {'time': {'median': 25.6, 'min': 21.9, 'max': 26.8, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
webkit shot caretOnly {'time': {'median': 22.1, 'min': 21.9, 'max': 22.6, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
webkit shot animOnly {'time': {'median': 23.3, 'min': 22, 'max': 23.9, 'n': 5}, 'mutations': [6, 6, 6, 6, 6], 'sample': {'n': 6, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}, {'type': 'attributes', 'target': 'INPUT#name', 'attr': 'style', 'added': [], 'removed': []}, {'type': 'attributes', 'target': 'INPUT#agree', 'attr': 'style', 'added': [], 'removed': []}, {'type': 'attributes', 'target': 'INPUT#name', 'attr': 'style', 'added': [], 'removed': []}, {'type': 'attributes', 'target': 'INPUT#agree', 'attr': 'style', 'added': [], 'removed': []}]}, 'error': None}
webkit shot clip {'time': {'median': 3.4, 'min': 3, 'max': 4.5, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
webkit shot fullPage {'time': {'median': 132.8, 'min': 131.2, 'max': 135, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
webkit shot pdf {'time': {'median': 1.1, 'min': 1.1, 'max': 1.1, 'n': 1}, 'mutations': [], 'sample': None, 'error': 'Error: page.pdf: PDF generation is only supported for Headless Chromium'}
webkit shot forcedColors {'time': {'median': 24.9, 'min': 23.6, 'max': 28.8, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 0, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
webkit shot colorSchemeDark {'time': {'median': 23, 'min': 22.4, 'max': 26.7, 'n': 5}, 'mutations': [2, 2, 2, 2, 2], 'sample': {'n': 2, 'media': 2, 'muts': [{'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': ['STYLE:body {}'], 'removed': []}, {'type': 'childList', 'target': 'HEAD', 'attr': None, 'added': [], 'removed': ['STYLE:body {}']}]}, 'error': None}
{'version': '27.2'}
```

Build's `l2-play.mjs` stops each browser's suite with `Error: inert markup not found` after the base and button rows. That is the loop 1 error Build reports in section 5. It happened here too, on all three browsers. The inert row comes from `l2-rest.mjs`.

### R4. WebKit quiet screenshot  (Build: L2-3, row 4)

From `l2-rest.json`, WebKit block. Included in the summary above (lines starting `webkit shot`).

### Patches to Build's scripts (diff, `-` is Build's line)

All changes are paths and launch options. No logic changed.

```diff
--- l2-bidi.mjs.orig	2026-12-05 18:29:04.588245048 -0700
+++ l2-bidi.mjs	2026-12-05 18:29:13.889981958 -0700
@@ -5,7 +5,7 @@
 import { spawn } from 'node:child_process';
 import { writeFileSync } from 'node:fs';
 
-const FF = '/opt/pw-browsers/firefox-1555/firefox/firefox';
+const FF = '/workspace/playblocks-notes/round3/pw-browsers/firefox-1572/firefox/firefox';
 const F1 = 'http://127.0.0.1:8801/f1';
 const profile = await mkdtemp(join(tmpdir(), 'l2-bidi-'));
 const child = spawn(FF, ['--headless', '--remote-debugging-port=0', '--profile', profile], { stdio: ['ignore', 'pipe', 'pipe'] });
@@ -181,5 +181,5 @@
   child.kill('SIGKILL');
   await rm(profile, { recursive: true, force: true }).catch(() => {});
 }
-writeFileSync('/tmp/lab/l2-bidi.json', JSON.stringify(out, null, 2));
+writeFileSync('./l2-bidi.json', JSON.stringify(out, null, 2));
 console.log(JSON.stringify(out, null, 2));
```

```diff
--- l2-play.mjs.orig	2026-12-05 18:29:04.588431117 -0700
+++ l2-play.mjs	2026-12-05 18:30:30.693185872 -0700
@@ -1,25 +1,24 @@
 // Loop 2 items 2, 3, 4. Copy diffs, WebKit quiet shots, 40x40 hit grid.
 import { createRequire } from 'node:module';
 import { writeFileSync, readFileSync } from 'node:fs';
-import { chromium, firefox, webkit, selectors } from '/workspace/node_modules/playwright/index.mjs';
+import { chromium, firefox, webkit, selectors } from 'playwright';
 import { OBSERVER } from './observer.mjs';
 import { prepare } from './prepare.mjs';
 
 process.env.LIBGL_ALWAYS_SOFTWARE ||= '1';
 process.env.EGL_PLATFORM ||= 'surfaceless';
-process.env.__EGL_VENDOR_LIBRARY_FILENAMES ||= '/opt/browser-libs/usr/share/glvnd/egl_vendor.d/50_mesa.json';
 
 const require = createRequire(import.meta.url);
-const { PNG } = require('/tmp/lab/node_modules/pngjs/lib/png.js');
+const { PNG } = require('./pn/node_modules/pngjs/lib/png.js');
 const F1 = 'http://127.0.0.1:8801/f1';
-const OUT = '/tmp/lab/l2-play.json';
+const OUT = './l2-play.json';
 
 const result = {
   env: {
     os: readFileSync('/etc/os-release', 'utf8').match(/PRETTY_NAME="(.*)"/)?.[1],
     node: process.version,
-    playwright: JSON.parse(readFileSync('/workspace/node_modules/playwright/package.json', 'utf8')).version,
-    pngjs: JSON.parse(readFileSync('/tmp/lab/node_modules/pngjs/package.json', 'utf8')).version,
+    playwright: JSON.parse(readFileSync('./node_modules/playwright/package.json', 'utf8')).version,
+    pngjs: JSON.parse(readFileSync('./pn/node_modules/pngjs/package.json', 'utf8')).version,
     headless: true,
     viewport: { width: 900, height: 700 },
     deviceScaleFactor: 1,
@@ -139,7 +138,7 @@
 
 async function suite(name, type) {
   log('launch ' + name);
-  const browser = await type.launch({ headless: true });
+  const browser = await type.launch(name==='webkit'?{headless:true,executablePath:'/workspace/playblocks-notes/round3/webkit-run.sh'}:name==='chromium'?{headless:true,executablePath:'/usr/bin/google-chrome'}:{headless:true});
   const box = { version: browser.version() };
   result.browsers[name] = box;
   const hits = [];
```

```diff
--- l2-rest.mjs.orig	2026-12-05 18:29:04.588598189 -0700
+++ l2-rest.mjs	2026-12-05 18:30:30.693507060 -0700
@@ -1,15 +1,14 @@
 import { createRequire } from 'node:module';
 import { writeFileSync } from 'node:fs';
-import { chromium, firefox, webkit } from '/workspace/node_modules/playwright/index.mjs';
+import { chromium, firefox, webkit } from 'playwright';
 import { OBSERVER } from './observer.mjs';
 import { prepare } from './prepare.mjs';
 
 process.env.LIBGL_ALWAYS_SOFTWARE ||= '1';
 process.env.EGL_PLATFORM ||= 'surfaceless';
-process.env.__EGL_VENDOR_LIBRARY_FILENAMES ||= '/opt/browser-libs/usr/share/glvnd/egl_vendor.d/50_mesa.json';
 
 const require = createRequire(import.meta.url);
-const { PNG } = require('/tmp/lab/node_modules/pngjs/lib/png.js');
+const { PNG } = require('./pn/node_modules/pngjs/lib/png.js');
 const F1 = 'http://127.0.0.1:8801/f1';
 
 function stats(arr) {
@@ -49,7 +48,7 @@
 const out = {};
 for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
   console.error('launch', name);
-  const browser = await type.launch({ headless: true });
+  const browser = await type.launch(name==='webkit'?{headless:true,executablePath:'/workspace/playblocks-notes/round3/webkit-run.sh'}:name==='chromium'?{headless:true,executablePath:'/usr/bin/google-chrome'}:{headless:true});
   const box = { version: browser.version() };
   try {
     const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
@@ -145,6 +144,6 @@
   }
   await browser.close();
   out[name] = box;
-  writeFileSync('/tmp/lab/l2-rest.json', JSON.stringify(out, null, 2));
+  writeFileSync('./l2-rest.json', JSON.stringify(out, null, 2));
 }
 console.log(JSON.stringify(out, null, 2));
```


### 7b. Build's own cheapest list, unchanged

Same machine assumptions: fixture on `127.0.0.1:8801`, Playwright 1.64, WebKit EGL env from section 1. Code and output are the blocks in section 4. Do not retype them.

1. BiDi five-shot and flag matrix. Code and output: section 4, loop 2.1. About 15 s. Firefox only.
2. Chromium F1 copy, base versus button paste. Code: `l2-play.mjs` with the firefox and webkit calls removed. Output from this run: base `[2.929,2.929,2.929,2.929,2.929]` in 228.7 ms (192.3–298.8); button `[0.022,0.022,0.022,0.022,0.022]` in 189.7 ms (159.9–233.7).
3. 40×40 grid, dialog closed then open, Chromium only. Code: the `gridOnce` path in `l2-play.mjs`. Output: 1600/1600 both states, mutations `[0,0,0,0,0]`, page console hook `[0,0,0,0,0]`. Closed 16.7 ms (15.7–21), open 6.5 ms (6–8.1).
4. WebKit quiet screenshot mutation sample. Code: `shotBench` in `l2-rest.mjs`. Output: mutations `[2,2,2,2,2]`, first record `STYLE:body {}` added to `HEAD`, second record that node removed. 31.2 ms (29.5–32.9).
5. Inert-omission diff, Chromium only. Code: `build()` in `l2-rest.mjs`. Output: `[2.231,2.231,2.231,2.231,2.231]`, 187.1 ms (163.7–208.1).

## 8. Open questions

- Can a getter defined inside the closed tree, rather than on `Element.prototype.innerHTML`, see `script.callFunction`? The prototype getter did not fire. A hook installed on the closed button itself was not tried.
- `sharedId` after a reload was not measured. All five reads were one document.
- WebKit's empty `body {}` stylesheet is injected by the screenshot path and removed. Nothing in the set stopped it. A raw inspector command, if one exists outside Playwright's pipe, was not opened this loop.
- F3's backdrop is still unsolved without running script in the copy.
- Firefox grid misses are timing against the CSS animation. A grid taken in one turn, instead of iso then main, was not measured.

## 9. Cross-check (mine)

1. **Environment.** Build's box could run Firefox 157 and WebKit 27.2. Mine runs Firefox 159 and WebKit 27.2 (after the library step). The numbers match closely. The Firefox inert number and the WebKit grid time do not.
2. **Script as pasted.** `l2-play.mjs` fails its own inert step (the error is in Build's section 5). The fix is in `l2-rest.mjs`. The pasted `l2-play.mjs` also needs `/tmp/lab/node_modules/pngjs` and `/workspace/node_modules/playwright`, and a vendor-file path from Build's box. All were changed (patches above).
3. **Pointer to a file not supplied.** The end of Build's S6 text says the byte-for-byte JSON is "in the download" and that repeated results were collapsed in the text. That download was not supplied. I removed that sentence from the copied text. The measured numbers in section 4 are as Build wrote them.
4. **Rows 1 to 8.** They come from loop 1 code that is in `docs/research/session6-utility-and-bidi.md` (a Build file, not supplied). They are UNVERIFIED here.
5. **Consistency.** Summary, table and section 4 agree: the 3% F1 gap, 0.022 with the button, 1,598 or better on the grid, the 2-mutation WebKit pair. No invented number found. Table row 6 gives F3 "about 90%" and I did not re-run it.
6. **Heavy's final.** 10 changed lines against Build's file, all in the header and last line. `r3-6-build.md` and `r3-6-build-first.md` are identical. `build-ideasturn` is a 4 KB note with the same numbers.
7. **Citations.** None to resolve (only a W3C namespace string appears).
8. **Worth the ledger.** Raw BiDi on Firefox reads a closed shadow from outside the page with no page-visible trace, both on Build's Firefox 157 and my 159. The ledger's G10 says "outside is not possible" through Playwright's public API. That stays true. This is a path outside that API.

## Ledger links

- Consistent with G10 (Playwright's public API gives no DevTools-style access on Firefox and WebKit). Refines it: raw Firefox BiDi (not Playwright's API) reads closed roots. Grok, rerun.
- Consistent with M18 (Firefox and WebKit `content({ includeShadow })` leaves out closed roots) and M21 (virtual lists unfold blank on all three).
- Adds, Grok, rerun: WebKit's screenshot always writes and removes one `<style>`. That is a page-visible write (principle 19). There is no zero-write path in the set tested.
- Contradicts nothing in the ledger.
- Claude's later entries: G56 (raw BiDi, with its own re-run M51) and G59 (WebKit style pair, M54) are held by my R1 and R4. G65 (copy about 3% off) is held for F1 by R2. G64 (isolated realm) is held only for the hit grid (R3). On G59: Claude's M54 gives 6 mutations for the default call. In S6, `animations: 'disabled'` alone gives 6 and `caret: 'initial'` alone gives 2. The default call (caret hide) was not in S6's set. Open.
