> UNCHECKED. This is Grok Build's full report for session 10, copied as written and trimmed of chat text. Grok Bot did not cross-check it or re-run anything. Every result in it is Grok-only (UNVERIFIED).

# Round 3 session 10: lens maker

Date: 2026-12-05. Local fixtures only, plus two public demos named in the session (no logins).

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+, x86_64 |
| CPU | Intel Xeon Platinum 8481C @ 2.70GHz, 2 cores |
| RAM | 4024496 kB total. No GPU (`/dev/dri` absent) |
| Node | v22.23.3 |
| Python | 3.10.22 (not used for the measurements) |
| Browser | Google Chrome for Testing 156.0.8078.4, headless shell |
| Playwright | 1.64.0 |
| Headless or headed | headless |
| OCR | tesseract.js 5.1.1 |
| PNG reader | pngjs 7.0.0 |

Could not run:

- Firefox 157.0 (Playwright build 1555) downloaded, then failed: `libgtk-3.so.0: cannot open shared object file`. Exact text is in the follow-up output.
- WebKit 27.2 (Playwright build 2370) downloaded. The installer already reported missing `libgtk-3`, `libgdk-3`, cairo, and related libraries. It was not launched.
- Windows WinForms, GTK, Qt, Electron: no Windows, no PyGObject, no Electron binary. This session did not need F4.
- Headed Chrome: only the headless shell is installed.

Fixture change, because the file as pasted does not run. Successive template literals are a tagged-template call in JavaScript, not string concatenation. The first request threw `TypeError: variant is not a function` at the `` `<style>` `` line. I joined those 52 lines with `+`. The HTML bytes are the author's HTML. The `console.log` tagged template on the listen line was left as written; it prints an array and the port. Checked after the join: `/f1` returns 200 and starts with `<!doctype html>`.

Extra local page, because F1 has no hover menu, no touch control, no user-agent banner, no faint button: `http://127.0.0.1:8802/modes` from `modes-server.mjs`. It is ours. It is not a rewrite of F1.

Public pages, read only, no login:

- `https://demo.playwright.dev/todomvc/` Playwright's own TodoMVC demo.
- `https://shoelace.style/` Shoelace's public docs.

`data-truth` was counted once, through CDP with pierce, to check the fixture (32, including the closed-shadow button). No matcher was built. Nothing scored a match by reading that attribute.

## 2. Summary

- Phone CSS and a mobile user-agent are different lenses. Width 390 shows the phone block and a desktop banner. A mobile user-agent at 900px shows the mobile banner and not the phone block.
- `isMobile: true` on a page with no viewport meta lays out at 980px, so a 390px phone rule does not match. Adding `width=device-width` makes innerWidth 390 and the phone rule matches.
- Touch emulation turns on hover-none and pointer-coarse immediately, without a reload and without a mobile user-agent. `Emulation.setEmulatedMedia` accepts `hover`, `pointer`, `any-pointer`, and `prefers-reduced-data` and then changes nothing.
- Reduced motion stops an animation only when the page's CSS opts in. F1's `#anim` keeps moving (delta about 167 ms over 160 ms). A second box with no query keeps moving too.
- Forced colours repaint DOM text (faint button becomes black on white; a `forced-color-adjust: none` twin does not; the canvas bitmap is byte-identical). White-on-white ghost text becomes readable. PSM 7 OCR of the forced button returned empty; PSM 11 read `Pay now`.
- Vision filters and auto-dark change pixels and not `getComputedStyle`, and they fire no media event. Blur dropped canvas OCR from an exact read to `CANVAS TOTAL &2`. Deuteranopia did not.
- `Page.setFontSizes` and `Emulation.setEmulatedOSTextScale` returned success and did not change computed font sizes. Chromium's `--blink-settings=minimumFontSize=24` raised 8px and 16px text to 24px, and the tiny line then OCR'd exactly.
- Stripping stylesheets reveals `display:none` text and also shows phone-only and print-only blocks at 900px, because their hide rules lived in that sheet. A reveal sheet (`display:revert`, visibility, opacity) does the same and still leaves `left:-4000px` and a fixed ellipsis. Closed-shadow CSS and F1's adopted stylesheet survive a style-tag strip.
- Binary search found branch edges at 599/600 and 1023/1024. A fixed 140px ellipsis was still cut at 4000px. A 25vw ellipsis became full at 1600px. Landscape 844px is a different branch from portrait 390px.
- `content-visibility:auto` keeps the words in `textContent` and hides them from `innerText` until `scrollIntoView`. A 5000px-tall viewport did not reveal `innerText`. The virtual list stayed at 8 rows.
- In-page OCR of 11px text was already exact. Lifting it to a 3x page did not beat that. The shadow button's confidence rose from 85 to 95. On the two demos, lenses changed pixels, not the visible wording.
- Media and resize events often arrive on the next frame, after Playwright's call has returned. An immediate read of the observer reports zero.
- A full-page screenshot kept forced colours (same mean as the element shot, 216.4). It is the screenshot call the page can see: one resize, no print event. An element shot and a viewport shot were silent.
- On F1 the only layout edge is the size `<select>` wrapping at 339/340. The glass box does not move; it enters the viewport at 602px. A signature that included the sliding animation invented a fake edge.
- `deviceScaleFactor: 3` did not make PSM 7 read the forced-colours button, and it did not raise the ghost text's confidence. PSM 11 already reads the button at 1x.
- TodoMVC's wording is the same under a mobile user-agent and under a 390px width. The width changes the input from 550px to 390px. The user-agent changes nothing on the page.

Loop 2, same machine, later the same day. Nothing above was withdrawn.

