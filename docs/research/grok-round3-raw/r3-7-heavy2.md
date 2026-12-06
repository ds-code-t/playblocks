**What surprised you?**

I expected AT-SPI on Linux under Xvfb to give a usable native tree for a small GTK app and a partial or empty tree for Chromium content. The actual results were more specific. A plain GTK walk returned 12 nodes while `GetItems` returned only 6; list-box children were missing from the cache (`MANAGES_DESCENDANTS`, child count -1) and the entry value lived only on the text interface. Chrome published a full page tree (303 nodes on F1, 7304 on F2 with 1000 rows) only when both `IsEnabled` was set on the bus *and* `--force-renderer-accessibility` was present at launch. Either alone produced 0 apps or 2 nodes. Headless with both produced nothing. That is a hard gate, not a soft one.

I did not expect off-screen GTK labels to stay in the cache with the sentinel origin `-2147483648` while still marked `VISIBLE` (not `SHOWING`). Chrome used real page coordinates for the same state pair and included closed-shadow content and white-on-white text. Canvas ink, aria-hidden, display:none, inert, and a closed details body were absent from the AT-SPI tree, matching the known DOM-vs-AX disagreements. Cost stayed ~0.10 ms/node for Chrome at both 303 and 7304 nodes; GTK scaled worse (0.09 → 1.15 ms/node from 100 to 10 000 buttons). Cold `GetItems` on large GTK trees returned `UnknownMethod` until one walk had occurred.

`xwd -id` did not capture through a cover: a partial overlap returned the occluder’s pixels, a full cover returned black. Both left the page observer at zero. OCR of the PPM recovered canvas ink and the aria-hidden label but not white-on-white. CDP `DOMSnapshot` and `getFullAXTree` on the same headed Chrome were fast (2.4 ms and 8.6 ms) and also left the observer at zero. Hit-testing from the document was unstable (first two calls returned an unnamed section, later calls the inner static) and did not honor `pointer-events:none`.

These are properties of AT-SPI, the X server under Xvfb, and Chrome’s accessibility embedding, not of any composite layer.

**What would you push further?**

Three threads:

1. The IsEnabled + force-renderer-accessibility gate and the headless failure. Why does the tree stay at 2 nodes without the flag, and does any later signal or `headless=new` change it? This is the practical on/off switch for browser content on the bus.

2. Capture of a covered or occluded window. `xwd` failed cleanly (black or occluder, zero page events). The next cheap question is whether any other X11 path (composite redirect, XComposite, or a different grab) or a simple window-id screenshot after a temporary raise-and-restore produces usable pixels without lasting focus or resize events. The black full-cover case is especially odd.

3. Odd creative thread: the unstable hit-test and the sentinel coordinates. Document-level hit tests flip from unnamed section to named static without page events, and off-screen GTK nodes carry `-2147483648`. Map a small grid of external hit tests against known boxes, record the exact section identity (box + attributes), and check whether the sentinel ever appears for Chrome nodes that are merely scrolled out. This is cheap and tells us how reliable “what is at this point” is from outside.

**What should a second Build loop run?**

```
BUILD LOOP 2
Re-tests and new measurements on the same Linux + Xvfb + Chrome 159 + Playwright 1.65.2 setup. Cheapest first. Median of 5 runs + min/max. Observer installed before load where a page exists. You may go beyond.

1. Re-test the Chrome accessibility gate with timing and headless=new.
   Question: After IsEnabled=true and no force flag, does the tree stay at 2 nodes past 10 s? Does --headless=new + both flags publish an app?
   Fixture: F1 in Chrome. Variant: headed no-flag, headed both, headless=new both.
   Method: Same launch sequence as D9. Poll desktop children and node count at 0, 2, 10 s. For headless=new use the matching Playwright arg.
   Measure: node counts at each poll, presence of “Closed shadow action” and “CANVAS TOTAL 42”.
   Stuck: both flags give >200 nodes containing the shadow button; no-flag stays ≤2. Failed: no-flag grows or both flags stay empty.
   Tier: any (flags). Notices: none on the bus read. Licence: n/a.

2. Re-test covered-window capture with a temporary raise.
   Question: If we raise the target window, grab with xwd, then lower it again, do we get clean pixels and zero lasting observer events?
   Fixture: F4 GTK and Chrome F1. Variant: fully covered by another window.
   Method: Record window ids. xdotool windowraise (or XRaiseWindow), xwd -id, then lower. Diff against an uncovered reference. Observer on Chrome.
   Measure: median ms for the raise+grab+lower sequence, pixel diff percentage, observer counts.
   Stuck: <5 % pixel diff from uncovered reference and observer all zeros after settle. Failed: black image or >0 resize/mutation.
   Tier: out. Notices: possible brief focus. Licence: xdotool GPL (research-only); pure Xlib alternative preferred if available.

3. External hit-test stability grid on the glass button.
   Question: Across 50 document-level hit tests at the button centre, how many return the unnamed section vs the inner static, and what is the section’s box and attributes?
   Fixture: Chrome F1.
   Method: Same Atspi component hit test as D13/D24. 50 queries, record role/name/box/attributes each time. Observer.
   Measure: counts of each answer, median ms per query, observer events.
   Stuck: consistent answer after the first few calls, 0 events, section identity recorded. Failed: random flip or events >0.
   Tier: out. Notices: none. Licence: LGPL (research-only).

4. Sentinel coordinates on Chrome scrolled-out nodes.
   Question: Do Chrome nodes that are merely below the fold or in a scrolled virtual list ever receive the GTK-style -2147483648 origin, or always real page coordinates?
   Fixture: Chrome F1 (below-fold + virtual list) and F2 1000 rows.
   Method: Walk or GetItems, collect boxes for nodes with y > viewport or not SHOWING. Count sentinel occurrences.
   Measure: number of sentinel boxes, example coordinates.
   Stuck: zero sentinels on Chrome. Failed: any -2147483648.
   Tier: out. Notices: none.

5. (Creative) AT-SPI object path stability across a soft reload.
   Question: Do backend-style AT-SPI paths or unique ids survive a location.reload() of F1?
   Fixture: Chrome F1.
   Method: Record path or unique id of the Save button and document-web. Reload. Re-query. Compare.
   Measure: same or different.
   Stuck: stable or cleanly new. Failed: crash or empty.
   Tier: out. Notices: reload events only.

6. (Creative) Cost of a pure D-Bus GetItems versus GI walk on the 1000-button GTK case, and RSS delta.
   Question: Is the GI child walk’s extra cost pure D-Bus round-trips?
   Fixture: F4 GTK scale 1000.
   Method: Time pure Gio GetItems vs recursive get_child_at_index. Record VmRSS before/after.
   Measure: median ms, RSS delta.
   Stuck: numbers within 20 % of D6. Failed: method missing.
   Tier: out. Licence: LGPL research-only.
```