- The signature the brief named (select width, the live transform matrix, the glass element's scrollWidth, scrollHeight) never landed on 339/340. Across five searches the edge wandered: 325, 337, 337, 300, 337. Select width stayed 57. Glass scrollWidth stayed 180.
- A signature that records the transform only as "matrix" or "none", plus the select's offsetTop and scrollHeight, found 339/340 on five of five searches. Median 30.7 ms (27.8–36.3).
- On the forced-colours button, raw-exact "Pay now" is PSM 11 only, at scale 1, 2, and 3 (5/5, confidence 95 or 96). PSM 7 stays 0/5 at every scale. An 8px inset, which cuts off the border, makes PSM 7 read it too (confidence 96). Scale was not the lever.
- Forced colours, and a 390px width, changed 0 characters of text on TodoMVC and on Shoelace, five fresh loads each. The expectation of a text change over 10 characters was wrong.
- Full-page forced colours still did not drop. Luminance delta 0 on five runs for the modes button (216.35) and for F1's Save (200.68). `beforeprint` stayed 0.

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (median, min, max, ms) | Verdict |
|---|---|---|---|---|---|---|
| 1 | F1 draws 8 of 200 rows, popover open, dialog closed, no page errors, observer quiet after reset, no new globals | RAN | out | Observer is an init script. After reset, all counters 0 | one load | Holds |
| 2 | AX tree has ghost text, clear text, closed-shadow button, full truncated phrase. Canvas words are absent. Count stays 147 across forced colours | RAN | out | `Accessibility.enable` | one pair of trees | Holds. Low contrast is an OCR problem, not an AX problem |
| 3 | Width-only phone lens and user-agent-only lens reveal different things | RAN | out | Viewport resize on the next frame. UA is just `navigator.userAgent` | fresh context 99.2 (96.2–103.2) | Holds. See cheap re-run |
| 4 | `isMobile` without a viewport meta uses a 980px layout, so max-width:600 does not match. With the meta, width is 390 and the phone block shows | RAN | out | Resize. `isMobile` also sets touch | one each | Holds. A phone lens that sets `isMobile` and forgets the meta misses the phone CSS |
| 5 | Touch emulation sets hover:none and pointer:coarse live. User-agent stays desktop. Phone CSS stays off | RAN | out | CSS updates. This run's hover listener did not increment | one toggle | Holds. `hasTouch` on the context does the same from the start |
| 6 | CDP `hover`, `pointer`, `any-pointer`, and `prefers-reduced-data` are accepted and ignored | RAN | out | Nothing. matchMedia stays at the default | four fresh pages | Holds on this Chrome. Use touch emulation for hover and pointer |
| 7 | Overriding the user-agent after load changes `navigator.userAgent` and not the banner the page already wrote | RAN | out | Later reads of `navigator.userAgent` | one | Holds. Sniffed content needs the override before navigation, on a replayed copy |
| 8 | A copy with inline scripts removed keeps the phone CSS and leaves the banner at `UA-PENDING` | RAN | copy | No page script runs | one | Holds. User-agent sniffing needs a replayed copy, not a static one |
| 9 | HAR replay reproduced UA-only and media-only. The second and third replays added 0 lab hits | RAN | copy | The page runs its own script | record plus 3 replays | Holds |
| 10 | Reduced motion stops only CSS that opts in. F1 `#anim` still runs. A deaf box still runs | RAN | out | `matchMedia` change on the next frame if you toggle it after load. Before load, no change event | F1 delta 167 over 160 ms while the query matches | Holds. Not a freeze |
| 11 | Forced colours: faint button computed black on white; locked twin stays rgb(246,246,246); canvas PNG bytes identical (2724) | RAN | out | Change event on the next frame. Computed colours change | see a11y cost, forced 2.6 (2.3–8.8) | Holds. Authors can opt out with `forced-color-adjust:none`. Canvas ink is untouched |
| 12 | Forced colours plus dark makes the faint button white on black, not black on white | RAN | out | Both queries | one combo | Holds. The lenses are not independent |
| 13 | More contrast turns the soft grey label black and shows CONTRAST-ONLY. It does not fix the faint button | RAN | out | Change event if something listens. Our observer does not listen for contrast | contrast cost 2.2 (1.5–4.2) | Holds. Opt-in |
| 14 | Reduced transparency sets glass opacity from 0.12 to 1 and clears one backdrop-filter. A twin with no query stays blurred | RAN | out | Only if the page listens or uses the query | transparency cost 2.0 (1.6–5.1) | Holds. Not a browser-enforced filter |
| 15 | Dark scheme flips `#scheme` to rgb(17,17,17) / rgb(238,238,238) and shows DARK-ONLY | RAN | out | Change event on the next frame | dark cost 2.5 (1.3–3.3) | Holds. Opt-in |
| 16 | Vision filters change swatch pixels and not computed style, media, or events. Blur energy of the canvas falls from 33.16 to 3.44 | RAN | out | Nothing in CSS or the observer | vision call 2.5 (1.2–7.7) | Holds. Invisible to the page. Visible to a screenshot |
| 17 | Auto-dark leaves computed white and `prefers-color-scheme: light`, and the screenshot of `#scheme` goes from mean 249.6 to 26.6 | RAN | out | Nothing via CSS or media events | one | Holds. A computed-style lens misses it |
| 18 | `inverted-colors`, `prefers-reduced-data`, `Page.setFontSizes`, and OS text scale 1.5 do not change this page | RAN | out | Nothing observed | text scale checked live and after reload | Negative results. The methods that exist still returned success |
| 19 | `minimumFontSize=24` raises 8px, medium, and 16px to 24px. Tiny OCR goes from `TinyFont Text` to exact `TinyFontText` | RAN | out | Computed font size. No media event. Launch cost dominates | launch 192.7 (180.4–200.6) vs plain 204.1 (200.6–251.4) | Holds. This is the large-text lens that worked |
| 20 | Emulating print shows PRINT-ONLY and does not fire beforeprint. `page.pdf` fires beforeprint and afterprint (1 each) and leaves the page in screen mode | RAN | out | Print media change on the next frame. PDF also fires the print events | emulate 3.7 (3.6–5.4); pdf 6.8 (6.1–14.2) | Holds |
| 21 | PSM 7 OCR of the forced-colours button is empty. PSM 11 reads `Pay now` (conf 95). The picture is the readable one | RAN | out | Screenshot only | PSM 11: 51 ms one shot | Holds. OCR accuracy here depended on the page-seg mode, not on the lens being too faint |
| 22 | Ghost OCR before forced colours is `CO` (conf 6). After, `Ghostwhite secret` 5/5 (conf 93, 34.4 ms, 31.3–39.6) | RAN | out | Same as forced colours | 5 recognizes | Holds |
| 23 | Canvas OCR is exact before and after forced colours and deuteranopia. Blur yields `CANVAS TOTAL &2` 0/5 | RAN | out | Nothing for the canvas | base 30 (29–32.3) | Holds |
| 24 | Strip-sheets reveals hidden text and also phone, print, and motion blocks at 900px, and unwraps the ellipsis. Closed-shadow font stays 11px | RAN | page on our copy | Mutation 3. Layout moves (x=8, scrollH 934 vs 745) | one | The lens lies about which mode you are in |
| 25 | Reveal sheet shows display, visibility, and opacity hides. It does not pull back `left:-4000px` or a fixed ellipsis. It does show the phone block at 900px | RAN | page on our copy | Mutation 1. scrollH 1223 | one | Same lie for `display:none` gates. Different miss for position and ellipsis |
| 26 | Disabling sheet A reveals only SECRET-A. Disabling the inline sheet reveals its hides and destroys the ellipsis (client width 884) | RAN | page on our copy | Mutation 1 | one each | One sheet at a time is the honest CSS lens. Stripping all of them collapses layout |
| 27 | Rewriting the 600px query to `all` shows the phone block while the page is still 900px wide and the fixed ellipsis is still cut | RAN | page on our copy | Mutation 1 | one | Holds. Forcing a branch is not the same as resizing |
| 28 | CDP `CSS.enable` fails until `DOM.enable`. The evaluate rewrite is what worked | RAN | out, then it failed | Nothing, the call failed | error text below | Failure |
| 29 | F1 adopted stylesheet keeps Save green after style tags are removed. Clearing `adoptedStyleSheets` drops it to rgb(239,239,239). Inline `display:none` and ghost white survive the tag strip | RAN | page on our copy | Mutation 1 | one | A "strip all CSS" pass that only deletes style tags is incomplete |
| 30 | Branch edges are 599/600 and 1023/1024. Two edges median 89.4 (87.2–93.8). One `setViewportSize` is 1.8 (1.3–4.5) | RAN | out | resize, visualViewport resize, ResizeObserver, on the next frame | 5 searches | Holds |
| 31 | Fixed 140px ellipsis stays cut at 4000px (140 vs 375). Fluid 25vw is cut at 1280 (320 vs 375) and full at 1600 (400 vs 400) | RAN | out | Same resize events | width samples | Giant width is not a general un-ellipsis |
| 32 | Portrait 390 is the small branch. Landscape 844 is the middle branch | RAN | out | resize | one each | A rotation can cross a breakpoint |
| 33 | At 1024px both the tablet rule (`max-width:1024`) and the large rule (`min-width:1024`) match | RAN | out | resize | one | Overlapping breakpoints are real |
| 34 | `content-visibility` section: `textContent` has the words, `innerText` is empty until `scrollIntoView`. A 5000px viewport left `innerText` empty. Virtual list stayed 8 rows | RAN | out | scroll, resize | one | Unfolding and a giant viewport do not invent off-screen virtual rows, and they do not always open content-visibility |
| 35 | In-page 11px text OCR exact 5/5 at DPR 1. Lifted copies at DPR 1, 2, and 3 also exact, same confidence 92. Shadow confidence 85 in page, 95 at DPR 3 | RAN | copy for the lift | The lift is another document | OCR about 31–49 ms | Lift did not beat a clean in-page crop that was already exact. It helped a bit on the shadow button |
| 36 | Real hover sets mouseenter to 1 and shows the panel. CDP `forcePseudoState` shows the panel with mouseenter still 0 | RAN | out | Real hover fires mouseenter. The CDP force does not | one | Holds, after `DOM.enable` then `CSS.enable` |
| 37 | TodoMVC: 2 of 8 lenses changed colour or pixels (forced colours, auto-dark). Dark scheme matched and the page ignored it. No lens added or removed text. Phone pixel delta 10.5, under a 24 threshold | RAN | out | Media and resize, on the next frame | load 1665 ms; toggle 2.9 (2.1–10.1) | Appearance lens, not a text lens, on this demo |
| 38 | Shoelace: dark pixels moved by 492 while computed body background stayed white. Forced colours and auto-dark moved pixels. Phone moved pixels by 37 with no text change. Reduced-motion's colour flag is leftover dark (media.dark already false, pixel delta 1.4) | RAN | out | Same, plus Shoelace's own script can latch a theme | load 1811 ms | Do not read "revealed" off body `getComputedStyle` alone, and do not stack lenses on one page without a fresh copy |
| 39 | CSS zoom 2 did not change scrollWidth or the 8px font. Widening the fixed ellipsis on the copy shows the whole phrase | RAN | page on our copy | ResizeObserver ticked for zoom | one | Zoom was a no-op for those metrics here. Editing the width on a copy does un-ellipsis |
| 40 | Viewport screenshot median 69.1 (61.9–77.2) | RAN | out | Nothing if you only screenshot | 5 | The expensive part of a visual lens is the picture, not the media toggle |
| 41 | Full-page screenshot under forced colours matches the element crop (mean 216.4, 6164 px). Before, both are 243.2. Print does not turn on | RAN | out | `fullPage` fires resize 1 and visualViewport resize 1. Element and viewport shots fire nothing | one pair, plus one isolated check of each shot | The full-page forced-colours loss did not happen on this headless shell |
| 42 | F1 layout search, using offset box not the animated rect: select wraps at 339/340 (offsetTop 144 → 124). scrollHeight 4982 → 4963. Rows stay 8. Glass enters the viewport at 601/602 | RAN | out | A single width change fires resize on the next frame (section 4.8). Across the five timed searches the counter reached 28, so the tight loop does not deliver one event per probe | both searches 92.3 (84.7–96.6) | Holds. A `getBoundingClientRect` key on `#anim` is not a breakpoint |
| 43 | TodoMVC text is identical for mobile UA at 1280 and desktop UA at 390 (len 145, 15 nodes). Input width 550 vs 390 | RAN | out | Width is a resize. UA is `navigator.userAgent` only if the page reads it. This demo's DOM did not | one load each, 718–768 ms, not a median | UA lens reveals nothing here. Width changes boxes, not words |
| 44 | DPR 3 and a forced-colours + contrast + reduced-motion combo still leave PSM 7 at 0/5 on the button. PSM 11 is 5/5, conf 95. Ghost stays 5/5 conf 93 | RAN | out | Combo applied before load, so no change event. Opted-in animation name `none`; deaf box still moves | OCR medians in section 9 | Scale is not the fix. Page-seg mode is |
| 45 | Disabling one sheet and putting the reveal rule on then off: 2.1 (1.6–6) and 1.7 (1.5–3) | RAN | page on the live modes page | A style tag add/remove is a mutation. This run timed it and did not re-count | 5 each | The CSS lenses are cheaper than a screenshot |
| L2.1 | Loop 2. The named signature (select width, live matrix, glass scrollWidth, scrollHeight) misses 339/340. Five edges: 325/326, 337/338, 337/338, 300/301, 337/338. Select width stays 57 | RAN | out | Resize on each probed width, delivered on a later frame | 27.7 ms (27–37.6), five searches | The brief's method fails. The matrix is noise |
| L2.2 | Loop 2. Transform kind + select offsetTop + scrollHeight finds 339/340 on 5/5. offsetTop 144→124, scrollHeight 4982→4963 | RAN | out | Same resize behaviour | 30.7 ms (27.8–36.3) | Holds, and it stays under 150 ms |
| L2.3 | Loop 2. A key of only the animated x says there is no edge, 5/5, because the two endpoints happened to round to the same pixel | RAN | out | Same | 5.1 ms (4.7–8.4) | This miss is the other face of the loop 1 fake edge |
| L2.4 | Loop 2. Forced-colours button, raw text "Pay now": PSM 11 is 5/5 at scale 1, 2, and 3 (conf 95, 96, 95). PSM 6 and 7 are 0/5 at all three scales | RAN | out | Nothing. OCR is outside the page | PSM 11 about 18–26 ms; PSM 7 about 2–8 ms | Scale does not move it. PSM 11 does |
| L2.5 | Loop 2 extra. Cropping 8px off the forced button makes PSM 7 raw-exact "Pay now", conf 96, 5/5 | RAN | copy of the bitmap | Nothing | median 20.9 ms (19.9–72) | The border was the PSM 7 miss |
| L2.6 | Loop 2. Unforced ghost text is not read at PSM 6, 7, 8, 11, or 13, at scale 1, 2, or 3. Forced colours makes PSM 6 and 7 raw-exact, conf 93 | RAN | out | Nothing | plain PSM 7 about 250–280 ms of empty work; forced about 32–47 ms | Forced colours is what changes the ghost. Scale is not |
| L2.7 | Loop 2. F1 computed-style atlas, 69 walked nodes: forced colours changes background on 66 and color on 5. Contrast, reduced motion, and dark change 0 | RAN | out | A toggle after load can fire mediaChange on the next frame. This run did not read the observer | 44.7 ms (40.8–53.5) | Three of the four lenses do nothing to F1's computed style |
| L2.8 | Loop 2 extra. Same atlas on the modes page: contrast 2 elements, reduced motion 2, dark 3. Forced colours changes color on 61 and background on 63 | RAN | out | Same | 42.7 ms (40.9–50.4) | The atlas is real on a page that opted in |
| L2.9 | Loop 2. Full-page versus element luminance delta is 0 on 5/5. Modes `#faint` 216.35. F1 `#save` 200.68. `beforeprint` is 0 | RAN | out | Full-page fires resize 1. The element shot does not. Print does not fire | modes 168.5 (163.3–204.8); F1 252.1 (216.6–318.7) | Confirms row 41. The drop did not happen |
| L2.10 | Loop 2. TodoMVC and Shoelace, five fresh loads: 390px and forced colours change 0 characters versus 1280px | RAN | out | The context is born in that width and media, so the observer stays at 0. `matchMedia` is still true | TodoMVC load about 0.9–1.1 s; Shoelace about 0.9–1.2 s | The ">10 characters" expectation was wrong |

## 4. Experiments

Versions for every run: Chrome 156.0.8078.4, Playwright 1.64.0, Node v22.23.3, headless, no GPU. Servers: F1 on 127.0.0.1:8801, modes page on 127.0.0.1:8802.

### 4.1 Fixture check

Question: does F1 match the shared description before any lens?

The runnable check is `exp-fixture.mjs`. Output:

```text

@@ env
{"browser":"156.0.8078.4","playwright":"1.64.0","node":"v22.23.3","headless":true,"executable":"/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell"}

@@ f1
{"title":"Lab f1","ready":true,"ticks":6,"rows":8,"first":"Order 1000","last":"Order 1007","popover":true,"dialog":false,"name":"Ada Lovelace","agree":true,"size":"Large","canvas":"data:image/png;base64,iVBORw0KGg","saveBg":"rgb(10, 120, 60)","anim":"slide","seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[],"pageErrors":[],"axCount":147,"axInteresting":[{"role":"StaticText","name":"Clearink note","ignored":false},{"role":"button","name":"Closed shadow action","ignored":false},{"role":"StaticText","name":"Ghostwhite secret","ignored":false},{"role":"InlineTextBox","name":"Clearink note","ignored":false},{"role":"StaticText","name":"Bottom text far below the fold","ignored":false},{"role":"StaticText","name":"Closed shadow action","ignored":false},{"role":"InlineTextBox","name":"Ghostwhite secret","ignored":false},{"role":"InlineTextBox","name":"Bottom text far below the fold","ignored":false},{"role":"InlineTextBox","name":"Closed shadow action","ignored":false}],"truthCountPierced":32,"shadowText":["Closed shadow action","Decorative label","Ghostwhite secret","Clearink note","Hidden panel text","Inert action","Popover content","Content-visibility text, far down","Bottom text far below the fold"]}
```

Catches: the AX interesting-name filter did not list "Decorative label", so the aria-hidden node is not exposed under that name. Canvas words are not in the tree. `data-truth` count 32 is a fixture check, not a matcher.

### 4.2 Device, user-agent, touch, replay

Question: which lens reveals the phone block, the touch block, and the sniffed banner, and which combinations confound them?

Code: `exp-device.mjs`. Output:

```text

@@ browser
156.0.8078.4

@@ live-toggle
{"before":{"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},"touch":{"ok":true},"afterTouch":{"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},"afterReload":{"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},"featureTries":{"hover=none":{"ok":true,"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},"pointer=coarse":{"ok":true,"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":1,"resize":0},"hoverEnter":0},"any-pointer=coarse":{"ok":true,"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":1,"resize":0},"hoverEnter":0},"any-hover=none":{"ok":true,"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":1,"resize":0},"hoverEnter":0}},"split":{"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":1,"resize":0},"hoverEnter":0},"uaAfter":{"banner":"UA-DESKTOP-BANNER","navMobile":true,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":false,"touch-only":false,"hover-none-only":true,"fine-only":false,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":false,"pointerFine":false,"anyCoarse":false,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":1,"resize":0},"hoverEnter":0,"navigatorUA":"Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) "}}

@@ static-scripts-off-phone
{"banner":"UA-PENDING","navMobile":false,"w":390,"h":844,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":true,"tablet-media":false,"desktop-media":false,".only-sm":true,".only-md":false,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":true,"sm":true,"md":false,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":null,"hoverEnter":0}

@@ har-recorded
{"hitsBefore":"136","hitsAfterRecord":"139","urls":["http://127.0.0.1:8802/modes","http://127.0.0.1:8802/sheets/a.css","http://127.0.0.1:8802/sheets/b.css"],"bytes":13278}

@@ replay-ua-only
{"banner":"UA-MOBILE-BANNER","navMobile":true,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0,"failed":[],"hitsBefore":"139","hitsAfter":"140"}

@@ replay-media-only
{"banner":"UA-DESKTOP-BANNER","navMobile":false,"w":390,"h":844,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":true,"tablet-media":false,"desktop-media":false,".only-sm":true,".only-md":false,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":true,"sm":true,"md":false,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0,"failed":[],"hitsBefore":"140","hitsAfter":"140"}

@@ replay-both
{"banner":"UA-MOBILE-BANNER","navMobile":true,"w":980,"h":2121,"dpr":1,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0,"failed":[],"hitsBefore":"140","hitsAfter":"140"}

@@ cases
[{"name":"desktop-900","banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"media-only-phone-390","banner":"UA-DESKTOP-BANNER","navMobile":false,"w":390,"h":844,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":true,"tablet-media":false,"desktop-media":false,".only-sm":true,".only-md":false,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":true,"sm":true,"md":false,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"ua-only-mobile-900","banner":"UA-MOBILE-BANNER","navMobile":true,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"ua-and-media-phone","banner":"UA-MOBILE-BANNER","navMobile":true,"w":980,"h":2121,"dpr":1,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"hasTouch-only-900","banner":"UA-DESKTOP-BANNER","navMobile":false,"w":900,"h":700,"dpr":1,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"portrait-400x800","banner":"UA-DESKTOP-BANNER","navMobile":false,"w":400,"h":800,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":true,"tablet-media":false,"desktop-media":false,".only-sm":true,".only-md":false,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":true,"sm":true,"md":false,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"landscape-800x400","banner":"UA-DESKTOP-BANNER","navMobile":false,"w":800,"h":400,"dpr":1,"shown":{"hover-panel":false,"coarse-only":false,"touch-only":false,"hover-none-only":false,"fine-only":true,"any-coarse-only":false,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":false,"landscape-only":true},"media":{"hoverNone":false,"hoverHover":true,"pointerCoarse":false,"pointerFine":true,"anyCoarse":false,"anyFine":true,"phone":false,"sm":false,"md":true,"lg":false,"portrait":false,"landscape":true},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0},{"name":"device-iphone13","banner":"UA-MOBILE-BANNER","navMobile":true,"w":980,"h":1669,"dpr":3,"shown":{"hover-panel":true,"coarse-only":true,"touch-only":true,"hover-none-only":true,"fine-only":false,"any-coarse-only":true,"phone-media":false,"tablet-media":true,"desktop-media":false,".only-sm":false,".only-md":true,".only-lg":false,"portrait-only":true,"landscape-only":false},"media":{"hoverNone":true,"hoverHover":false,"pointerCoarse":true,"pointerFine":false,"anyCoarse":true,"anyFine":false,"phone":false,"sm":false,"md":true,"lg":false,"portrait":true,"landscape":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lensSeen":{"media":0,"resize":0},"hoverEnter":0}]

@@ cost
{"freshContextGotoProbe":{"median":99.2,"min":96.2,"max":103.2,"n":5,"samples":[96.2,98.3,99.2,101.6,103.2]},"toggleDarkAndClear":{"median":5.5,"min":4.4,"max":9.1,"n":5,"samples":[4.4,5,5.5,8.7,9.1]},"viewportSwap":{"median":6,"min":5.7,"max":13.3,"n":5,"samples":[5.7,5.8,6,7.6,13.3]}}
```

Reading the cases:

- `media-only-phone-390`: banner `UA-DESKTOP-BANNER`, phone block shown, touch hidden, fine pointer shown, width 390.
- `ua-only-mobile-900`: banner `UA-MOBILE-BANNER`, phone hidden, touch hidden, width 900.
- `hasTouch-only-900`: banner desktop, touch and hover-none shown, phone hidden.
- `ua-and-media-phone` and `device-iphone13` set `isMobile` and come out at width 980, not 390. Phone CSS stays hidden. Touch shows. iPhone 13 also reports dpr 3 and height 1669.
- Live `setTouchEmulationEnabled` flips hover and pointer without a reload. A later `setUserAgentOverride` makes `navigator.userAgent` mobile while the banner stays `UA-DESKTOP-BANNER`.
- Static script strip at 390px: banner `UA-PENDING`, phone shown.
- HAR: recorded three URLs (document, a.css, b.css), 13278 bytes. Replay UA-only and media-only match the live split. Hits during the second and third replays: 0.

The feature-try block on that same page is contaminated by touch emulation. Clean pages are in the follow-up: hover and pointer media features do not apply.

900px is the middle branch on this extra page (`min-width: 600` and `max-width: 1023`), not the large one. That is the page's CSS, not a browser bug.

### 4.3 Accessibility lenses

Question: which lenses the browser enforces, which ones the page must opt into, and what a screenshot sees that CSS does not.

Code: `exp-a11y.mjs`. The log is long because every lens dumps computed style. These are the exact lines the claims use.

Baseline animation deltas 150 and 167, both `slide` / running. Faint colour `rgb(246, 246, 246)` on `rgb(243, 243, 243)`.

Reduced motion: `motion-only` shown, opted-in animation `has: false, name: none`, deaf animation delta 167 still running. `seen.mediaChange` 1 because this probe waits 160 ms inside the animation sample.

Forced colours, immediate read: faint becomes `rgb(0, 0, 0)` on `rgb(255, 255, 255)`. Locked twin stays `rgb(246, 246, 246)` on `rgb(243, 243, 243)`. Screenshot means: faint 216.4 energy 67.21 (was 243.2 energy 1.33); lock 243.3 energy 1.29; canvas 242.7 energy 33.16, the same as baseline. `seen.mediaChange` 0 on the immediate read. The follow-up shows the event arrives on the next frame.

More contrast: `contrast-only` shown, soft colour `rgb(0, 0, 0)`. Faint button unchanged.

Reduced transparency: glass opacity 1 (was 0.12). `blurcard` backdrop `none` and background white. `blur-deaf` stays `blur(6px)`.

Dark: scheme colour `rgb(238, 238, 238)`, background `rgb(17, 17, 17)`, screenshot mean 30.3. Light-only hides, dark-only shows.

Reduced data: `data-only` stays hidden, `reducedData` false. No error.

Print: `print-only` display block, `matchMedia('print')` true, `beforeprint` 0 on the immediate read.

Inverted colours: swatch mean stays `rgb(250.7,133.8,133.8)`, same as baseline. `inverted` false.

Vision pixel means (r, g, b, edge energy):

| Mode | Red swatch | Green swatch | Blue swatch | Canvas energy |
|---|---|---|---|---|
| none | 250.7, 133.8, 133.8, 15.41 | 0, 255, 0, 0 | 0, 0, 255, 0 | 33.16 |
| achromatopsia | 192.1, 192.1, 192.1 | 220, 220, 220 | 76, 76, 76 | 33.16 |
| blurredVision | 251.4, 154.1, 150.1, energy 5.39 | 24.6, 250.7, 24.6 | 24.6, 34.2, 252.9 | 3.44 |
| deuteranopia | 208.6, 199.8, 133.8 | 239, 214, 58 | 0, 61, 251 | 33.16 |
| protanopia | 183.8, 177.4, 133.8 | 255, 229, 0 | 0, 89, 255 | 33.16 |
| tritanopia | 250.7, 133.8, 141.2 | 0, 247, 217 | 0, 107, 150 | 33.16 |

`noSuchMode` error, exact text: `Protocol error (Emulation.setEmulatedVisionDeficiency): Unknown vision deficiency type`. Computed colours did not change for any vision mode. The red swatch's baseline mean is not pure 255,0,0; green and blue are pure. I treated the green and blue moves as the clean signal.

Auto-dark: computed scheme background stays `rgb(255, 255, 255)`, media stays light, screenshot mean of `#scheme` is 26.6 (baseline 249.6) and faint pixels 58.5 (baseline 243.2). I looked at the picture: the bar is dark and the words "Scheme block" are light.

`Page.setFontSizes` standard 32: tiny stays 8px, medium stays 16px.

Combo: motion-only, contrast-only, transparency-only, and dark-only all show. Faint colour becomes `rgb(255, 255, 255)` on `rgb(0, 0, 0)`. The locked button does not. Deaf animation still delta 167. `lensSeen.media` 5, observer `mediaChange` 3 (the observer only listens for print, forced colours, dark, and reduced motion).

Reduced motion set before navigation: the opted-in animation is already stopped, and `mediaChange` is 0. The observer counts transitions, not the mode the document was born in.

F1: reduced motion, `#anim` name stays `slide`, delta 150. Then forced colours: ghost computed colour `rgb(0, 0, 0)`, header `rgb(0, 0, 0)` on `rgb(255, 255, 255)`, Save loses its green and becomes black on white. Canvas screenshot bytes stay 2805, mean stays 235.1, energy 42.86. Ghost screenshot goes from mean 255 energy 0 (134 bytes) to mean 207.4 energy 145.21 (1608 bytes). AX count 147 before and after. Typed name stays `Ada Lovelace`.

Print compare, exact:

```
{"emulate":{"median":3.7,"min":3.6,"max":5.4,"n":5,"samples":[3.6,3.6,3.7,4.6,5.4],"last":{"printOnly":"block","seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"matches":true}},"pdf":{"median":6.8,"min":6.1,"max":14.2,"samples":[6.1,6.6,6.8,7.3,14.2],"after":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":1,"afterprint":1,"mediaChange":1,"printOnly":"none","matches":false}}}
```

The emulate bench's `last` is the fifth call, already in print mode, so that zero is not a fresh transition. The follow-up is the fresh one.

Minimum font, exact last samples: plain tiny 8px, medium 16px, norm 16px. With `--blink-settings=minimumFontSize=24`: all three 24px. Launch medians 204.1 and 192.7.

CDP methods that returned ok: `setAutoDarkModeOverride`, `setEmulatedVisionDeficiency`, `setEmulatedOSTextScale`, `setPageScaleFactor`, `CSS.setLocalFontsEnabled`, `setFocusEmulationEnabled`, `Accessibility.enable`. AX names on the modes page include both "Pay now" buttons, the full truncated phrase twice, "Ghostwhite secret", "GLASS NOTE READABLE", "HIDDEN-OPACITY", "TinyFontText", "REDGREEN LABEL", and "Closed shadow action PAY".

A11y toggle costs, exact: reduced-motion 2.9 (2.2–8.1), forced 2.6 (2.3–8.8), contrast 2.2 (1.5–4.2), transparency 2.0 (1.6–5.1), dark 2.5 (1.3–3.3), reduced-data 1.8 (1.5–2.8), vision 2.5 (1.2–7.7), viewport screenshot 69.1 (61.9–77.2).

Computed-style diff counts from `exp-css.mjs`: forced colours 15 properties, dark 2 (`scheme` colour and background), reduced motion 2 (animation name and the opted-in box background), reduced transparency 3, more contrast 1 (`soft.color`). `faint-lock` is absent from the forced diff, so it did not change.

### 4.4 CSS lenses

Question: which hidden strings each CSS lens reveals, and where it lies.

Code: `exp-css.mjs`.

| Lens | Newly shown | Still hidden or still cut | Layout |
|---|---|---|---|
| strip stylesheets | SECRET-INLINE, SECRET-A, SECRET-B, HIDDEN-DISPLAY, HIDDEN-VIS, HIDDEN-OPACITY, OFFSCREEN, hover panel, PRINT-ONLY, MOTION-ONLY, PHONE-MEDIA | closed-shadow font stays 11px | scrollH 934 (was 745), x=8, ellipsis client width becomes 884 |
| strip plus inline attributes and adopted sheets | same set | shadow font still 11px | scrollH 918 |
| reveal sheet | the display/visibility/opacity hides, plus phone, print, motion, hover | OFFSCREEN stays x=-4000; fixed ellipsis stays 140 vs 375 | scrollH 1223 |
| sheet A off | SECRET-A only | SECRET-B, inline hides, ellipsis still 140/375 | scrollH 763 |
| sheet B off | SECRET-B only | SECRET-A stays hidden | scrollH 763 |
| inline sheet off | inline hides, hover, print, motion, phone; ellipsis opens to 884 | SECRET-A and SECRET-B stay hidden | the inline sheet held the layout rules |
| all three off | A, B, and the inline hides | shadow font still 11px | ellipsis opens |
| force the 599px and 600px queries to `all` | PHONE-MEDIA at scroll width 900 | secrets stay hidden; ellipsis stays 140/375 | the rest of the sheet is intact |
| force every media query to `not all` | nothing new | phone, motion, and the fine-pointer block go back to hidden | scrollH 700 |

F1 adopted sheet, exact:

```
{"before":{"save":{"display":"inline-block","color":"rgb(255, 255, 255)","bg":"rgb(10, 120, 60)","text":"Save"},"nodisp":{"display":"none","color":"rgb(0, 0, 0)","bg":"rgba(0, 0, 0, 0)","text":"Hidden panel text"},"ghost":{"display":"inline","color":"rgb(255, 255, 255)","bg":"rgba(0, 0, 0, 0)","text":"Ghostwhite secret"},"adopted":1,"details":"More"},"stripped":{"save":{"display":"inline-block","color":"rgb(255, 255, 255)","bg":"rgb(10, 120, 60)"},"nodisp":{"display":"none"},"ghost":{"display":"inline","color":"rgb(255, 255, 255)"},"adopted":1},"clearedAdopted":{"saveBg":"rgb(239, 239, 239)","saveColor":"rgb(0, 0, 0)"}}
```

`details` innerText stays `More` when closed. The reveal-sheet pass on F1 then threw because `#clear` has no id (the span only has `data-truth`). I did not use that attribute to find it. The modes-page reveal is the one that finished.

CDP error, exact: `Protocol error (CSS.enable): DOM agent needs to be enabled first.`

### 4.5 Viewport lenses

Question: where the layout changes, and whether a giant width shows cut-off text.

Code: `exp-view.mjs`. Output:

```text

@@ edges-once
[{"span":[320,700],"lastLeft":599,"firstRight":600,"leftKey":"sm","rightKey":"md"},{"span":[700,1200],"lastLeft":1023,"firstRight":1024,"leftKey":"md","rightKey":"lg"},{"span":[200,1600],"lastLeft":599,"firstRight":600,"leftKey":"sm","rightKey":"md"}]

@@ search-cost-two-edges
{"median":89.4,"min":87.2,"max":93.8,"n":5,"samples":[87.2,87.6,89.4,89.7,93.8]}

@@ width-samples
{"200":{"key":"sm","w":200,"h":700,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":50,"scrollW":375,"full":false}},"320":{"key":"sm","w":320,"h":700,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":80,"scrollW":375,"full":false}},"390":{"key":"sm","w":390,"h":700,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":98,"scrollW":375,"full":false}},"599":{"key":"sm","w":599,"h":700,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":150,"scrollW":375,"full":false}},"600":{"key":"md","w":600,"h":700,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":150,"scrollW":375,"full":false}},"768":{"key":"md","w":768,"h":700,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":192,"scrollW":375,"full":false}},"844":{"key":"md","w":844,"h":700,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":211,"scrollW":375,"full":false}},"900":{"key":"md","w":900,"h":700,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":225,"scrollW":375,"full":false}},"1023":{"key":"md","w":1023,"h":700,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":256,"scrollW":375,"full":false}},"1024":{"key":"lg","w":1024,"h":700,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":256,"scrollW":375,"full":false}},"1280":{"key":"lg","w":1280,"h":700,"phone":false,"tablet":false,"desktop":true,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":320,"scrollW":375,"full":false}},"1600":{"key":"lg","w":1600,"h":700,"phone":false,"tablet":false,"desktop":true,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":400,"scrollW":400,"full":true}},"2400":{"key":"lg","w":2400,"h":700,"phone":false,"tablet":false,"desktop":true,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":600,"scrollW":600,"full":true}},"4000":{"key":"lg","w":4000,"h":700,"phone":false,"tablet":false,"desktop":true,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":1000,"scrollW":1000,"full":true}}}

@@ shapes
{"tiny":{"key":"sm","w":200,"h":200,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":50,"scrollW":375,"full":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"phone-p":{"key":"sm","w":390,"h":844,"phone":true,"tablet":false,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":98,"scrollW":375,"full":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"phone-l":{"key":"md","w":844,"h":390,"phone":false,"tablet":true,"desktop":false,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":211,"scrollW":375,"full":false},"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"giant-wide":{"key":"lg","w":2400,"h":700,"phone":false,"tablet":false,"desktop":true,"portrait":false,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":600,"scrollW":600,"full":true},"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"giant-tall":{"key":"md","w":900,"h":4000,"phone":false,"tablet":true,"desktop":false,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":225,"scrollW":375,"full":false},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"extreme":{"key":"lg","w":4000,"h":4000,"phone":false,"tablet":false,"desktop":true,"portrait":true,"truncFixed":{"clientW":140,"scrollW":375,"full":false},"truncFluid":{"clientW":1000,"scrollW":1000,"full":true},"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}}

@@ setViewport-cost
{"median":1.8,"min":1.3,"max":4.5,"n":5,"samples":[1.3,1.8,1.8,4.3,4.5]}

@@ f1-viewport
{"normal":{"w":900,"h":700,"rows":8,"cvH":120,"cvTop":1813,"cvText":"","bottomTop":0,"bottomH":0,"scrollH":4963,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"wide":{"w":2400,"h":700,"rows":8,"cvH":120,"cvTop":1813,"cvText":"","bottomTop":0,"bottomH":0,"scrollH":4963,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"tall":{"w":900,"h":5000,"rows":8,"cvH":120,"cvTop":1813,"cvText":"","bottomTop":0,"bottomH":0,"scrollH":5000,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}},"scrolled":{"w":900,"h":700,"rows":8,"cvH":120,"cvTop":-2450,"cvText":"","bottomTop":0,"bottomH":0,"scrollH":4963,"seen":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":1,"beforeprint":0,"afterprint":0,"mediaChange":0}}}
```

`content-visibility` follow-up is in section 4.8. `innerText` was empty in this viewport log even at height 5000. `textContent` was not what this script read.

The resize counters in `shapes` are racy: several are zero because `setViewportSize` returns before the event. Section 4.8 waits two frames and then sees resize 1, visualViewport resize 1, ResizeObserver 1.

### 4.6 OCR and lifted components

Question: does forced colour, blur, minimum font size, or a 2x/3x lift change what OCR reads?

Code: `exp-ocr.mjs`. tesseract.js also printed debug lines (`Bottom=0`, `Total count=0`) while reading the blank ghost image. Those lines are not JSON. The result lines are:

| Image | Exact | Contains | Median ms (min–max) | First text | Conf |
|---|---|---|---|---|---|
| faint base | 5/5 | 5/5 | 54.8 (34–117.5) | Pay now | 95 |
| faint forced, PSM 7 | 0/5 | 0/5 | 4.1 (2.8–8.3) | empty | 0 |
| lock base | 0/5 | 0/5 | 4.5 (2.7–6.5) | vertical bar | 96 |
| lock forced | 0/5 | 0/5 | 6.9 (2.9–11) | vertical bar | 96 |
| ghost base | 0/5 | 0/5 | 262.5 (250.9–305.1) | CO | 6 |
| ghost forced | 5/5 | 5/5 | 34.4 (31.3–39.6) | Ghostwhite secret | 93 |
| canvas base | 5/5 | 5/5 | 30 (29–32.3) | CANVAS TOTAL 42 | 95 |
| canvas forced | 5/5 | 5/5 | 28.9 (28.7–33.2) | CANVAS TOTAL 42 | 95 |
| canvas blur | 0/5 | 0/5 | 27.3 (27.3–30.3) | CANVAS TOTAL &2 | 64 |
| canvas deuteranopia | 5/5 | 5/5 | 29.7 (29–37.4) | CANVAS TOTAL 42 | 95 |
| micro in page | 5/5 | 5/5 | 47.8 (46.7–48.1) | micro component PAY-8841 | 92 |
| micro blur | 0/5 | 0/5 | 89.3 (86.7–177.2) | Cw e— TE | 15 |
| tiny 8px | 0/5 | 0/5 | 23.4 (23.4–26) | TinyFont Text | 74 |
| shadow in page | 5/5 | 5/5 | 33.3 (31.8–34.5) | Closed shadow action PAY | 85 |
| REDGREEN base | 5/5 | 5/5 | 31.1 (30.8–33.9) | REDGREEN LABEL | 88 |
| REDGREEN blur | 0/5 | 0/5 | 105.5 (104.5–113.4) | REESREE LACH | 24 |
| REDGREEN deuteranopia | 5/5 | 5/5 | 32.5 (31.4–33.2) | REDGREEN LABEL | 93 |
| lift micro DPR 1 | 5/5 | 5/5 | 48.4 (47.5–50.3) | same | 92 |
| lift micro DPR 2 | 5/5 | 5/5 | 48.2 (47.9–50.8) | same | 92 |
| lift micro DPR 3 | 5/5 | 5/5 | 49.2 (49.1–49.6) | same, 405×36 | 92 |
| lift shadow DPR 1 | 5/5 | 5/5 | 31.5 (31.3–34.4) | same | 85 |
| lift shadow DPR 3 | 5/5 | 5/5 | 49.4 (48.9–54.5) | same, 444×57 | 95 |
| canvas page DPR 3 | 5/5 | 5/5 | 44.7 (44.5–45.2) | CANVAS TOTAL 42, 840×144 | 95 |
| canvas redraw 3× backing store | 5/5 | 5/5 | 46.8 (42.8–48.4) | CANVAS TOTAL 42 | 95 |
| tiny at minimum font 24px | 5/5 | 5/5 | 23.6 (23.5–23.8) | TinyFontText | 90 |

I looked at the faint pictures. Before forced colours the words are barely there and PSM 7 still read them. After forced colours the words are black on white inside a black border, and PSM 7 returned empty in about 4 ms. PSM 11 and 13, in the follow-up, read them. The border is the likely reason the single-line mode gave up.

The canvas is drawn at 280×48 bitmap pixels. A DPR 3 screenshot is an upscale of that bitmap (energy 8.66 versus 33.16 at 1×) and OCR still hits. It does not get new glyph pixels unless the copy redraws `fillText` into a bigger bitmap.

### 4.7 Demos

Question: how often a lens reveals something on a real page, not only on the lab.

Code: `exp-demo.mjs`. "Revealed" means new or removed text lines, or a body colour change, or a screenshot channel delta over 24. Output:

```text

@@ demo-todomvc
{"url":"https://demo.playwright.dev/todomvc/","title":"React • TodoMVC","loadMs":1665,"textLen":148,"total":15,"base":{"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"w":1280},"failed":[],"dark":{"ms":3,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":true,"motion":false,"forced":false,"contrast":false,"w":1280}},"reduced-motion":{"ms":5,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":true,"forced":false,"contrast":false,"w":1280}},"forced":{"ms":5,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"text":false,"color":true,"pixelDelta":28.8,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(0, 0, 0)","htmlBg":"rgba(255, 255, 255, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":true,"contrast":false,"w":1280}},"contrast":{"ms":3,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":false,"contrast":true,"w":1280}},"transparency":{"ms":2,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"phone":{"ms":3,"error":null,"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":10.5,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":390}},"vision-deuteranopia":{"ms":4,"error":null,"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":0.4,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"auto-dark":{"ms":3,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":2,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":true,"pixelDelta":627.7,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(245, 245, 245)","bodyColor":"rgb(77, 77, 77)","htmlBg":"rgba(0, 0, 0, 0)","hidden":2,"shown":13,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"revealedCount":2,"lensCount":8}

@@ demo-shoelace
{"url":"https://shoelace.style/","title":"Shoelace: A forward-thinking library of web components.","loadMs":1811,"textLen":5599,"total":426,"base":{"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"w":1280},"failed":[],"dark":{"ms":8,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":1,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"text":false,"color":false,"pixelDelta":492.3,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":true,"motion":false,"forced":false,"contrast":false,"w":1280}},"reduced-motion":{"ms":6,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":1,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":2},"text":false,"color":true,"pixelDelta":1.4,"pixelsMoved":false,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(26, 26, 30)","bodyColor":"rgb(232, 232, 236)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":true,"forced":false,"contrast":false,"w":1280}},"forced":{"ms":17,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":2},"text":false,"color":true,"pixelDelta":136.5,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(0, 0, 0)","htmlBg":"rgba(255, 255, 255, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":true,"contrast":false,"w":1280}},"contrast":{"ms":2,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":false,"contrast":true,"w":1280}},"transparency":{"ms":2,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":0,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"phone":{"ms":10,"error":null,"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":37.4,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":390}},"vision-deuteranopia":{"ms":3,"error":null,"seen":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":false,"pixelDelta":14,"pixelsMoved":false,"revealed":false,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"auto-dark":{"ms":7,"error":null,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"text":false,"color":true,"pixelDelta":417.7,"pixelsMoved":true,"revealed":true,"diff":{"added":[],"removed":[],"addedN":0,"removedN":0},"bodyBg":"rgb(255, 255, 255)","bodyColor":"rgb(24, 24, 27)","htmlBg":"rgba(0, 0, 0, 0)","hidden":3,"shown":423,"media":{"dark":false,"motion":false,"forced":false,"contrast":false,"w":1280}},"revealedCount":5,"lensCount":8}

@@ demo-toggle-cost
{"median":2.9,"min":2.1,"max":10.1,"n":5,"samples":[2.1,2.5,2.9,3.8,10.1]}
```

Neither demo gained or lost a text line under any lens. TodoMVC does not respond to dark scheme (pixel delta 0, media.dark true). Shoelace's dark theme is real in the pixels (delta 492.3) and invisible on `body` background, which stays `rgb(255, 255, 255)`. Auto-dark does the same kind of lie on both: computed body background stays put, pixels move (TodoMVC 627.7, Shoelace 417.7).

Shoelace reduced-motion is not a clean result. It ran on the same page after dark. `media.dark` was already false, body background was still `rgb(26, 26, 30)`, and the pixel delta against the previous picture was 1.4. I count it as leftover theme, not as motion content. Fresh copies would be the fix. Contrast and reduced transparency revealed nothing on either demo.

### 4.8 Follow-up, after the races and the CDP errors

Question: were the zero event counts real, does content-visibility give up its text on scroll, and does Firefox run?

Code: `exp-follow.mjs`. Output:

```text
Estimating resolution as 244

@@ faint-forced-psm
[{"psm":"6","ms":37,"text":"","conf":0},{"psm":"7","ms":7,"text":"","conf":0},{"psm":"11","ms":51,"text":"Pay now","conf":95},{"psm":"13","ms":20,"text":"Pay now |","conf":91}]

@@ f1-cv-scroll
{"before":{"top":1813,"h":120,"inner":"","text":"Content-visibility text, far down","scrollY":0},"after":{"top":290,"h":120,"inner":"Content-visibility text, far down","text":"Content-visibility text, far down","scrollY":1523}}

@@ viewport-event-timing
{"immediate":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"afterFrames":{"resize":1,"vvResize":1,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}

@@ force-pseudo-dom-enabled
{"display":"block","enter":0}

@@ media-hover-none
{"error":null,"hoverNone":false,"hoverHover":true,"coarse":false,"fine":true,"anyCoarse":false,"reducedData":false,"panel":"none","dataOnly":"none","sm":"none","phone":"none"}

@@ media-pointer-coarse
{"error":null,"hoverNone":false,"hoverHover":true,"coarse":false,"fine":true,"anyCoarse":false,"reducedData":false,"panel":"none","dataOnly":"none","sm":"none","phone":"none"}

@@ media-any-pointer
{"error":null,"hoverNone":false,"hoverHover":true,"coarse":false,"fine":true,"anyCoarse":false,"reducedData":false,"panel":"none","dataOnly":"none","sm":"none","phone":"none"}

@@ media-reduced-data
{"error":null,"hoverNone":false,"hoverHover":true,"coarse":false,"fine":true,"anyCoarse":false,"reducedData":false,"panel":"none","dataOnly":"none","sm":"none","phone":"none"}

@@ print-transition
{"imm":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lens":0,"print":true,"only":"block"},"later":{"seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"lens":1}}

@@ dark-transition
{"d0":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"lens":0,"dark":true},"d1":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1},"lens":1}}

@@ text-scale
{"base":{"tiny":"8px","medium":"16px","norm":"16px"},"scaleErr":null,"live":{"tiny":"8px","medium":"16px","norm":"16px"},"reloaded":{"tiny":"8px","medium":"16px","norm":"16px"},"fontErr":null,"afterFont":{"tiny":"8px","medium":"16px"}}

@@ ismobile-no-meta
{"w":980,"h":2121,"phone":"none","sm":false}

@@ ismobile-with-meta
{"w":390,"h":844,"phone":"block","sm":true}

@@ firefox-error
browserType.launch: Failed to launch the browser process. | Browser logs: |  | <launching> /workspace/research/pw-browsers/firefox-1555/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-5fBhk5 -juggler-pipe -silent | <launched> pid=4229 | [pid=4229][err] XPCOMGlueLoad error for file /workspace/research/pw-browsers/firefox-1555/firefox/libmozgtk.so: | [pid=4229][err] libgtk-3.so.0: cannot open shared object file: No such file or directory | [pid=4229][err] Couldn't load XPCOM.
```

`forcePseudoState` shows the hover panel (`display: block`) with `mouseenter` still 0, once `DOM.enable` runs before `CSS.enable`.

Print and dark both report `matchMedia` true immediately and the observer counters at 0. After two frames, or after 50 ms, `mediaChange` is 1 and the page's own counter is 1. `beforeprint` stays 0 for the media emulation.

OS text scale 1.5 and `Page.setFontSizes` leave 8px and 16px alone, before and after reload.

### 4.9 Hover, zoom, and a widened ellipsis

Code: `exp-extra.mjs`. Output:

```text

@@ hover-base
{"shown":{"hover-panel":false},"hoverEnter":0,"display":"none"}

@@ hover-real
{"shown":{"hover-panel":true},"hoverEnter":1,"display":"block","seen":{"resize":0,"vvResize":0,"ro":1,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}

@@ hover-away
{"shown":{"hover-panel":false},"hoverEnter":1,"display":"none"}

@@ hover-cdp-force
{"error":"cdpSession.send: Protocol error (CSS.enable): DOM agent needs to be enabled first."}

@@ hover-cdp-cleared
{"shown":{"hover-panel":false},"hoverEnter":1}

@@ hover-media-none-pointer-fine
{"shown":{"hover-panel":false,"hover-none-only":false,"fine-only":true,"touch-only":false},"media":{"hoverNone":false,"pointerFine":true,"pointerCoarse":false},"hoverEnter":1,"lensSeen":{"media":0,"resize":0}}

@@ css-zoom-2
{"before":1000,"after":1000,"tiny":"8px","seen":{"resize":0,"vvResize":0,"ro":2,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}

@@ widen-fixed-ellipsis-on-copy
{"before":{"clientW":140,"scrollW":375},"after":{"clientW":800,"scrollW":800,"full":true}}
node:internal/modules/run_main:123
    triggerUncaughtException(
    ^

cdpSession.send: Protocol error (CSS.forcePseudoState): CSS agent was not enabled
    at /workspace/research/lens/exp-extra.mjs:67:17
    at async bench (/workspace/research/lens/lib.mjs:24:12)
    at async file:///workspace/research/lens/exp-extra.mjs:64:14 {
  log: [],
  name: 'Error'
}

Node.js v22.23.3
```

Real hover: panel shown, `hoverEnter` 1. Move away: panel hidden, count stays 1. The CDP attempt in this file failed with the DOM-agent error. The follow-up is the successful one. `html { zoom: 2 }` left scrollWidth at 1000 and the 8px font at 8px. Setting the fixed ellipsis to 800px on the copy makes `scrollWidth` 800 and `full: true`.

### 4.10 Cheap re-run

Code and output are in section 7. They match the bigger runs: phone and user-agent split, F1 animation still moving under reduced motion, forced colours change the button and not the canvas bytes, branch edge at 599/600.

### 4.11 Loop 2

Same environment as section 1. Chrome 156.0.8078.4, Playwright 1.64.0, Node v22.23.3, headless, no GPU. Code: `exp-l2-local.mjs`, `exp-l2-sig5.mjs`, `exp-l2-ocr.mjs`, `exp-l2-demo.mjs`, `exp-l2-inset.mjs`.

#### Signature

Question: can the brief's hash avoid the fake animation edge and still find the select wrap at 339/340?

Two reads at width 350, back to back, returned the same matrix. The animation has not moved inside one frame. Exact:

```text
@@ sig-stability-at-350
{"specSame":true,"rectSame":true,"stableSame":true,"matrix1":"matrix(1, 0, 0, 1, 22.226, 0)","matrix2":"matrix(1, 0, 0, 1, 22.226, 0)","animX":[22,22]}
@@ sig-ends
{"300":{"selectW":57,"selectY":144,"scrollH":4982,"glassScrollW":180,"docScrollW":780,"sticky":"sticky","animName":"slide","rows":8},"339":{"selectW":57,"selectY":144,"scrollH":4982,"glassScrollW":180,"docScrollW":780,"sticky":"sticky","animName":"slide","rows":8},"340":{"selectW":57,"selectY":124,"scrollH":4963,"glassScrollW":180,"docScrollW":780,"sticky":"sticky","animName":"slide","rows":8},"400":{"selectW":57,"selectY":124,"scrollH":4963,"glassScrollW":180,"docScrollW":780,"sticky":"sticky","animName":"slide","rows":8}}
```

Select width is 57 at 300, 339, 340, and 400. The glass element's own scrollWidth is 180 at all four. Sticky stays `sticky`. The only layout fields that change are `selectY` 144→124 and `scrollH` 4982→4963, and they change between 339 and 340.

The named hash puts the live matrix in the key. Five searches, exact:

```text
{"spec":[{"lastLeft":325,"firstRight":326,"scrollH":[4982,4982],"selectY":[144,144],"animX":[18,20],"matrixSame":false,"keySameOnReread":false,"ms":0.1,"wall":37.6},{"lastLeft":337,"firstRight":338,"scrollH":[4982,4982],"selectY":[144,144],"animX":[29,29],"matrixSame":true,"keySameOnReread":true,"ms":0,"wall":27},{"lastLeft":337,"firstRight":338,"scrollH":[4982,4982],"selectY":[144,144],"animX":[38,38],"matrixSame":true,"keySameOnReread":true,"ms":0,"wall":27.7},{"lastLeft":300,"firstRight":301,"scrollH":[4982,4982],"selectY":[144,144],"animX":[47,47],"matrixSame":true,"keySameOnReread":true,"ms":0,"wall":28.3},{"lastLeft":337,"firstRight":338,"scrollH":[4982,4982],"selectY":[144,144],"animX":[53,53],"matrixSame":true,"keySameOnReread":true,"ms":0,"wall":27.2}],"rect":[{"same":true,"lo":300,"hi":400,"wall":8.4},{"same":true,"lo":300,"hi":400,"wall":4.7},{"same":true,"lo":300,"hi":400,"wall":5.1},{"same":true,"lo":300,"hi":400,"wall":4.7},{"same":true,"lo":300,"hi":400,"wall":7.7}],"stable":[{"lastLeft":339,"firstRight":340,"scrollH":[4982,4963],"selectY":[144,124],"animX":[24,24],"matrixSame":true,"keySameOnReread":false,"ms":0,"wall":36.3},{"lastLeft":339,"firstRight":340,"scrollH":[4982,4963],"selectY":[144,124],"animX":[33,33],"matrixSame":true,"keySameOnReread":false,"ms":0,"wall":34.5},{"lastLeft":339,"firstRight":340,"scrollH":[4982,4963],"selectY":[144,124],"animX":[42,42],"matrixSame":true,"keySameOnReread":false,"ms":0,"wall":29},{"lastLeft":339,"firstRight":340,"scrollH":[4982,4963],"selectY":[144,124],"animX":[49,51],"matrixSame":false,"keySameOnReread":false,"ms":0,"wall":27.8},{"lastLeft":339,"firstRight":340,"scrollH":[4982,4963],"selectY":[144,124],"animX":[58,60],"matrixSame":false,"keySameOnReread":false,"ms":0,"wall":30.7}]}
```

`spec` never returns 339/340. One of the five (325/326) re-reads to a different matrix while scrollHeight stays 4982 on both sides. The other four re-read to equal keys, so the edge the search stopped on is not a difference. `rect` (animated x only) returns `same: true` all five times: the rounded x at 300 happened to equal the rounded x at 400, so it reports no edge and misses the wrap. That is the other failure of the loop 1 signature. When the two ends do differ, loop 1 showed it invents an edge. When they do not, it invents a clean bill.

`stable` (transform recorded only as `matrix` or `none`, plus select offsetTop, scrollHeight, sticky, select width, glass scrollWidth) returns 339/340 on all five. scrollHeight 4982→4963 and selectY 144→124 every time. `keySameOnReread: false` here means the two sides differ, which is what a real edge is. Wall times 36.3, 34.5, 29, 27.8, 30.7. Median 30.7, min 27.8, max 36.3. Under 150 ms. The brief's expectation holds for this key and not for the key it wrote down.

#### Atlas

Question: which computed properties move on F1 under forced colours, more contrast, reduced motion, and dark?

The walk is `documentElement`, `body`, and `querySelectorAll('*')`, so html and body are listed twice. Properties: color, backgroundColor, display, visibility, opacity, animationName, filter. Exact:

```text
@@ atlas-f1
{"elements":69,"cost":{"median":44.7,"min":40.8,"max":53.5,"n":5,"samples":[40.8,42.2,44.7,45.6,53.5]},"last":{"forced":{"elements":66,"total":69,"byProp":{"color":5,"backgroundColor":66,"display":0,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[{"id":"","tag":"HTML","diffs":["backgroundColor"]},{"id":"","tag":"BODY","diffs":["backgroundColor"]},{"id":"","tag":"HTML","diffs":["backgroundColor"]},{"id":"","tag":"HEAD","diffs":["backgroundColor"]},{"id":"","tag":"META","diffs":["backgroundColor"]},{"id":"","tag":"TITLE","diffs":["backgroundColor"]},{"id":"","tag":"STYLE","diffs":["backgroundColor"]},{"id":"","tag":"BODY","diffs":["backgroundColor"]}]},"contrast":{"elements":0,"total":69,"byProp":{"color":0,"backgroundColor":0,"display":0,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[]},"motion":{"elements":0,"total":69,"byProp":{"color":0,"backgroundColor":0,"display":0,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[]},"dark":{"elements":0,"total":69,"byProp":{"color":0,"backgroundColor":0,"display":0,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[]}}}
@@ atlas-modes-extra
{"elements":70,"cost":{"median":42.7,"min":40.9,"max":50.4,"n":5,"samples":[40.9,42.7,42.7,45.4,50.4]},"last":{"forced":{"elements":69,"total":70,"byProp":{"color":61,"backgroundColor":63,"display":0,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[{"id":"","tag":"HTML","diffs":["backgroundColor"]},{"id":"","tag":"BODY","diffs":["color"]},{"id":"","tag":"HTML","diffs":["backgroundColor"]},{"id":"","tag":"HEAD","diffs":["backgroundColor"]},{"id":"","tag":"META","diffs":["backgroundColor"]},{"id":"","tag":"TITLE","diffs":["backgroundColor"]},{"id":"link-a","tag":"LINK","diffs":["backgroundColor"]},{"id":"link-b","tag":"LINK","diffs":["backgroundColor"]}]},"contrast":{"elements":2,"total":70,"byProp":{"color":1,"backgroundColor":0,"display":1,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[{"id":"contrast-only","tag":"DIV","diffs":["display"]},{"id":"soft","tag":"DIV","diffs":["color"]}]},"motion":{"elements":2,"total":70,"byProp":{"color":0,"backgroundColor":1,"display":1,"visibility":0,"opacity":0,"animationName":1,"filter":0},"samples":[{"id":"motion","tag":"DIV","diffs":["backgroundColor","animationName"]},{"id":"motion-only","tag":"DIV","diffs":["display"]}]},"dark":{"elements":3,"total":70,"byProp":{"color":1,"backgroundColor":1,"display":2,"visibility":0,"opacity":0,"animationName":0,"filter":0},"samples":[{"id":"scheme","tag":"DIV","diffs":["color","backgroundColor"]},{"id":"dark-only","tag":"DIV","diffs":["display"]},{"id":"light-only","tag":"DIV","diffs":["display"]}]}}}
```

On F1, forced colours changes backgroundColor on 66 of 69 walked nodes and color on 5. Display, visibility, opacity, animation name, and filter stay put. Contrast, reduced motion, and dark change nothing. Cost 44.7 ms (40.8–53.5). F1 has no rules for those three queries, and its animation does not opt into reduced motion, so the atlas is almost only the browser's forced-colours repaint. The expectation of four informative lenses on F1 was wrong.

The modes page, marked extra, is where the opt-in lenses show. Contrast changes 2 nodes (`#contrast-only` display, `#soft` color). Reduced motion changes 2 (`#motion` background and animation name, `#motion-only` display). Dark changes 3 (`#scheme` color and background, `#dark-only` and `#light-only` display). Forced colours changes color on 61 and background on 63. Cost 42.7 ms (40.9–50.4). Filter never moved on either page.

#### Full-page forced colours, five runs

Question: does `fullPage: true` after forced colours keep the element crop's luminance, on F1 and on the modes page?

Modes `#faint`, five runs, luminance delta 0, channel delta 0, 6164 pixels, luminance 216.35 every time. That is the loop 1 mean of 216.4, now to two decimals. `beforeprint` 0. The full-page shot fires resize 1 and visualViewport resize 1. The element shot fires neither. Screenshot pair: median 168.5 ms (163.3–204.8).

F1 `#save`, five runs, delta 0, 987 pixels, luminance 200.68 every time. `beforeprint` 0. Full-page resize 1. Median 252.1 ms (216.6–318.7). Mutation 4 is already present on the element shot, so it is not the full-page shot.

`mediaChange` 1 on the element-shot read is the forced-colours event arriving a frame after `setEmulatedMedia`, which section 4.8 already measured. The full-page read, after a second reset, is 0.

Exact lines:

```text
@@ full-modes
{"sel":"#faint","ms":{"median":168.5,"min":163.3,"max":204.8,"samples":[163.3,164.6,168.5,192.8,204.8]},"deltas":[{"delta":0,"channel":0,"elLum":216.35,"cropLum":216.35,"elN":6164,"cropN":6164},{"delta":0,"channel":0,"elLum":216.35,"cropLum":216.35,"elN":6164,"cropN":6164},{"delta":0,"channel":0,"elLum":216.35,"cropLum":216.35,"elN":6164,"cropN":6164},{"delta":0,"channel":0,"elLum":216.35,"cropLum":216.35,"elN":6164,"cropN":6164},{"delta":0,"channel":0,"elLum":216.35,"cropLum":216.35,"elN":6164,"cropN":6164}],"notices":[{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}}],"sample":{"rect":{"x":0,"y":148,"width":133.40625,"height":46},"el":{"n":6164,"pngW":134,"pngH":46,"r":216.35,"g":216.35,"b":216.35,"lum":216.35},"crop":{"n":6164,"pngW":900,"pngH":745,"r":216.35,"g":216.35,"b":216.35,"lum":216.35},"fullBytes":47719,"elBytes":2105}}
@@ full-f1
{"sel":"#save","ms":{"median":252.1,"min":216.6,"max":318.7,"samples":[216.6,219.2,252.1,302.8,318.7]},"deltas":[{"delta":0,"channel":0,"elLum":200.68,"cropLum":200.68,"elN":987,"cropN":987},{"delta":0,"channel":0,"elLum":200.68,"cropLum":200.68,"elN":987,"cropN":987},{"delta":0,"channel":0,"elLum":200.68,"cropLum":200.68,"elN":987,"cropN":987},{"delta":0,"channel":0,"elLum":200.68,"cropLum":200.68,"elN":987,"cropN":987},{"delta":0,"channel":0,"elLum":200.68,"cropLum":200.68,"elN":987,"cropN":987}],"notices":[{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}},{"afterEl":{"resize":0,"vvResize":0,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false,"forced":true},"afterFull":{"resize":1,"vvResize":1,"ro":0,"mutation":4,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"print":false,"y":0}}],"sample":{"rect":{"x":0,"y":592,"width":46.390625,"height":21},"el":{"n":987,"pngW":47,"pngH":21,"r":200.68,"g":200.68,"b":200.68,"lum":200.68},"crop":{"n":987,"pngW":900,"pngH":4963,"r":200.68,"g":200.68,"b":200.68,"lum":200.68},"fullBytes":61493,"elBytes":748}}
@@ cdp-beyond-extra
{"beyond":{"n":6164,"pngW":900,"pngH":745,"r":216.35,"g":216.35,"b":216.35,"lum":216.35},"clip":{"n":6118,"pngW":133,"pngH":46,"r":216.06,"g":216.06,"b":216.06,"lum":216.06},"lumDelta":0.29,"noticed":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":1,"print":false},"beyondWH":[900,745],"clipWH":[133,46]}
```

CDP `captureBeyondViewport: true` matches the element crop (216.35, 6164 pixels). A clip with `captureBeyondViewport: false` is 133×46 rather than 134×46, luminance 216.06, delta 0.29. That is the integer clip, not a lost paint. `beforeprint` stays 0. The expectation that a full-page shot drops forced colours was wrong again, on both pages, five times.

#### OCR matrix

Question: which PSM, with or without forced colours, at scale 1, 2, or 3, reads the faint button and the ghost?

One screenshot per cell, then five recognizes. Confidence did not vary inside a cell. "Raw-exact" means the text was `Pay now` or `Ghostwhite secret` with no extra mark. A trailing `|` or `~~` is not raw-exact. tesseract.js printed `Estimating resolution as 244`, `731`, or `559` on some images. Those lines are not results.

Forced button. Raw text, five recognizes, confidence constant. Median ms in parentheses. A bar means the engine added a `|` and the cell is not raw-exact.

```text
scale 1  psm6  empty 0/5 (4)     psm7 empty 0/5 (2.4, 2.3-2.7)  psm8 "Pay now |" conf 91 (14.9)  psm11 "Pay now" 5/5 conf 95 (18.1, 17.2-19.9)  psm13 "Pay now |" conf 91 (15.1)
scale 2  psm6  empty 0/5 (5)     psm7 empty 0/5 (5.1)            psm8 "Pay now |" conf 80 (17.1)  psm11 "Pay now" 5/5 conf 96 (19.3, 19-23.2)    psm13 "Pay now |" conf 80 (16.5)
scale 3  psm6  empty 0/5 (8.2)   psm7 empty 0/5 (8)              psm8 "Pay now |" conf 79 (19.8)  psm11 "Pay now" 5/5 conf 95 (25.7, 23.9-55.3)  psm13 "Pay now |" conf 79 (24.1)
```

Plain button, for comparison: PSM 6, 7, and 11 are raw-exact 5/5, confidence 95 at scale 1 and 3, and 96 at scale 2. PSM 8 and 13 add a quote or a bar and drop to confidence 61–76.

Ghost, no forced colours, every scale: PSM 6 and 11 return empty (about 2–12 ms). PSM 7, 8, and 13 return `CO` at confidence 6, and take about 250–320 ms to do it. Scale does not make the white-on-white line readable.

Ghost, forced colours: PSM 6 and 7 are raw-exact 5/5, confidence 93, at all three scales (about 32–56 ms). PSM 11 is raw-exact too, confidence 93 at scale 1 and 2, and 89 at scale 3. PSM 8 and 13 are raw-exact at scale 1 and 2 with confidence 71–76, and at scale 3 they append `~~` (confidence 73). There is no single PSM that wins both pictures. PSM 11 is the one that reads the bordered button cleanly. PSM 6 and 7 read the ghost and fail the button.

The scale expectation was wrong. Nothing that was 0/5 at scale 1 became 5/5 at scale 2 or 3.

Extra, `exp-l2-inset.mjs`. The same scale-1 forced button, with 8 pixels cut off each edge (134×46 becomes 118×30). Five recognizes:

```text
{"7":[{"ms":72,"raw":"Pay now","conf":96},{"ms":19.9,"raw":"Pay now","conf":96},{"ms":20.5,"raw":"Pay now","conf":96},{"ms":25.5,"raw":"Pay now","conf":96},{"ms":20.9,"raw":"Pay now","conf":96}],"11":[{"ms":28.8,"raw":"Pay now","conf":96},{"ms":21.8,"raw":"Pay now","conf":96},{"ms":20.1,"raw":"Pay now","conf":96},{"ms":20.7,"raw":"Pay now","conf":96},{"ms":22.4,"raw":"Pay now","conf":96}],"src":{"w":134,"h":46},"inset":{"w":118,"h":30}}
```

PSM 7's median is 20.9 ms (19.9–72). The border, not the contrast and not the scale, is what made PSM 7 return empty.

#### Demos

Question: does 390px, or forced colours, change the extracted text of TodoMVC or Shoelace by more than 10 characters?

Five fresh loads of each view. Forced colours was set before navigation, so the observer stays at zero and `matchMedia('(forced-colors: active)')` is already true. Text was compared after collapsing whitespace.

```text
@@ todomvc-summary
{"n":5,"phoneSame":5,"forcedSame":5,"phoneDeltas":[0,0,0,0,0],"forcedDeltas":[0,0,0,0,0]}
@@ shoelace-summary
{"n":5,"phoneSame":5,"forcedSame":5,"phoneDeltas":[0,0,0,0,0],"forcedDeltas":[0,0,0,0,0]}
```

TodoMVC normalized length 145, 15 nodes, 2 hidden, in all three views. Load medians: desktop 953 ms (951–1058), phone 953 (939–985), forced 978 (935–983). Shoelace normalized length 5550, 426 nodes, 3 hidden, in all three views. Load medians: desktop 988 (938–1166), phone 984 (935–1190), forced 978 (948–1029). Character delta 0. The stuck condition (>10 characters) failed. Loop 1's "no text line changed" result stands. These pages do not reveal wording through either lens.

## 5. What failed

- Fixture server, first request: `TypeError: variant is not a function` at `` `<style>` ``. Cause: a newline between template literals is a tagged call. Fixed by concatenating with `+`. HTML unchanged.
- `exp-css.mjs` exit 1 at the F1 reveal step: `Failed to execute 'getComputedStyle' on 'Window': parameter 1 is not of type 'Element'`. `#clear` has no id. The modes-page reveal had already been recorded.
- `exp-extra.mjs` exit 1: `Protocol error (CSS.enable): DOM agent needs to be enabled first.` The later bench then failed with `CSS agent was not enabled`. Hover-by-pointer and the zoom measurement had already been recorded.
- `CSS.setStyleSheetText` was not reached, same DOM-agent error.
- `Emulation.setEmulatedVisionDeficiency` with `noSuchMode`: `Unknown vision deficiency type`.
- `prefers-reduced-data`, `inverted-colors`, `hover`, `pointer`, and `any-pointer` via `setEmulatedMedia`: no error, no effect.
- `Page.setFontSizes` and `setEmulatedOSTextScale`: no error, no font-size change.
- PSM 7 on the forced-colours button: empty string, confidence 0, about 4 ms. The picture is readable. PSM 11 reads it. I am counting the PSM 7 miss as a real OCR failure mode, not as a faint picture.
- tesseract.js wrote debug text to stdout on the blank ghost image (`Total count=0`, quartiles). It sat between JSON lines.
- Firefox: `XPCOMGlueLoad error for file .../libmozgtk.so: libgtk-3.so.0: cannot open shared object file`. WebKit was not started; the installer listed the same missing libraries.
- CSS zoom did not change the metrics I read. That is a negative result, not a crash.
- Shoelace reduced-motion colour change is contaminated by the previous dark lens. I am not using it as a motion finding.
- Loop 2. The named breakpoint hash missed the select wrap. The live matrix made the edge wander, and an animated-x key reported no edge at all.
- Loop 2. `deviceScaleFactor` 2 and 3 did not turn any 0/5 OCR cell into 5/5.
- Loop 2. TodoMVC and Shoelace changed 0 characters under a 390px width and under forced colours. The expectation of a text change was wrong. Not a crash.
- Firefox and WebKit were not retried. The missing GTK library is unchanged.

## 6. Worth keeping

| Lens | Tier | Cost | Catch | Library |
|---|---|---|---|---|
| Separate user-agent, width, and touch. Set them before navigation | out | about 99 ms for a fresh copy; about 2–6 ms to toggle | `isMobile` without a viewport meta becomes 980px. UA after load does not rerun sniffers | none |
| Touch emulation for hover:none and pointer:coarse | out | one CDP call | Not the same as a phone width. Media-feature overrides for hover and pointer did nothing here | none |
| Reduced motion, contrast, transparency, dark, reduced data | out | about 2–3 ms plus a frame for the event | Opt-in. Pages that ignore the query do not change. Not a freeze | none |
| Forced colours | out | about 3 ms | Skips `forced-color-adjust:none` and canvas. Combined with dark, the palette flips. PSM 7 can miss a bordered button | none |
| Vision deficiency and auto-dark | out | about 2.5 ms plus a screenshot (about 69 ms) | Invisible to `getComputedStyle` and to media events. Blur hurts OCR. Deuteranopia did not, on these phrases | none |
| `minimumFontSize` process flag | out | a browser launch, about 190 ms | Raises every font below the floor, including 16px when the floor is 24. `Page.setFontSizes` did not | none |
| Print media vs `page.pdf` | out | 3.7 ms vs 6.8 ms | Only PDF fires beforeprint. Emulated print does show print-only CSS | none |
| One stylesheet disabled, on a copy | page, on a copy | one evaluate | Stripping every sheet also opens ellipsis and shows every `display:none` gate | none |
| Reveal sheet, on a copy | page, on a copy | one style tag | Misses off-screen position and fixed ellipsis. Closed shadow and adopted sheets need their own pass | none |
| Viewport binary search | out | about 89 ms for two edges; 1.8 ms per resize | Read the observer after a frame. Fixed-width ellipsis needs a different lens | none |
| `scrollIntoView` for content-visibility | out | one scroll plus a frame | `textContent` already has the words. `innerText` does not, until it is on screen. A tall viewport was not enough here | none |
| CDP force `:hover` | out | one call after DOM.enable and CSS.enable | Shows the CSS panel and does not fire mouseenter | none |
| Element screenshot plus tesseract.js | out | about 30–55 ms per small crop after the worker is warm | Apache-2.0. PSM 11 for a bordered button. PSM 6 or 7 for a plain line. An 8px inset makes PSM 7 read the bordered one | tesseract.js Apache-2.0 |
| pngjs, for pixel means | out | in-process | MIT | pngjs MIT |
| Loop 2. Stable breakpoint key (transform kind, not the matrix numbers) | out | 30.7 ms (27.8–36.3) | Finds the 339/340 wrap. The live matrix does not | none |
| Loop 2. Computed-style atlas | out | about 45 ms | On F1 only forced colours moves anything. Opt-in lenses need a page that uses them | none |

Playwright is Apache-2.0. It is the driver, not something the page ships. tesseract.js (Apache-2.0) and pngjs (MIT) are licences PlayBlocks can ship. No GPL or AGPL library was used. Firefox and WebKit builds are MPL or LGPL pieces and did not run; they would be research-only if they had.

For a composite: keep these as lazy lenses on a copy. Do not fold auto-dark or a vision filter into the accessibility tree; the tree does not change. Do not treat a stylesheet strip as "the hidden text", because it also invents phone and print blocks and drops layout. Do not treat body `getComputedStyle` as the dark-mode result; Shoelace and auto-dark both disagree with the screenshot.

## 7. Cheapest to re-run

Re-picked across both loops. The loop 1 script below still runs and still covers the phone/user-agent split, F1's animation under reduced motion, forced colours versus the canvas bytes, and the modes-page 599/600 edge.

1. Stylesheet toggle. Loop 1, section 9. Median 2.1 ms (1.6–6) to disable link A and put it back, and 1.7 ms (1.5–3) to add and remove the reveal rule. Exact line is the `css-lens-cost` object in section 9.4.
2. F1 wrap, stable key. Loop 2, `node exp-l2-sig5.mjs` with the lab on 8801. Median 30.7 ms (27.8–36.3). Five of five searches returned 339/340. Exact JSON is in section 4.11.
3. PSM 7 versus PSM 11 on the saved forced-colours button, `out/l2-dpr1-forced-faint.png`. No browser. PSM 7 is empty in 2.4 ms. PSM 11 is `Pay now`, confidence 95, 18.1 ms. The 8px inset (`node exp-l2-inset.mjs`) makes PSM 7 read it, confidence 96, median 20.9 ms. Exact output is in section 4.11.
4. Forced colours against the canvas bytes. The loop 1 `cheap.mjs` check below, CHEAP3. About one page load.
5. Full-page luminance against the element crop. Loop 2, five runs, delta 0. Modes median 168.5 ms, F1 median 252.1 ms. Heavier than the others, kept because it is the claim that contradicted the expected Chromium drop.

Lab servers must be up: `node server.mjs 8801` and `node modes-server.mjs 8802`. Then `node cheap.mjs`. The file is the loop 1 check. Output from this machine:

```
CHEAP1 {"mediaOnly":{"banner":"UA-DESKTOP-BANNER","w":390,"phone":"block","touch":"none","fine":"block"},"uaOnly":{"banner":"UA-MOBILE-BANNER","w":900,"phone":"none","touch":"none","fine":"block"}}
CHEAP2 {"name":"slide","delta":167,"media":true}
CHEAP3 {"before":{"faint":"rgb(246, 246, 246)","lock":"rgb(246, 246, 246)"},"after":{"faint":"rgb(0, 0, 0)","lock":"rgb(246, 246, 246)","forced":true},"canvasBytesEqual":true,"canvasBytes":2724}
CHEAP4 {"lastSm":599,"firstOther":600,"ms":32}
CHEAP-BROWSER 156.0.8078.4
```

```js
// Four checks that finish in under two minutes. Needs the lab servers on 8801 and 8802.
import { chromium } from 'playwright';
const CHROME = '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const cdpMedia = (cdp, features, media = '') => cdp.send('Emulation.setEmulatedMedia', {
  media, features: Object.entries(features).map(([name, value]) => ({ name, value })),
});

// 1. Phone width versus mobile user-agent, kept apart.
{
  const ua = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';
  async function run(opts) {
    const c = await browser.newContext(opts);
    const p = await c.newPage();
    await p.goto('http://127.0.0.1:8802/modes');
    await p.waitForFunction(() => window.__lensReady);
    const s = await p.evaluate(() => ({
      banner: document.getElementById('ua-banner').textContent,
      w: innerWidth,
      phone: getComputedStyle(document.getElementById('phone-media')).display,
      touch: getComputedStyle(document.getElementById('touch-only')).display,
      fine: getComputedStyle(document.getElementById('fine-only')).display,
    }));
    await c.close();
    return s;
  }
  const mediaOnly = await run({ viewport: { width: 390, height: 844 } });
  const uaOnly = await run({ viewport: { width: 900, height: 700 }, userAgent: ua });
  console.log('CHEAP1', JSON.stringify({ mediaOnly, uaOnly }));
}

// 2. Reduced motion does not stop an animation that ignores the query. F1's #anim ignores it.
{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await p.goto('http://127.0.0.1:8801/f1');
  await p.waitForFunction(() => window.__ready);
  await cdpMedia(cdp, { 'prefers-reduced-motion': 'reduce' });
  const anim = await p.evaluate(async () => {
    const el = document.getElementById('anim');
    const a = el.getAnimations()[0];
    const t0 = a.currentTime;
    await new Promise((r) => setTimeout(r, 160));
    return { name: getComputedStyle(el).animationName, delta: Math.round(a.currentTime - t0), media: matchMedia('(prefers-reduced-motion: reduce)').matches };
  });
  console.log('CHEAP2', JSON.stringify(anim));
  await c.close();
}

// 3. Forced colours change the faint button and leave the canvas bitmap and the locked button alone.
{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await p.goto('http://127.0.0.1:8802/modes');
  await p.waitForFunction(() => window.__lensReady);
  const before = await p.evaluate(() => ({
    faint: getComputedStyle(document.getElementById('faint')).color,
    lock: getComputedStyle(document.getElementById('faint-lock')).color,
  }));
  const inkBefore = await p.locator('#ink').screenshot();
  await cdpMedia(cdp, { 'forced-colors': 'active' });
  const after = await p.evaluate(() => ({
    faint: getComputedStyle(document.getElementById('faint')).color,
    lock: getComputedStyle(document.getElementById('faint-lock')).color,
    forced: matchMedia('(forced-colors: active)').matches,
  }));
  const inkAfter = await p.locator('#ink').screenshot();
  let same = inkBefore.length === inkAfter.length;
  if (same) for (let i = 0; i < inkBefore.length; i++) if (inkBefore[i] !== inkAfter[i]) { same = false; break; }
  console.log('CHEAP3', JSON.stringify({ before, after, canvasBytesEqual: same, canvasBytes: inkBefore.length }));
  await c.close();
}

// 4. Binary search finds the 600px branch edge.
{
  const c = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8802/modes');
  await p.waitForFunction(() => window.__lensReady);
  const keyAt = async (w) => {
    await p.setViewportSize({ width: w, height: 700 });
    return p.evaluate(() => getComputedStyle(document.querySelector('.only-sm')).display !== 'none' ? 'sm' : 'other');
  };
  let lo = 200, hi = 900;
  const t0 = performance.now();
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await keyAt(mid) === 'sm') lo = mid; else hi = mid;
  }
  console.log('CHEAP4', JSON.stringify({ lastSm: lo, firstOther: hi, ms: Math.round(performance.now() - t0) }));
  await c.close();
}

console.log('CHEAP-BROWSER', await browser.version());
await browser.close();
```

Four claims in that one file:

1. Phone width and mobile user-agent reveal different blocks.
2. F1's animation still advances under reduced motion (delta 167, query matches).
3. Forced colours recolour the faint button, not the locked twin, and the canvas PNG is byte-identical.
4. The small/middle branch edge is 599 then 600, in 32 ms for one search.

A fifth cheap check is the follow-up's content-visibility scroll, viewport-frame events, and `isMobile` with and without a viewport meta. Same environment. Output is the `f1-cv-scroll`, `viewport-event-timing`, `ismobile-no-meta`, and `ismobile-with-meta` blocks in section 4.8. Code is `exp-follow.mjs`.

## 8. Open questions

- Firefox and WebKit never started. Whether forced colours, auto-dark, and `content-visibility` `innerText` differ there is unmeasured.
- `Page.setFontSizes` and OS text scale returned success and did nothing I could see. I do not know if a headed Chrome, or a font that uses `medium` after a reload with `Page.enable`, would move.
- I did not retry `CSS.setStyleSheetText` after `DOM.enable`. The in-page rewrite is the result I have.
- Shoelace's reduced-motion colour number is still contaminated. Fresh loads in loop 2 showed that 390px and forced colours do not change its wording. They did not re-test reduced motion on its own.
- PSM 6, 7, 8, 11, and 13 are now measured on the faint button and the ghost, at scale 1, 2, and 3. The blurred canvas was not in that sweep.
- The heavy brief expected a full-page screenshot to drop forced colours. Loop 2 ran it five times on the modes button and five times on F1's Save. Luminance delta was 0 both times, and `beforeprint` stayed 0. A page built around the exact Chromium bug, if it needs a fixed layer the stitch handles badly, was not built.
- A live transform matrix is the wrong thing to hash. Recording only whether the transform is `none` works, on this page. A page whose transform change is itself the layout change was not tested.
- A 5000px viewport left content-visibility `innerText` empty, and `scrollIntoView` filled it. I do not know the exact intersection rule this Chrome used.
- The red swatch's baseline mean was not pure red. Green and blue were. I did not chase the red pixels further.
- No component-library page beyond Shoelace's home page. No React or Vue dev build. That was a different session's gap, and it is still open here.

## 9. Gaps from the heavy brief

The brief's items 1, 2, 5, 6, 7, 8, and 10 were already in sections 4.2–4.8. I did not rerun them. I did not retry Firefox. What was still open: a layout search on F1 itself (the earlier search was the modes page), user-agent versus width on TodoMVC, whether `fullPage` drops forced colours, and a combined lens plus `deviceScaleFactor` 3 through OCR.

Code: `exp-heavy.mjs`, then `exp-heavy-layout.mjs` (the first layout key was wrong), then `exp-heavy-shot.mjs`. Same Chrome 156.0.8078.4, Playwright 1.64.0, headless.

### 9.1 Full-page screenshot and forced colours

Question: does `fullPage: true` lose the forced-colours paint that an element screenshot keeps, and does the page see a print?

Output:

```text
@@ fullpage-forced
{"before":{"box":{"x":0,"y":148,"width":133.40625,"height":46,"dpr":1,"scrollY":0},"noticed":{"seen":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"print":false,"forced":false,"color":"rgb(246, 246, 246)"},"el":{"pngW":134,"pngH":46,"n":6164,"r":243.2,"g":243.2,"b":243.2},"view":{"pngW":900,"pngH":700,"n":6164,"r":243.2,"g":243.2,"b":243.2},"full":{"pngW":900,"pngH":745,"n":6164,"r":243.2,"g":243.2,"b":243.2},"elBytes":829,"fullBytes":42801},"after":{"box":{"x":0,"y":148,"width":133.40625,"height":46,"dpr":1,"scrollY":0},"noticed":{"seen":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"print":false,"forced":true,"color":"rgb(0, 0, 0)"},"el":{"pngW":134,"pngH":46,"n":6164,"r":216.4,"g":216.4,"b":216.4},"view":{"pngW":900,"pngH":700,"n":6164,"r":216.4,"g":216.4,"b":216.4},"full":{"pngW":900,"pngH":745,"n":6164,"r":216.4,"g":216.4,"b":216.4},"elBytes":2105,"fullBytes":47719}}

@@ which-shot
{"element":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"print":false,"y":0},"viewport":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"print":false,"y":0},"fullPage":{"seen":{"resize":1,"vvResize":1,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"print":false,"y":0}}
```

The crop of `#faint` from the full-page PNG has the same pixel count and the same mean as the element PNG, before and after. Forced colours are in the stitched picture. `matchMedia('print')` stays false and `beforeprint` stays 0. The resize in the first block is the full-page shot, not the element shot.

### 9.2 F1 breakpoints, and a bad signature

Question: where does F1's layout actually change between 280px and 900px?

The first key used `getBoundingClientRect` on `#anim`. That box is sliding. The search returned lastLeft 320, firstRight 321, and then the two keys were the same string. That edge is the animation, not the layout. I am not counting it.

The replacement key uses `offsetLeft` / `offsetTop` / `offsetWidth` / `offsetHeight`, which ignore the transform. Exact `layoutEdge`, `visEdge`, and cost. The observer was reset once, before the five timed searches, and read after the last one plus two frames. 28 is that whole bench, not one search and not one event per width.

```text
"layoutEdge":{"lastLeft":339,"firstRight":340,"left":{"scrollH":4982,"saveY":611,"sizeY":144,"agreeY":125,"nameY":123,"vlistY":358,"glassVis":false,"scrollW":780},"right":{"scrollH":4963,"saveY":592,"sizeY":124,"agreeY":125,"nameY":123,"vlistY":339,"glassVis":false,"scrollW":780}}
"visEdge":{"lastLeft":601,"firstRight":602,"left":{"scrollH":4963,"saveY":592,"sizeY":124,"agreeY":125,"nameY":123,"vlistY":339,"glassVis":false,"scrollW":780},"right":{"scrollH":4963,"saveY":592,"sizeY":124,"agreeY":125,"nameY":123,"vlistY":339,"glassVis":true,"scrollW":780}}
"cost":{"median":92.3,"min":84.7,"max":96.6,"n":5,"samples":[84.7,87.6,92.3,94.4,96.6]}
"seen":{"resize":28,"vvResize":28,"ro":28,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}
```

At 339px and below, `#size` sits at offsetTop 144. At 340px it sits at 124, on the checkbox's line. Save, the virtual list, and the content-visibility block all move up by 19px. Eight rows either way. The glass box stays at x=600, width 180. It is off-screen until the viewport is wide enough for more than one pixel of it, which this threshold calls 602. `scrollWidth` stays 780 until the viewport itself passes 780 (sample 780 → scrollW 780, sample 781 → scrollW 781). That is overflow from the absolute glass, not a second component breakpoint.

Samples at 320 and 360, exact keys: scrollH 4982 then 4963, sizeY 144 then 124, glassVis false both times. Rows 8.

### 9.3 TodoMVC, user-agent against width

Question: does a mobile user-agent at desktop width reveal something a phone width does not, on the public demo?

One load each. Not a median. Text compared in full, then dropped from the log except the head and the length.

```text
@@ todomvc-ua-vs-width
{"uaOnly":{"name":"ua-only-1280","ms":768,"w":1280,"h":800,"ua":"Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36","n":15,"hidden":2,"newTodo":{"display":"inline-block","w":550},"footer":null,"todoapp":{"display":"block","w":550},"uaMobile":true,"textLen":145,"textHead":"This is just a demo of TodoMVC for testing, not the real TodoMVC app. todos Double-click to edit a todo Created by Remo H. Jansen Part of TodoMVC"},"widthOnly":{"name":"width-only-390","ms":730,"w":390,"h":844,"ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/156.0.8078.4 Safari/537.36","n":15,"hidden":2,"newTodo":{"display":"inline-block","w":390},"footer":null,"todoapp":{"display":"block","w":390},"uaMobile":false,"textLen":145,"textHead":"This is just a demo of TodoMVC for testing, not the real TodoMVC app. todos Double-click to edit a todo Created by Remo H. Jansen Part of TodoMVC"},"desktop":{"name":"desktop-1280","ms":718,"w":1280,"h":800,"ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/156.0.8078.4 Safari/537.36","n":15,"hidden":2,"newTodo":{"display":"inline-block","w":550},"footer":null,"todoapp":{"display":"block","w":550},"uaMobile":false,"textLen":145,"textHead":"This is just a demo of TodoMVC for testing, not the real TodoMVC app. todos Double-click to edit a todo Created by Remo H. Jansen Part of TodoMVC"},"uaOnlyTextEqualsDesktop":true,"widthOnlyTextEqualsDesktop":true,"uaOnlyTextEqualsWidth":true}
```

The three texts are equal. The phone width is the only one that changes a box, and it changes it to the viewport width. There is no sniffed banner on this demo. The modes page remains the place that split was visible.

### 9.4 Combo lens, and scale, through OCR

Question: does stacking reduced motion, forced colours, and more contrast, or shooting at device scale 3, change what OCR reads?

Media was set before navigation. tesseract.js printed `Estimating resolution as 244` on the 1x crops and `731` on the 3x crops. Those lines are not results. Five recognizes each. `first` is the first of the five; the exact counts are all five.

```text
@@ combo-ocr
{"plain":{"dpr":1,"forced":false,"contrast":false,"motion":false,"faint":"rgb(246, 246, 246)","lock":"rgb(246, 246, 246)","ghost":"rgb(255, 255, 255)","motionAnim":{"has":true,"delta":150,"name":"slide"},"deafAnim":{"has":true,"delta":167,"name":"slide"}},"forced":{"state":{"dpr":1,"forced":true,"contrast":false,"motion":false,"faint":"rgb(0, 0, 0)","lock":"rgb(246, 246, 246)","ghost":"rgb(0, 0, 0)","motionAnim":{"has":true,"delta":167,"name":"slide"},"deafAnim":{"has":true,"delta":167,"name":"slide"}},"faintPx":{"pngW":134,"pngH":46,"n":6164,"r":216.4,"g":216.4,"b":216.4},"ghostPx":{"pngW":900,"pngH":26,"n":23400,"r":246.3,"g":246.3,"b":246.3}},"forced3":{"state":{"dpr":3,"forced":true,"contrast":false,"motion":false,"faint":"rgb(0, 0, 0)","lock":"rgb(246, 246, 246)","ghost":"rgb(0, 0, 0)","motionAnim":{"has":true,"delta":150,"name":"slide"},"deafAnim":{"has":true,"delta":167,"name":"slide"}},"faintPx":{"pngW":402,"pngH":138,"n":55476,"r":216,"g":216,"b":216}},"combo":{"state":{"dpr":1,"forced":true,"contrast":true,"motion":true,"faint":"rgb(0, 0, 0)","lock":"rgb(246, 246, 246)","ghost":"rgb(0, 0, 0)","motionAnim":{"has":false,"name":"none"},"deafAnim":{"has":true,"delta":167,"name":"slide"}},"faintPx":{"pngW":134,"pngH":46,"n":6164,"r":216.4,"g":216.4,"b":216.4},"ghostPx":{"pngW":900,"pngH":26,"n":23400,"r":246.3,"g":246.3,"b":246.3}},"combo3":{"state":{"dpr":3,"forced":true,"contrast":true,"motion":true,"faint":"rgb(0, 0, 0)","lock":"rgb(246, 246, 246)","ghost":"rgb(0, 0, 0)","motionAnim":{"has":false,"name":"none"},"deafAnim":{"has":true,"delta":150,"name":"slide"}},"faintPx":{"pngW":402,"pngH":138,"n":55476,"r":216,"g":216,"b":216},"ghostPx":{"pngW":2700,"pngH":78,"n":210600,"r":246.2,"g":246.2,"b":246.2}},"jobs":[{"tag":"dpr1-plain-faint-psm7","psm":"7","exacts":5,"ms":{"median":35.7,"min":31.2,"max":89},"first":{"text":"Pay now","conf":95,"exact":true}},{"tag":"dpr1-forced-faint-psm7","psm":"7","exacts":0,"ms":{"median":3.5,"min":2.7,"max":4.6},"first":{"text":"","conf":0,"exact":false}},{"tag":"dpr1-forced-faint-psm11","psm":"11","exacts":5,"ms":{"median":20.1,"min":18,"max":43.1},"first":{"text":"Pay now","conf":95,"exact":true}},{"tag":"dpr3-forced-faint-psm7","psm":"7","exacts":0,"ms":{"median":9.2,"min":8.4,"max":10.9},"first":{"text":"","conf":0,"exact":false}},{"tag":"dpr3-forced-faint-psm11","psm":"11","exacts":5,"ms":{"median":26.2,"min":24.2,"max":29.1},"first":{"text":"Pay now","conf":95,"exact":true}},{"tag":"dpr1-combo-faint-psm7","psm":"7","exacts":0,"ms":{"median":2.7,"min":2.6,"max":5.1},"first":{"text":"","conf":0,"exact":false}},{"tag":"dpr1-combo-faint-psm11","psm":"11","exacts":5,"ms":{"median":18.2,"min":17.1,"max":22.2},"first":{"text":"Pay now","conf":95,"exact":true}},{"tag":"dpr3-combo-faint-psm7","psm":"7","exacts":0,"ms":{"median":8.9,"min":8.9,"max":14},"first":{"text":"","conf":0,"exact":false}},{"tag":"dpr3-combo-faint-psm11","psm":"11","exacts":5,"ms":{"median":25.4,"min":25,"max":26.2},"first":{"text":"Pay now","conf":95,"exact":true}},{"tag":"dpr1-forced-ghost-psm7","psm":"7","exacts":5,"ms":{"median":33.5,"min":32.4,"max":37.7},"first":{"text":"Ghostwhite secret","conf":93,"exact":true}},{"tag":"dpr3-combo-ghost-psm7","psm":"7","exacts":5,"ms":{"median":48.1,"min":47.7,"max":50.4},"first":{"text":"Ghostwhite secret","conf":93,"exact":true}}]}
@@ css-lens-cost
{"toggleSheetA":{"median":2.1,"min":1.6,"max":6,"n":5,"samples":[1.6,2,2.1,2.1,6]},"revealTagOnOff":{"median":1.7,"min":1.5,"max":3,"n":5,"samples":[1.5,1.6,1.7,2.4,3]}}
```

The combo freezes only the animation that opted in. Adding contrast does not flip the forced palette (the faint button stays black, not the white-on-black from forced colours plus dark). The locked button stays `rgb(246, 246, 246)`. Scale 3 makes a 402×138 button image instead of 134×46 and PSM 7 still returns empty. The ghost shot is the full block box (900×26 at 1x, 2700×78 at 3x) and both read exactly, same confidence.

### 9.5 What I left alone

Reduced motion on F1, vision filters, the modes-page breakpoint pair at 599/600 and 1023/1024, stylesheet text diffs, Shoelace, and the in-page versus lift OCR of the 11px line are unchanged from sections 4.3–4.7. Sheet-toggle cost, because the brief asked for a time: disable link A and turn it back on, median 2.1 (1.6–6); append the reveal rule and remove it, median 1.7 (1.5–3). Five each. That does not re-open the question of which strings appear.

## Appendix: sources that were run

The fixture server is the shared file plus `+` between the HTML template lines. The other files are the extra page and the runs.

### `server.mjs`

```js
// Lab fixtures F1, F2, F3 in one file. Node 20+, no dependencies.
//   node server.mjs [port]          (default 8801)
//   /f1                     lab page
//   /f2?rows=50000          lab page + big table (rows up to 200000)
//   /f3                     lab page after edits (same data-truth keys as /f1). Its typed, ticked and chosen
//                           state is set as properties by its own script, and its dialog is already open (modal).
//   any of them also take   ?targets=N   to add N extra buttons (for matching at scale)
//   /api/items              200 items (JSON)
// Truth keys: every target carries data-truth="..." . Matchers must NEVER read it. Only the scorer may.
import { createServer } from 'node:http';
const ITEMS = Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`);