**Your final version of the session file**

```markdown
# Round 3 session 7: desktop (loop 1)

Date: 2026-12-05. Machine: Linux sandbox, no physical display, no GPU. Loop 1; loop 2 recommended for gate, covered capture, and hit-test stability.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 bookworm, kernel Linux 6.12.8+, x86_64, 2 CPUs, 4024496 kB RAM |
| Display | Xvfb :99, X.Org 1.21.1.7, screen 1400x900x24, 100 dpi, Composite extension present. No Wayland (`WAYLAND_DISPLAY` empty). No physical monitor. |
| GPU | none. Xvfb software framebuffer. |
| Browser | Google Chrome for Testing 159.0.8154.6 (Playwright chromium build 1255). Headed on Xvfb, and one headless run. |
| Playwright | 1.65.2 (Node package). Not Puppeteer. |
| Node | v22.23.3 |
| Python used for AT-SPI | 3.11.2 (`/usr/bin/python3.11`) with PyGObject 3.42.2. Default `python3` is 3.10.22 and has no `gi`. |
| GTK | 3.24.38 (libgtk-3-0 3.24.38-2~deb12u3) |
| AT-SPI | at-spi2-core 2.46.0-5, gir Atspi-2.0, python3-pyatspi 2.46.0-2 (the runs used GI `Atspi`, not the pyatspi wrapper) |
| Capture tools | xwd from x11-apps 7.7+9, xwininfo from x11-utils |
| OCR | tesseract 5.3.0 |
| Headless or headed | Chromium page runs below are headed on Xvfb unless the row says headless. GTK is a real X window on the same Xvfb. |

Not run: no Windows (UI Automation, MSAA, PrintWindow, Windows.Graphics.Capture, Windows.Media.Ocr). No macOS (AX, JXA, ScreenCaptureKit, Vision). No Wayland compositor, so no portal screenshot. Electron was not installed; Chromium was started with `--remote-debugging-port` instead. Qt / PySide6 / PyQt not installed. Chrome tables above 1,000 rows not run (4 GB box).

## 2. Summary

- Pasted server.mjs throws TypeError: variant is not a function until templates are joined. Then F1 is 4076 bytes, 8 of 200 rows, popover open, 31 light-DOM truth keys.
- GTK GetItems is 6 nodes; a child walk is 12. The list box is MANAGES_DESCENDANTS, child count -1. Alpha is only in the walk. The entry value is on the text interface, not the cache name.
- A GTK modal grows the tree (walk 12 to 22, cache 6 to 16) and keeps Save. Chrome's HTML dialog does the opposite: Under the glass, Save, Alpha and the shadow button drop; Are you sure? and OK remain.
- Off-screen GTK labels stay cached as VISIBLE, not SHOWING, origin -2147483648. Chrome uses real coordinates and the same state pair. Chrome includes closed shadow and white-on-white, and omits canvas ink, aria-hidden, display:none, inert, and a closed details body.
- Chrome joins AT-SPI only if IsEnabled is set before launch and --force-renderer-accessibility is on. Either alone failed (0 apps, or 2 nodes). Headless with both: 0 apps and no X window.
- xwd -id does not read through a cover. A partial overlap returns the occluder. A fully covered GTK window came back black (99.933% differ).
- An AT-SPI walk and xwd left the page observer at zero. Scrolling the virtual list was the page's own work: scroll 1, mutation 16. The tree then showed Order 1020–1027.
- GTK GetItems is about 0.1 ms/node near 1,000 nodes and about 1.2 ms/node at 10,000. Chrome stayed about 0.10 ms/node at 303 and 7,304. Cold GetItems on a large GTK tree is UnknownMethod until one walk.
- Tesseract (median 968.6 ms) read canvas ink and the aria-hidden label, not Ghostwhite. data-truth was not on the Save node; id=save was.
- CDP DOMSnapshot and getFullAXTree on headed Chrome were 2.4 ms and 8.6 ms and left the observer at zero.
- not run: Windows, macOS, Wayland, Electron, Qt.

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (median / min / max, ms) | Verdict |
|---|---|---|---|---|---|---|
| D1 | Pasted server throws `variant is not a function`. After comma-join, F1 is 4076 bytes; Playwright sees 8 rows, popover open, 31 light-DOM `data-truth`, 0 errors. | RAN | copy | nothing until the test types | one shot | holds |
| D2 | `IsEnabled` and `ScreenReaderEnabled` are false before and after `Atspi.init()`. Both are read-write on `/org/a11y/bus`. | RAN | out | none on the GTK window | one shot | holds |
| D3 | GTK walk 12 nodes. `GetItems` 6. List box `MANAGES_DESCENDANTS`, child count -1. Alpha not in the cache. Entry value only on the text interface. | RAN | out | no web page | GetItems 0.9 / 0.9 / 1.0. Walk 2.5 / 2.5 / 3.0. Extents of 12: 4.6 / 4.2 / 4.8 | holds |
| D4 | GTK question dialog: walk 12 to 22, `GetItems` 6 to 16. Save remains. Role alert, state MODAL. | RAN | out | the app opens its own dialog | one shot | holds |
| D5 | Hidden GTK button is in the tree, not SHOWING, origin -2147483648. Insensitive button is SHOWING, not SENSITIVE or ENABLED. Off-screen labels: VISIBLE, not SHOWING, same origin, and they are in `GetItems` (31). List-box children are not. | RAN | out | ATK object creation only | one shot | holds |
| D6 | Plain GTK buttons are all in `GetItems` once the cache exists: 100/100, 1000/1000, 5000/5000, 10000/10000. Before any walk, 5000 and 10000 return UnknownMethod. | RAN | out | ATK objects created while walking | medians in D6 | holds |
| D7 | Cache state words match `StateSet` if bit 5 is COLLAPSED. Skipping COLLAPSED mis-names later bits. Save raw word 1124075776. | RAN | out | none | one shot | holds |
| D8 | Partly covered GTK `xwd`: 27479/151200 differ (18.174%), overlap is the cover gray. Fully covered GTK window: black, 151098/151200 (99.933%). | RAN | out | no web page | one shot each | holds |
| D9 | Chrome gate: flag on and `IsEnabled` false → 0 apps. `IsEnabled` true, flag off, 2 s → 2 nodes, no page names. Both → 303 nodes. Headless with both → 0 apps, no `Lab f1` X window. | RAN | any (flags); out (bus read) | bus read: nothing. Flags change the process. | one shot each | holds |
| D10 | F1 Chrome tree has closed shadow, popover, white-on-white, transparent text, content-visibility (y=1910, not SHOWING), below-fold (y=5030), and 8 drawn orders. No canvas ink, aria-hidden, display:none, inert, or closed details body. | RAN | out | observer all zeros, no new globals | walk once 191.8; warm walk 60.2 / 59.1 / 62.1; GetItems 29.5 / 29.1 / 34.2 | holds |
| D11 | Modal open: exact names Under the glass, Save, Alpha, Closed shadow action, Order 1020 are gone. Are you sure? and OK remain. Document-web remains. A substring hit on Save was "Energy Saver". | RAN | out; open is a test action | mutation 1, focus 1, blur 1 | nodes 303 then 220 | holds |
| D12 | After scroll, AT-SPI lists Order 1020–1027 (1027 not SHOWING), not Order 1000. Same-turn DOM read still returned 1000–1007. Observer scroll 1, mutation 16, from the page redraw. | RAN | scroll is a test action | its own scroll | 0.3 s between DOM read and walk | holds |
| D13 | Document hit-test at the button centre returns an unnamed section. The button's own hit-test returns inner static "Under the glass". Application returns None. `pointer-events:none` is not honored. | RAN | out | none | one shot | holds |
| D14 | Exact node named Save has tag, id, text-align, display, name-from. No `data-truth`. id `save` is present. | RAN | out | none | one shot | holds |
| D15 | Chrome `xwd` under a GTK cover: 191100/712780 differ (26.811%). Covered samples (246,245,244). Uncovered samples match. | RAN | out | observer all zeros | one shot | holds |
| D16 | Tesseract on the 908×785 PPM reads `CANVAS TOTAL 42`, `Decorative label`, `Composite lab`. Not Ghostwhite. | RAN | out | none (file OCR) | 968.6 / 961.6 / 978.4 | holds |
| D17 | `GET /json/version` returns Chrome/159.0.8154.6, protocol 1.3, and a `webSocketDebuggerUrl`. | RAN | any (port was a launch flag) | page JS not watching the port | one shot | holds |
| D18 | F2 `rows=1000`: 7304 nodes, still 8 orders, 4000 names starting `Row ` or `Act `. | RAN | out | load and prepare only | walk once 1992.5; GetItems 738.8 / 715.8 / 925.0 | holds |
| D19 | X class is `chromium-browser` / `Chromium-browser`. Title `Lab f1 - Google Chrome for Testing`. App identity, not a control role. | RAN | out | none | one shot | holds |
| D20 | `GetItems` on the AT client's own bus name times out. Other names return UnknownMethod. Scanning every name is the expensive mistake. | RAN | out | none | timeout, exact error in D20 | holds |
| D21 | CDP DOMSnapshot.captureSnapshot on headed Chrome F1: 2.4 / 2.2 / 2.5 ms, 1 document, 126 nodes, 150 strings. Observer zero. | RAN | out | none | 2.4 / 2.2 / 2.5 | holds |
| D22 | CDP Accessibility.getFullAXTree: 8.6 / 3.5 / 20.9 ms, 149 nodes. Observer zero. Canvas name empty. Closed shadow is a BUTTON. | RAN | out | none | 8.6 / 3.5 / 20.9 | holds |
| D23 | xprop median 6.8 ms (Chrome), 6.5 ms (GTK). Class, title, pid, WM_WINDOW_ROLE. No widget roles. | RAN | out | none | 6.8 / 6.5–8.9 | holds |
| D24 | 30 document hit-tests: first 2 unnamed section, next 28 inner static. ~0.19 ms. Observer zero. | RAN | out | none | one shot | holds |
| D25 | /proc status median 0.0 ms. | RAN | out | none | 0.0 | holds |

Per 1,000 nodes (computed from medians, not a separate run):

| Tree | Call | Nodes | Median ms | ms / 1000 nodes |
|---|---|---|---|---|
| GTK buttons | GetItems | 108 | 9.6 | 89 |
| GTK buttons | GetItems | 1008 | 114.5 | 114 |
| GTK buttons | GetItems | 5008 | 1675.0 | 334 |
| GTK buttons | GetItems | 10008 | 11526.6 | 1152 |
| GTK buttons | child walk | 108 | 20.6 | 191 |
| GTK buttons | child walk | 1008 | 223.7 | 222 |
| GTK buttons | child walk | 5008 | 5300.1 | 1058 |
| Chrome F1 | GetItems | 303 | 29.5 | 97 |
| Chrome F2 1000 rows | GetItems | 7304 | 738.8 | 101 |
| Chrome F1 | child walk | 303 | 60.2 | 199 |
| Chrome F2 | child walk | 7304 | 1992.5 (one run) | 273 |

GTK RSS (VmRSS kB) at ready, before the walks: 100 buttons 41244, 1000 buttons 50264, 5000 buttons 86044, 10000 buttons 132760. The F4 window was 40624.

## 4. Experiments

### D1. Fixture server

Code that fails, which is the pasted return shape:

```js
const variant = 'f1';
const x = `<!doctype html><title>Lab ${variant}</title><style>body{}`;
```

Output:

```
ERR TypeError variant is not a function
```

Server stack from the first real request:

```
file:///tmp/r3/lab/server.mjs:31`<style>`
^
TypeError: variant is not a function
    at page (file:///tmp/r3/lab/server.mjs:31:1)
    at Server.<anonymous> (file:///tmp/r3/lab/server.mjs:98:9)
Node.js v22.23.3
```

Change: array of templates, commas, `.join('')`. Markup unchanged. Then:

```
code 200 bytes 4076
len 4076
truth 32
OK  Composite lab
OK  Under the glass
OK  Closed shadow action
OK  CANVAS TOTAL 42
OK  Decorative label
OK  Ghostwhite secret
OK  Clearink note
OK  Hidden panel text
OK  Inert action
OK  Details body text
OK  Popover content
OK  Content-visibility text
OK  Bottom text far below the fold
OK  showPopover
OK  __ticks
```
`truth 32` includes the shadow button inside the script string. Playwright light DOM is 31. Matchers never read `data-truth`. Headed, Chrome 159.0.8154.6:

```
{"info":{"rows":8,"pop":true,"truthLight":31,"ready":true,"ticks":3,"dlg":false,"title":"Lab f1"},"errors":[],"pid":4057,"headless":false,"url":"http://127.0.0.1:8801/f1","ver":"159.0.8154.6","port":"9222"}
```

### D2. IsEnabled

The GTK bench printed, before any `Set`:

```
STATUS_BEFORE_INIT {'IsEnabled': False, 'ScreenReaderEnabled': False}
Atspi.init 0
STATUS_AFTER_INIT {'IsEnabled': False, 'ScreenReaderEnabled': False}
```

Introspection of `/org/a11y/bus` includes `org.a11y.Status` with both properties `access="readwrite"`. Setting them:

```
ADDR unix:path=/root/.cache/at-spi/bus_99,guid=e8710159af681df78a1c23a86b14a08d
IsEnabled True
ScreenReaderEnabled True
```

The path is `/org/a11y/bus`, not `/org/a11y/status`. A `Get` on `/org/a11y/status` returns `Object does not exist at path`.

### D3, D4, D5. GTK lab, dialog, states
`GetItems` signature from the live GTK introspect, not from a web page:

```
<method name="GetItems"><arg direction="out" name="nodes" type="a((so)(so)(so)iiassusau)" />
```

Indexes: 3 child-index, 4 child count, 5 interfaces, 6 name, 7 role, 8 description, 9 state words. No box. Boxes are `get_extents(SCREEN)`, one node at a time.

F4 walk then cache:

```
WALK_COUNT 12
CACHE_BUS :1.1 GETITEMS_COUNT 6
ITEM_NAMES ['', '', '', 'Lab', 'Save', 'gtk_app.py']
HAS_ALPHA False
HAS_ADA_NAME False
GETITEMS_F4_MS {"median": 0.9, "min": 0.9, "max": 1.0, "runs": [0.9, 0.9, 0.9, 0.9, 1.0]} last 6
WALK_F4_MS {"median": 2.5, "min": 2.5, "max": 3.0, "runs": [2.5, 2.5, 2.5, 2.6, 3.0]} last 12
EXTENTS_F4_MS {"median": 4.6, "min": 4.2, "max": 4.8, "runs": [4.2, 4.3, 4.6, 4.7, 4.8]} last_nodes 12
```

The list row from the walk:

```
{"d": 3, "role": "list box", "name": "", "text": null, "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED", "MANAGES_DESCENDANTS"], "kids": 3, "box": [40, 116, 420, 63]}
```

Entry:

```
{"d": 3, "role": "text", "name": "", "text": "Ada Lovelace", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED", "FOCUSABLE", "EDITABLE"], "kids": 0, "box": [40, 78, 420, 34]}
```

Dialog, same process, flag file opens `Gtk.MessageDialog` and leaves it up:

```
DIALOG_WALK_BEFORE 12 AFTER 22
DIALOG_GETITEMS 16
DIALOG_ITEM_NAMES ['', '', '', 'Cancel', '', 'Question', 'Are you sure?', 'Lab', '', '', '', 'OK', 'gtk_app.py', '', '', 'Save']
SAVE_STILL_IN_WALK True
```

Alert row:

```
{"d": 1, "role": "alert", "name": "Question", "text": null, "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED", "MODAL"], "kids": 1, "box": [170, 179, 159, 81]}
```

States window. Hidden was `set_no_show_all` and never shown. Insensitive was `set_sensitive(False)`. Twenty labels in a 48 px scrolled window.

```
{"d": 3, "role": "push button", "name": "Hidden action", "states": ["SENSITIVE", "ENABLED", "FOCUSABLE"], "box": [-2147483648, -2147483648, 1, 1]}
{"d": 3, "role": "push button", "name": "Insensitive action", "states": ["SHOWING", "VISIBLE", "FOCUSABLE"], "box": [40, 78, 420, 34]}
{"d": 6, "role": "label", "name": "Scroll line 0", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [40, 116, 420, 17]}
{"d": 6, "role": "label", "name": "Scroll line 3", "states": ["VISIBLE", "SENSITIVE", "ENABLED"], "box": [-2147483648, -2147483648, 420, 17]}
```

Lines 0–2 SHOWING. Lines 3–19 not SHOWING, origin sentinel, width and height still set. `GetItems` held every scroll line and the hidden button:

```
SCACHE :1.4 count 31 names [..., 'Hidden action', 'Insensitive action', 'Shown action', 'Scroll line 0', ... 'Scroll line 19', 'gtk_app.py']
```

A plain box is fully cached, including off-screen nodes. A list box is not.

### D6. Cost curve

Median of 5. The 5000 and 10000 walks are one run.

```
SCALE 100 BOOT_MS 151 RSS {'VmSize': 206992, 'VmRSS': 41244, 'VmData': 31764} CACHE 108
SCALE 100 GETITEMS_MS {"median": 9.6, "min": 9.5, "max": 10.0, "runs": [9.5, 9.5, 9.6, 9.6, 10.0]} last 108
SCALE 100 WALK_MS {"median": 20.6, "min": 20.1, "max": 22.3, "runs": [20.1, 20.1, 20.6, 20.7, 22.3]} last 108
SCALE 100 ACT_IN_CACHE 100 of 100
SCALE 1000 BOOT_MS 251 RSS {'VmRSS': 50264} CACHE 1008
SCALE 1000 GETITEMS_MS {"median": 114.5, "min": 113.5, "max": 116.8, "runs": [113.5, 114.0, 114.5, 115.2, 116.8]} last 1008
SCALE 1000 WALK_MS {"median": 223.7, "min": 220.2, "max": 269.0, "runs": [220.2, 223.7, 223.7, 228.2, 269.0]} last 1008
SCALE 1000 ACT_IN_CACHE 1000 of 1000
```

The first bench printed `CACHE None` at 5000 and 10000 because it swallowed a timeout on another bus name. The pid-matched rerun is the one to keep.

```
N 5000 BUS :1.2
N 5000 COLD ERR Error: g-dbus-error-quark: GDBus.Error:org.freedesktop.DBus.Error.UnknownMethod: Method "GetItems" with signature "" on interface "org.a11y.atspi.Cache" doesn't exist
N 5000 WALK nodes 5008 ms 5300.1
N 5000 WARM_MS median 1675.0 min 1666.9 max 1722.4 runs [1696.2, 1670.0, 1722.4, 1666.9, 1675.0] nodes 5008 acts 5000
N 10000 BUS :1.4
N 10000 COLD ERR ... Method "GetItems" with signature "" ... doesn't exist
N 10000 WALK nodes 1 ms 15004.9
N 10000 WARM_MS median 11526.6 min 11239.3 max 13305.2 runs [13305.2, 11690.3, 11526.6, 11387.4, 11239.3] nodes 10008 acts 10000
```
`nodes 1` is not a size. The next `GetItems` returned 10008 nodes and all 10000 `Act` buttons. Cold `GetItems` on 5000 and 10000 is UnknownMethod until one walk. At 100 and 1000 the method was already there.

### D7. State bits
`Atspi.StateType` on this typelib: COLLAPSED is 5. DEFUNCT 6, EDITABLE 7, ENABLED 8, FOCUSABLE 11, SENSITIVE 24, SHOWING 25, VISIBLE 30, MANAGES_DESCENDANTS 31.

Raw words after one frame fetch (so the method exists) and a correct decode:

```
RAW 'Lab' role 23 kids 1 au [1126170880, 0] states ['ENABLED', 'RESIZABLE', 'SENSITIVE', 'SHOWING', 'VISIBLE']
RAW 'gtk_app.py' role 75 kids 1 au [0, 0] states []
RAW '' role 20 kids 3 au [1660944640, 0] states ['ENABLED', 'SENSITIVE', 'SHOWING', 'VERTICAL', 'VISIBLE']
RAW 'Save' role 43 kids 0 au [1124075776, 0] states ['ENABLED', 'FOCUSABLE', 'SENSITIVE', 'SHOWING', 'VISIBLE']
RAW '' role 61 kids 0 au [1191184768, 0] states ['EDITABLE', 'ENABLED', 'FOCUSABLE', 'SENSITIVE', 'SHOWING', 'SINGLE_LINE', 'VISIBLE']
RAW '' role 98 kids -1 au [3271557376, 0] states ['ENABLED', 'SENSITIVE', 'SHOWING', 'VISIBLE', 'MANAGES_DESCENDANTS']
COUNT 6
```

Role 98 LIST_BOX, 61 TEXT, 43 PUSH_BUTTON, 23 FRAME. Walking the frame did not put the list children in the cache.

### D8 and D15. xwd through another window

GTK fully covered (cover 500×400 at 60,60 over a 420×360 window at 80,80):

```
GTK_XWD front 420 360 32 behind 420 360 32
GTK_DIFF 151098 of 151200 pct 99.933
GTK_SAMPLE_40_40 front (255, 255, 255) behind (0, 0, 0)
GTK_SAMPLE_200_200 front (246, 245, 244) behind (0, 0, 0)
```

GTK partly covered (cover shifted to x=-200 so it overlaps the left of the lab):

```
size 420 360 bpp 32 24 differ 27479 of 151200 pct 18.174
x 10 front (255, 255, 255) behind (246, 245, 244)
x 80 front (255, 255, 255) behind (246, 245, 244)
x 150 front (255, 255, 255) behind (246, 245, 244)
x 250 front (255, 255, 255) behind (255, 255, 255)
x 350 front (255, 255, 255) behind (255, 255, 255)
```

Chrome 908×785 at +10+10, cover 500×400 at 0,0. RGB compare, because the second `xwd` was bpp 24:

```
A 908 785 32 B 908 785 24
differ 191100 of 712780 pct 26.811
(20, 20) front (30, 54, 93) behind (246, 245, 244) same False
(200, 200) front (255, 255, 255) behind (246, 245, 244) same False
(450, 350) front (255, 255, 255) behind (246, 245, 244) same False
(600, 200) front (255, 255, 255) behind (255, 255, 255) same True
(800, 700) front (255, 255, 255) behind (255, 255, 255) same True
```

(246, 245, 244) is the cover. Uncovered pixels match. Full GTK cover was black, not the cover.

Observer after the Chrome `xwd`, reset beforehand:

```
SEEN_AFTER_XWD {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": [], "ticks": 72}
```

Ticks moved. No resize, mutation, or new global.

### D9, D10, D18. Chrome tree

Launch A: `--force-renderer-accessibility`, status left false.

```
DESKTOP_CHILDREN 0
APPS []
NO_APP
```

The Chrome process activated the registry, then did not embed. Exact log line:

```
dbus-daemon[4050]: Activating service name='org.a11y.atspi.Registry' requested by ':1.0' (uid=0 pid=4072 comm="/opt/pw-browsers/chromium-1255/chrome-linux64/chro")
```

Launch B: status set true first, flag on, headed. Walk then cache.

```
APPS [{"i": 0, "name": "Google Chrome for Testing", "role": "application", "pid": 4072, "kids": 1}]
WALK_ONCE_MS 191.8 NODES 303
HAS "Composite lab" True
HAS "Under the glass" True
HAS "Save" True
HAS "Ada Lovelace" True
HAS "Agree" True
HAS "Large" True
HAS "Small" True
HAS "Closed shadow action" True
HAS "CANVAS TOTAL 42" False
HAS "Decorative label" False
HAS "Ghostwhite secret" True
HAS "Clearink note" True
HAS "Hidden panel text" False
HAS "Inert action" False
HAS "Details body text" False
HAS "More" True
HAS "Popover content" True
HAS "Pop action" True
HAS "Content-visibility text, far down" True
HAS "Bottom text far below the fold" True
HAS "Are you sure?" False
HAS "OK" False
HAS "Order 1000" True
HAS "Order 1007" True
HAS "Order 1020" False
HAS "Scroll line 0" True
HAS "Scroll line 11" True
ROLES {"application": 1, "frame": 1, "panel": 87, "push button": 70, "static": 42, "tool bar": 2, "notification": 47, "entry": 2, "toggle button": 2, "separator": 2, "document web": 1, "landmark": 1, "section": 28, "label": 1, "check box": 1, "combo box": 1, "menu": 1, "menu item": 2, "canvas": 1, "list": 1, "list item": 3, "paragraph": 1, "slider": 3, "page tab list": 1, "page tab": 1}
CACHE_BUS :1.0 COUNT 303
CACHE_VS_WALK 303 303
CACHE_HAS "Ada Lovelace" False
GETITEMS_MS {"median": 29.5, "min": 29.1, "max": 34.2, "runs": [29.1, 29.4, 29.5, 29.8, 34.2]} last 303
WALK_MS {"median": 60.2, "min": 59.1, "max": 62.1, "runs": [59.1, 59.5, 60.2, 61.1, 62.1]} last 303
SEEN_AFTER_WALK {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": [], "ticks": 26}
```

Walk text has Ada Lovelace. The `GetItems` name field does not. Entry row:

```
{"role": "entry", "name": "Name", "text": "Ada Lovelace", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED", "FOCUSABLE", "EDITABLE"], "box": [51, 220, 178, 21], "d": 9}
{"role": "canvas", "name": "", "text": null, "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [10, 262, 260, 40], "d": 8}
{"role": "static", "name": "Ghostwhite secret", "text": "Ghostwhite secret", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [10, 321, 113, 16], "d": 9}
{"role": "static", "name": "Clearink note", "text": "Clearink note", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [125, 321, 84, 16], "d": 8}
{"role": "push button", "name": "Closed shadow action", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED", "FOCUSABLE"], "box": [10, 241, 147, 21]}
{"role": "static", "name": "Content-visibility text, far down", "states": ["VISIBLE", "SENSITIVE", "ENABLED"], "box": [10, 1910, 885, 10]}
{"role": "static", "name": "Bottom text far below the fold", "states": ["VISIBLE", "SENSITIVE", "ENABLED"], "box": [10, 5030, 182, 16]}
{"role": "static", "name": "Scroll line 0", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [11, 375, 73, 16]}
{"role": "static", "name": "Scroll line 4", "states": ["VISIBLE", "SENSITIVE", "ENABLED"], "box": [11, 439, 73, 16]}
{"role": "static", "name": "Order 1000", "states": ["SHOWING", "VISIBLE", "SENSITIVE", "ENABLED"], "box": [11, 437, 71, 16]}
{"role": "static", "name": "Order 1007", "states": ["VISIBLE", "SENSITIVE", "ENABLED"], "box": [11, 605, 71, 16]}
```

Order 1020 is not drawn, so it is absent.

Launch C: `IsEnabled` true, no `--force-renderer-accessibility`, headed, walked immediately and again after 2 s.

```
NODES 2
HITS []
```

and after the wait:

```
CHILDREN 1
NODES 2
HITS []
```

Launch D: headless, flag on, `IsEnabled` true.

```
"headless": true, "rows": 8, "pop": true, "truthLight": 31, "errors": []
CHILDREN 0
```

No `Lab f1` in `xwininfo -root -tree`. The page itself still ran.

F2, `rows=1000`, flag on, status true, headed:

```
WALK_MS 1992.5 NODES 7304 ORDERS 8 ROWLIKE 4000
GETITEMS [925.0, 807.4, 715.8, 738.8, 716.5] median 738.8 count 7304
```

4000 is a name-prefix count, not a cell count.

### D11. Modal collapse, Chrome

Substring "Save" falsely hit "Energy Saver" `MODAL_HAS_SAVE True`, nodes 303 then 220). Do not cite that. Exact names with the dialog open:

```
MODAL {"open": true}
DIALOGS 1
 DIALOG  dialog modal True 391 397 123 100 kids 2
MODAL_EXACT "Under the glass" 0 []
MODAL_EXACT "Save" 0 []
MODAL_EXACT "Alpha" 0 []
MODAL_EXACT "Are you sure?" 2 [{'role': 'paragraph', 'name': '', 'text': 'Are you sure?', 'box': [408, 428, 89, 17]}, {'role': 'static', 'name': 'Are you sure?', 'text': 'Are you sure?', 'box': [408, 428, 89, 17]}]
MODAL_EXACT "OK" 1 [{'role': 'push button', 'name': 'OK', 'text': '', 'box': [408, 458, 37, 22]}]
MODAL_EXACT "Closed shadow action" 0 []
MODAL_EXACT "Order 1020" 0 []
DOC_COUNT 1 app_kids 1
```

```
SEEN_AFTER_MODAL_WALK {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 1, "focus": 1, "blur": 1, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": [], "ticks": 93}
```

### D12. Virtual list scroll
`scrollTop = 480` on `#vlist`. The evaluate returned the old rows. The walk 0.3 s later did not.

```
SCROLL ["Order 1000", "Order 1001", "Order 1002", "Order 1003", "Order 1004", "Order 1005", "Order 1006", "Order 1007"]
AFTER_SCROLL_ORDERS
  ('Under the glass', True, 'push button')
  ('Order 1020', True, 'static')
  ('Order 1021', True, 'static')
  ('Order 1022', True, 'static')
  ('Order 1023', True, 'static')
  ('Order 1024', True, 'static')
  ('Order 1025', True, 'static')
  ('Order 1026', True, 'static')
  ('Order 1027', False, 'static')
  ('Save', True, 'push button')
SEEN_AFTER_SCROLL {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 16, "focus": 0, "blur": 0, "scroll": 1, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": [], "ticks": 23}
```

The 16 mutations are the page redraw, not AT-SPI. The same-turn DOM read raced the scroll.

### D13. Hit test

Button box from extents: `610 169 180 40`. Point `700 189`.

```
HIT_FROM app None
HIT_FROM frame {'name': '', 'role': 'section'}
HIT_FROM doc {'name': '', 'role': 'section'}
HIT_FROM under {'name': 'Under the glass', 'role': 'static'}
```

Box not recorded, so the section is not proved to be `#glass`. `pointer-events:none` was not honored.

### D14. Attributes and data-truth

Substring `Save` hit Chrome "Energy Saver" `class: BatterySaverButton`). Discarded. Exact name `Save`, box `10 689 47 21`:

```
EXACT_SAVE_COUNT 1
SAVE_NODE box 10 689 47 21 attrs [('text-align', 'center'), ('tag', 'button'), ('id', 'save'), ('name-from', 'contents'), ('display', 'inline-block')]
SAVE_TRUTH False
```

### D16. OCR
`tesseract chrome.ppm stdout --psm 6`, five runs: 961.6, 964.0, 968.6, 970.3, 978.4. Median 968.6, min 961.6, max 978.4.

Excerpt of the text (one run):

```
Composite lab B
CANVAS TOTAL 42
Decorative label Popover content
```

OCR had CANVAS TOTAL, Decorative, Composite lab. Not Ghostwhite, Under the glass, or Ada.

### D17 and D19. Debugging port and window class

```
CDP {
   "Browser": "Chrome/159.0.8154.6",
   "Protocol-Version": "1.3",
   "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
   "V8-Version": "15.9.128.1",
   "WebKit-Version": "537.36 (@98a2592026af8d673b9fa83b626ac68bdf4ae78a)",
   "webSocketDebuggerUrl": "ws://127.0.0.1:9222/devtools/browser/9e4e2538-f7ba-44aa-9bae-45cf70032cdc"
}
```
`xwininfo -root -tree`:

```
0x200003 "Lab f1 - Google Chrome for Testing": ("chromium-browser (/tmp/playwright_chromiumdev_profile-twC6zI)" "Chromium-browser")  908x785+10+10  +10+10
0x200000 "Chromium clipboard": ()  10x10+-100+-100  +-100+-100
```

Class pair is the app. Title includes the page title. Neither is a control role.

### D20. The timeout trap
`GetItems` on a name that is not a toolkit cache:

```
N 2000 GETITEMS :1.0 ERR Error: g-io-error-quark: Timeout was reached (24)
N 2000 GETITEMS :1.1 ERR Error: g-dbus-error-quark: GDBus.Error:org.freedesktop.DBus.Error.UnknownMethod: Object does not exist at path “/org/a11y/atspi/cache” (19)
```
`:1.0` was the client. It accepts the call and does not answer. Match the toolkit with `GetConnectionUnixProcessID` first.

### D21–D22. CDP on headed Chrome

Playwright 1.65.2, same Xvfb, IsEnabled set first, --force-renderer-accessibility, --remote-debugging-port. Observer before load.

DOMSnapshot.captureSnapshot: 2.4 / 2.2 / 2.5 ms, 1 document, 126 nodes, 150 strings. Observer zero.

Accessibility.getFullAXTree: 8.6 / 3.5 / 20.9 ms, 149 nodes. Observer zero. CANVAS TOTAL 42 is only a SCRIPT text node. AX canvas name and description empty. Closed-shadow label is a real BUTTON in the snapshot and in the AX tree. Hidden, inert, aria-hidden, closed details body, and closed dialog are in the snapshot and absent from AX. Order labels are the 8 drawn rows. Order 1020 absent. AX names contain no data-truth.

Same process: AT-SPI app 303 nodes, document-web subtree 88. CDP AX tree 149. Not paired node by node.

### D23. xprop

Chrome median 6.8 ms (6.5–8.9). GTK median 6.5 ms (5.8–7.1). Class, title, pid, WM_WINDOW_ROLE=browser. No Save button. /proc/<pid>/status median 0.0 ms.

### D24. Hit-test stability

At the centre of Under the glass, 30 document queries: first 2 return an unnamed section, next 28 return the inner static named Under the glass. Never the push button. Application returns None (~0.1 ms). Document queries ~0.19 ms. Observer zero. Section not proved to be #glass.

## 5. What failed

- `apt-get` as root: `setgroups 65534 failed - Operation not permitted` and `Permission denied` on `/var/cache/apt/archives/partial` (mode 700, owner nobody). Workaround: `Dir::Cache=/tmp/apt` and `APT::Sandbox::User=root`. Unpack then worked.
- `dpkg --configure`: `x11-apps depends on man-db` (not installed); `procps` stopped with `end of file on stdin at conffile prompt` on `/etc/sysctl.conf`. Packages stayed `iU`. GTK, AT-SPI, tesseract and xwd still ran.
- Pasted fixture: `TypeError: variant is not a function`, empty reply, exit 1. Fixed by joining templates. Markup unchanged.
- Substring `Save` matched `Energy Saver`. Not evidence about the page button.
- A state decode that skipped COLLAPSED mis-named later bits. D7 raw words replace it.
- The 5000/10000 bench printed `CACHE None` (timeout on another bus name). The pid-matched rerun is the one to keep.
- The 10000-button walk printed `nodes 1` in 15004.9 ms. Not a size.
- Document hit-test returned an unnamed section. Not proved to be `#glass`.
- Full-cover GTK `xwd` was black. Partial cover was the occluder. Both results, no single rule.
- Chrome `xwd` bpp flipped 32 to 24 under a partial cover. Raw byte compare discarded. The RGB compare is the one quoted.
- Headless Chrome: no AT-SPI app, no X window.
- Electron not installed. Qt not installed. Wayland, Windows, macOS not run. No numbers for those APIs.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `Cache.GetItems` on the toolkit bus name | out | Chrome ~0.10 ms/node at 303 and 7304. GTK ~0.09 / 0.11 / 0.33 / 1.15 ms/node at 108 / 1008 / 5008 / 10008 | No boxes. No text value. GTK list boxes omit children. Missing until a walk on large trees. Do not call every bus name. | AT-SPI LGPL-2.1. Research only. |
| Child walk (GI Atspi) | out | ~2× GetItems at 300–1000 nodes | List-box children and text values. Chrome walk: observer all zeros. | libatspi, PyGObject, pyatspi are LGPL. Research only. |
| `get_extents` | out | 4.6 ms for 12 GTK nodes | GTK off-screen origin -2147483648. Chrome off-screen boxes are page coordinates. | LGPL. Research only. |
| Cache state words | out | free with GetItems | Two uint32. Bit 5 is COLLAPSED on this 2.46 typelib. | n/a |
| `IsEnabled` plus `--force-renderer-accessibility` before launch | any (flag), out (property) | one D-Bus Set | Either alone did not publish the page. Headless published nothing. Observer did not move. | n/a |
| `xwd -id` | out | one window, not separately timed | Not a through-cover capture here. bpp can flip 32 to 24. Observer stayed zero. | X11 licence (MIT-like). A caller may ship. |
| Tesseract on the PPM | out | 968.6 ms median, 908×785 | Canvas ink and aria-hidden text. Missed white-on-white. | Apache-2.0. May ship. |
| CDP `/json/version` and DOMSnapshot / getFullAXTree | any if we opened the port | 2.4 ms / 8.6 ms | Same port Electron's snippet asks for. Observer zero. | n/a |
| Window class / title / xprop | out | 6.5–6.8 ms | App identity only. | X11 licence for xwininfo/xprop. |

Do not ship GTK, AT-SPI, PyGObject or pyatspi (LGPL). Tesseract is Apache-2.0 and may ship. Playwright is Apache-2.0 and is a test runner. For a composite: GetItems for the a11y tree, a child walk where MANAGES_DESCENDANTS is set or a value is missing, extents for SHOWING nodes, OCR for a canvas or a node with no text. CDP is the faster, richer browser path when the port is available.

## 7. Cheapest to re-run

Needs Xvfb, a session bus, and the packages in section 1. Only 7.3 needs the fixture server.

### 7.1 GTK cache versus walk

Save as `re_gtk.py` and run:

```
DISPLAY=:99 GTK_A11Y=1 dbus-run-session python3.11 re_gtk.py
```

```python
import os, time, subprocess, sys
import gi
gi.require_version('Gtk', '3.0')
gi.require_version('Atspi', '2.0')
from gi.repository import Gtk, GLib, Atspi, Gio
# window in a child so the cache is another process
code = r'''
import gi
gi.require_version("Gtk","3.0")
from gi.repository import Gtk, GLib
w=Gtk.Window(title="Lab")
b=Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
w.add(b)
b.pack_start(Gtk.Button(label="Save"), False, False, 0)
e=Gtk.Entry(); e.set_text("Ada Lovelace"); b.pack_start(e, False, False, 0)
lst=Gtk.ListBox()
for n in ("Alpha","Beta","Gamma"):
    r=Gtk.ListBoxRow(); r.add(Gtk.Label(label=n)); lst.add(r)
b.pack_start(lst, False, False, 0)
w.show_all()
open("/tmp/re.ready","w").write("up")
GLib.timeout_add(8000, Gtk.main_quit)
Gtk.main()
'''
open('/tmp/re_win.py','w').write(code)
os.remove('/tmp/re.ready') if os.path.exists('/tmp/re.ready') else None
p = subprocess.Popen([sys.executable, '/tmp/re_win.py'])
while not os.path.exists('/tmp/re.ready'):
    time.sleep(0.05)
Atspi.init()
desk = Atspi.get_desktop(0)
app = desk.get_child_at_index(0)
def walk(n):
    out=[n.get_name() or n.get_role_name()]
    for i in range(n.get_child_count()):
        c=n.get_child_at_index(i)
        if c: out += walk(c)
    return out
names = walk(app)
print('WALK', len(names), names)
bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
ab = Gio.DBusProxy.new_sync(bus, Gio.DBusProxyFlags.NONE, None, 'org.a11y.Bus', '/org/a11y/bus', 'org.a11y.Bus', None)
addr = ab.call_sync('GetAddress', None, Gio.DBusCallFlags.NONE, 3000, None).unpack()[0]
flags = Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION
conn = Gio.DBusConnection.new_for_address_sync(addr, flags, None, None)
# pid match
pid = app.get_process_id()
listed = conn.call_sync('org.freedesktop.DBus','/org/freedesktop/DBus','org.freedesktop.DBus','ListNames', None, GLib.VariantType.new('(as)'), Gio.DBusCallFlags.NONE, 3000, None).unpack()[0]
bname=None
for name in listed:
    if not name.startswith(':'): continue
    try:
        got=conn.call_sync('org.freedesktop.DBus','/org/freedesktop/DBus','org.freedesktop.DBus','GetConnectionUnixProcessID', GLib.Variant('(s)',(name,)), GLib.VariantType.new('(u)'), Gio.DBusCallFlags.NONE, 1000, None).unpack()[0]
    except Exception:
        continue
    if int(got)==pid:
        bname=name
nodes=conn.call_sync(bname,'/org/a11y/atspi/cache','org.a11y.atspi.Cache','GetItems', None, None, Gio.DBusCallFlags.NONE, 5000, None).unpack()[0]
print('GETITEMS', len(nodes), [it[6] for it in nodes])
print('ALPHA_IN_WALK', 'Alpha' in names, 'ALPHA_IN_CACHE', any(it[6]=='Alpha' for it in nodes))
p.terminate()
```

Output we got from this script:

```
WALK 12 ['re_win.py', 'Lab', 'filler', 'Save', 'text', 'list box', 'list item', 'Alpha', 'list item', 'Beta', 'list item', 'Gamma']
GETITEMS 6 ['re_win.py', 'Lab', '', '', 'Save', '']
ALPHA_IN_WALK True ALPHA_IN_CACHE False
```

### 7.2 State word for Save

Same process as 7.1. Print `it[9]` for the item named Save. We got:

```
RAW 'Save' role 43 kids 0 au [1124075776, 0] states ['ENABLED', 'FOCUSABLE', 'SENSITIVE', 'SHOWING', 'VISIBLE']
RAW '' role 98 kids -1 au [3271557376, 0] states ['ENABLED', 'SENSITIVE', 'SHOWING', 'VISIBLE', 'MANAGES_DESCENDANTS']
```

### 7.3 Chrome gate

Flag on, `IsEnabled` false: desktop children 0 `NO_APP`). `IsEnabled` true, flag off, after 2 s:

```
CHILDREN 1
NODES 2
HITS []
```

Both on: 303 nodes, `HAS "Closed shadow action" True`, `HAS "CANVAS TOTAL 42" False`. Headless with both:

```
CHILDREN 0
```

## 8. Open questions

- Full-cover GTK `xwd` was black; a partial overlap showed the occluder. No rule yet.
- The 10,000-button walk returned 1 node, then `GetItems` saw 10,008.
- The document hit-test section's box and `tag` were not recorded, so it is not proved to be `#glass`.
- Without the force flag the tree stayed at 2 nodes for 2 s. A later signal was not tried. `headless=new` was not tried on its own.
- Electron not installed. Qt's old `GetItems` signature not run. F2 past 1,000 Chrome rows not run.
- Object path was stable for one GTK process. Not checked across a reload.
- CDP AX tree (149) and AT-SPI document-web subtree (88) on the same process were not paired node by node.
```