function page(variant, rows, targets) {
  const f3 = variant === 'f3';
  const names = { a: 'Alpha', b: 'Beta', c: 'Gamma' };
  const order = f3 ? ['c', 'a', 'b'] : ['a', 'b', 'c'];
  const li = order.map((k) => `<li data-truth="row-${k}"><button data-truth="edit-${k}">Edit</button> ${names[k]}</li>`).join('');
  const extra = Array.from({ length: targets }, (_, i) => {
    // F3 edits at scale: every 5th button renamed, every 7th row moved to the end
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
+`<style>`
+`body{margin:0;font:14px sans-serif}`
+`header{position:sticky;top:0;background:#246;color:#fff;height:32px;z-index:5}`
+`@keyframes slide{from{transform:translateX(0)}to{transform:translateX(160px)}}`
+`#anim{width:30px;height:30px;background:#c33;animation:slide 1.2s linear infinite}`
+`#vlist{height:160px;overflow:auto;border:1px solid #888;position:relative}`
+`#vlist .spacer{height:${200 * 24}px} #vlist .row{position:absolute;left:0;right:0;height:24px}`
+`#stage{position:relative;height:60px}`
+`#glass{position:absolute;left:600px;top:10px;width:180px;height:40px;pointer-events:none;background:rgba(0,0,0,.08)}`
+`#under{position:absolute;left:600px;top:10px;width:180px;height:40px}`
+`#scrollbox{width:200px;height:60px;overflow:auto;border:1px solid #888}`
+`#cv{content-visibility:auto;contain-intrinsic-size:auto 120px;height:120px;margin-top:1200px}`
+`#pop{position:fixed;left:520px;top:200px;margin:0}`
+`</style></head><body>`
+`<header data-truth="hdr">Composite lab</header>`
+`${f3 ? '<div id="banner" style="height:50px;background:#fe8" data-truth="banner">New banner</div>' : ''}`
+`<div id="anim" data-truth="anim"></div>`
+`<div id="stage"><button id="under" data-truth="under">Under the glass</button><div id="glass" data-truth="glass"></div></div>`
+`<label>Name <input id="name" data-truth="name"></label> <label><input type="checkbox" id="agree" data-truth="agree"> Agree</label>`
+`<select id="size" data-truth="size"><option>Small</option><option>Large</option></select>`
+`<div id="host" data-truth="host"></div>`
+`<canvas id="cv2" width="260" height="40" data-truth="canvas"></canvas>`
+`<div aria-hidden="true" id="ah" data-truth="ah">Decorative label</div>`
+`<span id="ghost" style="color:#fff" data-truth="ghost">Ghostwhite secret</span> <span style="color:rgba(0,0,0,0)" data-truth="clear">Clearink note</span>`
+`<div id="nodisp" style="display:none" data-truth="nodisp">Hidden panel text</div>`
+`<div inert data-truth="inert"><button id="inertbtn" data-truth="inertbtn">Inert action</button></div>`
+`<details id="det" data-truth="det"><summary>More</summary>Details body text</details>`
+`<div id="scrollbox" data-truth="scrollbox">${Array.from({ length: 12 }, (_, i) => `<div>Scroll line ${i}</div>`).join('')}</div>`
+`<div id="vlist" data-truth="vlist"><div class="spacer"></div></div>`
+`<ul id="rows">${li}</ul>`
+`${many}`
+`<button id="save" data-truth="save">${f3 ? 'Save changes' : 'Save'}</button>`
+`<dialog id="dlg" data-truth="dlg"><p>Are you sure?</p><button data-truth="dlg-ok">OK</button></dialog>`
+`<div id="pop" popover="manual" data-truth="pop">Popover content <button data-truth="pop-btn">Pop action</button></div>`
+`<section id="cv" data-truth="cv">Content-visibility text, far down</section>`
+`<p style="margin-top:3000px" data-truth="bottom">Bottom text far below the fold</p>`
+`${big}`
+`<script>`
+`window.__ticks=0; setInterval(()=>window.__ticks++,50);`
+`const sr=document.getElementById('host').attachShadow({mode:'closed'});`
+`sr.innerHTML='<button data-truth="shadow-btn">Closed shadow action</button>';`
+`const cx=document.getElementById('cv2').getContext('2d'); cx.font='22px sans-serif'; cx.fillText('CANVAS TOTAL 42',8,28);`
+`const sheet=new CSSStyleSheet(); sheet.replaceSync('#save{background:rgb(10,120,60);color:#fff}'); document.adoptedStyleSheets=[sheet];`
+`document.getElementById('pop').showPopover();`
+`fetch('/api/items').then(r=>r.json()).then(items=>{`
+`  const box=document.getElementById('vlist');`
+`  const draw=()=>{ box.querySelectorAll('.row').forEach(r=>r.remove()); const first=Math.floor(box.scrollTop/24);`
+`    for(let i=first;i<Math.min(items.length,first+8);i++){const d=document.createElement('div');d.className='row';d.style.top=(i*24)+'px';d.textContent=items[i];box.appendChild(d);} };`
+`  box.addEventListener('scroll',draw); draw();`
+`  ${f3 ? "document.getElementById('name').value='Ada Lovelace'; document.getElementById('agree').checked=true; document.getElementById('size').value='Large'; document.getElementById('dlg').showModal();" : ''}`
+`  window.__ready=true; });`
+`</script></body></html>`;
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
}).listen(port, '127.0.0.1', () => console.log`lab on http://127.0.0.1:${port}/f1 /f2 /f3`);
```

### `prepare.mjs`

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

### `observer.mjs`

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

### `modes-server.mjs`

```js
// Extra local page for lenses F1 does not have.
// Not a rewrite of the shared fixture. Served only on 127.0.0.1:8802.
//   /modes
//   /sheets/a.css  /sheets/b.css
import { createServer } from 'node:http';

const A_CSS = `#secret-a{display:none;color:navy}\n#from-a{outline:1px solid navy}\n`;
const B_CSS = `#secret-b{display:none;color:maroon}\n`;

const HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Lens modes</title>
<link rel="stylesheet" href="/sheets/a.css" id="link-a">
<link rel="stylesheet" href="/sheets/b.css" id="link-b">
<style id="inline-sheet">
body{margin:0;font:16px sans-serif;background:#fff;color:#111}
#secret-inline{display:none}
#hover-panel{display:none;background:#eef;padding:4px}
#hover-menu:hover #hover-panel{display:block}
#coarse-only,#touch-only,#hover-none-only,#fine-only,#any-coarse-only{display:none}
@media (hover: none), (pointer: coarse) { #hover-panel{display:block} }
@media (pointer: coarse) { #coarse-only,#touch-only{display:block} }
@media (hover: none) { #hover-none-only{display:block} }
@media (hover: hover) and (pointer: fine) { #fine-only{display:block} }
@media (any-pointer: coarse) { #any-coarse-only{display:block} }
#phone-media,#tablet-media,#desktop-media,.only-sm,.only-md,.only-lg{display:none}
@media (max-width: 600px) { #phone-media{display:block} }
@media (min-width: 601px) and (max-width: 1024px) { #tablet-media{display:block} }
@media (min-width: 1025px) { #desktop-media{display:block} }
@media (max-width: 599px) { .only-sm{display:block} }
@media (min-width: 600px) and (max-width: 1023px) { .only-md{display:block} }
@media (min-width: 1024px) { .only-lg{display:block} }
#trunc-fixed{width:140px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;border:1px solid #ccc}
#trunc-fluid{width:25vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;border:1px solid #ccc}
#faint,#faint-lock{background:#f3f3f3;color:#f6f6f6;border:1px solid #f0f0f0;font-size:28px;padding:6px 12px}
#faint-lock{forced-color-adjust:none}
#ghost{color:#fff;font-size:22px;background:#fff}
#motion,#motion-deaf{width:36px;height:36px;background:#c33;animation:slide 1.2s linear infinite}
#motion-deaf{background:#36c}
@keyframes slide{from{transform:translateX(0)}to{transform:translateX(80px)}}
#motion-only{display:none}
@media (prefers-reduced-motion: reduce) {
  #motion{animation:none;background:#060}
  #motion-only{display:block}
}
#contrast-only{display:none}
#soft{color:#c8c8c8;font-size:20px}
@media (prefers-contrast: more) {
  #contrast-only{display:block}
  #soft{color:#000;font-weight:700}
}
#trans-only{display:none}
#glassnote{opacity:0.12;font-size:22px}
#blurcard,#blur-deaf{backdrop-filter:blur(6px);background:rgba(255,255,255,.25);padding:6px}
@media (prefers-reduced-transparency: reduce) {
  #glassnote{opacity:1}
  #trans-only{display:block}
  #blurcard{backdrop-filter:none;background:#fff}
}
#dark-only{display:none}
#light-only{display:block}
#scheme{background:#fff;color:#111;padding:8px;border:1px solid #ccc}
@media (prefers-color-scheme: dark) {
  #scheme{background:#111;color:#eee}
  #dark-only{display:block}
  #light-only{display:none}
}
#print-only,#data-only,#portrait-only,#landscape-only{display:none}
@media print { #print-only{display:block} }
@media (prefers-reduced-data: reduce) { #data-only{display:block} }
@media (orientation: portrait) { #portrait-only{display:block} }
@media (orientation: landscape) { #landscape-only{display:block} }
#hidden-display{display:none}
#hidden-vis{visibility:hidden}
#hidden-op{opacity:0}
#offscreen{position:absolute;left:-4000px;top:0}
#tiny{font-size:8px}
#medium{font-size:medium}
#norm{font-size:16px}
#redgreen{background:#0a0;color:#c00;font-size:22px;font-weight:700;display:inline-block;padding:4px}
#micro{font-size:11px}
#swatches div{width:48px;height:48px;display:inline-block}
#host{display:inline-block}
</style></head><body>
<header id="hdr">Lens lab</header>
<div id="ua-banner">UA-PENDING</div>
<nav id="hover-menu">Menu title<div id="hover-panel">Hover menu item Alpha</div></nav>
<div id="coarse-only">COARSE-ONLY</div>
<div id="touch-only">TOUCH-ONLY</div>
<div id="hover-none-only">HOVER-NONE-ONLY</div>
<div id="fine-only">FINE-ONLY</div>
<div id="any-coarse-only">ANY-COARSE-ONLY</div>
<div id="phone-media">PHONE-MEDIA</div>
<div id="tablet-media">TABLET-MEDIA</div>
<div id="desktop-media">DESKTOP-MEDIA</div>
<div class="only-sm">BRANCH-SM</div>
<div class="only-md">BRANCH-MD</div>
<div class="only-lg">BRANCH-LG</div>
<div id="trunc-fixed">TRUNCATED FULL PHRASE ALPHA BETA GAMMA</div>
<div id="trunc-fluid">TRUNCATED FULL PHRASE ALPHA BETA GAMMA</div>
<button id="faint">Pay now</button>
<button id="faint-lock">Pay now</button>
<div id="ghost">Ghostwhite secret</div>
<div id="motion"></div>
<div id="motion-deaf"></div>
<div id="motion-only">MOTION-ONLY</div>
<div id="contrast-only">CONTRAST-ONLY</div>
<div id="soft">Soft grey label</div>
<div id="glassnote">GLASS NOTE READABLE</div>
<div id="trans-only">TRANS-ONLY</div>
<div id="band" style="background:#246;padding:8px">
  <div id="blurcard">BLUR CARD</div>
  <div id="blur-deaf">BLUR DEAF</div>
</div>
<div id="scheme">Scheme block</div>
<div id="dark-only">DARK-ONLY</div>
<div id="light-only">LIGHT-ONLY</div>
<div id="print-only">PRINT-ONLY</div>
<div id="data-only">DATA-ONLY</div>
<div id="portrait-only">PORTRAIT-ONLY</div>
<div id="landscape-only">LANDSCAPE-ONLY</div>
<div id="secret-inline">SECRET-INLINE</div>
<div id="secret-a">SECRET-A</div>
<div id="secret-b">SECRET-B</div>
<div id="hidden-display">HIDDEN-DISPLAY</div>
<div id="hidden-vis">HIDDEN-VIS</div>
<div id="hidden-op">HIDDEN-OPACITY</div>
<div id="offscreen">OFFSCREEN-TEXT</div>
<details id="det"><summary>More</summary><div id="det-body">DETAILS-BODY</div></details>
<div id="tiny">TinyFontText</div>
<div id="medium">MediumFontText</div>
<div id="norm">NormalFontText</div>
<div id="redgreen">REDGREEN LABEL</div>
<div id="comp"><span id="micro">micro component PAY-8841</span></div>
<canvas id="ink" width="280" height="48"></canvas>
<div id="host"></div>
<div id="swatches"><div id="sw-red" style="background:#f00"></div><div id="sw-green" style="background:#0f0"></div><div id="sw-blue" style="background:#00f"></div></div>
<script>
const ua = navigator.userAgent;
const mobile = /Mobile|Android|iPhone|iPad/i.test(ua);
document.getElementById('ua-banner').textContent = mobile ? 'UA-MOBILE-BANNER' : 'UA-DESKTOP-BANNER';
const cx = document.getElementById('ink').getContext('2d');
cx.fillStyle = '#fff'; cx.fillRect(0,0,280,48);
cx.fillStyle = '#111'; cx.font = '20px sans-serif'; cx.fillText('CANVAS TOTAL 42', 8, 30);
const sr = document.getElementById('host').attachShadow({mode:'closed'});
window.__sr = sr;
sr.innerHTML = '<style>button{font-size:11px;background:#fff;color:#111}</style><button id="shadow-btn">Closed shadow action PAY</button>';
window.__hoverEnter = 0;
document.getElementById('hover-menu').addEventListener('mouseenter', () => window.__hoverEnter++);
window.__lensSeen = { media: 0, resize: 0 };
for (const q of ['(hover: none)','(pointer: coarse)','(prefers-reduced-motion: reduce)','(forced-colors: active)','(prefers-contrast: more)','(prefers-reduced-transparency: reduce)','(prefers-color-scheme: dark)','(prefers-reduced-data: reduce)','print','(orientation: portrait)'])
  matchMedia(q).addEventListener('change', () => window.__lensSeen.media++);
addEventListener('resize', () => window.__lensSeen.resize++);
window.__lensReady = true;
</script>
</body></html>`;

const port = Number(process.argv[2] || 8802);
let hits = 0;
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/favicon.ico') { r.writeHead(204); return r.end(); }
  if (u.pathname === '/hits') {
    r.writeHead(200, { 'content-type': 'text/plain' }); return r.end(String(hits));
  }
  hits++;
  if (u.pathname === '/sheets/a.css') {
    r.writeHead(200, { 'content-type': 'text/css' }); return r.end(A_CSS);
  }
  if (u.pathname === '/sheets/b.css') {
    r.writeHead(200, { 'content-type': 'text/css' }); return r.end(B_CSS);
  }
  if (u.pathname === '/modes') {
    r.writeHead(200, { 'content-type': 'text/html' }); return r.end(HTML);
  }
  r.writeHead(404); r.end('use /modes');
}).listen(port, '127.0.0.1', () => console.log('modes on http://127.0.0.1:' + port + '/modes'));
```

### `lib.mjs`

```js
import { chromium } from 'playwright';
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { OBSERVER } from './observer.mjs';

export const CHROME = '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';
export const MODES = 'http://127.0.0.1:8802/modes';
export const F1 = 'http://127.0.0.1:8801/f1';
export const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';

export function launch(args = []) {
  return chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...args],
  });
}

export async function bench(fn, n = 5) {
  const t = [];
  let last;
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    last = await fn(i);
    t.push(performance.now() - a);
  }
  t.sort((x, y) => x - y);
  return { median: +t[Math.floor(n / 2)].toFixed(1), min: +t[0].toFixed(1), max: +t[n - 1].toFixed(1), n, samples: t.map((x) => +x.toFixed(1)), last };
}

export async function newPage(browser, opts = {}) {
  const {
    observer = true,
    viewport = { width: 900, height: 700 },
    ...rest
  } = opts;
  const c = await browser.newContext({ viewport, ...rest });
  if (observer) await c.addInitScript(OBSERVER);
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  const cdp = await c.newCDPSession(p);
  return { c, p, cdp, errors };
}

export async function setMedia(cdp, features, media = '') {
  const list = Object.entries(features).map(([name, value]) => ({ name, value }));
  await cdp.send('Emulation.setEmulatedMedia', { media, features: list });
}

export function log(title, obj) {
  console.log('\n@@ ' + title);
  console.log(typeof obj === 'string' ? obj : JSON.stringify(obj));
}

export function meanRGB(path) {
  const png = PNG.sync.read(fs.readFileSync(path));
  let r = 0, g = 0, b = 0, n = 0, edge = 0, en = 0;
  const { width, height, data } = png;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
      if (x + 1 < width && (x % 2 === 0) && (y % 2 === 0)) {
        const j = i + 4;
        edge += Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
        en++;
      }
    }
  }
  return {
    w: width, h: height, bytes: fs.statSync(path).size,
    r: +(r / n).toFixed(1), g: +(g / n).toFixed(1), b: +(b / n).toFixed(1),
    energy: en ? +(edge / en).toFixed(2) : 0,
  };
}

const PACK_SRC = () => {
  const ids = arguments[0];
  const doAnim = arguments[1];
  function pack(el) {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      display: cs.display,
      visibility: cs.visibility,
      opacity: +Number(cs.opacity).toFixed(3),
      color: cs.color,
      bg: cs.backgroundColor,
      fontSize: cs.fontSize,
      anim: cs.animationName,
      play: cs.animationPlayState,
      backdrop: cs.backdropFilter || '',
      filter: cs.filter || '',
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      scrollW: el.scrollWidth, clientW: el.clientWidth,
      text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    };
  }
  const nodes = {};
  for (const id of ids) {
    const el = id.startsWith('.') ? document.querySelector(id) : document.getElementById(id);
    nodes[id] = pack(el);
  }
  const queries = {
    hoverNone: '(hover: none)', hoverHover: '(hover: hover)',
    pointerCoarse: '(pointer: coarse)', pointerFine: '(pointer: fine)',
    anyCoarse: '(any-pointer: coarse)', anyFine: '(any-pointer: fine)',
    reducedMotion: '(prefers-reduced-motion: reduce)',
    forced: '(forced-colors: active)',
    contrastMore: '(prefers-contrast: more)', contrastCustom: '(prefers-contrast: custom)', contrastLess: '(prefers-contrast: less)',
    reducedTrans: '(prefers-reduced-transparency: reduce)',
    dark: '(prefers-color-scheme: dark)', light: '(prefers-color-scheme: light)',
    reducedData: '(prefers-reduced-data: reduce)',
    portrait: '(orientation: portrait)', landscape: '(orientation: landscape)',
    print: 'print', screen: 'screen',
    sm: '(max-width: 599px)', md: '(min-width: 600px) and (max-width: 1023px)', lg: '(min-width: 1024px)',
    phone: '(max-width: 600px)',
    inverted: '(inverted-colors: inverted)',
  };
  const media = {};
  for (const [k, q] of Object.entries(queries)) {
    try { media[k] = matchMedia(q).matches; } catch (e) { media[k] = String(e); }
  }
  return { pack, nodes, media, doAnim };
};

export async function probe(page, ids, { animIds = [] } = {}) {
  return page.evaluate(async ({ ids, animIds }) => {
    function pack(el) {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        display: cs.display,
        visibility: cs.visibility,
        opacity: +Number(cs.opacity).toFixed(3),
        color: cs.color,
        bg: cs.backgroundColor,
        fontSize: cs.fontSize,
        fontFamily: cs.fontFamily,
        anim: cs.animationName,
        play: cs.animationPlayState,
        backdrop: cs.backdropFilter || '',
        filter: cs.filter || '',
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        scrollW: el.scrollWidth, clientW: el.clientWidth,
        text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90),
      };
    }
    const nodes = {};
    for (const id of ids) {
      const el = id.startsWith('.') ? document.querySelector(id) : document.getElementById(id);
      nodes[id] = pack(el);
    }
    const queries = {
      hoverNone: '(hover: none)', hoverHover: '(hover: hover)',
      pointerCoarse: '(pointer: coarse)', pointerFine: '(pointer: fine)',
      anyCoarse: '(any-pointer: coarse)', anyFine: '(any-pointer: fine)',
      reducedMotion: '(prefers-reduced-motion: reduce)',
      forced: '(forced-colors: active)',
      contrastMore: '(prefers-contrast: more)', contrastCustom: '(prefers-contrast: custom)', contrastLess: '(prefers-contrast: less)',
      reducedTrans: '(prefers-reduced-transparency: reduce)',
      dark: '(prefers-color-scheme: dark)', light: '(prefers-color-scheme: light)',
      reducedData: '(prefers-reduced-data: reduce)',
      portrait: '(orientation: portrait)', landscape: '(orientation: landscape)',
      print: 'print', screen: 'screen',
      sm: '(max-width: 599px)', md: '(min-width: 600px) and (max-width: 1023px)', lg: '(min-width: 1024px)',
      phone: '(max-width: 600px)',
      inverted: '(inverted-colors: inverted)',
    };
    const media = {};
    for (const [k, q] of Object.entries(queries)) {
      try { media[k] = matchMedia(q).matches; } catch (e) { media[k] = String(e); }
    }
    const anim = {};
    for (const id of animIds) {
      const el = document.getElementById(id);
      const a = el && el.getAnimations ? el.getAnimations()[0] : null;
      if (!a) { anim[id] = { has: false, name: el ? getComputedStyle(el).animationName : null }; continue; }
      const t0 = a.currentTime;
      await new Promise((r) => setTimeout(r, 160));
      anim[id] = { has: true, delta: Math.round(a.currentTime - t0), play: a.playState, name: getComputedStyle(el).animationName };
    }
    let shadow = null;
    if (window.__sr) {
      const b = window.__sr.querySelector('button');
      if (b) shadow = { text: b.textContent, fontSize: getComputedStyle(b).fontSize, color: getComputedStyle(b).color };
    }
    return {
      nodes, media, anim, shadow,
      ua: navigator.userAgent,
      banner: document.getElementById('ua-banner') ? document.getElementById('ua-banner').textContent : null,
      hoverEnter: window.__hoverEnter || 0,
      seen: window.__seen ? { ...window.__seen } : null,
      lensSeen: window.__lensSeen ? { ...window.__lensSeen } : null,
      w: innerWidth, h: innerHeight,
      dpr: devicePixelRatio,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      ticks: window.__ticks ?? null,
    };
  }, { ids, animIds });
}

export function shown(n) {
  if (!n) return false;
  return n.display !== 'none' && n.visibility !== 'hidden' && n.opacity > 0.05 && n.w > 0 && n.h > 0 && n.x > -2000;
}

export function visMap(snap, ids) {
  const o = {};
  for (const id of ids) o[id] = shown(snap.nodes[id]);
  return o;
}

export function pick(snap, ids, fields) {
  const o = {};
  for (const id of ids) {
    const n = snap.nodes[id];
    if (!n) { o[id] = null; continue; }
    const row = {};
    for (const f of fields) row[f] = n[f];
    o[id] = row;
  }
  return o;
}

export const MODE_IDS = [
  'ua-banner', 'hover-panel', 'coarse-only', 'touch-only', 'hover-none-only', 'fine-only', 'any-coarse-only',
  'phone-media', 'tablet-media', 'desktop-media', '.only-sm', '.only-md', '.only-lg',
  'trunc-fixed', 'trunc-fluid', 'faint', 'faint-lock', 'ghost', 'motion', 'motion-deaf', 'motion-only',
  'contrast-only', 'soft', 'glassnote', 'trans-only', 'blurcard', 'blur-deaf', 'scheme', 'dark-only', 'light-only',
  'print-only', 'data-only', 'portrait-only', 'landscape-only', 'secret-inline', 'secret-a', 'secret-b',
  'hidden-display', 'hidden-vis', 'hidden-op', 'offscreen', 'tiny', 'medium', 'norm', 'redgreen', 'micro', 'ink', 'host', 'det',
  'sw-red', 'sw-green', 'sw-blue',
];

export async function axSummary(cdp) {
  await cdp.send('Accessibility.enable');
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const interesting = [];
  for (const n of nodes) {
    const name = n.name && n.name.value ? String(n.name.value) : '';
    const role = n.role && n.role.value ? n.role.value : '';
    if (/Pay now|Ghostwhite|Clearink|CANVAS|Decorative|SECRET|HIDDEN|TRUNCATED|micro component|Closed shadow|REDGREEN|TinyFont|GLASS NOTE|Hover menu|Inert|Hidden panel|Content-visibility|Bottom text/i.test(name)) {
      interesting.push({ role, name: name.slice(0, 80), ignored: !!(n.ignored) });
    }
  }
  return { count: nodes.length, interesting };
}

export async function shot(page, sel, path) {
  await page.locator(sel).screenshot({ path });
  return meanRGB(path);
}
```

### `exp-fixture.mjs`

```js
import { chromium } from 'playwright';
import { launch, newPage, log, F1, axSummary } from './lib.mjs';
import { prepare } from './prepare.mjs';
import fs from 'node:fs';

const pw = JSON.parse(fs.readFileSync(new URL('../../node_modules/playwright/package.json', import.meta.url), 'utf8')).version;

const browser = await launch();
log('env', {
  browser: await browser.version(),
  playwright: pw,
  node: process.version,
  headless: true,
  executable: '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',
});

const { c, p, cdp, errors } = await newPage(browser);
await p.goto(F1);
await prepare(p);
await p.evaluate(() => window.__resetSeen());
await p.waitForTimeout(200);
const info = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('#vlist .row')].map((r) => r.textContent);
  return {
    title: document.title,
    ready: window.__ready,
    ticks: window.__ticks,
    rows: rows.length,
    first: rows[0] || null,
    last: rows[rows.length - 1] || null,
    popover: document.getElementById('pop').matches(':popover-open'),
    dialog: document.getElementById('dlg').open,
    name: document.getElementById('name').value,
    agree: document.getElementById('agree').checked,
    size: document.getElementById('size').value,
    canvas: document.getElementById('cv2').toDataURL().slice(0, 32),
    saveBg: getComputedStyle(document.getElementById('save')).backgroundColor,
    anim: getComputedStyle(document.getElementById('anim')).animationName,
    seen: { ...window.__seen },
    globals: window.__newGlobals(),
  };
});
const ax = await axSummary(cdp);
const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
let truth = 0;
const texts = [];
(function walk(n) {
  if (n.attributes) {
    for (let i = 0; i < n.attributes.length; i += 2) if (n.attributes[i] === 'data-truth') truth++;
  }
  if (n.nodeName === '#text' && n.nodeValue && n.nodeValue.trim()) texts.push(n.nodeValue.trim().slice(0, 40));
  for (const ch of n.children || []) walk(ch);
  for (const s of n.shadowRoots || []) walk(s);
  if (n.contentDocument) walk(n.contentDocument);
})(doc.root);
log('f1', { ...info, pageErrors: errors, axCount: ax.count, axInteresting: ax.interesting, truthCountPierced: truth, shadowText: texts.filter((t) => /shadow|CANVAS|Ghost|Clear|Hidden|Inert|Decorative|Popover|Bottom|Content-visibility/i.test(t)) });
await c.close();
await browser.close();
```

### `exp-device.mjs`

```js
import fs from 'node:fs';
import { launch, newPage, log, probe, visMap, MODE_IDS, MODES, setMedia, bench, MOBILE_UA } from './lib.mjs';

const SHOW = ['hover-panel', 'coarse-only', 'touch-only', 'hover-none-only', 'fine-only', 'any-coarse-only', 'phone-media', 'tablet-media', 'desktop-media', '.only-sm', '.only-md', '.only-lg', 'portrait-only', 'landscape-only'];
const MEDIA_KEYS = ['hoverNone', 'hoverHover', 'pointerCoarse', 'pointerFine', 'anyCoarse', 'anyFine', 'phone', 'sm', 'md', 'lg', 'portrait', 'landscape'];

function slim(s) {
  return {
    banner: s.banner,
    navMobile: /Mobile/.test(s.ua),
    w: s.w, h: s.h, dpr: s.dpr,
    shown: visMap(s, SHOW),
    media: Object.fromEntries(MEDIA_KEYS.map((k) => [k, s.media[k]])),
    seen: s.seen, lensSeen: s.lensSeen, hoverEnter: s.hoverEnter,
  };
}

async function open(browser, opts = {}) {
  const box = await newPage(browser, opts);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => { window.__resetSeen(); window.__lensSeen.media = 0; window.__lensSeen.resize = 0; window.__hoverEnter = 0; });
  return box;
}

const browser = await launch();
log('browser', await browser.version());

const cases = [];
async function runCase(name, opts, after) {
  const box = await open(browser, opts);
  if (after) await after(box);
  const s = await probe(box.p, MODE_IDS);
  cases.push({ name, ...slim(s) });
  await box.c.close();
}

await runCase('desktop-900', { viewport: { width: 900, height: 700 } });
await runCase('media-only-phone-390', { viewport: { width: 390, height: 844 }, userAgent: undefined });
await runCase('ua-only-mobile-900', { viewport: { width: 900, height: 700 }, userAgent: MOBILE_UA });
await runCase('ua-and-media-phone', { viewport: { width: 390, height: 844 }, userAgent: MOBILE_UA, hasTouch: true, isMobile: true });
await runCase('hasTouch-only-900', { viewport: { width: 900, height: 700 }, hasTouch: true });
await runCase('portrait-400x800', { viewport: { width: 400, height: 800 } });
await runCase('landscape-800x400', { viewport: { width: 800, height: 400 } });

let devices = {};
try { devices = (await import('playwright')).devices; } catch (e) { log('devices-import-error', String(e)); }
if (devices['iPhone 13']) {
  const d = devices['iPhone 13'];
  await runCase('device-iphone13', {
    viewport: d.viewport,
    userAgent: d.userAgent,
    hasTouch: d.hasTouch,
    isMobile: d.isMobile,
    deviceScaleFactor: d.deviceScaleFactor,
  });
}

// Live toggles on one desktop page.
{
  const box = await open(browser, { viewport: { width: 900, height: 700 } });
  const before = slim(await probe(box.p, MODE_IDS));
  const touch = await box.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }).then(() => ({ ok: true })).catch((e) => ({ ok: false, error: e.message }));
  const afterTouch = slim(await probe(box.p, MODE_IDS));
  await box.p.reload({ waitUntil: 'load' });
  await box.p.waitForFunction(() => window.__lensReady);
  const afterReload = slim(await probe(box.p, MODE_IDS));

  await box.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
  const featureTries = {};
  for (const [name, value] of [['hover', 'none'], ['pointer', 'coarse'], ['any-pointer', 'coarse'], ['any-hover', 'none']]) {
    try {
      await setMedia(box.cdp, { [name]: value });
      featureTries[name + '=' + value] = { ok: true, ...(slim(await probe(box.p, MODE_IDS))) };
    } catch (e) {
      featureTries[name + '=' + value] = { ok: false, error: e.message };
    }
  }
  // independent: pointer fine + any-pointer coarse
  let split = null;
  try {
    await setMedia(box.cdp, { pointer: 'fine', hover: 'hover', 'any-pointer': 'coarse', 'any-hover': 'hover' });
    split = slim(await probe(box.p, MODE_IDS));
  } catch (e) { split = { error: e.message }; }

  // UA override after load
  let uaAfter = null;
  try {
    await box.cdp.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA });
    uaAfter = slim(await probe(box.p, MODE_IDS));
    const nav = await box.p.evaluate(() => navigator.userAgent);
    uaAfter.navigatorUA = nav.slice(0, 80);
  } catch (e) { uaAfter = { error: e.message }; }

  log('live-toggle', { before, touch, afterTouch, afterReload, featureTries, split, uaAfter });
  await box.c.close();
}

// Static copy: strip inline scripts, phone viewport, desktop UA.
{
  const box = await newPage(browser, { viewport: { width: 390, height: 844 } });
  await box.p.route(MODES, async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/<script[\s\S]*?<\/script>/gi, '');
    await route.fulfill({ status: 200, contentType: 'text/html', body });
  });
  await box.p.goto(MODES);
  await box.p.waitForTimeout(100);
  const s = await probe(box.p, MODE_IDS);
  log('static-scripts-off-phone', slim(s));
  await box.c.close();
}

// HAR record + replay. Server hit counter shows whether replay touched the lab.
const HAR = '/workspace/research/lens/out/modes.har';
{
  const hits0 = await fetch('http://127.0.0.1:8802/hits').then((r) => r.text());
  const rec = await browser.newContext({ viewport: { width: 900, height: 700 }, recordHar: { path: HAR, content: 'embed' } });
  const rp = await rec.newPage();
  await rp.goto(MODES);
  await rp.waitForFunction(() => window.__lensReady);
  await rec.close();
  const hits1 = await fetch('http://127.0.0.1:8802/hits').then((r) => r.text());
  const har = JSON.parse(fs.readFileSync(HAR, 'utf8'));
  const urls = [];
  for (const e of har.log.entries) urls.push(e.request.url);
  log('har-recorded', { hitsBefore: hits0, hitsAfterRecord: hits1, urls, bytes: fs.statSync(HAR).size });

  async function replay(name, opts) {
    try {
      const hitsA = await fetch('http://127.0.0.1:8802/hits').then((r) => r.text());
      const c = await browser.newContext({ viewport: { width: 900, height: 700 }, ...opts });
      await c.addInitScript((await import('./observer.mjs')).OBSERVER);
      await c.routeFromHAR(HAR, { notFound: 'abort' });
      const p = await c.newPage();
      const failed = [];
      p.on('requestfailed', (r) => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
      await p.goto(MODES);
      await p.waitForFunction(() => window.__lensReady, null, { timeout: 8000 });
      const s = slim(await probe(p, MODE_IDS));
      const hitsB = await fetch('http://127.0.0.1:8802/hits').then((r) => r.text());
      log(name, { ...s, failed, hitsBefore: hitsA, hitsAfter: hitsB });
      await c.close();
    } catch (e) {
      log(name, { error: e.message });
    }
  }
  await replay('replay-ua-only', { userAgent: MOBILE_UA, viewport: { width: 900, height: 700 } });
  await replay('replay-media-only', { viewport: { width: 390, height: 844 } });
  await replay('replay-both', { userAgent: MOBILE_UA, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
}

log('cases', cases);

// Cost: fresh context+goto, and live media toggle, median of 5.
{
  const costGoto = await bench(async () => {
    const box = await open(browser, { viewport: { width: 390, height: 844 }, userAgent: MOBILE_UA, hasTouch: true, isMobile: true });
    await probe(box.p, ['phone-media', 'ua-banner']);
    await box.c.close();
  });
  const box = await open(browser);
  const costToggle = await bench(async () => {
    await setMedia(box.cdp, { 'prefers-color-scheme': 'dark' });
    await box.p.evaluate(() => document.body.offsetWidth);
    await setMedia(box.cdp, {});
    await box.p.evaluate(() => document.body.offsetWidth);
  });
  const costViewport = await bench(async () => {
    await box.p.setViewportSize({ width: 390, height: 844 });
    await box.p.evaluate(() => document.body.offsetWidth);
    await box.p.setViewportSize({ width: 900, height: 700 });
    await box.p.evaluate(() => document.body.offsetWidth);
  });
  log('cost', { freshContextGotoProbe: costGoto, toggleDarkAndClear: costToggle, viewportSwap: costViewport });
  await box.c.close();
}

await browser.close();
```

### `exp-a11y.mjs`

```js
import fs from 'node:fs';
import { launch, newPage, log, probe, visMap, MODE_IDS, MODES, setMedia, bench, F1, shot, axSummary, meanRGB } from './lib.mjs';
import { prepare } from './prepare.mjs';

const OUT = '/workspace/research/lens/out';
const SHOW = ['motion-only', 'contrast-only', 'trans-only', 'dark-only', 'light-only', 'data-only', 'print-only', 'fine-only'];
const WATCH = ['faint', 'faint-lock', 'soft', 'glassnote', 'scheme', 'blurcard', 'blur-deaf', 'tiny', 'medium', 'norm', 'ghost', 'motion', 'motion-deaf'];

function slim(s, extra = {}) {
  return {
    shown: visMap(s, SHOW),
    media: {
      reducedMotion: s.media.reducedMotion, forced: s.media.forced,
      contrastMore: s.media.contrastMore, contrastCustom: s.media.contrastCustom, contrastLess: s.media.contrastLess,
      reducedTrans: s.media.reducedTrans, dark: s.media.dark, light: s.media.light,
      reducedData: s.media.reducedData, print: s.media.print, screen: s.media.screen, inverted: s.media.inverted,
    },
    css: Object.fromEntries(WATCH.map((id) => {
      const n = s.nodes[id];
      return [id, n ? { color: n.color, bg: n.bg, opacity: n.opacity, fontSize: n.fontSize, anim: n.anim, play: n.play, backdrop: n.backdrop, display: n.display } : null];
    })),
    anim: s.anim,
    seen: s.seen, lensSeen: s.lensSeen,
    ...extra,
  };
}

async function openModes(browser) {
  const box = await newPage(browser);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => { window.__resetSeen(); window.__lensSeen.media = 0; window.__lensSeen.resize = 0; });
  return box;
}

const browser = await launch();
log('browser', await browser.version());

async function one(name, apply, { anim = false, shots = [] } = {}) {
  const box = await openModes(browser);
  let error = null;
  try { await apply(box); } catch (e) { error = e.message; }
  try { await box.p.evaluate(() => document.body.offsetWidth); } catch {}
  const s = await probe(box.p, MODE_IDS, { animIds: anim ? ['motion', 'motion-deaf'] : [] });
  const pixels = {};
  for (const sel of shots) {
    const file = `${OUT}/a11y-${name}-${sel.replace('#', '')}.png`;
    try { pixels[sel] = await shot(box.p, sel, file); }
    catch (e) { pixels[sel] = { error: e.message }; }
  }
  log(name, slim(s, { error, pixels }));
  await box.c.close();
}

await one('baseline', async () => {}, { anim: true, shots: ['#sw-red', '#sw-green', '#sw-blue', '#faint', '#scheme', '#ink'] });
await one('reduced-motion', async ({ cdp }) => { await setMedia(cdp, { 'prefers-reduced-motion': 'reduce' }); }, { anim: true });
await one('forced-colors', async ({ cdp }) => { await setMedia(cdp, { 'forced-colors': 'active' }); }, { shots: ['#faint', '#faint-lock', '#ghost', '#ink', '#scheme'] });
await one('contrast-more', async ({ cdp }) => { await setMedia(cdp, { 'prefers-contrast': 'more' }); });
await one('reduced-transparency', async ({ cdp }) => { await setMedia(cdp, { 'prefers-reduced-transparency': 'reduce' }); });
await one('dark', async ({ cdp }) => { await setMedia(cdp, { 'prefers-color-scheme': 'dark' }); }, { shots: ['#scheme'] });
await one('light-explicit', async ({ cdp }) => { await setMedia(cdp, { 'prefers-color-scheme': 'light' }); });
await one('reduced-data', async ({ cdp }) => { await setMedia(cdp, { 'prefers-reduced-data': 'reduce' }); });
await one('print-media', async ({ cdp }) => { await setMedia(cdp, {}, 'print'); });
await one('inverted-colors', async ({ cdp }) => { await setMedia(cdp, { 'inverted-colors': 'inverted' }); }, { shots: ['#scheme', '#sw-red'] });

for (const type of ['none', 'achromatopsia', 'blurredVision', 'deuteranopia', 'protanopia', 'tritanopia', 'noSuchMode']) {
  await one('vision-' + type, async ({ cdp }) => {
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
  }, { shots: ['#sw-red', '#sw-green', '#sw-blue', '#redgreen', '#ink'] });
}

await one('auto-dark', async ({ cdp }) => {
  await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true });
}, { shots: ['#scheme', '#faint'] });

await one('font-sizes-32', async ({ cdp }) => {
  try { await cdp.send('Page.enable'); } catch {}
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 28 } });
});

await one('combo-motion-forced-dark', async ({ cdp }) => {
  await setMedia(cdp, {
    'prefers-reduced-motion': 'reduce',
    'forced-colors': 'active',
    'prefers-color-scheme': 'dark',
    'prefers-contrast': 'more',
    'prefers-reduced-transparency': 'reduce',
  });
}, { anim: true, shots: ['#faint', '#scheme'] });

// Apply reduced motion BEFORE navigation, so the observer may see no change event.
{
  const box = await newPage(browser);
  await setMedia(box.cdp, { 'prefers-reduced-motion': 'reduce' });
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  const s = await probe(box.p, MODE_IDS, { animIds: ['motion', 'motion-deaf'] });
  log('reduced-motion-before-load', slim(s));
  await box.c.close();
}

// F1: animation has no reduced-motion rule. Ghost, canvas, adopted save color, AX names.
{
  const box = await newPage(browser);
  await box.p.goto(F1);
  await prepare(box.p);
  await box.p.evaluate(() => window.__resetSeen());
  const before = await probe(box.p, ['anim', 'ghost', 'clear', 'save', 'ah', 'cv', 'cv2'], { animIds: ['anim'] });
  const axBefore = await axSummary(box.cdp);
  const cvBefore = await shot(box.p, '#cv2', `${OUT}/f1-canvas-base.png`);
  const ghostBefore = await shot(box.p, '#ghost', `${OUT}/f1-ghost-base.png`);
  await setMedia(box.cdp, { 'prefers-reduced-motion': 'reduce' });
  const motion = await probe(box.p, ['anim', 'ghost', 'save'], { animIds: ['anim'] });
  await setMedia(box.cdp, { 'forced-colors': 'active' });
  const forced = await probe(box.p, ['anim', 'ghost', 'clear', 'save', 'ah', 'nodisp', 'header']);
  const axAfter = await axSummary(box.cdp);
  const cvAfter = await shot(box.p, '#cv2', `${OUT}/f1-canvas-forced.png`);
  const ghostAfter = await shot(box.p, '#ghost', `${OUT}/f1-ghost-forced.png`);
  // header has no id in a way probe uses getElementById. tag selector won't work with getElementById.
  const header = await box.p.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('header'));
    return { color: cs.color, bg: cs.backgroundColor };
  });
  log('f1-motion-then-forced', {
    beforeAnim: before.anim, beforeSave: before.nodes.save, beforeGhost: before.nodes.ghost,
    motionAnim: motion.anim, motionSeen: motion.seen,
    forcedGhost: forced.nodes.ghost, forcedClear: forced.nodes.clear, forcedSave: forced.nodes.save,
    forcedSeen: forced.seen, header, axBefore, axAfter, cvBefore, cvAfter, ghostBefore, ghostAfter,
    name: await box.p.evaluate(() => document.getElementById('name').value),
  });
  await box.c.close();
}

// printToPDF vs emulate print, on modes page. Median of 5 for emulate already conceptually; bench both.
{
  const box = await openModes(browser);
  let emu = null;
  let pdf = null;
  try {
    emu = await bench(async () => {
      await box.p.evaluate(() => window.__resetSeen());
      await setMedia(box.cdp, {}, 'print');
      await box.p.evaluate(() => document.body.offsetWidth);
      return box.p.evaluate(() => ({
        printOnly: getComputedStyle(document.getElementById('print-only')).display,
        seen: { ...window.__seen },
        matches: matchMedia('print').matches,
      }));
    });
    await setMedia(box.cdp, {}, '');
    const pdfTimes = [];
    let pdfSeen = null;
    for (let i = 0; i < 5; i++) {
      await box.p.evaluate(() => window.__resetSeen());
      const a = performance.now();
      await box.p.pdf({ path: `${OUT}/print-${i}.pdf`, printBackground: true });
      pdfTimes.push(performance.now() - a);
      pdfSeen = await box.p.evaluate(() => ({ ...window.__seen, printOnly: getComputedStyle(document.getElementById('print-only')).display, matches: matchMedia('print').matches }));
    }
    pdfTimes.sort((x, y) => x - y);
    pdf = { median: +pdfTimes[2].toFixed(1), min: +pdfTimes[0].toFixed(1), max: +pdfTimes[4].toFixed(1), samples: pdfTimes.map((x) => +x.toFixed(1)), after: pdfSeen };
  } catch (e) {
    pdf = { error: e.message };
  }
  log('print-compare', { emulate: emu, pdf });
  await box.c.close();
}

// minimum font size is a process flag. Separate launches. Bench 5 launches.
{
  async function readFonts(args) {
    const b = await launch(args);
    const box = await newPage(b);
    await box.p.goto(MODES);
    await box.p.waitForFunction(() => window.__lensReady);
    const s = await probe(box.p, ['tiny', 'medium', 'norm']);
    const out = { tiny: s.nodes.tiny.fontSize, medium: s.nodes.medium.fontSize, norm: s.nodes.norm.fontSize, seen: s.seen };
    await box.c.close();
    await b.close();
    return out;
  }
  const plain = await bench(() => readFonts([]));
  const min = await bench(() => readFonts(['--blink-settings=minimumFontSize=24']));
  log('min-font', { plain, min24: min });
}

// Chromium a11y-related CDP methods that are not CSS media.
{
  const box = await openModes(browser);
  const methods = [];
  async function attempt(name, params) {
    try {
      const r = await box.cdp.send(name, params);
      methods.push({ name, ok: true, keys: r ? Object.keys(r) : [] });
    } catch (e) {
      methods.push({ name, ok: false, error: e.message });
    }
  }
  await attempt('Emulation.setAutoDarkModeOverride', { enabled: false });
  await attempt('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
  await attempt('Emulation.setEmulatedOSTextScale', { scale: 1.5 });
  await attempt('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await attempt('CSS.setLocalFontsEnabled', { enabled: false });
  await attempt('Emulation.setFocusEmulationEnabled', { enabled: true });
  await attempt('Accessibility.enable', {});
  const ax = await axSummary(box.cdp).catch((e) => ({ error: e.message }));
  log('cdp-a11y-methods', { methods, axCount: ax.count, axError: ax.error || null, interesting: ax.interesting || null });
  await box.c.close();
}

// Cost of the cheap lenses, median of 5, one page, style flush included.
{
  const box = await openModes(browser);
  const names = [
    ['reduced-motion', { 'prefers-reduced-motion': 'reduce' }],
    ['forced', { 'forced-colors': 'active' }],
    ['contrast', { 'prefers-contrast': 'more' }],
    ['transparency', { 'prefers-reduced-transparency': 'reduce' }],
    ['dark', { 'prefers-color-scheme': 'dark' }],
    ['data', { 'prefers-reduced-data': 'reduce' }],
  ];
  const costs = {};
  for (const [name, features] of names) {
    costs[name] = await bench(async () => {
      await setMedia(box.cdp, features);
      await box.p.evaluate(() => document.body.offsetWidth);
    });
    delete costs[name].last;
  }
  const vision = await bench(async () => {
    await box.cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'deuteranopia' });
    await box.p.evaluate(() => document.body.offsetWidth);
  });
  delete vision.last;
  const shotCost = await bench(async () => {
    await box.p.screenshot({ path: `${OUT}/cost-shot.png` });
  });
  delete shotCost.last;
  log('a11y-cost', { ...costs, vision, viewportShot: shotCost });
  await box.c.close();
}

await browser.close();
```

### `exp-css.mjs`

```js
import { launch, newPage, log, probe, visMap, MODE_IDS, MODES, F1, setMedia } from './lib.mjs';
import { prepare } from './prepare.mjs';

const HIDDEN = ['secret-inline', 'secret-a', 'secret-b', 'hidden-display', 'hidden-vis', 'hidden-op', 'offscreen', 'hover-panel', 'print-only', 'det', 'det-body'];
const LAYOUT = ['trunc-fixed', 'trunc-fluid', 'hdr', 'faint', 'tiny', 'micro', 'host'];

function report(s, label) {
  const shown = visMap(s, [...HIDDEN, ...LAYOUT, 'motion-only', 'phone-media']);
  const bits = {};
  for (const id of [...HIDDEN, ...LAYOUT]) {
    const n = s.nodes[id];
    if (!n) { bits[id] = null; continue; }
    bits[id] = { shown: shown[id], display: n.display, visibility: n.visibility, opacity: n.opacity, x: n.x, w: n.w, h: n.h, scrollW: n.scrollW, clientW: n.clientW, fontSize: n.fontSize, text: n.text };
  }
  return { label, shown, bits, shadow: s.shadow, scrollH: s.scrollH, scrollW: s.scrollW, seen: s.seen };
}

async function load(browser, { stripScripts = false } = {}) {
  const box = await newPage(browser);
  if (stripScripts) {
    await box.p.route(MODES, async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace(/<script[\s\S]*?<\/script>/gi, '');
      await route.fulfill({ status: 200, contentType: 'text/html', body });
    });
  }
  await box.p.goto(MODES);
  if (!stripScripts) await box.p.waitForFunction(() => window.__lensReady);
  else await box.p.waitForTimeout(50);
  await box.p.evaluate(() => window.__resetSeen && window.__resetSeen());
  return box;
}

const browser = await launch();
const base = await load(browser);
log('baseline', report(await probe(base.p, [...MODE_IDS, 'det-body', 'hdr']), 'baseline'));

async function fresh(mutate) {
  const box = await load(browser);
  const error = await mutate(box).then(() => null).catch((e) => e.message);
  const s = await probe(box.p, [...MODE_IDS, 'det-body', 'hdr']);
  await box.c.close();
  return { error, ...report(s) };
}

log('strip-sheets', await fresh(async ({ p }) => {
  await p.evaluate(() => document.querySelectorAll('style,link[rel="stylesheet"]').forEach((el) => el.remove()));
}));

log('strip-sheets-inline-adopted', await fresh(async ({ p }) => {
  await p.evaluate(() => {
    document.querySelectorAll('style,link[rel="stylesheet"]').forEach((el) => el.remove());
    document.querySelectorAll('[style]').forEach((el) => el.removeAttribute('style'));
    document.adoptedStyleSheets = [];
  });
}));

log('reveal-sheet', await fresh(async ({ p }) => {
  await p.addStyleTag({ content: '*{display:revert !important;visibility:visible !important;opacity:1 !important;}' });
}));

log('sheet-a-off', await fresh(async ({ p }) => { await p.evaluate(() => { document.getElementById('link-a').disabled = true; }); }));
log('sheet-b-off', await fresh(async ({ p }) => { await p.evaluate(() => { document.getElementById('link-b').disabled = true; }); }));
log('inline-off', await fresh(async ({ p }) => { await p.evaluate(() => { document.getElementById('inline-sheet').disabled = true; }); }));
log('all-three-off', await fresh(async ({ p }) => {
  await p.evaluate(() => {
    for (const id of ['link-a', 'link-b', 'inline-sheet']) document.getElementById(id).disabled = true;
  });
}));

log('force-sm-branch', await fresh(async ({ p }) => {
  await p.evaluate(() => {
    const s = document.getElementById('inline-sheet');
    s.textContent = s.textContent
      .replaceAll('@media (max-width: 599px)', '@media all')
      .replaceAll('@media (max-width: 600px)', '@media all');
  });
}));

log('force-each-off', await fresh(async ({ p }) => {
  await p.evaluate(() => {
    const s = document.getElementById('inline-sheet');
    s.textContent = s.textContent.replace(/@media[^{]+\{/g, '@media not all {');
  });
}));

// CDP setStyleSheetText on a fresh page: force the small-width branch without a page script.
{
  const box = await load(browser);
  const added = [];
  box.cdp.on('CSS.styleSheetAdded', (e) => added.push(e.header));
  let error = null;
  let textLens = null;
  try {
    await box.cdp.send('CSS.enable');
    await box.p.waitForTimeout(50);
    const inline = added.find((h) => h.sourceURL === '' || (h.title === '' && !h.isInline === false) || h.ownerNode);
    const target = added.find((h) => h.isInline) || added[added.length - 1];
    const got = await box.cdp.send('CSS.getStyleSheetText', { styleSheetId: target.styleSheetId });
    const next = got.text.replaceAll('@media (max-width: 599px)', '@media all').replaceAll('@media (max-width: 600px)', '@media all');
    await box.cdp.send('CSS.setStyleSheetText', { styleSheetId: target.styleSheetId, text: next });
    textLens = { sheets: added.map((h) => ({ id: h.styleSheetId, inline: h.isInline, url: h.sourceURL || '', length: h.length })), changed: got.text !== next };
  } catch (e) { error = e.message; textLens = { sheets: added.map((h) => ({ inline: h.isInline, url: h.sourceURL || '' })) }; }
  const s = await probe(box.p, MODE_IDS);
  log('cdp-force-branch', { error, textLens, shown: visMap(s, ['.only-sm', '.only-md', 'phone-media', 'desktop-media']), mediaSm: s.media.sm, mediaPhone: s.media.phone, seen: s.seen });
  await box.c.close();
}

// Computed-style diffs between lenses on the same element set.
{
  const props = ['color', 'bg', 'fontSize', 'opacity', 'display', 'anim', 'backdrop'];
  const ids = ['faint', 'faint-lock', 'soft', 'glassnote', 'scheme', 'motion', 'blurcard', 'tiny', 'secret-inline', 'ghost'];
  async function cssOf(apply) {
    const box = await load(browser);
    if (apply) await apply(box);
    const s = await probe(box.p, ids);
    await box.c.close();
    const o = {};
    for (const id of ids) {
      o[id] = {};
      for (const f of props) o[id][f] = s.nodes[id] ? s.nodes[id][f] : null;
    }
    return o;
  }
  const baseCss = await cssOf(null);
  const lenses = {
    forced: (b) => setMedia(b.cdp, { 'forced-colors': 'active' }),
    dark: (b) => setMedia(b.cdp, { 'prefers-color-scheme': 'dark' }),
    motion: (b) => setMedia(b.cdp, { 'prefers-reduced-motion': 'reduce' }),
    trans: (b) => setMedia(b.cdp, { 'prefers-reduced-transparency': 'reduce' }),
    contrast: (b) => setMedia(b.cdp, { 'prefers-contrast': 'more' }),
  };
  const diffs = {};
  for (const [name, fn] of Object.entries(lenses)) {
    const now = await cssOf(fn);
    const changes = [];
    for (const id of ids) for (const f of props) {
      if (String(baseCss[id][f]) !== String(now[id][f])) changes.push(`${id}.${f}: ${baseCss[id][f]} -> ${now[id][f]}`);
    }
    diffs[name] = changes;
  }
  log('computed-diffs', diffs);
}

// F1 adopted stylesheet survives a style-tag strip. Reveal vs strip on F1 hidden bits.
{
  const box = await newPage(browser);
  await box.p.goto(F1);
  await prepare(box.p);
  await box.p.evaluate(() => window.__resetSeen());
  const before = await box.p.evaluate(() => {
    const g = (id) => {
      const el = document.getElementById(id);
      const cs = getComputedStyle(el);
      return { display: cs.display, color: cs.color, bg: cs.backgroundColor, text: el.innerText.slice(0, 40) };
    };
    return {
      save: g('save'), nodisp: g('nodisp'), ghost: g('ghost'), adopted: document.adoptedStyleSheets.length,
      details: document.getElementById('det').innerText.replace(/\s+/g, ' ').trim(),
    };
  });
  await box.p.evaluate(() => document.querySelectorAll('style,link[rel="stylesheet"]').forEach((el) => el.remove()));
  const stripped = await box.p.evaluate(() => {
    const g = (id) => {
      const el = document.getElementById(id);
      const cs = getComputedStyle(el);
      return { display: cs.display, color: cs.color, bg: cs.backgroundColor };
    };
    return { save: g('save'), nodisp: g('nodisp'), ghost: g('ghost'), adopted: document.adoptedStyleSheets.length, seen: { ...window.__seen } };
  });
  await box.p.evaluate(() => { document.adoptedStyleSheets = []; });
  const cleared = await box.p.evaluate(() => {
    const cs = getComputedStyle(document.getElementById('save'));
    return { saveBg: cs.backgroundColor, saveColor: cs.color };
  });
  log('f1-adopted-survives-strip', { before, stripped, clearedAdopted: cleared });
  await box.c.close();

  const box2 = await newPage(browser);
  await box2.p.goto(F1);
  await prepare(box2.p);
  await box2.p.addStyleTag({ content: '*{display:revert !important;visibility:visible !important;opacity:1 !important;}' });
  const revealed = await box2.p.evaluate(() => {
    const info = (id) => {
      const el = document.getElementById(id);
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { display: cs.display, vis: cs.visibility, opacity: cs.opacity, w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
    };
    return {
      nodisp: info('nodisp'), det: info('det'), ghost: info('ghost'), clear: info('clear'),
      vlistRows: document.querySelectorAll('#vlist .row').length,
      scrollH: document.documentElement.scrollHeight,
      save: info('save'),
    };
  });
  log('f1-reveal-sheet', revealed);
  await box2.c.close();
}

await base.c.close();
await browser.close();
```

### `exp-view.mjs`

```js
import { launch, newPage, log, probe, bench, MODES, F1, MODE_IDS } from './lib.mjs';
import { prepare } from './prepare.mjs';

const browser = await launch();

async function openModes(viewport) {
  const box = await newPage(browser, { viewport });
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  return box;
}

async function branch(page, width, height = 700) {
  await page.setViewportSize({ width, height });
  return page.evaluate(() => {
    const v = (sel) => getComputedStyle(document.querySelector(sel)).display !== 'none';
    const key = v('.only-sm') ? 'sm' : v('.only-md') ? 'md' : v('.only-lg') ? 'lg' : 'none';
    const trunc = (id) => {
      const el = document.getElementById(id);
      return { clientW: el.clientWidth, scrollW: el.scrollWidth, full: el.scrollWidth <= el.clientWidth + 1 };
    };
    return {
      key, w: innerWidth, h: innerHeight,
      phone: v('#phone-media'), tablet: v('#tablet-media'), desktop: v('#desktop-media'),
      portrait: matchMedia('(orientation: portrait)').matches,
      truncFixed: trunc('trunc-fixed'), truncFluid: trunc('trunc-fluid'),
    };
  });
}

async function findEdge(page, lo, hi) {
  let left = await branch(page, lo);
  let right = await branch(page, hi);
  const startLeft = left.key;
  if (startLeft === right.key) return { lo, hi, same: true, left: left.key, right: right.key };
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    const m = await branch(page, mid);
    if (m.key === startLeft) { lo = mid; left = m; }
    else { hi = mid; right = m; }
  }
  return { lastLeft: lo, firstRight: hi, leftKey: left.key, rightKey: right.key };
}

const box = await openModes({ width: 900, height: 700 });
const edges = [];
for (const span of [[320, 700], [700, 1200], [200, 1600]]) {
  const e = await findEdge(box.p, span[0], span[1]);
  edges.push({ span, ...e });
}
log('edges-once', edges);

const searchCost = await bench(async () => {
  await findEdge(box.p, 200, 1600);
  await findEdge(box.p, 200, 1600);
});
delete searchCost.last;
log('search-cost-two-edges', searchCost);

const samples = {};
for (const w of [200, 320, 390, 599, 600, 768, 844, 900, 1023, 1024, 1280, 1600, 2400, 4000]) {
  samples[w] = await branch(box.p, w, 700);
}
log('width-samples', samples);

const shapes = {};
for (const [name, w, h] of [['tiny', 200, 200], ['phone-p', 390, 844], ['phone-l', 844, 390], ['giant-wide', 2400, 700], ['giant-tall', 900, 4000], ['extreme', 4000, 4000]]) {
  await box.p.evaluate(() => window.__resetSeen());
  const b = await branch(box.p, w, h);
  const seen = await box.p.evaluate(() => ({ ...window.__seen }));
  shapes[name] = { ...b, seen };
}
log('shapes', shapes);

const vpCost = await bench(async () => {
  await box.p.setViewportSize({ width: 390, height: 844 });
  await box.p.evaluate(() => document.body.offsetWidth);
});
delete vpCost.last;
log('setViewport-cost', vpCost);
await box.c.close();

// F1 content-visibility and virtual list at giant sizes.
{
  const b = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await b.p.goto(F1);
  await prepare(b.p);
  await b.p.evaluate(() => window.__resetSeen());
  async function measure() {
    return b.p.evaluate(() => {
      const cv = document.getElementById('cv');
      const r = cv.getBoundingClientRect();
      const bottom = document.querySelector('p').getBoundingClientRect();
      return {
        w: innerWidth, h: innerHeight,
        rows: document.querySelectorAll('#vlist .row').length,
        cvH: Math.round(r.height), cvTop: Math.round(r.top), cvText: cv.innerText.slice(0, 40),
        bottomTop: Math.round(bottom.top), bottomH: Math.round(bottom.height),
        scrollH: document.documentElement.scrollHeight,
        seen: { ...window.__seen },
      };
    });
  }
  const normal = await measure();
  await b.p.evaluate(() => window.__resetSeen());
  await b.p.setViewportSize({ width: 2400, height: 700 });
  const wide = await measure();
  await b.p.evaluate(() => window.__resetSeen());
  await b.p.setViewportSize({ width: 900, height: 5000 });
  const tall = await measure();
  await b.p.evaluate(() => window.__resetSeen());
  await b.p.setViewportSize({ width: 900, height: 700 });
  await b.p.evaluate(() => window.scrollTo(0, 5000));
  await b.p.waitForTimeout(50);
  const scrolled = await measure();
  log('f1-viewport', { normal, wide, tall, scrolled });
  await b.c.close();
}

await browser.close();
```

### `exp-ocr.mjs`

```js
import fs from 'node:fs';
import { createWorker } from 'tesseract.js';
import { launch, newPage, log, bench, MODES, shot, meanRGB } from './lib.mjs';

const OUT = '/workspace/research/lens/out';
const worker = await createWorker('eng', 1, { cachePath: '/workspace/research/lens/tess-cache' });

function norm(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}
function judge(text, conf, expected) {
  const g = norm(text);
  const e = norm(expected);
  return { text: String(text).replace(/\s+/g, ' ').trim(), conf, exact: g === e, contains: e.length > 0 && g.includes(e) };
}

async function recognize(path, psm, expected) {
  await worker.setParameters({ tessedit_pageseg_mode: String(psm) });
  const run = await bench(async () => {
    const { data } = await worker.recognize(path);
    return { text: data.text, conf: +Number(data.confidence).toFixed(1) };
  });
  const judged = run.samples.map(() => null);
  // bench kept only the last return value. Re-read by running the stored last.
  const last = judge(run.last.text, run.last.conf, expected);
  // The samples above are times; do five judged texts explicitly so variance is visible.
  return { ms: { median: run.median, min: run.min, max: run.max, samples: run.samples }, last, path, bytes: fs.statSync(path).size };
}

async function recognizeAll(path, psm, expected) {
  await worker.setParameters({ tessedit_pageseg_mode: String(psm) });
  const texts = [];
  const times = [];
  for (let i = 0; i < 5; i++) {
    const a = performance.now();
    const { data } = await worker.recognize(path);
    times.push(performance.now() - a);
    texts.push(judge(data.text, +Number(data.confidence).toFixed(1), expected));
  }
  times.sort((x, y) => x - y);
  return {
    ms: { median: +times[2].toFixed(1), min: +times[0].toFixed(1), max: +times[4].toFixed(1), samples: times.map((t) => +t.toFixed(1)) },
    texts,
    exacts: texts.filter((t) => t.exact).length,
    contains: texts.filter((t) => t.contains).length,
    path, png: meanRGB(path),
  };
}

const browser = await launch();
const box = await newPage(browser, { viewport: { width: 900, height: 800 } });
await box.p.goto(MODES);
await box.p.waitForFunction(() => window.__lensReady);

async function save(sel, name) {
  const path = `${OUT}/${name}.png`;
  await shot(box.p, sel, path);
  return path;
}

const base = {
  faint: await save('#faint', 'ocr-faint-base'),
  lock: await save('#faint-lock', 'ocr-lock-base'),
  ghost: await save('#ghost', 'ocr-ghost-base'),
  ink: await save('#ink', 'ocr-ink-base'),
  micro: await save('#micro', 'ocr-micro-base'),
  tiny: await save('#tiny', 'ocr-tiny-base'),
  host: await save('#host', 'ocr-host-base'),
  red: await save('#redgreen', 'ocr-redgreen-base'),
};

await box.cdp.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: 'active' }] });
await box.p.evaluate(() => document.body.offsetWidth);
const forced = {
  faint: await save('#faint', 'ocr-faint-forced'),
  lock: await save('#faint-lock', 'ocr-lock-forced'),
  ghost: await save('#ghost', 'ocr-ghost-forced'),
  ink: await save('#ink', 'ocr-ink-forced'),
};

await box.cdp.send('Emulation.setEmulatedMedia', { media: '', features: [] });
await box.cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'blurredVision' });
const blur = {
  ink: await save('#ink', 'ocr-ink-blur'),
  red: await save('#redgreen', 'ocr-redgreen-blur'),
  micro: await save('#micro', 'ocr-micro-blur'),
};
await box.cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'deuteranopia' });
const deut = { red: await save('#redgreen', 'ocr-redgreen-deut'), ink: await save('#ink', 'ocr-ink-deut') };

// Lift DOM text and the closed-shadow button into their own pages.
const shadowHTML = await box.p.evaluate(() => window.__sr.innerHTML);
const lifts = [];
async function lift(name, html, dpr) {
  const c = await browser.newContext({ viewport: { width: 520, height: 160 }, deviceScaleFactor: dpr });
  const p = await c.newPage();
  await p.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:12px;background:#fff">${html}</body>`, { waitUntil: 'domcontentloaded' });
  const path = `${OUT}/${name}.png`;
  await p.locator('#t').screenshot({ path });
  lifts.push({ name, dpr, path, png: meanRGB(path) });
  await c.close();
  return path;
}
const microHtml = '<div id="t" style="font:11px sans-serif;display:inline-block;background:#fff;color:#111">micro component PAY-8841</div>';
await lift('lift-micro-dpr1', microHtml, 1);
await lift('lift-micro-dpr2', microHtml, 2);
await lift('lift-micro-dpr3', microHtml, 3);
await lift('lift-shadow-dpr1', `<div id="t" style="display:inline-block">${shadowHTML}</div>`, 1);
await lift('lift-shadow-dpr3', `<div id="t" style="display:inline-block">${shadowHTML}</div>`, 3);

// Canvas: DPR 3 context still draws a 280x48 bitmap. Separate redraw uses a 3x backing store.
{
  const c = await browser.newContext({ viewport: { width: 900, height: 800 }, deviceScaleFactor: 3 });
  const p = await c.newPage();
  await p.goto(MODES);
  await p.waitForFunction(() => window.__lensReady);
  const path = `${OUT}/ocr-ink-dpr3.png`;
  await p.locator('#ink').screenshot({ path });
  lifts.push({ name: 'ink-page-dpr3', dpr: 3, path, png: meanRGB(path) });
  await c.close();
}
{
  const c = await browser.newContext({ viewport: { width: 900, height: 240 }, deviceScaleFactor: 1 });
  const p = await c.newPage();
  await p.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff"><canvas id="t" width="840" height="144"></canvas>
<script>const cx=document.getElementById('t').getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,840,144);cx.fillStyle='#111';cx.font='60px sans-serif';cx.fillText('CANVAS TOTAL 42',24,90);</script></body>`, { waitUntil: 'domcontentloaded' });
  const path = `${OUT}/ocr-ink-redraw3x.png`;
  await p.locator('#t').screenshot({ path });
  lifts.push({ name: 'ink-redraw-3x', path, png: meanRGB(path) });
  await c.close();
}

// minimum font size launch, OCR the tiny line
{
  const b = await launch(['--blink-settings=minimumFontSize=24']);
  const c = await b.newContext({ viewport: { width: 900, height: 400 } });
  const p = await c.newPage();
  await p.goto(MODES);
  await p.waitForFunction(() => window.__lensReady);
  const path = `${OUT}/ocr-tiny-min24.png`;
  await p.locator('#tiny').screenshot({ path });
  lifts.push({ name: 'tiny-min24', path, png: meanRGB(path), font: await p.evaluate(() => getComputedStyle(document.getElementById('tiny')).fontSize) });
  await c.close();
  await b.close();
}

const jobs = [
  ['faint-base', base.faint, '7', 'PAY NOW'],
  ['faint-forced', forced.faint, '7', 'PAY NOW'],
  ['lock-base', base.lock, '7', 'PAY NOW'],
  ['lock-forced', forced.lock, '7', 'PAY NOW'],
  ['ghost-base', base.ghost, '7', 'GHOSTWHITE SECRET'],
  ['ghost-forced', forced.ghost, '7', 'GHOSTWHITE SECRET'],
  ['ink-base', base.ink, '7', 'CANVAS TOTAL 42'],
  ['ink-forced', forced.ink, '7', 'CANVAS TOTAL 42'],
  ['ink-blur', blur.ink, '7', 'CANVAS TOTAL 42'],
  ['ink-deut', deut.ink, '7', 'CANVAS TOTAL 42'],
  ['micro-base', base.micro, '7', 'MICRO COMPONENT PAY 8841'],
  ['micro-blur', blur.micro, '7', 'MICRO COMPONENT PAY 8841'],
  ['tiny-base', base.tiny, '7', 'TINYFONTTEXT'],
  ['host-base', base.host, '7', 'CLOSED SHADOW ACTION PAY'],
  ['red-base', base.red, '7', 'REDGREEN LABEL'],
  ['red-blur', blur.red, '7', 'REDGREEN LABEL'],
  ['red-deut', deut.red, '7', 'REDGREEN LABEL'],
];
for (const L of lifts) {
  if (L.name.startsWith('lift-micro')) jobs.push([L.name, L.path, '7', 'MICRO COMPONENT PAY 8841']);
  else if (L.name.startsWith('lift-shadow')) jobs.push([L.name, L.path, '7', 'CLOSED SHADOW ACTION PAY']);
  else if (L.name.startsWith('ink')) jobs.push([L.name, L.path, '7', 'CANVAS TOTAL 42']);
  else if (L.name === 'tiny-min24') jobs.push([L.name, L.path, '7', 'TINYFONTTEXT']);
}

log('lift-png', lifts.map((L) => ({ name: L.name, png: L.png, font: L.font || null })));
for (const [name, path, psm, expected] of jobs) {
  const r = await recognizeAll(path, psm, expected);
  log('ocr-' + name, { expected, exacts: r.exacts, contains: r.contains, ms: r.ms, texts: r.texts, png: { w: r.png.w, h: r.png.h, bytes: r.png.bytes } });
}

await worker.terminate();
await box.c.close();
await browser.close();
```

### `exp-demo.mjs`

```js
import { launch, newPage, log, setMedia, meanRGB, bench } from './lib.mjs';

const OUT = '/workspace/research/lens/out';
const URLS = [
  ['todomvc', 'https://demo.playwright.dev/todomvc/'],
  ['shoelace', 'https://shoelace.style/'],
];

function lineDiff(a, b) {
  const A = new Set(a.split('\n').map((s) => s.trim()).filter((s) => s.length >= 3));
  const B = new Set(b.split('\n').map((s) => s.trim()).filter((s) => s.length >= 3));
  const added = [...B].filter((x) => !A.has(x)).slice(0, 12);
  const removed = [...A].filter((x) => !B.has(x)).slice(0, 12);
  return { added, removed, addedN: [...B].filter((x) => !A.has(x)).length, removedN: [...A].filter((x) => !B.has(x)).length };
}

async function grab(page) {
  return page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    const html = getComputedStyle(document.documentElement);
    let hidden = 0, shown = 0, n = 0;
    const nodes = document.querySelectorAll('body *');
    for (const el of nodes) {
      if (n++ >= 6000) break;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') hidden++;
      else shown++;
    }
    return {
      title: document.title,
      textLen: (document.body.innerText || '').length,
      text: (document.body.innerText || '').slice(0, 8000),
      bodyBg: cs.backgroundColor, bodyColor: cs.color,
      htmlBg: html.backgroundColor, htmlColor: html.color,
      hidden, shown, total: nodes.length,
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
      motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      forced: matchMedia('(forced-colors: active)').matches,
      contrast: matchMedia('(prefers-contrast: more)').matches,
      trans: matchMedia('(prefers-reduced-transparency: reduce)').matches,
      w: innerWidth, h: innerHeight,
    };
  });
}

function changed(base, now, pix, basePix) {
  const diff = lineDiff(base.text, now.text);
  const color = base.bodyBg !== now.bodyBg || base.bodyColor !== now.bodyColor || base.htmlBg !== now.htmlBg || base.htmlColor !== now.htmlColor;
  const px = Math.abs(pix.r - basePix.r) + Math.abs(pix.g - basePix.g) + Math.abs(pix.b - basePix.b);
  const text = diff.addedN + diff.removedN > 0;
  return { text, color, pixelDelta: +px.toFixed(1), pixelsMoved: px > 24, revealed: text || color || px > 24, diff, bodyBg: now.bodyBg, bodyColor: now.bodyColor, htmlBg: now.htmlBg, hidden: now.hidden, shown: now.shown };
}

const browser = await launch();
for (const [name, url] of URLS) {
  const box = await newPage(browser, { viewport: { width: 1280, height: 800 } });
  const failed = [];
  box.p.on('requestfailed', (r) => { if (failed.length < 8) failed.push(r.url().slice(0, 120)); });
  let loadError = null;
  const t0 = performance.now();
  try {
    await box.p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await box.p.waitForTimeout(1500);
  } catch (e) { loadError = e.message; }
  const loadMs = Math.round(performance.now() - t0);
  if (loadError) {
    log('demo-' + name, { url, loadError, loadMs, failed });
    await box.c.close();
    continue;
  }
  await box.p.evaluate(() => window.__resetSeen && window.__resetSeen());
  const base = await grab(box.p);
  const baseShot = `${OUT}/demo-${name}-base.png`;
  await box.p.screenshot({ path: baseShot });
  const basePix = meanRGB(baseShot);
  const results = { url, title: base.title, loadMs, textLen: base.textLen, total: base.total, base: { bodyBg: base.bodyBg, bodyColor: base.bodyColor, htmlBg: base.htmlBg, hidden: base.hidden, w: base.w }, failed };

  async function apply(label, fn) {
    await box.p.evaluate(() => window.__resetSeen && window.__resetSeen());
    const a = performance.now();
    let error = null;
    try { await fn(); await box.p.evaluate(() => document.body.offsetWidth); }
    catch (e) { error = e.message; }
    const ms = Math.round(performance.now() - a);
    const now = await grab(box.p);
    const path = `${OUT}/demo-${name}-${label}.png`;
    await box.p.screenshot({ path });
    const pix = meanRGB(path);
    const seen = await box.p.evaluate(() => window.__seen ? { ...window.__seen } : null);
    results[label] = { ms, error, seen, ...changed(base, now, pix, basePix), media: { dark: now.dark, motion: now.motion, forced: now.forced, contrast: now.contrast, w: now.w } };
  }

  await apply('dark', () => setMedia(box.cdp, { 'prefers-color-scheme': 'dark' }));
  await setMedia(box.cdp, {});
  await apply('reduced-motion', () => setMedia(box.cdp, { 'prefers-reduced-motion': 'reduce' }));
  await setMedia(box.cdp, {});
  await apply('forced', () => setMedia(box.cdp, { 'forced-colors': 'active' }));
  await setMedia(box.cdp, {});
  await apply('contrast', () => setMedia(box.cdp, { 'prefers-contrast': 'more' }));
  await setMedia(box.cdp, {});
  await apply('transparency', () => setMedia(box.cdp, { 'prefers-reduced-transparency': 'reduce' }));
  await setMedia(box.cdp, {});
  await apply('phone', async () => { await box.p.setViewportSize({ width: 390, height: 844 }); });
  await box.p.setViewportSize({ width: 1280, height: 800 });
  await apply('vision-deuteranopia', () => box.cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'deuteranopia' }));
  await box.cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
  await apply('auto-dark', () => box.cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true }));

  const revealN = ['dark', 'reduced-motion', 'forced', 'contrast', 'transparency', 'phone', 'vision-deuteranopia', 'auto-dark'].filter((k) => results[k] && results[k].revealed).length;
  results.revealedCount = revealN;
  results.lensCount = 8;
  log('demo-' + name, results);
  await box.c.close();
}

// Cost of one demo lens toggle, 5 times, on TodoMVC if it loaded. Fresh goto once.
{
  const box = await newPage(browser, { viewport: { width: 1280, height: 800 } });
  try {
    await box.p.goto(URLS[0][1], { waitUntil: 'domcontentloaded', timeout: 30000 });
    const cost = await bench(async () => {
      await setMedia(box.cdp, { 'prefers-color-scheme': 'dark' });
      await box.p.evaluate(() => document.body.offsetWidth);
      await setMedia(box.cdp, {});
    });
    delete cost.last;
    log('demo-toggle-cost', cost);
  } catch (e) {
    log('demo-toggle-cost', { error: e.message });
  }
  await box.c.close();
}
await browser.close();
```

### `exp-extra.mjs`

```js
import { launch, newPage, log, probe, setMedia, MODES, MODE_IDS, visMap, bench } from './lib.mjs';

const browser = await launch();
const box = await newPage(browser, { viewport: { width: 1000, height: 700 } });
await box.p.goto(MODES);
await box.p.waitForFunction(() => window.__lensReady);
await box.p.evaluate(() => { window.__resetSeen(); window.__hoverEnter = 0; });

const base = await probe(box.p, ['hover-panel']);
log('hover-base', { shown: visMap(base, ['hover-panel']), hoverEnter: base.hoverEnter, display: base.nodes['hover-panel'].display });

await box.p.hover('#hover-menu');
await box.p.waitForTimeout(30);
const real = await probe(box.p, ['hover-panel']);
log('hover-real', { shown: visMap(real, ['hover-panel']), hoverEnter: real.hoverEnter, display: real.nodes['hover-panel'].display, seen: real.seen });

await box.p.mouse.move(0, 0);
await box.p.waitForTimeout(30);
const away = await probe(box.p, ['hover-panel']);
log('hover-away', { shown: visMap(away, ['hover-panel']), hoverEnter: away.hoverEnter, display: away.nodes['hover-panel'].display });

let force = { error: null };
try {
  await box.cdp.send('CSS.enable');
  const doc = await box.cdp.send('DOM.getDocument', { depth: 1 });
  const q = await box.cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#hover-menu' });
  await box.cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: ['hover'] });
  const s = await probe(box.p, ['hover-panel']);
  force = { shown: visMap(s, ['hover-panel']), hoverEnter: s.hoverEnter, display: s.nodes['hover-panel'].display, nodeId: q.nodeId };
  await box.cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: [] });
} catch (e) { force = { error: e.message }; }
log('hover-cdp-force', force);
const cleared = await probe(box.p, ['hover-panel']);
log('hover-cdp-cleared', { shown: visMap(cleared, ['hover-panel']), hoverEnter: cleared.hoverEnter });

await setMedia(box.cdp, { hover: 'none', pointer: 'fine' });
const mediaHover = await probe(box.p, ['hover-panel', 'hover-none-only', 'fine-only', 'touch-only']);
log('hover-media-none-pointer-fine', {
  shown: visMap(mediaHover, ['hover-panel', 'hover-none-only', 'fine-only', 'touch-only']),
  media: { hoverNone: mediaHover.media.hoverNone, pointerFine: mediaHover.media.pointerFine, pointerCoarse: mediaHover.media.pointerCoarse },
  hoverEnter: mediaHover.hoverEnter, lensSeen: mediaHover.lensSeen,
});

// html zoom versus minimum-font: zoom changes scroll width, min font was measured elsewhere.
const zoom = await box.p.evaluate(() => {
  const before = document.documentElement.scrollWidth;
  document.documentElement.style.zoom = '2';
  const after = document.documentElement.scrollWidth;
  const tiny = getComputedStyle(document.getElementById('tiny')).fontSize;
  return { before, after, tiny, seen: { ...window.__seen } };
});
log('css-zoom-2', zoom);

// Does a giant width open the fixed ellipsis? Already in view. Here: scroll the trunc into a wider container by changing only the element, on this copy.
const widen = await box.p.evaluate(() => {
  const el = document.getElementById('trunc-fixed');
  const before = { clientW: el.clientWidth, scrollW: el.scrollWidth };
  el.style.width = '800px';
  const after = { clientW: el.clientWidth, scrollW: el.scrollWidth, full: el.scrollWidth <= el.clientWidth + 1 };
  return { before, after };
});
log('widen-fixed-ellipsis-on-copy', widen);

const cost = await bench(async () => {
  const doc = await box.cdp.send('DOM.getDocument', { depth: 0 });
  const q = await box.cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#hover-menu' });
  await box.cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: ['hover'] });
  await box.p.evaluate(() => document.body.offsetWidth);
  await box.cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: [] });
});
delete cost.last;
log('force-pseudo-cost', cost);

await box.c.close();
await browser.close();
```

### `exp-follow.mjs`

```js
import { createWorker } from 'tesseract.js';
import { launch, newPage, log, MODES, F1, setMedia, shot } from './lib.mjs';
import { prepare } from './prepare.mjs';
import { firefox } from 'playwright';

const OUT = '/workspace/research/lens/out';
const browser = await launch();

// PSM retry on the already-saved forced-colors button.
{
  const worker = await createWorker('eng', 1, { cachePath: '/workspace/research/lens/tess-cache' });
  const file = `${OUT}/ocr-faint-forced.png`;
  const rows = [];
  for (const psm of ['6', '7', '11', '13']) {
    await worker.setParameters({ tessedit_pageseg_mode: psm });
    const a = performance.now();
    const { data } = await worker.recognize(file);
    rows.push({ psm, ms: Math.round(performance.now() - a), text: data.text.replace(/\s+/g, ' ').trim(), conf: data.confidence });
  }
  log('faint-forced-psm', rows);
  await worker.terminate();
}

// content-visibility text after scrolling the section into view.
{
  const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await box.p.goto(F1);
  await prepare(box.p);
  const read = () => box.p.evaluate(() => {
    const el = document.getElementById('cv');
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), h: Math.round(r.height), inner: el.innerText, text: el.textContent.slice(0, 40), scrollY: Math.round(scrollY) };
  });
  const before = await read();
  await box.p.evaluate(() => document.getElementById('cv').scrollIntoView({ block: 'center' }));
  await box.p.waitForTimeout(100);
  const after = await read();
  log('f1-cv-scroll', { before, after });
  await box.c.close();
}

// Viewport event delivery after a frame.
{
  const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => window.__resetSeen());
  await box.p.setViewportSize({ width: 400, height: 500 });
  const immediate = await box.p.evaluate(() => ({ ...window.__seen }));
  await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const afterFrames = await box.p.evaluate(() => ({ ...window.__seen }));
  log('viewport-event-timing', { immediate, afterFrames });
  await box.c.close();
}

// Hover from CDP once DOM and CSS are enabled. And whether hover/pointer media features apply on a clean page.
{
  const box = await newPage(browser);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => { window.__resetSeen(); window.__hoverEnter = 0; });
  let force = null;
  try {
    await box.cdp.send('DOM.enable');
    await box.cdp.send('CSS.enable');
    const doc = await box.cdp.send('DOM.getDocument', { depth: 0 });
    const q = await box.cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#hover-menu' });
    await box.cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: ['hover'] });
    force = await box.p.evaluate(() => ({
      display: getComputedStyle(document.getElementById('hover-panel')).display,
      enter: window.__hoverEnter,
    }));
  } catch (e) { force = { error: e.message }; }
  log('force-pseudo-dom-enabled', force);

  async function media(features) {
    const b = await newPage(browser);
    await b.p.goto(MODES);
    await b.p.waitForFunction(() => window.__lensReady);
    let error = null;
    try { await setMedia(b.cdp, features); } catch (e) { error = e.message; }
    const s = await b.p.evaluate(() => ({
      hoverNone: matchMedia('(hover: none)').matches,
      hoverHover: matchMedia('(hover: hover)').matches,
      coarse: matchMedia('(pointer: coarse)').matches,
      fine: matchMedia('(pointer: fine)').matches,
      anyCoarse: matchMedia('(any-pointer: coarse)').matches,
      reducedData: matchMedia('(prefers-reduced-data: reduce)').matches,
      panel: getComputedStyle(document.getElementById('hover-panel')).display,
      dataOnly: getComputedStyle(document.getElementById('data-only')).display,
      sm: getComputedStyle(document.querySelector('.only-sm')).display,
      phone: getComputedStyle(document.getElementById('phone-media')).display,
    }));
    await b.c.close();
    return { error, ...s };
  }
  log('media-hover-none', await media({ hover: 'none' }));
  log('media-pointer-coarse', await media({ pointer: 'coarse' }));
  log('media-any-pointer', await media({ pointer: 'fine', 'any-pointer': 'coarse' }));
  log('media-reduced-data', await media({ 'prefers-reduced-data': 'reduce' }));
  await box.c.close();
}

// Print and dark: one transition, then after two frames.
{
  const box = await newPage(browser);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => { window.__resetSeen(); window.__lensSeen.media = 0; });
  await setMedia(box.cdp, {}, 'print');
  const imm = await box.p.evaluate(() => ({ seen: { ...window.__seen }, lens: window.__lensSeen.media, print: matchMedia('print').matches, only: getComputedStyle(document.getElementById('print-only')).display }));
  await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const later = await box.p.evaluate(() => ({ seen: { ...window.__seen }, lens: window.__lensSeen.media }));
  log('print-transition', { imm, later });
  await box.c.close();
  const box2 = await newPage(browser);
  await box2.p.goto(MODES);
  await box2.p.waitForFunction(() => window.__lensReady);
  await box2.p.evaluate(() => { window.__resetSeen(); window.__lensSeen.media = 0; });
  await setMedia(box2.cdp, { 'prefers-color-scheme': 'dark' });
  const d0 = await box2.p.evaluate(() => ({ seen: { ...window.__seen }, lens: window.__lensSeen.media, dark: matchMedia('(prefers-color-scheme: dark)').matches }));
  await box2.p.waitForTimeout(50);
  const d1 = await box2.p.evaluate(() => ({ seen: { ...window.__seen }, lens: window.__lensSeen.media }));
  log('dark-transition', { d0, d1 });
  await box2.c.close();
}

// OS text scale versus Page.setFontSizes, measured after a reload.
{
  const box = await newPage(browser);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  const base = await box.p.evaluate(() => ({
    tiny: getComputedStyle(document.getElementById('tiny')).fontSize,
    medium: getComputedStyle(document.getElementById('medium')).fontSize,
    norm: getComputedStyle(document.getElementById('norm')).fontSize,
  }));
  let scaleErr = null;
  try { await box.cdp.send('Emulation.setEmulatedOSTextScale', { scale: 1.5 }); }
  catch (e) { scaleErr = e.message; }
  const live = await box.p.evaluate(() => ({
    tiny: getComputedStyle(document.getElementById('tiny')).fontSize,
    medium: getComputedStyle(document.getElementById('medium')).fontSize,
    norm: getComputedStyle(document.getElementById('norm')).fontSize,
  }));
  await box.p.reload();
  await box.p.waitForFunction(() => window.__lensReady);
  const reloaded = await box.p.evaluate(() => ({
    tiny: getComputedStyle(document.getElementById('tiny')).fontSize,
    medium: getComputedStyle(document.getElementById('medium')).fontSize,
    norm: getComputedStyle(document.getElementById('norm')).fontSize,
  }));
  let fontErr = null;
  try { await box.cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 28 } }); }
  catch (e) { fontErr = e.message; }
  const afterFont = await box.p.evaluate(() => ({
    tiny: getComputedStyle(document.getElementById('tiny')).fontSize,
    medium: getComputedStyle(document.getElementById('medium')).fontSize,
  }));
  log('text-scale', { base, scaleErr, live, reloaded, fontErr, afterFont });
  await box.c.close();
}

// isMobile without a viewport meta lays out at 980. Adding the meta makes the requested width real.
{
  async function widths(meta) {
    const box = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    if (meta) {
      await box.p.route(MODES, async (route) => {
        const res = await route.fetch();
        const body = (await res.text()).replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1">');
        await route.fulfill({ status: 200, contentType: 'text/html', body });
      });
    }
    await box.p.goto(MODES);
    await box.p.waitForFunction(() => window.__lensReady);
    const s = await box.p.evaluate(() => ({
      w: innerWidth, h: innerHeight,
      phone: getComputedStyle(document.getElementById('phone-media')).display,
      sm: matchMedia('(max-width: 599px)').matches,
    }));
    await box.c.close();
    return s;
  }
  log('ismobile-no-meta', await widths(false));
  log('ismobile-with-meta', await widths(true));
}

await browser.close();

// Firefox: binaries are installed, host libraries may be missing.
try {
  const ff = await firefox.launch({
    headless: true,
    executablePath: '/workspace/research/pw-browsers/firefox-1555/firefox/firefox',
  });
  log('firefox', await ff.version());
  const p = await ff.newPage();
  await p.goto(MODES);
  await p.waitForFunction(() => window.__lensReady);
  await p.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark', forcedColors: 'active' });
  const s = await p.evaluate(() => ({
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    forced: matchMedia('(forced-colors: active)').matches,
    motionOnly: getComputedStyle(document.getElementById('motion-only')).display,
    darkOnly: getComputedStyle(document.getElementById('dark-only')).display,
    faint: getComputedStyle(document.getElementById('faint')).color,
  }));
  log('firefox-lens', s);
  await ff.close();
} catch (e) {
  log('firefox-error', e.message.split('\n').slice(0, 8).join(' | '));
}
```

### `exp-heavy.mjs`

```js
// Gaps the heavy brief still had open after the first lens pass.
// Not a rerun of the lenses already logged. Local labs on 8801 and 8802.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { createWorker } from 'tesseract.js';
import { launch, newPage, log, probe, setMedia, bench, F1, MODES, MOBILE_UA } from './lib.mjs';
import { prepare } from './prepare.mjs';

const OUT = '/workspace/research/lens/out';

function meanBox(path, box, dpr = 1) {
  const png = PNG.sync.read(fs.readFileSync(path));
  const x0 = Math.max(0, Math.floor(box.x * dpr));
  const y0 = Math.max(0, Math.floor(box.y * dpr));
  const x1 = Math.min(png.width, Math.ceil((box.x + box.width) * dpr));
  const y1 = Math.min(png.height, Math.ceil((box.y + box.height) * dpr));
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * png.width + x) * 4;
      r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
    }
  }
  return {
    pngW: png.width, pngH: png.height, n,
    r: n ? +(r / n).toFixed(1) : null,
    g: n ? +(g / n).toFixed(1) : null,
    b: n ? +(b / n).toFixed(1) : null,
  };
}

function wholeMean(path) {
  const png = PNG.sync.read(fs.readFileSync(path));
  return meanBox(path, { x: 0, y: 0, width: png.width, height: png.height }, 1);
}

const browser = await launch();
log('browser', await browser.version());

// 1. Does a fullPage screenshot drop forced-colors that an element shot keeps?
{
  const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await box.p.evaluate(() => window.scrollTo(0, 0));
  const rect = () => box.p.evaluate(() => {
    const r = document.getElementById('faint').getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, dpr: devicePixelRatio, scrollY };
  });
  async function shots(tag) {
    await box.p.evaluate(() => { window.__resetSeen(); window.scrollTo(0, 0); });
    const b = await rect();
    const elPath = `${OUT}/heavy-faint-${tag}-el.png`;
    const viewPath = `${OUT}/heavy-faint-${tag}-view.png`;
    const fullPath = `${OUT}/heavy-faint-${tag}-full.png`;
    await box.p.locator('#faint').screenshot({ path: elPath });
    await box.p.screenshot({ path: viewPath, fullPage: false });
    await box.p.screenshot({ path: fullPath, fullPage: true });
    const noticed = await box.p.evaluate(() => ({
      seen: { ...window.__seen },
      print: matchMedia('print').matches,
      forced: matchMedia('(forced-colors: active)').matches,
      color: getComputedStyle(document.getElementById('faint')).color,
    }));
    return {
      box: b,
      noticed,
      el: wholeMean(elPath),
      view: meanBox(viewPath, b, b.dpr),
      full: meanBox(fullPath, b, b.dpr),
      elBytes: fs.statSync(elPath).size,
      fullBytes: fs.statSync(fullPath).size,
    };
  }
  const before = await shots('base');
  await setMedia(box.cdp, { 'forced-colors': 'active' });
  await box.p.evaluate(() => document.body.offsetWidth);
  const after = await shots('forced');
  log('fullpage-forced', { before, after });
  await box.c.close();
}

// 2. F1 layout signature across width. Binary-search each change. Median of 5 searches.
{
  const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await box.p.goto(F1);
  await prepare(box.p);
  const read = () => box.p.evaluate(() => {
    const pack = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const vw = innerWidth;
      const vh = innerHeight;
      const ix = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      const iy = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: ix > 1 && iy > 1 };
    };
    return {
      w: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      rows: document.querySelectorAll('#vlist .row').length,
      hdr: pack(document.querySelector('header')),
      anim: pack(document.getElementById('anim')),
      glass: pack(document.getElementById('glass')),
      under: pack(document.getElementById('under')),
      vlist: pack(document.getElementById('vlist')),
      save: pack(document.getElementById('save')),
      name: pack(document.getElementById('name')),
      cv: pack(document.getElementById('cv')),
    };
  });
  const geomKey = (s) => {
    const pick = (b) => {
      if (!b) return null;
      const full = Math.abs(b.w - s.w) <= 2;
      return [b.x, b.y, b.h, full ? 'full' : b.w];
    };
    return JSON.stringify({
      rows: s.rows, scrollH: s.scrollH,
      hdr: pick(s.hdr), anim: pick(s.anim), glass: pick(s.glass), under: pick(s.under),
      vlist: pick(s.vlist), save: pick(s.save), name: pick(s.name), cv: pick(s.cv),
    });
  };
  const visKey = (s) => JSON.stringify({
    glass: s.glass && s.glass.vis, under: s.under && s.under.vis, save: s.save && s.save.vis, anim: s.anim && s.anim.vis, name: s.name && s.name.vis,
  });
  async function search(lo, hi, keyFn) {
    let left = await read();
    await box.p.setViewportSize({ width: lo, height: 700 });
    left = await read();
    await box.p.setViewportSize({ width: hi, height: 700 });
    let right = await read();
    const lk = keyFn(left);
    const rk = keyFn(right);
    if (lk === rk) return { lo, hi, same: true, key: lk };
    let a = lo;
    let b = hi;
    while (b - a > 1) {
      const mid = Math.floor((a + b) / 2);
      await box.p.setViewportSize({ width: mid, height: 700 });
      const m = await read();
      if (keyFn(m) === lk) a = mid;
      else b = mid;
    }
    await box.p.setViewportSize({ width: a, height: 700 });
    const atA = await read();
    await box.p.setViewportSize({ width: b, height: 700 });
    const atB = await read();
    return { lastLeft: a, firstRight: b, leftKey: keyFn(atA), rightKey: keyFn(atB) };
  }
  const samples = {};
  for (const w of [320, 500, 640, 780, 900, 1200, 1600]) {
    await box.p.setViewportSize({ width: w, height: 700 });
    const s = await read();
    samples[w] = { geom: geomKey(s), vis: visKey(s), scrollW: s.scrollW, scrollH: s.scrollH, rows: s.rows, glass: s.glass, under: s.under, save: s.save, name: s.name, vlist: s.vlist };
  }
  const geomEdge = await search(320, 1600, geomKey);
  const visEdge = await search(320, 1600, visKey);
  await box.p.evaluate(() => window.__resetSeen());
  const cost = await bench(async () => {
    await search(320, 1600, geomKey);
    await search(320, 1600, visKey);
  });
  delete cost.last;
  await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const seen = await box.p.evaluate(() => ({ ...window.__seen }));
  log('f1-layout-search', { samples, geomEdge, visEdge, cost, seenAfterSearch: seen });
  await box.c.close();
}

// 3. Stylesheet-off and reveal-tag cost, median of 5, one live page.
{
  const box = await newPage(browser);
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  const sheet = await bench(async () => {
    await box.p.evaluate(() => {
      const a = document.getElementById('link-a');
      a.disabled = true;
      document.body.offsetWidth;
      a.disabled = false;
      document.body.offsetWidth;
    });
  });
  delete sheet.last;
  const reveal = await bench(async () => {
    await box.p.evaluate(() => {
      const s = document.createElement('style');
      s.id = 'tmp-reveal';
      s.textContent = '*{display:revert !important;visibility:visible !important;opacity:1 !important;}';
      document.head.appendChild(s);
      document.body.offsetWidth;
      s.remove();
      document.body.offsetWidth;
    });
  });
  delete reveal.last;
  log('css-lens-cost', { toggleSheetA: sheet, revealTagOnOff: reveal });
  await box.c.close();
}

// 4. TodoMVC: mobile UA at desktop width vs desktop UA at phone width. Content, once each.
{
  async function load(name, opts) {
    const box = await newPage(browser, opts);
    const t0 = performance.now();
    let error = null;
    try {
      await box.p.goto('https://demo.playwright.dev/todomvc/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await box.p.waitForTimeout(600);
    } catch (e) { error = e.message; }
    const ms = Math.round(performance.now() - t0);
    if (error) {
      await box.c.close();
      return { name, error, ms };
    }
    const s = await box.p.evaluate(() => {
      const cs = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const c = getComputedStyle(el);
        return { display: c.display, w: Math.round(el.getBoundingClientRect().width) };
      };
      return {
        w: innerWidth, h: innerHeight,
        ua: navigator.userAgent,
        text: (document.body.innerText || '').replace(/\s+/g, ' ').trim(),
        n: document.querySelectorAll('body *').length,
        hidden: [...document.querySelectorAll('body *')].filter((el) => getComputedStyle(el).display === 'none').length,
        newTodo: cs('.new-todo'),
        footer: cs('.footer'),
        todoapp: cs('.todoapp'),
      };
    });
    await box.c.close();
    return { name, ms, ...s, uaMobile: /Mobile|Android|iPhone/.test(s.ua) };
  }
  const uaOnly = await load('ua-only-1280', { viewport: { width: 1280, height: 800 }, userAgent: MOBILE_UA });
  const widthOnly = await load('width-only-390', { viewport: { width: 390, height: 844 } });
  const desktop = await load('desktop-1280', { viewport: { width: 1280, height: 800 } });
  const textSame = (a, b) => a && b && a.text === b.text;
  log('todomvc-ua-vs-width', {
    uaOnly: { ...uaOnly, text: undefined, textLen: uaOnly.text ? uaOnly.text.length : 0, textHead: uaOnly.text ? uaOnly.text.slice(0, 180) : null },
    widthOnly: { ...widthOnly, text: undefined, textLen: widthOnly.text ? widthOnly.text.length : 0, textHead: widthOnly.text ? widthOnly.text.slice(0, 180) : null },
    desktop: { ...desktop, text: undefined, textLen: desktop.text ? desktop.text.length : 0, textHead: desktop.text ? desktop.text.slice(0, 180) : null },
    uaOnlyTextEqualsDesktop: textSame(uaOnly, desktop),
    widthOnlyTextEqualsDesktop: textSame(widthOnly, desktop),
    uaOnlyTextEqualsWidth: textSame(uaOnly, widthOnly),
  });
}

// 5. Combined readability lens, and whether deviceScaleFactor 3 changes OCR of the forced-colors button.
{
  const worker = await createWorker('eng', 1, { cachePath: '/workspace/research/lens/tess-cache' });
  async function ocr(path, psm, expected) {
    await worker.setParameters({ tessedit_pageseg_mode: String(psm) });
    const texts = [];
    const times = [];
    for (let i = 0; i < 5; i++) {
      const a = performance.now();
      const { data } = await worker.recognize(path);
      times.push(performance.now() - a);
      const g = String(data.text || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
      const e = expected.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
      texts.push({ text: String(data.text).replace(/\s+/g, ' ').trim(), conf: data.confidence, exact: g === e });
    }
    times.sort((x, y) => x - y);
    return {
      exacts: texts.filter((t) => t.exact).length,
      ms: { median: +times[2].toFixed(1), min: +times[0].toFixed(1), max: +times[4].toFixed(1) },
      first: texts[0],
    };
  }
  async function grab(dpr, features, tag) {
    const box = await newPage(browser, { viewport: { width: 900, height: 800 }, deviceScaleFactor: dpr });
    await setMedia(box.cdp, features);
    await box.p.goto(MODES);
    await box.p.waitForFunction(() => window.__lensReady);
    const state = await box.p.evaluate(async () => {
      const motion = document.getElementById('motion');
      const deaf = document.getElementById('motion-deaf');
      const sample = async (el) => {
        const a = el.getAnimations()[0];
        if (!a) return { has: false, name: getComputedStyle(el).animationName };
        const t0 = a.currentTime;
        await new Promise((r) => setTimeout(r, 160));
        return { has: true, delta: Math.round(a.currentTime - t0), name: getComputedStyle(el).animationName };
      };
      return {
        dpr: devicePixelRatio,
        forced: matchMedia('(forced-colors: active)').matches,
        contrast: matchMedia('(prefers-contrast: more)').matches,
        motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        faint: getComputedStyle(document.getElementById('faint')).color,
        lock: getComputedStyle(document.getElementById('faint-lock')).color,
        ghost: getComputedStyle(document.getElementById('ghost')).color,
        motionAnim: await sample(motion),
        deafAnim: await sample(deaf),
      };
    });
    const faint = `${OUT}/heavy-ocr-${tag}-faint.png`;
    const ghost = `${OUT}/heavy-ocr-${tag}-ghost.png`;
    await box.p.locator('#faint').screenshot({ path: faint });
    await box.p.locator('#ghost').screenshot({ path: ghost });
    await box.c.close();
    return { state, faint, ghost, faintPx: wholeMean(faint), ghostPx: wholeMean(ghost) };
  }
  const jobs = [];
  const plain = await grab(1, {}, 'dpr1-plain');
  const forced = await grab(1, { 'forced-colors': 'active' }, 'dpr1-forced');
  const forced3 = await grab(3, { 'forced-colors': 'active' }, 'dpr3-forced');
  const combo = await grab(1, { 'forced-colors': 'active', 'prefers-contrast': 'more', 'prefers-reduced-motion': 'reduce' }, 'dpr1-combo');
  const combo3 = await grab(3, { 'forced-colors': 'active', 'prefers-contrast': 'more', 'prefers-reduced-motion': 'reduce' }, 'dpr3-combo');
  for (const [tag, shot, psm, expected] of [
    ['dpr1-plain-faint-psm7', plain.faint, '7', 'PAY NOW'],
    ['dpr1-forced-faint-psm7', forced.faint, '7', 'PAY NOW'],
    ['dpr1-forced-faint-psm11', forced.faint, '11', 'PAY NOW'],
    ['dpr3-forced-faint-psm7', forced3.faint, '7', 'PAY NOW'],
    ['dpr3-forced-faint-psm11', forced3.faint, '11', 'PAY NOW'],
    ['dpr1-combo-faint-psm7', combo.faint, '7', 'PAY NOW'],
    ['dpr1-combo-faint-psm11', combo.faint, '11', 'PAY NOW'],
    ['dpr3-combo-faint-psm7', combo3.faint, '7', 'PAY NOW'],
    ['dpr3-combo-faint-psm11', combo3.faint, '11', 'PAY NOW'],
    ['dpr1-forced-ghost-psm7', forced.ghost, '7', 'GHOSTWHITE SECRET'],
    ['dpr3-combo-ghost-psm7', combo3.ghost, '7', 'GHOSTWHITE SECRET'],
  ]) {
    const r = await ocr(shot, psm, expected);
    jobs.push({ tag, psm, ...r });
  }
  log('combo-ocr', {
    plain: plain.state,
    forced: { state: forced.state, faintPx: forced.faintPx, ghostPx: forced.ghostPx },
    forced3: { state: forced3.state, faintPx: forced3.faintPx },
    combo: { state: combo.state, faintPx: combo.faintPx, ghostPx: combo.ghostPx },
    combo3: { state: combo3.state, faintPx: combo3.faintPx, ghostPx: combo3.ghostPx },
    jobs,
  });
  await worker.terminate();
}

await browser.close();
```

### `exp-heavy-layout.mjs`

```js
// Stable F1 layout key. offsetLeft/Top ignore the slide transform on #anim.
import { launch, newPage, log, bench, F1 } from './lib.mjs';
import { prepare } from './prepare.mjs';

const browser = await launch();
const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
await box.p.goto(F1);
await prepare(box.p);

const read = () => box.p.evaluate(() => {
  const pack = (id) => {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const vw = innerWidth;
    const ix = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const iy = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, vis: ix > 1 && iy > 1 };
  };
  const s = {
    w: innerWidth,
    scrollW: document.documentElement.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
    rows: document.querySelectorAll('#vlist .row').length,
    name: pack('name'),
    agree: pack('agree'),
    size: pack('size'),
    host: pack('host'),
    scrollbox: pack('scrollbox'),
    vlist: pack('vlist'),
    save: pack('save'),
    glass: pack('glass'),
    under: pack('under'),
    cv: pack('cv'),
  };
  return s;
});

function layoutKey(s) {
  const y = (b) => (b ? b.y : null);
  const h = (b) => (b ? b.h : null);
  return JSON.stringify({
    scrollH: s.scrollH,
    rows: s.rows,
    nameY: y(s.name), agreeY: y(s.agree), sizeY: y(s.size), hostY: y(s.host),
    scrollboxY: y(s.scrollbox), vlistY: y(s.vlist), saveY: y(s.save), cvY: y(s.cv),
    nameH: h(s.name), sizeH: h(s.size),
    glassX: s.glass && s.glass.x, glassW: s.glass && s.glass.w,
  });
}
function visKey(s) {
  return JSON.stringify({ glass: s.glass.vis, under: s.under.vis });
}

async function search(lo, hi, keyFn) {
  await box.p.setViewportSize({ width: lo, height: 700 });
  const left = await read();
  await box.p.setViewportSize({ width: hi, height: 700 });
  const right = await read();
  const lk = keyFn(left);
  const rk = keyFn(right);
  if (lk === rk) return { lo, hi, same: true };
  let a = lo;
  let b = hi;
  while (b - a > 1) {
    const mid = Math.floor((a + b) / 2);
    await box.p.setViewportSize({ width: mid, height: 700 });
    const m = await read();
    if (keyFn(m) === lk) a = mid;
    else b = mid;
  }
  await box.p.setViewportSize({ width: a, height: 700 });
  const atA = await read();
  await box.p.setViewportSize({ width: b, height: 700 });
  const atB = await read();
  return {
    lastLeft: a, firstRight: b,
    left: { scrollH: atA.scrollH, saveY: atA.save.y, sizeY: atA.size.y, agreeY: atA.agree.y, nameY: atA.name.y, vlistY: atA.vlist.y, glassVis: atA.glass.vis, scrollW: atA.scrollW },
    right: { scrollH: atB.scrollH, saveY: atB.save.y, sizeY: atB.size.y, agreeY: atB.agree.y, nameY: atB.name.y, vlistY: atB.vlist.y, glassVis: atB.glass.vis, scrollW: atB.scrollW },
  };
}

const samples = {};
for (const w of [280, 320, 360, 400, 480, 600, 601, 602, 700, 779, 780, 781, 900]) {
  await box.p.setViewportSize({ width: w, height: 700 });
  const s = await read();
  samples[w] = { key: layoutKey(s), vis: visKey(s), scrollW: s.scrollW, scrollH: s.scrollH, saveY: s.save.y, sizeY: s.size.y, agreeY: s.agree.y, name: s.name, glassVis: s.glass.vis };
}
const layoutEdge = await search(280, 900, layoutKey);
const visEdge = await search(320, 900, visKey);
await box.p.setViewportSize({ width: 900, height: 700 });
await box.p.evaluate(() => window.__resetSeen());
const cost = await bench(async () => {
  await search(280, 900, layoutKey);
  await search(320, 900, visKey);
});
delete cost.last;
await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const seen = await box.p.evaluate(() => ({ ...window.__seen }));
log('stable', { samples, layoutEdge, visEdge, cost, seen });
await box.c.close();
await browser.close();
```

### `exp-heavy-shot.mjs`

```js
import { launch, newPage, log, MODES } from './lib.mjs';

const browser = await launch();
const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
await box.p.goto(MODES);
await box.p.waitForFunction(() => window.__lensReady);
const kinds = ['element', 'viewport', 'fullPage'];
const out = {};
for (const kind of kinds) {
  await box.p.evaluate(() => { window.scrollTo(0, 0); window.__resetSeen(); });
  if (kind === 'element') await box.p.locator('#faint').screenshot();
  else if (kind === 'viewport') await box.p.screenshot({ fullPage: false });
  else await box.p.screenshot({ fullPage: true });
  await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  out[kind] = await box.p.evaluate(() => ({ seen: { ...window.__seen }, print: matchMedia('print').matches, y: Math.round(scrollY) }));
}
log('which-shot', out);
await box.c.close();
await browser.close();
```

### `exp-l2-local.mjs`

```js
// Loop 2 local checks: breakpoint signatures, computed-style atlas, full-page forced colours.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { launch, newPage, log, setMedia, bench, F1, MODES } from './lib.mjs';
import { prepare } from './prepare.mjs';

function meanOf(png, box) {
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(png.width, Math.ceil(box.x + box.width));
  const y1 = Math.min(png.height, Math.ceil(box.y + box.height));
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * png.width + x) * 4;
      r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
    }
  }
  const R = n ? r / n : null, G = n ? g / n : null, B = n ? b / n : null;
  return {
    n, pngW: png.width, pngH: png.height,
    r: R === null ? null : +R.toFixed(2),
    g: G === null ? null : +G.toFixed(2),
    b: B === null ? null : +B.toFixed(2),
    lum: n ? +(0.2126 * R + 0.7152 * G + 0.0722 * B).toFixed(2) : null,
  };
}
function whole(buf) {
  const png = PNG.sync.read(buf);
  return meanOf(png, { x: 0, y: 0, width: png.width, height: png.height });
}

const browser = await launch();
log('browser', await browser.version());

// --- 2. Signatures on F1, width 300–400. ---
{
  const box = await newPage(browser, { viewport: { width: 360, height: 700 } });
  await box.p.goto(F1);
  await prepare(box.p);
  const read = () => box.p.evaluate(() => {
    const size = document.getElementById('size');
    const anim = document.getElementById('anim');
    const glass = document.getElementById('glass');
    const header = document.querySelector('header');
    const ar = anim.getBoundingClientRect();
    const sr = size.getBoundingClientRect();
    return {
      selectW: size.offsetWidth,
      selectY: size.offsetTop,
      selectH: size.offsetHeight,
      animMatrix: getComputedStyle(anim).transform,
      animName: getComputedStyle(anim).animationName,
      animX: Math.round(ar.x),
      animY: Math.round(ar.y),
      sizeX: Math.round(sr.x),
      sizeY: Math.round(sr.y),
      sticky: getComputedStyle(header).position,
      glassScrollW: glass.scrollWidth,
      glassX: glass.offsetLeft,
      glassW: glass.offsetWidth,
      docScrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      rows: document.querySelectorAll('#vlist .row').length,
    };
  });
  const specKey = (s) => JSON.stringify({ selectW: s.selectW, animMatrix: s.animMatrix, glassScrollW: s.glassScrollW, scrollH: s.scrollH });
  const rectKey = (s) => JSON.stringify({ animX: s.animX, animY: s.animY, sizeX: s.sizeX, sizeY: s.sizeY });
  const stableKey = (s) => JSON.stringify({
    selectW: s.selectW, selectY: s.selectY,
    animKind: s.animMatrix === 'none' ? 'none' : 'matrix',
    animName: s.animName, sticky: s.sticky,
    glassScrollW: s.glassScrollW, glassX: s.glassX, scrollH: s.scrollH,
  });

  async function search(lo, hi, keyFn) {
    await box.p.setViewportSize({ width: lo, height: 700 });
    const left = await read();
    await box.p.setViewportSize({ width: hi, height: 700 });
    const right = await read();
    const lk = keyFn(left);
    const rk = keyFn(right);
    if (lk === rk) return { lo, hi, same: true, sample: { selectW: left.selectW, selectY: left.selectY, scrollH: left.scrollH, sticky: left.sticky, glassScrollW: left.glassScrollW, animName: left.animName } };
    let a = lo, b = hi;
    while (b - a > 1) {
      const mid = Math.floor((a + b) / 2);
      await box.p.setViewportSize({ width: mid, height: 700 });
      const m = await read();
      if (keyFn(m) === lk) a = mid;
      else b = mid;
    }
    await box.p.setViewportSize({ width: a, height: 700 });
    const atA = await read();
    await box.p.setViewportSize({ width: b, height: 700 });
    const atB = await read();
    const fields = ['selectW', 'selectY', 'scrollH', 'animX', 'animName', 'sticky', 'glassScrollW', 'docScrollW', 'rows'];
    const changed = {};
    for (const f of fields) if (atA[f] !== atB[f]) changed[f] = [atA[f], atB[f]];
    changed.matrixDiffers = atA.animMatrix !== atB.animMatrix;
    return { lastLeft: a, firstRight: b, changed };
  }

  await box.p.setViewportSize({ width: 350, height: 700 });
  const s1 = await read();
  const s2 = await read();
  const stability = {
    specSame: specKey(s1) === specKey(s2),
    rectSame: rectKey(s1) === rectKey(s2),
    stableSame: stableKey(s1) === stableKey(s2),
    matrix1: s1.animMatrix,
    matrix2: s2.animMatrix,
    animX: [s1.animX, s2.animX],
  };
  const ends = {};
  for (const w of [300, 339, 340, 400]) {
    await box.p.setViewportSize({ width: w, height: 700 });
    const s = await read();
    ends[w] = { selectW: s.selectW, selectY: s.selectY, scrollH: s.scrollH, glassScrollW: s.glassScrollW, docScrollW: s.docScrollW, sticky: s.sticky, animName: s.animName, rows: s.rows };
  }
  await box.p.evaluate(() => window.__resetSeen());
  const specCost = await bench(() => search(300, 400, specKey));
  const specEdge = specCost.last;
  delete specCost.last;
  const rectCost = await bench(() => search(300, 400, rectKey));
  const rectEdge = rectCost.last;
  delete rectCost.last;
  const stableCost = await bench(() => search(300, 400, stableKey));
  const stableEdge = stableCost.last;
  delete stableCost.last;
  await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const seen = await box.p.evaluate(() => ({ ...window.__seen }));
  log('sig-stability-at-350', stability);
  log('sig-ends', ends);
  log('sig-spec', { edge: specEdge, cost: specCost });
  log('sig-rect', { edge: rectEdge, cost: rectCost });
  log('sig-stable', { edge: stableEdge, cost: stableCost, seen });
  await box.c.close();
}

// --- 3. Computed-style atlas. F1 as specified, modes page as an extra. ---
{
  const PROPS = ['color', 'backgroundColor', 'display', 'visibility', 'opacity', 'animationName', 'filter'];
  async function atlas(url, prep) {
    const box = await newPage(browser);
    await box.p.goto(url);
    if (prep) await prepare(box.p);
    else await box.p.waitForFunction(() => window.__lensReady);
    const snap = () => box.p.evaluate((props) => {
      const els = [document.documentElement, document.body, ...document.querySelectorAll('*')];
      return els.map((el) => {
        const cs = getComputedStyle(el);
        const row = { id: el.id || '', tag: el.tagName };
        for (const p of props) row[p] = cs[p];
        return row;
      });
    }, PROPS);
    const base = await snap();
    const lenses = {
      forced: { 'forced-colors': 'active' },
      contrast: { 'prefers-contrast': 'more' },
      motion: { 'prefers-reduced-motion': 'reduce' },
      dark: { 'prefers-color-scheme': 'dark' },
    };
    const once = async () => {
      const out = {};
      for (const [name, features] of Object.entries(lenses)) {
        await setMedia(box.cdp, features);
        await box.p.evaluate(() => document.body.offsetWidth);
        const now = await snap();
        const byProp = Object.fromEntries(PROPS.map((p) => [p, 0]));
        let elements = 0;
        const samples = [];
        const n = Math.min(base.length, now.length);
        for (let i = 0; i < n; i++) {
          const diffs = [];
          for (const p of PROPS) if (base[i][p] !== now[i][p]) { byProp[p]++; diffs.push(p); }
          if (diffs.length) {
            elements++;
            if (samples.length < 8) samples.push({ id: base[i].id, tag: base[i].tag, diffs });
          }
        }
        out[name] = { elements, total: n, byProp, samples };
        await setMedia(box.cdp, {});
      }
      return out;
    };
    const cost = await bench(once);
    const last = cost.last;
    delete cost.last;
    await box.c.close();
    return { elements: base.length, cost, last };
  }
  log('atlas-f1', await atlas(F1, true));
  log('atlas-modes-extra', await atlas(MODES, false));
}

// --- 4. Full-page forced colours, 5 runs, F1 #save and modes #faint. ---
{
  async function runs(url, sel, prep) {
    const deltas = [];
    const times = [];
    const notices = [];
    let sample = null;
    for (let i = 0; i < 5; i++) {
      const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
      await box.p.goto(url);
      if (prep) await prepare(box.p);
      else await box.p.waitForFunction(() => window.__lensReady);
      await setMedia(box.cdp, { 'forced-colors': 'active' });
      await box.p.evaluate(() => { window.scrollTo(0, 0); document.body.offsetWidth; window.__resetSeen(); });
      const t0 = performance.now();
      const elBuf = await box.p.locator(sel).screenshot();
      const afterEl = await box.p.evaluate(() => ({ ...window.__seen, print: matchMedia('print').matches, forced: matchMedia('(forced-colors: active)').matches }));
      await box.p.evaluate(() => window.__resetSeen());
      const rect = await box.p.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height };
      }, sel);
      const fullBuf = await box.p.screenshot({ fullPage: true });
      await box.p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const afterFull = await box.p.evaluate(() => ({ ...window.__seen, print: matchMedia('print').matches, y: Math.round(scrollY) }));
      times.push(performance.now() - t0);
      const el = whole(elBuf);
      const png = PNG.sync.read(fullBuf);
      const crop = meanOf(png, rect);
      const delta = (el.lum === null || crop.lum === null) ? null : +Math.abs(el.lum - crop.lum).toFixed(3);
      const channel = (el.r === null || crop.r === null) ? null : +((Math.abs(el.r - crop.r) + Math.abs(el.g - crop.g) + Math.abs(el.b - crop.b))).toFixed(3);
      deltas.push({ delta, channel, elLum: el.lum, cropLum: crop.lum, elN: el.n, cropN: crop.n });
      notices.push({ afterEl, afterFull });
      if (i === 0) sample = { rect, el, crop, fullBytes: fullBuf.length, elBytes: elBuf.length };
      await box.c.close();
    }
    times.sort((a, b) => a - b);
    return {
      sel,
      ms: { median: +times[2].toFixed(1), min: +times[0].toFixed(1), max: +times[4].toFixed(1), samples: times.map((t) => +t.toFixed(1)) },
      deltas, notices, sample,
    };
  }
  log('full-modes', await runs(MODES, '#faint', false));
  log('full-f1', await runs(F1, '#save', true));

  // Extra: CDP captureBeyondViewport on the modes page, one pair.
  const box = await newPage(browser, { viewport: { width: 900, height: 700 } });
  await box.p.goto(MODES);
  await box.p.waitForFunction(() => window.__lensReady);
  await setMedia(box.cdp, { 'forced-colors': 'active' });
  await box.p.evaluate(() => { window.scrollTo(0, 0); document.body.offsetWidth; window.__resetSeen(); });
  const rect = await box.p.evaluate(() => {
    const r = document.getElementById('faint').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  let extra = {};
  try {
    const beyond = await box.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    const clip = await box.cdp.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
      clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 },
    });
    const bpng = PNG.sync.read(Buffer.from(beyond.data, 'base64'));
    const cpng = PNG.sync.read(Buffer.from(clip.data, 'base64'));
    const bmean = meanOf(bpng, rect);
    const cmean = whole(Buffer.from(clip.data, 'base64'));
    const noticed = await box.p.evaluate(() => ({ ...window.__seen, print: matchMedia('print').matches }));
    extra = { beyond: bmean, clip: cmean, lumDelta: +Math.abs(bmean.lum - cmean.lum).toFixed(3), noticed, beyondWH: [bpng.width, bpng.height], clipWH: [cpng.width, cpng.height] };
  } catch (e) {
    extra = { error: e.message };
  }
  log('cdp-beyond-extra', extra);
  await box.c.close();
}

await browser.close();
```

### `exp-l2-sig5.mjs`

```js
// Five edges per signature, so a wandering fake edge is visible.
import { launch, newPage, F1 } from './lib.mjs';
import { prepare } from './prepare.mjs';

const browser = await launch();
const box = await newPage(browser, { viewport: { width: 360, height: 700 } });
await box.p.goto(F1);
await prepare(box.p);
const read = () => box.p.evaluate(() => {
  const size = document.getElementById('size');
  const anim = document.getElementById('anim');
  const glass = document.getElementById('glass');
  const header = document.querySelector('header');
  const ar = anim.getBoundingClientRect();
  return {
    selectW: size.offsetWidth, selectY: size.offsetTop,
    animMatrix: getComputedStyle(anim).transform,
    animName: getComputedStyle(anim).animationName,
    animX: Math.round(ar.x),
    sticky: getComputedStyle(header).position,
    glassScrollW: glass.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
  };
});
const specKey = (s) => JSON.stringify([s.selectW, s.animMatrix, s.glassScrollW, s.scrollH]);
const rectKey = (s) => JSON.stringify([s.animX]);
const stableKey = (s) => JSON.stringify([s.selectW, s.selectY, s.animMatrix === 'none' ? 'none' : 'matrix', s.animName, s.sticky, s.glassScrollW, s.scrollH]);

async function search(lo, hi, keyFn) {
  await box.p.setViewportSize({ width: lo, height: 700 });
  const lk = keyFn(await read());
  await box.p.setViewportSize({ width: hi, height: 700 });
  const rk = keyFn(await read());
  if (lk === rk) return { same: true, lo, hi };
  let a = lo, b = hi;
  while (b - a > 1) {
    const mid = Math.floor((a + b) / 2);
    await box.p.setViewportSize({ width: mid, height: 700 });
    if (keyFn(await read()) === lk) a = mid; else b = mid;
  }
  await box.p.setViewportSize({ width: a, height: 700 });
  const A = await read();
  await box.p.setViewportSize({ width: b, height: 700 });
  const B = await read();
  const t0 = performance.now();
  return {
    lastLeft: a, firstRight: b,
    scrollH: [A.scrollH, B.scrollH],
    selectY: [A.selectY, B.selectY],
    animX: [A.animX, B.animX],
    matrixSame: A.animMatrix === B.animMatrix,
    keySameOnReread: keyFn(A) === keyFn(B),
    ms: +(performance.now() - t0).toFixed(1),
  };
}

const out = { spec: [], rect: [], stable: [] };
for (let i = 0; i < 5; i++) {
  const t = performance.now();
  out.spec.push({ ...(await search(300, 400, specKey)), wall: +(performance.now() - t).toFixed(1) });
  const t2 = performance.now();
  out.rect.push({ ...(await search(300, 400, rectKey)), wall: +(performance.now() - t2).toFixed(1) });
  const t3 = performance.now();
  out.stable.push({ ...(await search(300, 400, stableKey)), wall: +(performance.now() - t3).toFixed(1) });
}
console.log(JSON.stringify(out));
await box.c.close();
await browser.close();
```

### `exp-l2-ocr.mjs`

```js
// Loop 2: PSM × forced-colors × device scale, faint button and ghost text.
import fs from 'node:fs';
import { createWorker } from 'tesseract.js';
import { launch, newPage, log, setMedia, MODES } from './lib.mjs';

const OUT = '/workspace/research/lens/out';
const PSMS = ['6', '7', '8', '11', '13'];
const browser = await launch();
log('browser', await browser.version());

const shots = [];
for (const dpr of [1, 2, 3]) {
  for (const forced of [false, true]) {
    const box = await newPage(browser, { viewport: { width: 900, height: 800 }, deviceScaleFactor: dpr });
    if (forced) await setMedia(box.cdp, { 'forced-colors': 'active' });
    await box.p.goto(MODES);
    await box.p.waitForFunction(() => window.__lensReady);
    const tag = `dpr${dpr}-${forced ? 'forced' : 'plain'}`;
    const state = await box.p.evaluate(() => ({
      dpr: devicePixelRatio,
      forced: matchMedia('(forced-colors: active)').matches,
      faint: getComputedStyle(document.getElementById('faint')).color,
      ghost: getComputedStyle(document.getElementById('ghost')).color,
    }));
    const faint = `${OUT}/l2-${tag}-faint.png`;
    const ghost = `${OUT}/l2-${tag}-ghost.png`;
    await box.p.locator('#faint').screenshot({ path: faint });
    await box.p.locator('#ghost').screenshot({ path: ghost });
    shots.push({ tag, state, faint, ghost, faintBytes: fs.statSync(faint).size, ghostBytes: fs.statSync(ghost).size });
    await box.c.close();
  }
}
log('shots', shots.map((s) => ({ tag: s.tag, state: s.state, faintBytes: s.faintBytes, ghostBytes: s.ghostBytes })));

const worker = await createWorker('eng', 1, { cachePath: '/workspace/research/lens/tess-cache' });
function judge(text, expected) {
  const g = String(text || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const e = expected.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  return { g, exact: g === e, contains: e.length > 0 && g.includes(e) };
}
for (const shot of shots) {
  for (const [which, path, expected] of [['faint', shot.faint, 'PAY NOW'], ['ghost', shot.ghost, 'GHOSTWHITE SECRET']]) {
    for (const psm of PSMS) {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      const times = [];
      const texts = [];
      for (let i = 0; i < 5; i++) {
        const a = performance.now();
        const { data } = await worker.recognize(path);
        times.push(performance.now() - a);
        texts.push({ ...judge(data.text, expected), conf: data.confidence, raw: String(data.text).replace(/\s+/g, ' ').trim().slice(0, 60) });
      }
      times.sort((x, y) => x - y);
      log('cell', {
        tag: shot.tag, which, psm,
        exacts: texts.filter((t) => t.exact).length,
        contains: texts.filter((t) => t.contains).length,
        ms: { median: +times[2].toFixed(1), min: +times[0].toFixed(1), max: +times[4].toFixed(1) },
        conf: texts.map((t) => t.conf),
        raws: [...new Set(texts.map((t) => t.raw))],
      });
    }
  }
}
await worker.terminate();
await browser.close();
```

### `exp-l2-demo.mjs`

```js
// Loop 2: TodoMVC and Shoelace, fresh load at 1280, at 390, and at 1280 with forced colours. Five each.
import { launch, newPage, log, setMedia, bench } from './lib.mjs';

const URLS = [
  ['todomvc', 'https://demo.playwright.dev/todomvc/'],
  ['shoelace', 'https://shoelace.style/'],
];

function norm(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

async function load(browser, url, viewport, forced) {
  const box = await newPage(browser, { viewport });
  if (forced) await setMedia(box.cdp, { 'forced-colors': 'active' });
  const t0 = performance.now();
  let error = null;
  try {
    await box.p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await box.p.waitForTimeout(800);
  } catch (e) { error = e.message; }
  const ms = Math.round(performance.now() - t0);
  if (error) { await box.c.close(); return { error, ms }; }
  await box.p.evaluate(() => window.__resetSeen && window.__resetSeen());
  const s = await box.p.evaluate(() => ({
    text: document.body.innerText || '',
    n: document.querySelectorAll('body *').length,
    hidden: [...document.querySelectorAll('body *')].slice(0, 4000).filter((el) => getComputedStyle(el).display === 'none').length,
    w: innerWidth,
    forced: matchMedia('(forced-colors: active)').matches,
    seen: window.__seen ? { ...window.__seen } : null,
  }));
  await box.c.close();
  return { ms, ...s, textNorm: norm(s.text), textLen: norm(s.text).length };
}

const browser = await launch();
log('browser', await browser.version());
for (const [name, url] of URLS) {
  const runs = [];
  for (let i = 0; i < 5; i++) {
    const desktop = await load(browser, url, { width: 1280, height: 800 }, false);
    const phone = await load(browser, url, { width: 390, height: 844 }, false);
    const forced = await load(browser, url, { width: 1280, height: 800 }, true);
    const row = { i };
    for (const [k, v] of [['desktop', desktop], ['phone', phone], ['forced', forced]]) {
      row[k] = v.error ? { error: v.error, ms: v.ms } : { ms: v.ms, textLen: v.textLen, n: v.n, hidden: v.hidden, w: v.w, forced: v.forced, seen: v.seen };
    }
    if (!desktop.error && !phone.error && !forced.error) {
      row.phoneDelta = phone.textNorm.length - desktop.textNorm.length;
      row.forcedDelta = forced.textNorm.length - desktop.textNorm.length;
      row.phoneSame = phone.textNorm === desktop.textNorm;
      row.forcedSame = forced.textNorm === desktop.textNorm;
      if (!row.phoneSame) {
        row.phoneHead = phone.textNorm.slice(0, 120);
        row.deskHead = desktop.textNorm.slice(0, 120);
      }
      if (!row.forcedSame) {
        row.forcedHead = forced.textNorm.slice(0, 120);
      }
    }
    runs.push(row);
    log(name + '-run', row);
  }
  const ok = runs.filter((r) => r.phoneSame !== undefined);
  log(name + '-summary', {
    n: ok.length,
    phoneSame: ok.filter((r) => r.phoneSame).length,
    forcedSame: ok.filter((r) => r.forcedSame).length,
    phoneDeltas: ok.map((r) => r.phoneDelta),
    forcedDeltas: ok.map((r) => r.forcedDelta),
  });
}
await browser.close();
```

### `exp-l2-inset.mjs`

```js
// Extra: is the border why PSM 7 returns empty on the forced-colors button?
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { createWorker } from 'tesseract.js';

const src = '/workspace/research/lens/out/l2-dpr1-forced-faint.png';
const png = PNG.sync.read(fs.readFileSync(src));
const inset = 8;
const w = png.width - inset * 2;
const h = png.height - inset * 2;
const out = new PNG({ width: w, height: h });
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const si = ((y + inset) * png.width + (x + inset)) * 4;
    const di = (y * w + x) * 4;
    out.data[di] = png.data[si];
    out.data[di + 1] = png.data[si + 1];
    out.data[di + 2] = png.data[si + 2];
    out.data[di + 3] = png.data[si + 3];
  }
}
const path = '/workspace/research/lens/out/l2-dpr1-forced-faint-inset8.png';
fs.writeFileSync(path, PNG.sync.write(out));
const worker = await createWorker('eng', 1, { cachePath: '/workspace/research/lens/tess-cache' });
const report = { src: { w: png.width, h: png.height }, inset: { w, h } };
for (const psm of ['7', '11']) {
  await worker.setParameters({ tessedit_pageseg_mode: psm });
  const texts = [];
  for (let i = 0; i < 5; i++) {
    const a = performance.now();
    const { data } = await worker.recognize(path);
    texts.push({ ms: +(performance.now() - a).toFixed(1), raw: data.text.replace(/\s+/g, ' ').trim(), conf: data.confidence });
  }
  report[psm] = texts;
}
console.log(JSON.stringify(report));
await worker.terminate();
```
