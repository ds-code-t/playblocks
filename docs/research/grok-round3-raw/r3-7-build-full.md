> UNCHECKED. This is Grok Build's full report for session 7, copied as written and trimmed of chat text. Grok Bot did not cross-check it or re-run anything. Every result in it is Grok-only (UNVERIFIED).

# Round 3 session 7: desktop

Date: 2026-12-05. Machine: Linux sandbox, no physical display, no GPU.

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

Not run: no Windows (UI Automation, MSAA, PrintWindow, Windows.Graphics.Capture, Windows.Media.Ocr). No macOS (AX, JXA, ScreenCaptureKit, Vision). No Wayland compositor, so no portal screenshot. Electron was not installed; Chromium was started with `--remote-debugging-port` instead, the same CDP socket that snippet asks for. Qt / PySide6 / PyQt not installed. Chrome tables above 1,000 rows not run (4 GB box).

Packages stayed `iU` after unpack. `man-db` is missing, so `x11-apps` would not configure, and `procps` stopped at a conffile prompt on `/etc/sysctl.conf`. The binaries ran anyway.

Fixture change: adjacent template literals after `return` parse as a tagged template (`TypeError: variant is not a function`, exact text in D1). Markup unchanged. Pieces went into an array with commas and `.join('')`.

## 2. Summary

- Pasted `server.mjs` throws `TypeError: variant is not a function` until the template pieces are joined. Then F1 is 4076 bytes, 8 of 200 rows, popover open, 31 light-DOM truth keys.
- GTK `GetItems` is 6 nodes; a child walk is 12. The list box is `MANAGES_DESCENDANTS`, child count -1. Alpha is only in the walk. The entry value is on the text interface, not the cache name.
- A GTK modal grows the tree (walk 12 to 22, cache 6 to 16) and keeps Save. Chrome's HTML dialog does the opposite: Under the glass, Save, Alpha and the shadow button drop; Are you sure? and OK remain.
- Off-screen GTK labels stay cached as VISIBLE, not SHOWING, origin -2147483648. Chrome uses real coordinates and the same state pair. Chrome includes closed shadow and white-on-white, and omits canvas ink, aria-hidden, display:none, inert, and a closed details body.
- Chrome joins AT-SPI only if `IsEnabled` is set before launch and `--force-renderer-accessibility` is on. Either alone failed (0 apps, or 2 nodes). Headless with both: 0 apps and no X window.
- `xwd -id` does not read through a cover. A partial overlap returns the occluder. A fully covered GTK window came back black (99.933% differ).
- An AT-SPI walk and `xwd` left the page observer at zero. Scrolling the virtual list was the page's own work: scroll 1, mutation 16. The tree then showed Order 1020–1027.
- GTK `GetItems` is about 0.1 ms/node near 1,000 nodes and about 1.2 ms/node at 10,000. Chrome stayed about 0.10 ms/node at 303 and 7,304. Cold `GetItems` on a large GTK tree is UnknownMethod until one walk.
- Tesseract (median 968.6 ms) read canvas ink and the aria-hidden label, not Ghostwhite. `data-truth` was not on the Save node; `id=save` was.
- CDP `DOMSnapshot.captureSnapshot` on headed Chrome was 2.4 ms median for 126 DOM nodes. The canvas phrase is only inside a `SCRIPT`. `Accessibility.getFullAXTree` was 8.6 ms median, 149 nodes, and misses the same ink and hidden text AT-SPI misses. Closed shadow is in both.
- not run: Windows, macOS, Wayland, Electron, Qt. No `grim`, `slurp`, `xdg-desktop-portal`, or `busctl`.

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
| D21 | CDP `DOMSnapshot.captureSnapshot` on headed F1: 126 nodes, 2.4 ms median. Canvas phrase is only a `SCRIPT` text node. Closed-shadow button is a real `BUTTON`. Eight order strings. Observer all zeros. | RAN | out | all zeros, no new globals | 2.4 / 2.2 / 2.5 | holds |
| D22 | CDP `Accessibility.getFullAXTree`: 149 nodes, 8.6 ms median. No canvas ink, no aria-hidden, no display:none, no inert, no closed details, no dialog text. Closed shadow and Ghostwhite are present. 8 orders, each a StaticText plus an InlineTextBox. No `data-truth` in names. | RAN | out | all zeros | 8.6 / 3.5 / 20.9 | holds |
| D23 | `xprop -id` is the window, not the controls. Chrome 6.8 ms median, GTK 6.5 ms. `/proc/pid/status` median 0.0 ms. | RAN | out | none | see D23 | holds |
| D24 | Document hit-test at the button centre: first 2 calls unnamed section, next 28 inner static "Under the glass". Never the push button. Application call stays None. About 0.19 ms per document query. Observer all zeros. | RAN | out | all zeros | doc batch-of-20 median 3.7 ms | holds |
| D25 | Portal screenshot and Electron. | NOT RUN |  |  |  | no binaries |

Per 1,000 nodes, computed from the medians above, not a separate run:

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
const x = `<!doctype html><title>Lab ${variant}</title>`
`<style>`
`body{}`;
```

Output:

```
ERR TypeError variant is not a function
```

Server stack from the first real request:

```
file:///tmp/r3/lab/server.mjs:31
`<style>`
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

Substring "Save" falsely hit "Energy Saver" (`MODAL_HAS_SAVE True`, nodes 303 then 220). Do not cite that. Exact names with the dialog open:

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

Substring `Save` hit Chrome "Energy Saver" (`class: BatterySaverButton`). Discarded. Exact name `Save`, box `10 689 47 21`:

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

## 5. What failed

- `apt-get` as root: `setgroups 65534 failed - Operation not permitted`, and `Permission denied` on `/var/cache/apt/archives/partial` (mode 700, owner nobody). Workaround: `Dir::Cache=/tmp/apt`, `APT::Sandbox::User=root`.
- `dpkg --configure`: `x11-apps depends on man-db`; `procps` stopped with `end of file on stdin at conffile prompt` on `/etc/sysctl.conf`. Packages stayed `iU`. The binaries still ran.
- Pasted fixture: `TypeError: variant is not a function`. Fixed by joining templates. Markup unchanged.
- Substring `Save` matched `Energy Saver`. Not the page button.
- A state decode that skipped COLLAPSED mis-named later bits. D7 raw words replace it.
- The 5000/10000 bench printed `CACHE None` by swallowing a timeout. The pid-matched rerun is the one to keep.
- The 10000-button walk printed `nodes 1` in 15004.9 ms. Not a size.
- Full-cover GTK `xwd` was black. Partial cover was the occluder. No single rule.
- Chrome `xwd` bpp flipped 32 to 24. Raw byte compare discarded.
- Headless Chrome: no AT-SPI app and no X window. Electron, Qt, Wayland, Windows, macOS: not run.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `Cache.GetItems` | out | Chrome ~0.10 ms/node to 7304. GTK ~0.09 to 1.15 ms/node from 108 to 10008 | No boxes, no text value, GTK list boxes omit children, missing until a walk | AT-SPI LGPL-2.1. Research only. |
| Child walk | out | ~2× GetItems at 300–1000 | List children and text values. Observer stayed zero. | LGPL. Research only. |
| `get_extents` | out | 4.6 ms for 12 GTK nodes | Off-screen GTK origin is -2147483648 | LGPL. Research only. |
| CDP `captureSnapshot` | out | 2.4 ms for 126 nodes | Sees hidden DOM and closed shadow. Canvas phrase is only the script. | Playwright Apache-2.0. |
| CDP `getFullAXTree` | out | 8.6 ms median, 149 nodes | Same misses as AT-SPI for ink and hidden text. Not the same node count. | Playwright Apache-2.0. |
| `xprop` / `/proc` | out | 6.5–6.8 ms / ~0 ms | Window class and pid only | X11 licence. A caller may ship. |
| Tesseract | out | 968.6 ms, 908×785 | Canvas ink and aria-hidden text. Missed white-on-white. | Apache-2.0. May ship. |
| `xwd -id` | out | not separately timed | Not a through-cover capture. bpp can flip. Observer stayed zero. | X11 licence. |

Do not ship GTK, AT-SPI, PyGObject, or pyatspi (LGPL). Tesseract and Playwright are Apache-2.0. Composite: snapshot for hidden DOM, AX or AT-SPI for what is exposed, a child walk only for `MANAGES_DESCENDANTS` or a missing value, OCR for canvas ink.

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

Flag on, `IsEnabled` false: desktop children 0 (`NO_APP`). `IsEnabled` true, flag off, after 2 s:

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
- The document hit-test is not stable. A fresh series of 30 calls: 2 unnamed sections, then 28 inner statics named Under the glass. The section's box was not recorded, so it is not proved to be `#glass`. It never returned the push button.
- CDP page AX is 149 nodes. AT-SPI under `document web` is 88, and the whole Chrome app is 303. The extra CDP nodes were not paired one by one.
- Without `--force-renderer-accessibility` the tree stayed at 2 nodes for 2 s. A later signal was not tried.
- Electron was not installed. Qt's old `GetItems` signature not run. F2 past 1,000 Chrome rows not run. `headless=new` was not tried on its own.
- Object path was stable for one GTK process. Not checked across a reload.

## 9. CDP, xprop, repeated hit-test

Headed Chrome for Testing 159.0.8154.6 on Xvfb :99. `IsEnabled` and `ScreenReaderEnabled` set first. Launch args included `--force-renderer-accessibility` and `--remote-debugging-port`. Playwright 1.65.2 `newCDPSession`. Observer installed before load. Electron was not installed, so this is Chrome, not Electron. Not run: portal screenshot (`grim`, `slurp`, `xdg-desktop-portal`, and `busctl` are absent; no Wayland).

### D21 and D22. DOMSnapshot and the full AX tree

`Accessibility.enable` once, outside the timer. Then five calls each.

```
SEEN_AFTER_ONE_SNAPSHOT {"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[],"ticks":5}
SNAPSHOT_MS {"median":2.4,"min":2.2,"max":2.5,"runs":[2.3,2.2,2.4,2.4,2.5]}
SNAPSHOT_DOCS 1
SNAPSHOT_STRINGS 150
SNAPSHOT_NODES_DOC0 126
SEEN_AFTER_ONE_AXTREE {"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[],"ticks":5}
AXTREE_MS {"median":8.6,"min":3.5,"max":20.9,"runs":[11.2,20.9,8.6,3.5,3.7]}
AX_NODES 149
AX_DATA_TRUTH_NAMES 0
AX_CANVAS [{"name":"","desc":""}]
AX_ORDER_ROLES {"StaticText":8,"InlineTextBox":8}
ATSPI_APP_NODES 303
ATSPI_DOC_NODES 88
```

Where the snapshot strings sit. A chain is the text node, then its parents. `CANVAS TOTAL 42` is only the page script, not painted text.

```
PHRASE "CANVAS TOTAL 42" STRING_HITS 1
  VALUE #text<SCRIPT<BODY<HTML<#document
PHRASE "Closed shadow action" STRING_HITS 2
  VALUE #text<BUTTON<DIV<BODY<HTML<#document
  VALUE #text<SCRIPT<BODY<HTML<#document
PHRASE "Ghostwhite secret" STRING_HITS 1
  VALUE #text<SPAN<BODY<HTML<#document
PHRASE "Decorative label" STRING_HITS 1
  VALUE #text<DIV<BODY<HTML<#document
PHRASE "Hidden panel text" STRING_HITS 1
  VALUE #text<DIV<BODY<HTML<#document
PHRASE "Inert action" STRING_HITS 1
  VALUE #text<BUTTON<DIV<BODY<HTML<#document
PHRASE "Details body text" STRING_HITS 1
  VALUE #text<DETAILS<BODY<HTML<#document
PHRASE "Are you sure?" STRING_HITS 1
  VALUE #text<P<DIALOG<BODY<HTML<#document
PHRASE "Order 1000" STRING_HITS 1
  VALUE #text<DIV<DIV<BODY<HTML<#document
PHRASE "Order 1020" STRING_HITS 0
ORDER_STRINGS 8 ["Order 1000","Order 1001","Order 1002","Order 1003","Order 1004","Order 1005","Order 1006","Order 1007"]
TRUTHISH_COUNT 2
TRUTHISH_SHAPE ["exact-name","other-len-971"]
```

The two truth-related strings were not printed and were not used to match. One is the attribute name. The other is 971 characters.

AX presence, dialog closed:

```
AX_HAS "CANVAS TOTAL 42" false
AX_HAS "Closed shadow action" true
AX_HAS "Ghostwhite secret" true
AX_HAS "Decorative label" false
AX_HAS "Hidden panel text" false
AX_HAS "Inert action" false
AX_HAS "Details body text" false
AX_HAS "Popover content" true
AX_HAS "Order 1000" true
AX_HAS "Order 1020" false
AX_HAS "Are you sure?" false
```

The snapshot includes hidden, inert, aria-hidden, closed details, the closed dialog, and the closed-shadow button. Canvas pixels are not in it. AX matches the AT-SPI misses and is a different size (149 versus 88 under `document web`).

### D23. xprop and /proc

```
XPROP_CHROME_MS {"median":6.8,"min":6.5,"max":8.9,"runs":[8.9,6.5,7.3,6.8,6.7]}
WM_NAME(UTF8_STRING) = "Lab f1 - Google Chrome for Testing"
WM_WINDOW_ROLE(STRING) = "browser"
WM_CLASS(STRING) = "chromium-browser (/tmp/playwright_chromiumdev_profile-AIaDi6)", "Chromium-browser"
_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NORMAL
_NET_WM_PID(CARDINAL) = 1112
XPROP_GTK_MS {"median":6.5,"min":5.8,"max":7.1,"runs":[6.3,6.8,6.5,7.1,5.8]}
WM_CLASS(STRING) = "gtk_app.py", "Gtk_app.py"
WM_NAME(STRING) = "Lab"
_NET_WM_PID(CARDINAL) = 1247
PROC_STATUS_MS {"median":0,"min":0,"max":0.1,"runs":[0.1,0,0,0,0]}
PROC Name:	chrome | Pid:	1112 | PPid:	1088 | VmRSS:	  207132 kB
```

No control role and no button name. GTK `GetItems` on the small tree was 0.9 ms, faster than this `xprop`.

### D24. Hit-test, repeated

Point 700,189, centre of the Under the glass box 610,169,180,40. Five batches of 20 calls, then a fresh series of 30 document calls.

```
APP WARM None
APP BATCH20_MS [2.2, 2.0, 2.0, 1.7, 1.9] median 2.0 min 1.7 max 2.2
APP PER_QUERY_MS 0.1
APP LAST None
DOC WARM {'name': '', 'role': 'section'}
DOC BATCH20_MS [4.0, 3.6, 3.3, 3.7, 4.1] median 3.7 min 3.3 max 4.1
DOC PER_QUERY_MS 0.185
DOC LAST {'name': 'Under the glass', 'role': 'static'}
UNDER BATCH20_MS [4.2, 3.8, 3.8, 4.5, 3.3] median 3.8 min 3.3 max 4.5
UNDER PER_QUERY_MS 0.19
UNDER LAST {'name': 'Under the glass', 'role': 'static'}
SEEN_AFTER_HIT {"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[],"ticks":20}
DOC_COUNTS {'section|': 2, 'static|Under the glass': 28}
```

The first two document queries return an unnamed section. Later ones return the inner static, not the push button. The application object returns None. Observer stayed at zero. Ticks moved, so the page was alive.

---

# Round 3 session 9: the prober (loop 2)

Date: 2026-12-05. Log files were written 2026-12-06 00:59–01:04 UTC. All numbers are from commands run in this sandbox. Nothing was pushed. This is loop 2. It re-tests only the five items in the loop-2 brief. Loop 1 is not re-litigated except where a loop-1 number is the thing being re-tested.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+ x86_64 |
| CPU | Intel Xeon Platinum 8481C @ 2.70GHz, 2 cores |
| RAM | 4,024,496 kB total |
| Display | `DISPLAY` unset. Headless only. Headed not run. |
| Browser that ran | Chrome for Testing 156.0.8078.4, Playwright headless shell, revision 1248 |
| Binary | `/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` |
| `browser.version()` | `156.0.8078.4` on every script |
| Playwright | 1.64.0, Apache-2.0, imported from `/workspace/node_modules/playwright/index.mjs` |
| Node | v22.23.3 |
| Viewport | 900 × 700 |
| Pages | Live `http://127.0.0.1:8801/f1` and `http://127.0.0.1:8802/extra` plus `/hover100`. Not HAR. |
| Licence | Playwright only. No other library. |

Why not HAR: the brief said HAR replay. This sandbox served the same local pages from `server.mjs` and `extra-server.mjs`. `/api/items` is answered by those servers. No third-party URL. Matchers never read `data-truth`. The state key and the effect signature do not include it.

Could not / did not run:

- Full Chromium 1248 is not installed. Chromium 1255 (Chrome 159) is on disk and was not used.
- Firefox, WebKit, Electron, Windows, macOS, Wayland: not launched.
- `DOMSnapshot.captureSnapshot` was not taken per hover host. Hover fidelity is `getComputedStyle` of `.item` only.
- The pointer / any-channel effect map is one pass, not five.

`#many button` on `?targets=1000` is 1000. The loop-1 `</li` slip is not in this server.

## 2. Summary

- Clean BFS, mouse parked at (520, 560) after every reload, state key without text length: F1 has 4 states on all 3 runs (checkbox × details). Median 7208 ms (7141–7320). The extra page has 11 states on all 3 runs. Median 24830 ms (24724–25040). The 11 keys are the start state plus every pair among four bits: confirm shown, `#spawned` present, hash `#went`, menu display not `none`. Depth cap 2, so no triple.
- The three depth-2 controls are still there, and they do not change that key. After reveal, `#confirm` sets `#out` to `confirmed`. After spawn, `#spawned` sets `#out` to `spawned-clicked`. After hover, `#menuitem` sets `#out` to `menu`. Cold clicks of those three fail. An earlier BFS that parked again after the path closed the menu and timed out on `#menuitem`. That run is not the result. See section 5.
- (520, 560) is not empty on F1. `elementFromPoint` is `LI`. On the extra page it is `HTML`. F1 still collapsed to 4 states.
- Signal collection time, median of 5: F1 47.3 ms (41.9–58.1), extra 80.5 ms (72.3–92.5). A later 5-collection pass, same CDP calls, was identical to itself (F1 9 rows, extra 19 rows). The effect map that the confusion counts come from was not repeated.
- Against “a pointer click changes the signature” (truth A, 9 of 28 controls): role precision 0.381 recall 0.889; listeners 0.385 / 0.556; cursor `pointer` 1 / 0.111 (only `#hashlink`). `isClickable` in the logged matrix treated `#det summary` as not clickable because the snapshot was joined by `id` and the selector has a space. A backend-node match in `fix.mjs` says the summary is clickable and `#pop button` / `#rows button` are not. Recomputed with that: isClickable precision 0.5 recall 0.889, one false negative (`#hoverwrap`).
- Against “any channel changes the signature or fires a stubbed request or a dialog” (truth B, 18 of 28): listeners and the corrected isClickable both have precision 1. isClickable still misses `#right` (contextmenu only) and `#hoverwrap` (no listener, hover opens the menu). Role still calls `#save`, `#under`, `#disabled` and the other no-effect buttons.
- `#tip` and `#secret` are not in the signature. Real hover sets `#tip` to `block`. `focus()` sets `#secret` to `block`. The effect map’s `state: false` on `#tipwrap` and `#focusbox` is that omission, not a measured no-effect.
- Keyboard, fresh context per control, 5 runs, flags identical. `#save`: Space and Enter each fire a click and change no field. `#inertbtn`: `focus()` leaves `activeElement` on `#agree`; the following Space toggles the checkbox. Keyboard changes state where a pointer click does not: `#covered`, `#zero`, `#offbtn`, `#ariadis`, and Space in `#name` / `#typein`.
- `CSS.forcePseudoState(':hover')` on 100 hosts: median-of-medians 1.8 ms/element (run medians 2, 2, 1.8, 1.8, 1.8). Real `mouse.move`: 12.6 ms (12–12.8). Force opens 95/95 CSS menus and 0/5 JS `mouseover` menus, every run. Real hover opens 95 and 5, every run.
- In-page `click()` sweep of 1007 controls on F1 `targets=1000`: median 6.6 ms (5.3–6.9, n=5). Changed: `#agree`, `#det summary` only. 1005/1007 skipped (99.8%). Fresh-context pointer on those two: state true, 3 runs, median 468 ms (462–484). One full Playwright pass of the 1000 item buttons: 36005 ms, 0 item signature changes. Named pointer changes: `#agree`, `#det summary`. `#inertbtn` is a timeout, not a signature change.

## 3. Results table

| # | Claim | Tag | Tier | Why re-tested | Numbers | Verdict |
|---|---|---|---|---|---|---|
| L2-1 | Clean BFS. Key ignores text length. Park (520,560) after every reload. F1 states and extra depth-2 controls. | RAN | copy | Loop 1 recorded 8 F1 states. Four were an inert timeout that scrolled `content-visibility` text. The hover menu also started open. | F1 states 4, 4, 4. Median 7208 ms (7141–7320). Extra states 11, 11, 11. Median 24830 (24724–25040). Confirm / spawned / menuitem probes ok. | Stuck condition holds |
| L2-2 | Confusion counts for role, listeners, isClickable, cursor vs truth A and truth B. | RAN | copy | Loop 1 named the directions and did not publish the counts. | Signal ms above. Matrix in section 4.2. Signal bits identical across a later n=5. Effect map n=1. | Directions hold. Matrix not repeated. |
| L2-3 | Keyboard focus, Space, Enter vs the pointer map. | RAN | copy | Loop 1 was one F1 replay, not a fresh copy per control, and not the extra page. | Boot-included median 170.7 ms/el on F1 (9 controls), 115.9 on extra (16). Flags identical on 5 runs. | Stuck condition holds |
| L2-4 | `forcePseudoState(':hover')` vs real hover, 100 hosts. | RAN | copy | Loop 1 was one menu, one CDP call. | Force 1.8 ms vs real 12.6 ms. CSS 95/95 both ways. JS menus 0 by force, 5 by real hover. | CSS stuck condition holds. JS menus missed. |
| L2-5 | DOM `click()` sweep as a pre-filter, then pointer only on changers. | RAN | copy | Loop 1 timed the sweep and did not spend a fresh context only on the changers. | Sweep median 6.6 ms, skip 99.8%. Pointer agrees on the two changers. Full pointer 36005 ms, 0/1000 item changes. | Stuck condition holds |

Stuck, as written in the brief: F1 collapses to 4; the three depth-2 controls remain; the four signals fail in clear directions; `#save` clicks without a field change and inert focus fails; force is under 10 ms and matches CSS menus; the sweep is under 10 ms, skips more than 90%, and agrees on the state changes. The JS `mouseover` miss is outside the CSS stuck line and inside the “misses a menu real hover finds” question. It is reported as a miss.

## 4. Experiments

Versions for every cited run: Node v22.23.3, Playwright 1.64.0, Chromium 156.0.8078.4, headless, 900×700. Lab `server.mjs` on 127.0.0.1:8801. Extra page and `/hover100` on 8802. After every `goto`: wait for `__ready`, `prepare` on F1 (name `Ada Lovelace`, `#agree` checked, `#size` Large), `history.replaceState` to clear the hash, `mouse.move(520, 560)`.

State key, field for field (`readKey`):

`agree|det|hash|dlg|pop|confirmShown|spawned|menuOpen`

- agree / det: `1`/`0`, or `-` if the node is absent.
- hash: `location.hash` (empty string after the replace).
- dlg: `1` only if `#dlg` exists and `.open`.
- pop: `1` only if `#pop` matches `:popover-open`.
- confirmShown: `-` if `#confirm` is absent, else `1` when not `hidden`. The node exists on the extra page from the start, so this is not “presence”.
- spawned: `1` if `#spawned` is in the document, else `0`. Absent is `0`, not `-`.
- menuOpen: `-` if `#menu` is absent, else `1` when computed `display` is not `none`. The node exists on the extra page from the start.

Effect signature (`readSig`), used for truth A/B and for keyboard: agree, det, name, size, hash, dlg, pop, `#out` text, confirm hidden, spawned presence, menu display, node count. Not text length. Not scroll. Not `#tip` or `#secret`. Alerts and `/api/` requests also count as a change. A click event alone does not.

Truth A: Playwright `locator.click` (timeout 500 ms) changes that signature, or an alert, or a `/api/` request. Truth B: the same for any of pointer, DOM `element.click()`, `force: true`, hover, type `Z`, right-click.

### 4.1 Clean BFS (L2-1)

Question: with text length out of the key, and the pointer parked off (0,0) before every action, how many states does F1 have, and which depth-2 controls remain on the extra page?

Method: depth 2, cap 50, 3 runs. Actions: `button, a[href], input, select, summary`, plus hover `#hoverwrap` and `#tipwrap`, plus focus `#focusbox`. Click timeout 400 ms. A transition is recorded only when the key is new (`!seen.has(key)`). Edges that return to a key already seen are not logged. Dialogs are dismissed and the message is kept. After the walk, the extra page gets six explicit probes: cold confirm / menuitem / spawned, then the same click after reveal, after spawn, and after hover.

The cited file is the second BFS, which matches `bfs2.log` and the `bfs.json` below. Keys, transitions, trial counts, probe results, and alerts are identical on all 3 runs. Only milliseconds move.

F1, every run: states 4, trials 33, reloads 36, alerts `[]`, park top `LI`, start `1|0||0|1|-|0|-`.

Milliseconds: 7320, 7141, 7208. Median 7208, min 7141, max 7320.

Keys:

```text
1|0||0|1|-|0|-
0|0||0|1|-|0|-
1|1||0|1|-|0|-
0|1||0|1|-|0|-
```

Discovery edges (the only ones the code records):

| depth | action | from | to |
|---|---|---|---|
| 1 | click:#agree | `1\|0\|\|0\|1\|-\|0\|-` | `0\|0\|\|0\|1\|-\|0\|-` |
| 1 | click:#det summary | `1\|0\|\|0\|1\|-\|0\|-` | `1\|1\|\|0\|1\|-\|0\|-` |
| 2 | click:#det summary | `0\|0\|\|0\|1\|-\|0\|-` | `0\|1\|\|0\|1\|-\|0\|-` |

`click:#agree` from the details-open state is not in the table. The code drops any edge whose key is already in the set. If that click toggles the checkbox, the destination is the fourth key, which was already found by opening details from the unchecked state. This run did not record the edge, so the toggle from the open state is not a separate measurement. No F1 effect needs a new control at depth 2. Popover stays open. Dialog stays closed. `depth2` is `[]` because those probes run only on the extra page.

Extra page, every run: states 11, trials 91, reloads 102, park top `HTML`, start `-|-||0|0|0|0|0`. Alerts: `sure?` five times (the alert button, from the start state and from each of the four depth-1 states). The alert is not a new key.

Milliseconds: 25040, 24830, 24724. Median 24830, min 24724, max 25040.

Keys (agree and det are `-`; dlg and pop stay `0`):

```text
-|-||0|0|0|0|0
-|-||0|0|1|0|0
-|-||0|0|0|1|0
-|-|#went|0|0|0|0|0
-|-||0|0|0|0|1
-|-||0|0|1|1|0
-|-|#went|0|0|1|0|0
-|-||0|0|1|0|1
-|-|#went|0|0|0|1|0
-|-||0|0|0|1|1
-|-|#went|0|0|0|0|1
```

That is the start state, the four single-bit states, and all six pairs. The bits, in key order, are confirmShown, spawned, hash, menuOpen.

Discovery edges:

| depth | action | new bit |
|---|---|---|
| 1 | click:#reveal | confirm |
| 1 | click:#spawn | spawned |
| 1 | click:#hashlink | `#went` |
| 1 | hover:#hoverwrap | menu |
| 2 | click:#spawn from the confirm state | confirm+spawned |
| 2 | click:#hashlink from the confirm state | confirm+hash |
| 2 | hover:#hoverwrap from the confirm state | confirm+menu |
| 2 | click:#hashlink from the spawned state | spawned+hash |
| 2 | hover:#hoverwrap from the spawned state | spawned+menu |
| 2 | hover:#hoverwrap from the hash state | hash+menu |

Explicit probes, same on all 3 runs:

| probe | ok | out | key changed | error |
|---|---|---|---|---|
| cold-confirm | false | `""` | false | `TimeoutError: locator.click: Timeout 400ms exceeded.` |
| cold-menuitem | false | `""` | false | `TimeoutError: locator.click: Timeout 400ms exceeded.` |
| cold-spawned | false | `""` | false | `missing` |
| after-reveal-confirm | true | `confirmed` | false | null |
| after-spawn-spawned | true | `spawned-clicked` | false | null |
| after-hover-menuitem | true | `menu` | false | null |

Those three successes are the depth-2 controls. They change `#out` and they do not change the key, which is why the BFS state count does not grow when they are clicked. DOM `click()` can still fire `#confirm` while it is hidden (section 4.2). “Depth 2” here is Playwright reachability.

`bfs.log` (the run before the replay fix) is not this table. Section 5.

### 4.2 Signal error rates (L2-2)

Question: false-positive and false-negative lists for role, listeners, `isClickable`, and cursor.

Positive rules, as coded:

- role: `button`, `link`, `checkbox`, `radio`, `menuitem`, `DisclosureTriangle`, `combobox`, `textbox`, `searchbox`, `slider`, `switch`.
- listeners: any of `click`, `dblclick`, `pointerdown`, `pointerup`, `mousedown`, `mouseup`, `contextmenu`, `input`, `change`, `keydown`, `keyup` from `DOMDebugger.getEventListeners` on that node.
- isClickable: `DOMSnapshot` `isClickable` index, joined by `id`. A selector with a space (`#det summary`, `#pop button`, `#rows button`) gets `null`, and `null === true` is false.
- cursor: computed `cursor === 'pointer'` only. `default`, `text`, and `auto` are negative.

Collection time is 5 fresh documents per page (snapshot + partial AX tree + listeners + cursor). The saved rows are the last of those five. A later pass of 5 collections, same calls, was identical to itself on both pages. Exact stdout: `{"f1":{"identical":true,"diffRuns":[],"n":9},"extra":{"identical":true,"diffRuns":[],"n":19}}`. That pass was not written beside `signals.json`, so it is a stability check of the method, not a byte diff against the saved file.

Effect map: one fresh context per control per channel. Not repeated. Channels and `state` below are that pass.

Collection milliseconds:

| page | runs | median | min | max |
|---|---|---|---|---|
| F1 | 58.1, 47.3, 41.9, 48.1, 46.7 | 47.3 | 41.9 | 58.1 |
| extra | 75.2, 72.3, 81.4, 92.5, 80.5 | 80.5 | 72.3 | 92.5 |

Signals (role, listeners, logged isClickable, cursor):

| id | role | listeners | isClickable logged | cursor |
|---|---|---|---|---|
| `#under` | button | `[]` | false | default |
| `#agree` | checkbox | `[]` | true | default |
| `#name` | textbox | `[]` | true | text |
| `#size` | combobox | `[]` | false | default |
| `#save` | button | `[]` | false | default |
| `#inertbtn` | none | `[]` | false | default |
| `#det summary` | DisclosureTriangle | `[]` | **null** | auto |
| `#pop button` | button | `[]` | **null** | default |
| `#rows button` | button | `[]` | **null** | default |
| `#disabled` | button | `[]` | false | default |
| `#ariadis` | button | click | true | default |
| `#reveal` | button | click | true | default |
| `#confirm` | none | click | true | default |
| `#spawn` | button | click | true | default |
| `#covered` | button | click | true | default |
| `#clippedbtn` | button | click | true | default |
| `#zero` | button | click | true | default |
| `#hashlink` | link | `[]` | true | pointer |
| `#netbtn` | button | click | true | default |
| `#alertbtn` | button | click | true | default |
| `#typein` | textbox | input | true | text |
| `#right` | button | contextmenu | false | default |
| `#offbtn` | button | click | true | default |
| `#menuitem` | none | click | true | default |
| `#hoverwrap` | generic | `[]` | false | auto |
| `#tipwrap` | generic | `[]` | false | auto |
| `#focusbox` | generic | `[]` | false | auto |
| `#plain` | paragraph | `[]` | false | auto |

`fix.mjs`, one F1 snapshot, `isClickable` joined by `backendNodeId` instead of `id`:

```json
{
  "#det summary": { "hit": true, "name": "SUMMARY", "backendFound": true },
  "#pop button": { "hit": false, "name": "BUTTON", "backendFound": true },
  "#rows button": { "hit": false, "name": "BUTTON", "backendFound": true },
  "summary": { "hit": true, "name": "SUMMARY", "backendFound": true }
}
```

So the summary is clickable. The two id-less buttons are not. The logged matrix is wrong only for the summary. Pop and rows stay negatives either way.

Truth table. `A`/`B` are the truths. `ptr` is the pointer channel. Other columns are `state` unless an error is shorter to read. `click` is the window click count for that channel.

| id | A | B | pointer | dom | force | hover | type Z | context |
|---|---|---|---|---|---|---|---|---|
| `#under` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#agree` | T | T | state | state | state | F | F | F |
| `#name` | F | T | click 1, no state | click 1 | click 1 | F | **state** | F |
| `#size` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#save` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#inertbtn` | F | F | timeout, click 0 | click 1, no state | click 1, no state | timeout | F | timeout |
| `#det summary` | T | T | state | state | state | F | F | F |
| `#pop button` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#rows button` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#disabled` | F | F | timeout, click 0 | click 0 | click 0 | F | F | timeout |
| `#ariadis` | F | T | timeout | **state** | **state** | F | F | timeout |
| `#reveal` | T | T | state | state | state | F | F | F |
| `#confirm` | F | T | timeout | **state** | not visible | timeout | F | timeout |
| `#spawn` | T | T | state | state | state | F | F | F |
| `#covered` | F | T | timeout | **state** | click 1, **no state** | timeout | F | timeout |
| `#clippedbtn` | T | T | state | state | state | F | F | F |
| `#zero` | F | T | timeout | **state** | outside viewport | timeout | F | timeout |
| `#hashlink` | T | T | state | state | state | F | F | F |
| `#netbtn` | T | T | state, api 1 | state, api 1 | state, api 1 | F | F | F |
| `#alertbtn` | T | T | state, alert 1 | state, alert 1 | state, alert 1 | F | F | F |
| `#typein` | F | T | click 1 | click 1 | click 1 | F | **state** | F |
| `#right` | F | T | click 1, no state | click 1 | click 1 | F | F | **state** |
| `#offbtn` | F | T | timeout | **state** | outside viewport | timeout | F | timeout |
| `#menuitem` | F | T | timeout | **state** | not visible | timeout | F | timeout |
| `#hoverwrap` | T | T | state | click 1, **no state** | state | **state** | F | state |
| `#tipwrap` | F | F | click 1 | click 1 | click 1 | F in the signature | F | F |
| `#focusbox` | F | F | click 1 | click 1 | click 1 | F | F | F |
| `#plain` | F | F | click 1 | click 1 | click 1 | F | F | F |

`#covered` with `force: true` still clicks (count 1) and does not change the signature: the hit is the cover, same split as loop 1. DOM `click()` does change it.

`#hoverwrap`: a DOM `click()` does not open the menu. Pointer, force, hover, and right-click do. That is why it is truth A and a listener false negative (no listener; the menu is CSS `:hover`).

`#tipwrap` / `#focusbox`: signature says false. `fix.mjs` on a fresh extra page:

```json
{
  "base": { "tip": "none", "secret": "none", "menu": "none" },
  "afterTipHover": { "tip": "block", "secret": "none", "menu": "none" },
  "afterFocusHover": { "tip": "none", "secret": "none", "menu": "none" },
  "afterFocusCall": { "tip": "none", "secret": "block", "menu": "none" }
}
```

Hover of `#focusbox` does not show the secret. `focus()` does. Hover of `#tipwrap` does show the tip. Those two are not in the 9 or the 18.

Logged confusion matrix (`signals.json` `bothScore`, 28 controls, `isClickable === true` only, so the summary is a false negative). This is the automated score, not the corrected one:

Truth A (pointer changes state). Positives: `#agree`, `#det summary`, `#reveal`, `#spawn`, `#clippedbtn`, `#hashlink`, `#netbtn`, `#alertbtn`, `#hoverwrap`.

| signal | tp | tn | fp | fn | precision | recall | fp ids | fn ids |
|---|---|---|---|---|---|---|---|---|
| role | 8 | 6 | 13 | 1 | 0.381 | 0.889 | `#under` `#name` `#size` `#save` `#pop button` `#rows button` `#disabled` `#ariadis` `#covered` `#zero` `#typein` `#right` `#offbtn` | `#hoverwrap` |
| listeners | 5 | 11 | 8 | 4 | 0.385 | 0.556 | `#ariadis` `#confirm` `#covered` `#zero` `#typein` `#right` `#offbtn` `#menuitem` | `#agree` `#det summary` `#hashlink` `#hoverwrap` |
| isClickable (logged) | 7 | 11 | 8 | 2 | 0.467 | 0.778 | `#name` `#ariadis` `#confirm` `#covered` `#zero` `#typein` `#offbtn` `#menuitem` | `#det summary` `#hoverwrap` |
| cursor | 1 | 19 | 0 | 8 | 1 | 0.111 | none | `#agree` `#det summary` `#reveal` `#spawn` `#clippedbtn` `#netbtn` `#alertbtn` `#hoverwrap` |

Truth B (any channel, or a stubbed request, or a dialog). 18 positives. The 10 negatives are `#under`, `#size`, `#save`, `#inertbtn`, `#pop button`, `#rows button`, `#disabled`, `#tipwrap`, `#focusbox`, `#plain`.

| signal | tp | tn | fp | fn | precision | recall | fp ids | fn ids |
|---|---|---|---|---|---|---|---|---|
| role | 15 | 4 | 6 | 3 | 0.714 | 0.833 | `#under` `#size` `#save` `#pop button` `#rows button` `#disabled` | `#confirm` `#menuitem` `#hoverwrap` |
| listeners | 13 | 10 | 0 | 5 | 1 | 0.722 | none | `#agree` `#name` `#det summary` `#hashlink` `#hoverwrap` |
| isClickable (logged) | 15 | 10 | 0 | 3 | 1 | 0.833 | none | `#det summary` `#right` `#hoverwrap` |
| cursor | 1 | 10 | 0 | 17 | 1 | 0.056 | none | every truth-B positive except `#hashlink` |

Corrected isClickable only (summary set true from `fix.mjs`; pop and rows set false, which does not move them). Arithmetic is the same scorer, `toFixed(3)`, on the logged effect rows:

| truth | tp | tn | fp | fn | precision | recall | fp ids | fn ids |
|---|---|---|---|---|---|---|---|---|
| A | 8 | 11 | 8 | 1 | 0.5 | 0.889 | same 8 as the logged fp list | `#hoverwrap` |
| B | 16 | 10 | 0 | 2 | 1 | 0.889 | none | `#right` `#hoverwrap` |

What the directions actually are, after that correction:

- `isClickable` is not “has a JS listener”. On F1 every measured `<button>` has no listener and is not clickable. On the extra page every measured `<button>` with a `click` listener is clickable, including covered, hidden, zero-size, and off-screen. `#right` has only `contextmenu` and is not clickable. `#agree`, the summary, `#name`, and `#typein` are clickable with no `click` listener. `#hashlink` is clickable with no listener.
- Role over-calls controls whose pointer click does nothing: `#save`, `#under`, `#size`, `#disabled`, the popover button, the row edit button. It misses `#hoverwrap`. Against truth B it also misses hidden `#confirm` and hidden `#menuitem` (`role: none` while `isClickable` is true).
- Cursor `pointer` finds the link and no button.
- Listeners have no false positive against truth B on this set: if the node has one of those listener types, some channel changes state. They miss the native controls and the CSS hover host.

### 4.3 Keyboard reachability (L2-3)

Question: which of these controls are reached by focus / Space / Enter in a way the pointer map does not, and which pointer effects the keys miss?

Method: not a live `querySelectorAll` of every button on the page. A fixed list. F1: `#under`, `#agree`, `#name`, `#size`, `#save`, `#inertbtn`, `#det summary`, `#pop button`, `#rows button`. Extra: the buttons and inputs in section 4.2 except `#hoverwrap`, `#tipwrap`, and `#plain`. `#focusbox` is included (`tabindex=0`). The 1000 item buttons and the closed shadow button were not walked. Fresh context per control. `focus()`, then Space, then Enter, without a reload between the two keys. Click counts are cumulative from before Space. `spaceState` is “signature or alert or `/api/` after Space differs from before Space”. `enterState` is the same comparison of the *post-Enter* signature to the *pre-Space* signature. It is not “Enter itself changed something”. If Space changes the signature and Enter does not put it back, both flags are true. Flags other than `ms` are identical across all 5 runs.

`enterState` is unambiguous in two shapes. Both false: neither key left a difference. Space true and Enter false: Space changed it and Enter restored the pre-Space signature.

Cost. “Per” in the script is the whole pass divided by the row count, and each row is a new context plus `boot`. That is the number that matches the brief’s “fresh copy”.

| page | pass ms | median per | min | max |
|---|---|---|---|---|
| F1 (9) | 1624, 1536, 1528, 1536, 1538 | 170.7 | 169.8 | 180.4 |
| extra (16) | 1879, 1868, 1836, 1855, 1834 | 115.9 | 114.6 | 117.4 |

Gesture-only `row.ms` (focus + Space + Enter, no boot), median of 5: F1 medians 15.4–25.2 ms (lowest sample 12.9). Extra medians 30.9–39.2 ms (lowest sample 27.6). The 170.7 figure is not key-dispatch time.

F1 flags (stable), gesture median ms in parentheses:

| id | focus | space state | enter state | clicks after Space, after Enter | read |
|---|---|---|---|---|---|
| `#under` (17.9) | agree → under | F | F | 1, 2 | both keys click, no signature change. Pointer also clicks and changes nothing. |
| `#agree` (15.6) | stays agree (prepare left it there) | T | T | 1, 1 | Space toggles. Enter adds no click and does not restore. Pointer also toggles. |
| `#name` (18.3) | → name | T | T | 0, 0 | no click. Space inserts a character. See `fix.mjs` below. Pointer click does not change the value. |
| `#size` (25.2) | → size | F | F | 0, 1 | Enter fires one click. Value stays. Pointer click also changes nothing. |
| `#save` (15.5) | → save | F | F | 1, 2 | both keys click. No field change. This is the stuck example. |
| `#inertbtn` (15.4) | stays agree | T | T | 1, 1 | `focus()` does not move. Space toggles `#agree`, the control that already had focus. Enter adds no second click. The state change is the checkbox, not the inert button. |
| `#det summary` (15.9) | → SUMMARY | T | **F** | 1, 2 | Space opens details. Enter fires a second click and the signature matches the start again, so Enter closed it. Pointer click opens it. |
| `#pop button` (16.7) | → BUTTON | F | F | 1, 2 | clicks, no signature change. Same as pointer. |
| `#rows button` (16.0) | → BUTTON | F | F | 1, 2 | same. |

`fix.mjs` on `#name`, focus then Space only:

```json
{ "before": "Ada Lovelace", "after": "Ada Lovelace ", "grew": true }
```

Enter’s effect on that value was not measured separately. `enterState` true only says the trailing space was still there after Enter, or that Enter changed something else in the signature. Clicks stayed 0, so Enter did not fire a click.

Extra flags (stable):

| id | focus | space | enter | clicks | alerts | api | vs pointer |
|---|---|---|---|---|---|---|---|
| `#disabled` | stays BODY | F | F | 0, 0 | 0 | 0 | pointer also does nothing |
| `#ariadis` | → ariadis | T | T | 1, 2 | 0 | 0 | pointer times out (`element is not enabled` path). Keyboard runs the handler. |
| `#reveal` | → reveal | T | T | 1, 2 | 0 | 0 | pointer also reveals |
| `#confirm` | stays BODY | F | F | 0, 0 | 0 | 0 | hidden. Pointer cold also times out. Not tried after reveal. |
| `#spawn` | → spawn | T | T | 1, 2 | 0 | 0 | pointer also spawns |
| `#covered` | → covered | T | T | 1, 2 | 0 | 0 | pointer times out. Keyboard changes state. |
| `#clippedbtn` | → clippedbtn | T | T | 1, 2 | 0 | 0 | pointer also changes state |
| `#zero` | → zero | T | T | 1, 2 | 0 | 0 | pointer times out. Keyboard changes state. |
| `#hashlink` | → hashlink | **F** | **T** | 0, 1 | 0 | 0 | Space does not follow the link. Enter does. Pointer click does. |
| `#netbtn` | → netbtn | T | T | 1, 2 | 0 | **2** | both keys fetch. Pointer fetches once per click. |
| `#alertbtn` | → alertbtn | T | T | 1, 2 | **2** | 0 | both keys alert `sure?`. Pointer alerts once. |
| `#typein` | → typein | T | T | 0, 0 | 0 | 0 | Space types. Pointer click does not. |
| `#right` | → right | F | F | 1, 2 | 0 | 0 | keys click and do not open the context action. Right-click does (truth B). |
| `#offbtn` | → offbtn | T | T | 1, 2 | 0 | 0 | pointer times out (outside the viewport). Keyboard changes state. |
| `#menuitem` | stays BODY | F | F | 0, 0 | 0 | 0 | menu closed. Pointer cold also times out. Not tried after hover. |
| `#focusbox` | → focusbox | F | F | 0, 0 | 0 | 0 | signature unchanged. `focus()` does set `#secret` to `block` (section 4.2). |

Keyboard-only relative to a pointer click, on this signature: `#ariadis`, `#covered`, `#zero`, `#offbtn`, `#name`, `#typein`. `#hashlink` is keyboard-split (Enter yes, Space no), not keyboard-only. Pointer-only relative to these keys: the contextmenu on `#right`, and the CSS menu on `#hoverwrap` (not in the keyboard list; it is not a button, link, input, select, summary, or tabindex host). `#confirm` and `#menuitem` are neither, until a previous action shows them. That previous action was not done in this lens.

### 4.4 forcePseudoState at 100 hosts (L2-4)

Question: median milliseconds for `CSS.forcePseudoState(':hover')` plus a read, versus a real hover, and does force miss a menu the mouse finds?

Fixture: `http://127.0.0.1:8802/hover100`, not the single menu on `/extra`. 95 `<div class="host" id="h0"…>` with `.host:hover .item { display:block }`. 5 `<div class="jshost" id="j0"…>` whose `mouseover` sets `.item.style.display = 'block'` and whose `mouseout` sets `none`. There is no CSS `:hover` rule on `.jshost`. The read is `getComputedStyle(item).display !== 'none'`. Not a DOM snapshot.

Method: 5 documents. For each of the 100 hosts, force `hover`, read, clear the force, park at (520, 560), then `mouse.move` to the host box (y clamped with `min(height/2, 8)` so the point stays in the host). Per-run median is the median of those 100 samples. The number below is the median of the five per-run medians.

| run | force median | force min–max | real median | real min–max | force CSS | force JS | real CSS | real JS |
|---|---|---|---|---|---|---|---|---|
| 0 | 2 | 1.7–7.8 | 12 | 2.8–13 | 95 | 0 | 95 | 5 |
| 1 | 2 | 1.7–6.6 | 12.5 | 2.4–19.9 | 95 | 0 | 95 | 5 |
| 2 | 1.8 | 1.6–7.5 | 12.6 | 2.5–14.9 | 95 | 0 | 95 | 5 |
| 3 | 1.8 | 1.5–2.1 | 12.7 | 2.6–14.3 | 95 | 0 | 95 | 5 |
| 4 | 1.8 | 1.5–2.9 | 12.8 | 2.2–14.3 | 95 | 0 | 95 | 5 |

Median of medians: force 1.8 ms (min of those medians 1.8, max 2). Real hover 12.6 ms (12–12.8). `cssN` 95, `jsN` 5, `n` 100, every run.

Force is under 10 ms and it matches real hover on all 95 CSS menus. It misses all 5 menus that open only on `mouseover`. That is the fidelity result. `forcePseudoState` does not dispatch `mouseover`.

### 4.5 DOM-click sweep as a pre-filter (L2-5)

Question: on F1 with 1000 inert item buttons, does one in-page `element.click()` sweep under 10 ms mark the no-ops, so only the changers get a fresh-context pointer probe?

Page: `http://127.0.0.1:8801/f1?targets=1000`. Sweep signature, not the full `readSig`: `location.href`, details open, checkbox, name, size, node count, dialog open. Not text length. Candidates: every `#many button` whose text starts with `Item`, then `#agree`, `#save`, `#under`, `#inertbtn`, `#name`, `#size`, and `#det summary`.

Five sweeps on one context. Sweep 0 follows the first `boot`. Sweeps 1–4 each `boot` that same page again before clicking. `manyButtons` is 1000. `items` is 1000. `n` is 1007. `changed` is `[#agree, #det summary]` every time.

| sweep ms | 6.6 | 6.8 | 6.9 | 6.5 | 5.3 |
|---|---|---|---|---|---|

Median 6.6, min 5.3, max 6.9. Skipped 1005 of 1007 (99.8%).

Fresh-context pointer (`boot`, `prepare`, `locator.click` timeout 500 ms) on the two flagged controls only, 3 runs:

| run ms | `#agree` state | `#det summary` state |
|---|---|---|
| 462 | true | true |
| 484 | true | true |
| 468 | true | true |

Median 468, min 462, max 484.

One full Playwright pass, not repeated: 1000 `#many button` clicks on one document, then the named controls each on a fresh `boot`. Result:

```json
{ "ms": 36005, "n": 1000, "itemChanges": 0, "namedChanges": ["#agree", "#inertbtn:no:timeout", "#det summary"] }
```

`#inertbtn:no:timeout` is the code pushing a timeout string when the signature did not change. It is not a state change. `#save`, `#under`, `#name`, and `#size` are absent from that list: the click returned, and the signature did not change. Item buttons: 0 signature changes in the sweep and 0 in the pointer pass.

Agreement on the signature: the sweep and the pointer pass name the same two changers. The sweep does not type, so it does not see `#name`. A pointer click does not see `#name` either (section 4.2). The sweep also does not flag `#inertbtn`, and the pointer click does not change `#inertbtn`’s signature. What the pointer adds is the timeout, which the pre-filter is not trying to predict.

## 5. What failed

- First BFS (`bfs.log`, overwritten `bfs.json` is not this run). Replay parked at (520, 560) after the path, which closed the CSS menu before the follow-up click. `after-hover-menuitem` timed out. F1 was already 4 states (8378, 7573, 7643, median 7643) and extra was already 11 (27738, 27259, 27259, median 27259). Those milliseconds are a valid cost for that bug, not the cited cost. The cited probes are section 4.1.
- `isClickable` logged as `null` for `#det summary`, `#pop button`, and `#rows button`. The join was by `id`. `fix.mjs` is the measurement for those three. The logged recall 0.778 / 0.833 counts the summary as a miss. Section 4.2’s corrected row does not.
- (520, 560) on F1 hits an `LI`, not an empty point. It did not add a fifth state. On `/extra` and `/hover100` the same point hits `HTML` (extra BFS) or is just used as a park (hover script does not record the top).
- Keyboard `enterState` is not an Enter-only delta. The intermediate signature was not stored. Do not read “both true” as “Enter changed state”.
- `#tip` and `#secret` are outside the effect signature. Do not read `truthA/B false` on `#tipwrap` and `#focusbox` as “hover and focus show nothing”. Section 4.2 measured the displays.
- The effect-map confusion counts are one pass. Signal *bits* were stable on a later 5-collection run. The matrix itself was not re-scored five times.
- The keyboard walk is the named list, not every focusable node. Closed shadow and the 1000 item buttons were not given Space/Enter.
- Prefilter full-pointer `namedChanges` includes the timeout annotation. Treating that array as “three state changes” would be wrong.
- Firefox, WebKit, HAR replay, Electron, a real DOM snapshot per hover host: not run.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| State key without text length, park after every reload, BFS depth 2 | copy | F1 median 7.2 s; extra median 24.8 s | Records a key only the first time it appears. Depth-2 controls that only change `#out` need an explicit probe. Park must not be repeated after a hover you still need. | none |
| Four signals vs two truths | copy for the clicks, out for CDP | signal collect median 47.3 ms F1, 80.5 ms extra | `isClickable` join has to use the backend node id when the selector is not a single id. Cursor `pointer` is a link detector here. Role `button` is not “changes state”. | Chromium CDP, no extra library |
| Fresh context, focus, Space, Enter | copy | ~171 ms/el F1, ~116 ms/el extra, including boot | Catches `#save`, inert focus, and pointer-blocked controls the keys still activate. `enterState` must be defined against the post-Space signature if you need Enter alone. | Playwright Apache-2.0 |
| `CSS.forcePseudoState(':hover')` then computed display | out, on a copy | median 1.8 ms/host | Matches CSS `:hover` menus. Misses `mouseover` menus. No `mouseover` event. | Chromium CDP |
| In-page `click()` sweep, then a fresh context only for changers | copy | sweep median 6.6 ms for 1007; two pointer probes median 468 ms; full pointer 36 s | Does not type. Does not tell you a click will time out. Disabled still refuses. DOM `click()` still runs covered / hidden / zero-size / off-screen handlers, so on a page like `/extra` the sweep is not a pointer filter. On this F1 list the only changers are the checkbox and the summary, and the pointer agrees. | none |

Playwright is Apache-2.0. These probes added no GPL, AGPL, or LGPL library. Chromium is the browser the tests already launch, not something PlayBlocks ships.

## 7. Cheapest to re-run

Programs already on disk under `/tmp/probe2`: `bfs.mjs`, `signals.mjs`, `keyboard.mjs`, `hover.mjs`, `prefilter.mjs`, `fix.mjs`, plus `server.mjs`, `extra-server.mjs`, `util.mjs`, `prepare.mjs`, `observer.mjs`. They start and kill the lab on 8801 and the extra server on 8802. Playwright is imported by absolute path because a script under `/tmp` cannot resolve the bare package name. The browser is the headless shell at the path in section 1. No HAR. No third-party URL. Full source of each is below, followed by the exact stdout and the JSON each script wrote.

```bash
cd /tmp/probe2 && node bfs.mjs
node fix.mjs
node hover.mjs
node prefilter.mjs
node keyboard.mjs
node signals.mjs
```

`signals.mjs` is the long one (one fresh context per control per channel). The signal-bit stability check was an inline script, not one of these files. Its exact stdout was `{"f1":{"identical":true,"diffRuns":[],"n":9},"extra":{"identical":true,"diffRuns":[],"n":19}}`.

## 8. Open questions

- The effect map was not repeated. Signal bits were stable. Whether a second effect map would move a timeout or a `#hoverwrap` state bit is not measured.
- Keyboard Enter on `#name`: the value after Space is `Ada Lovelace ` with a trailing space. The value after the following Enter was not read.
- `#confirm` and `#menuitem` were not given Space/Enter after they became visible. Pointer can click them then. The keyboard lens does not say whether the keys can.
- `#tip` / `#secret` need to be in the signature before `#tipwrap` and `#focusbox` are called negatives. This file does not move them into the 9 or the 18 after the fact.
- A park point that is not an `LI` on F1 was not searched for. (520, 560) was used as specified and F1 still had 4 states.
- `forcePseudoState` on the 5 JS hosts was not combined with a synthetic `mouseover`. The miss is specifically “pseudo-class versus an event listener”.
- The pre-filter was not run on `/extra`. Loop 1 already showed DOM `click()` succeeds on covered, hidden, zero-size, and off-screen controls there. A sweep of that page would flag them, and a pointer probe would then time out. That would be a disagreement. It was not re-measured here.
- Firefox and WebKit still do not launch in this sandbox (missing libraries, loop 1). No second engine for `isClickable` or `forcePseudoState`.

---

# Loop 2 scripts

## prepare.mjs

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

## observer.mjs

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

## util.mjs

```js
import { chromium } from '/workspace/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { prepare } from '/tmp/probe2/prepare.mjs';

export const EXEC = '/opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';
export const PARK = { x: 520, y: 560 };

export function stats(runs) {
  const s = [...runs].sort((a, b) => a - b);
  const mid = s[Math.floor((s.length - 1) / 2)];
  return { median: mid, min: s[0], max: s[s.length - 1], runs };
}

export async function launch() {
  return chromium.launch({ headless: true, executablePath: EXEC });
}

function waitFor(child, needle) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout ' + needle)), 8000);
    const on = (d) => {
      if (String(d).includes(needle)) { clearTimeout(t); res(); }
    };
    child.stdout.on('data', on);
    child.stderr.on('data', (d) => process.stderr.write(d));
  });
}

export function startServers() {
  const lab = spawn(process.execPath, ['/tmp/probe2/server.mjs', '8801'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const extra = spawn(process.execPath, ['/tmp/probe2/extra-server.mjs', '8802'], { stdio: ['ignore', 'pipe', 'pipe'] });
  return Promise.all([waitFor(lab, 'lab on'), waitFor(extra, 'extra on')]).then(() => ({ lab, extra }));
}

export async function boot(page, url, { f1 = false } = {}) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready, null, { timeout: 8000 });
  if (f1) await prepare(page);
  await page.evaluate(() => history.replaceState(null, '', location.pathname + location.search));
  await page.mouse.move(PARK.x, PARK.y);
}

export async function readKey(page) {
  return page.evaluate(() => {
    const menu = document.getElementById('menu');
    const confirm = document.getElementById('confirm');
    const spawned = document.getElementById('spawned');
    const dlg = document.getElementById('dlg');
    const pop = document.getElementById('pop');
    const agree = document.getElementById('agree');
    const det = document.getElementById('det');
    const menuOpen = menu ? getComputedStyle(menu).display !== 'none' : null;
    return [
      agree ? (agree.checked ? 1 : 0) : '-',
      det ? (det.open ? 1 : 0) : '-',
      location.hash,
      dlg && dlg.open ? 1 : 0,
      pop && pop.matches(':popover-open') ? 1 : 0,
      confirm ? (confirm.hidden ? 0 : 1) : '-',
      spawned ? 1 : 0,
      menu ? (menuOpen ? 1 : 0) : '-',
    ].join('|');
  });
}

export async function readSig(page) {
  return page.evaluate(() => {
    const g = (id) => document.getElementById(id);
    const menu = g('menu');
    return {
      agree: g('agree') ? g('agree').checked : null,
      det: g('det') ? g('det').open : null,
      name: g('name') ? g('name').value : null,
      size: g('size') ? g('size').value : null,
      hash: location.hash,
      dlg: g('dlg') ? g('dlg').open : null,
      pop: g('pop') ? g('pop').matches(':popover-open') : null,
      out: g('out') ? g('out').textContent : null,
      confirmHidden: g('confirm') ? g('confirm').hidden : null,
      spawned: !!g('spawned'),
      menu: menu ? getComputedStyle(menu).display : null,
      nodes: document.getElementsByTagName('*').length,
    };
  });
}

export function sigStr(s, extra = {}) {
  return JSON.stringify({ ...s, ...extra });
}
```

## server.mjs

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
  // Joined with an array. As pasted, these adjacent template literals are one tagged-template
  // call (the first string is the tag), which throws "variant is not a function" and returns no HTML.
  return [`<!doctype html><html><head><meta charset="utf-8"><title>Lab ${variant}</title>`,
`<style>`,
`body{margin:0;font:14px sans-serif}`,
`header{position:sticky;top:0;background:#246;color:#fff;height:32px;z-index:5}`,
`@keyframes slide{from{transform:translateX(0)}to{transform:translateX(160px)}}`,
`#anim{width:30px;height:30px;background:#c33;animation:slide 1.2s linear infinite}`,
`#vlist{height:160px;overflow:auto;border:1px solid #888;position:relative}`,
`#vlist .spacer{height:${200 * 24}px} #vlist .row{position:absolute;left:0;right:0;height:24px}`,
`#stage{position:relative;height:60px}`,
`#glass{position:absolute;left:600px;top:10px;width:180px;height:40px;pointer-events:none;background:rgba(0,0,0,.08)}`,
`#under{position:absolute;left:600px;top:10px;width:180px;height:40px}`,
`#scrollbox{width:200px;height:60px;overflow:auto;border:1px solid #888}`,
`#cv{content-visibility:auto;contain-intrinsic-size:auto 120px;height:120px;margin-top:1200px}`,
`#pop{position:fixed;left:520px;top:200px;margin:0}`,
`</style></head><body>`,
`<header data-truth="hdr">Composite lab</header>`,
`${f3 ? '<div id="banner" style="height:50px;background:#fe8" data-truth="banner">New banner</div>' : ''}`,
`<div id="anim" data-truth="anim"></div>`,
`<div id="stage"><button id="under" data-truth="under">Under the glass</button><div id="glass" data-truth="glass"></div></div>`,
`<label>Name <input id="name" data-truth="name"></label> <label><input type="checkbox" id="agree" data-truth="agree"> Agree</label>`,
`<select id="size" data-truth="size"><option>Small</option><option>Large</option></select>`,
`<div id="host" data-truth="host"></div>`,
`<canvas id="cv2" width="260" height="40" data-truth="canvas"></canvas>`,
`<div aria-hidden="true" id="ah" data-truth="ah">Decorative label</div>`,
`<span id="ghost" style="color:#fff" data-truth="ghost">Ghostwhite secret</span> <span style="color:rgba(0,0,0,0)" data-truth="clear">Clearink note</span>`,
`<div id="nodisp" style="display:none" data-truth="nodisp">Hidden panel text</div>`,
`<div inert data-truth="inert"><button id="inertbtn" data-truth="inertbtn">Inert action</button></div>`,
`<details id="det" data-truth="det"><summary>More</summary>Details body text</details>`,
`<div id="scrollbox" data-truth="scrollbox">${Array.from({ length: 12 }, (_, i) => `<div>Scroll line ${i}</div>`).join('')}</div>`,
`<div id="vlist" data-truth="vlist"><div class="spacer"></div></div>`,
`<ul id="rows">${li}</ul>`,
`${many}`,
`<button id="save" data-truth="save">${f3 ? 'Save changes' : 'Save'}</button>`,
`<dialog id="dlg" data-truth="dlg"><p>Are you sure?</p><button data-truth="dlg-ok">OK</button></dialog>`,
`<div id="pop" popover="manual" data-truth="pop">Popover content <button data-truth="pop-btn">Pop action</button></div>`,
`<section id="cv" data-truth="cv">Content-visibility text, far down</section>`,
`<p style="margin-top:3000px" data-truth="bottom">Bottom text far below the fold</p>`,
`${big}`,
`<script>`,
`window.__ticks=0; setInterval(()=>window.__ticks++,50);`,
`const sr=document.getElementById('host').attachShadow({mode:'closed'});`,
`sr.innerHTML='<button data-truth="shadow-btn">Closed shadow action</button>';`,
`const cx=document.getElementById('cv2').getContext('2d'); cx.font='22px sans-serif'; cx.fillText('CANVAS TOTAL 42',8,28);`,
`const sheet=new CSSStyleSheet(); sheet.replaceSync('#save{background:rgb(10,120,60);color:#fff}'); document.adoptedStyleSheets=[sheet];`,
`document.getElementById('pop').showPopover();`,
`fetch('/api/items').then(r=>r.json()).then(items=>{`,
`  const box=document.getElementById('vlist');`,
`  const draw=()=>{ box.querySelectorAll('.row').forEach(r=>r.remove()); const first=Math.floor(box.scrollTop/24);`,
`    for(let i=first;i<Math.min(items.length,first+8);i++){const d=document.createElement('div');d.className='row';d.style.top=(i*24)+'px';d.textContent=items[i];box.appendChild(d);} };`,
`  box.addEventListener('scroll',draw); draw();`,
`  ${f3 ? "document.getElementById('name').value='Ada Lovelace'; document.getElementById('agree').checked=true; document.getElementById('size').value='Large'; document.getElementById('dlg').showModal();" : ''}`,
`  window.__ready=true; });`,
`</script></body></html>`].join('');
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

## extra-server.mjs

```js
import { createServer } from 'node:http';

const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));

export const EXTRA_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Extra probe</title>
<style>
  body{margin:0;font:14px sans-serif}
  #hoverwrap{position:relative;display:inline-block;padding:6px;background:#def}
  #menu{display:none;position:absolute;left:0;top:100%;background:#fff;border:1px solid #000;z-index:3}
  #hoverwrap:hover #menu{display:block}
  #tipwrap{position:relative;display:inline-block;margin-left:12px}
  #tipwrap .tip{display:none;position:absolute;left:0;top:100%;background:#ffd;border:1px solid #aa0}
  #tipwrap:hover .tip{display:block}
  #focusbox{display:inline-block;margin-left:12px;padding:4px;border:1px solid #888}
  #focusbox .secret{display:none}
  #focusbox:focus-within .secret{display:block}
  #stage{position:relative;height:70px;margin-top:8px}
  #covered{position:absolute;left:10px;top:10px;width:140px;height:36px}
  #cover{position:absolute;left:10px;top:10px;width:140px;height:36px;background:rgba(0,0,0,.35);z-index:2}
  #clipper{width:70px;height:22px;overflow:hidden;border:1px solid #888}
  #zero{width:0;height:0;padding:0;border:0;overflow:hidden}
  #off{position:absolute;top:-800px;left:0}
</style></head><body>
<div id="hoverwrap">Hover me<div id="menu"><button id="menuitem">Menu item</button></div></div>
<div id="tipwrap">Tip host<span class="tip" id="tip">Tooltip text</span></div>
<div id="focusbox" tabindex="0">Focus me<span class="secret" id="secret">Focus secret</span></div>
<button id="disabled" disabled>Disabled</button>
<button id="ariadis" aria-disabled="true">Aria disabled</button>
<button id="reveal">Reveal next</button>
<button id="confirm" hidden>Confirm depth2</button>
<button id="spawn">Spawn button</button>
<div id="stage"><button id="covered">Covered button</button><div id="cover"></div></div>
<div id="clipper"><button id="clippedbtn">Clipped label long</button></div>
<button id="zero">Z</button>
<a id="hashlink" href="#went">Hash link</a>
<button id="netbtn">Fetch</button>
<button id="alertbtn">Alert</button>
<input id="typein">
<button id="right">Right click me</button>
<div id="off"><button id="offbtn">Offscreen</button></div>
<p id="plain">Just text</p>
<div id="out"></div>
<script>
document.getElementById('reveal').onclick = () => { document.getElementById('confirm').hidden = false; };
document.getElementById('confirm').onclick = () => { document.getElementById('out').textContent = 'confirmed'; };
document.getElementById('spawn').onclick = () => {
  if (!document.getElementById('spawned')) {
    const b = document.createElement('button');
    b.id = 'spawned'; b.textContent = 'Spawned';
    b.onclick = () => { document.getElementById('out').textContent = 'spawned-clicked'; };
    document.body.appendChild(b);
  }
};
document.getElementById('netbtn').onclick = () => fetch('/api/items');
document.getElementById('alertbtn').onclick = () => alert('sure?');
document.getElementById('typein').addEventListener('input', (e) => { document.getElementById('out').textContent = 'typed:' + e.target.value; });
document.getElementById('covered').onclick = () => { document.getElementById('out').textContent = 'covered-clicked'; };
document.getElementById('menuitem').onclick = () => { document.getElementById('out').textContent = 'menu'; };
document.getElementById('right').addEventListener('contextmenu', (e) => { e.preventDefault(); document.getElementById('out').textContent = 'ctx'; });
document.getElementById('offbtn').onclick = () => { document.getElementById('out').textContent = 'off-clicked'; };
document.getElementById('clippedbtn').onclick = () => { document.getElementById('out').textContent = 'clipped-clicked'; };
document.getElementById('zero').onclick = () => { document.getElementById('out').textContent = 'zero-clicked'; };
document.getElementById('ariadis').onclick = () => { document.getElementById('out').textContent = 'aria-clicked'; };
window.__ready = true;
</script></body></html>`;

function hover100() {
  const cssHosts = [];
  const jsHosts = [];
  for (let i = 0; i < 95; i++) cssHosts.push(`<div class="host" id="h${i}">H${i}<button class="item" id="hi${i}">Item ${i}</button></div>`);
  for (let i = 0; i < 5; i++) jsHosts.push(`<div class="jshost" id="j${i}">J${i}<button class="item" id="ji${i}">JS ${i}</button></div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Hover 100</title>
<style>
  body{margin:0;font:12px sans-serif}
  .host,.jshost{position:relative;display:inline-block;width:72px;height:22px;margin:2px;background:#def}
  .jshost{background:#fed}
  .item{display:none;position:absolute;left:0;top:100%;background:#fff;border:1px solid #000;z-index:2}
  .host:hover .item{display:block}
</style></head><body>
${cssHosts.join('')}
${jsHosts.join('')}
<script>
document.querySelectorAll('.jshost').forEach((h) => {
  h.addEventListener('mouseover', () => { h.querySelector('.item').style.display = 'block'; });
  h.addEventListener('mouseout', () => { h.querySelector('.item').style.display = 'none'; });
});
window.__ready = true;
</script></body></html>`;
}

const port = Number(process.argv[2] || 8802);
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/items') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(ITEMS);
  }
  if (u.pathname === '/favicon.ico') { r.writeHead(204); return r.end(); }
  if (u.pathname === '/extra') {
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return r.end(EXTRA_HTML);
  }
  if (u.pathname === '/hover100') {
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return r.end(hover100());
  }
  r.writeHead(404); r.end('use /extra or /hover100');
}).listen(port, '127.0.0.1', () => console.log(`extra on http://127.0.0.1:${port}/extra`));
```

## bfs.mjs

```js
import fs from 'node:fs';
import { launch, startServers, boot, readKey, PARK, stats } from './util.mjs';

const CLICK_MS = 400;

async function listActions(page) {
  return page.evaluate(() => {
    const out = [];
    const seen = new Set();
    function add(el, kind) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      let css = '';
      let nth = null;
      if (el.id) css = '#' + CSS.escape(el.id);
      else if (el.tagName === 'SUMMARY') css = '#det summary';
      else if (el.closest('#pop')) css = '#pop button';
      else if (el.closest('#rows')) {
        css = '#rows button';
        nth = [...document.querySelectorAll('#rows button')].indexOf(el);
      } else return;
      out.push({ css, nth, kind, tag: el.tagName.toLowerCase() });
    }
    document.querySelectorAll('button, a[href], input, select, summary').forEach((el) => add(el, 'click'));
    add(document.getElementById('hoverwrap'), 'hover');
    add(document.getElementById('tipwrap'), 'hover');
    add(document.getElementById('focusbox'), 'focus');
    return out;
  });
}

function loc(page, step) {
  const base = page.locator(step.css);
  return step.nth == null ? base : base.nth(step.nth);
}

async function act(page, step) {
  const l = loc(page, step);
  try {
    if (await l.count() === 0) return { ok: false, err: 'missing' };
    if (step.kind === 'hover') await l.hover({ timeout: CLICK_MS });
    else if (step.kind === 'focus') await l.focus({ timeout: CLICK_MS });
    else await l.click({ timeout: CLICK_MS });
    return { ok: true, err: null };
  } catch (e) {
    return { ok: false, err: String(e).split('\n')[0].slice(0, 180) };
  }
}

async function replay(page, url, f1, path) {
  await boot(page, url, { f1 });
  for (const step of path) await act(page, step);
}

async function oneRun(browser, url, f1) {
  const t0 = performance.now();
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  const alerts = [];
  page.on('dialog', (d) => { alerts.push(d.message()); d.dismiss().catch(() => {}); });
  await boot(page, url, { f1 });
  const parkTop = await page.evaluate((p) => {
    const t = document.elementFromPoint(p.x, p.y);
    return t ? (t.id || t.tagName) : null;
  }, PARK);
  const startKey = await readKey(page);
  const seen = new Set([startKey]);
  const transitions = [];
  const queue = [{ path: [], key: startKey, depth: 0 }];
  let trials = 0;
  let reloads = 1;
  while (queue.length && seen.size < 50) {
    const node = queue.shift();
    if (node.depth >= 2) continue;
    await replay(page, url, f1, node.path);
    reloads++;
    const actions = await listActions(page);
    for (const step of actions) {
      if (seen.size >= 50) break;
      if (trials > 0) {
        await replay(page, url, f1, node.path);
        reloads++;
      }
      trials++;
      const result = await act(page, step);
      const key = await readKey(page);
      const label = step.nth == null ? step.css : `${step.css}[${step.nth}]`;
      if (key !== node.key && !seen.has(key)) {
        seen.add(key);
        transitions.push({
          depth: node.depth + 1,
          action: `${step.kind}:${label}`,
          from: node.key,
          to: key,
          ok: result.ok,
        });
        queue.push({ path: [...node.path, step], key, depth: node.depth + 1 });
      }
    }
  }
  const depth2 = [];
  if (!f1) {
    const probes = [
      ['cold-confirm', [], { css: '#confirm', kind: 'click', nth: null }],
      ['cold-menuitem', [], { css: '#menuitem', kind: 'click', nth: null }],
      ['cold-spawned', [], { css: '#spawned', kind: 'click', nth: null }],
      ['after-reveal-confirm', [{ css: '#reveal', kind: 'click', nth: null }], { css: '#confirm', kind: 'click', nth: null }],
      ['after-spawn-spawned', [{ css: '#spawn', kind: 'click', nth: null }], { css: '#spawned', kind: 'click', nth: null }],
      ['after-hover-menuitem', [{ css: '#hoverwrap', kind: 'hover', nth: null }], { css: '#menuitem', kind: 'click', nth: null }],
    ];
    for (const [name, path, step] of probes) {
      await replay(page, url, f1, path);
      reloads++;
      const beforeOut = await page.evaluate(() => document.getElementById('out')?.textContent || '');
      const before = await readKey(page);
      const result = await act(page, step);
      const after = await readKey(page);
      const out = await page.evaluate(() => document.getElementById('out')?.textContent || '');
      depth2.push({ name, ok: result.ok, err: result.err, out, beforeOut, keyChanged: before !== after, to: after });
    }
  }
  const ms = Math.round(performance.now() - t0);
  await context.close();
  return {
    ms,
    trials,
    reloads,
    states: seen.size,
    keys: [...seen],
    transitions,
    depth2,
    alerts,
    parkTop,
    startKey,
  };
}

const servers = await startServers();
const browser = await launch();
const out = { ver: browser.version(), f1: [], extra: [] };
try {
  for (let i = 0; i < 3; i++) {
    console.log('F1 run', i);
    out.f1.push(await oneRun(browser, 'http://127.0.0.1:8801/f1', true));
    console.log(' extra run', i, 'f1 states', out.f1[i].states, 'ms', out.f1[i].ms);
    out.extra.push(await oneRun(browser, 'http://127.0.0.1:8802/extra', false));
    console.log(' extra states', out.extra[i].states, 'ms', out.extra[i].ms);
  }
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
out.f1ms = stats(out.f1.map((r) => r.ms));
out.extraMs = stats(out.extra.map((r) => r.ms));
fs.mkdirSync('/tmp/probe2/out', { recursive: true });
fs.writeFileSync('/tmp/probe2/out/bfs.json', JSON.stringify(out, null, 2));
console.log('WROTE bfs', out.f1ms, out.extraMs);
```

### bfs.mjs stdout, first run (invalid for the menuitem probe; replay parked after the path)

```
F1 run 0
 extra run 0 f1 states 4 ms 8378
 extra states 11 ms 27738
F1 run 1
 extra run 1 f1 states 4 ms 7573
 extra states 11 ms 27259
F1 run 2
 extra run 2 f1 states 4 ms 7643
 extra states 11 ms 27259
WROTE bfs { median: 7643, min: 7573, max: 8378, runs: [ 8378, 7573, 7643 ] } {
  median: 27259,
  min: 27259,
  max: 27738,
  runs: [ 27738, 27259, 27259 ]
}
```

### bfs.mjs stdout, cited rerun

```
F1 run 0
 extra run 0 f1 states 4 ms 7320
 extra states 11 ms 25040
F1 run 1
 extra run 1 f1 states 4 ms 7141
 extra states 11 ms 24830
F1 run 2
 extra run 2 f1 states 4 ms 7208
 extra states 11 ms 24724
WROTE bfs { median: 7208, min: 7141, max: 7320, runs: [ 7320, 7141, 7208 ] } {
  median: 24830,
  min: 24724,
  max: 25040,
  runs: [ 25040, 24830, 24724 ]
}
```

### bfs.json written by the cited rerun

The three F1 objects are identical except `ms` 7320, 7141, 7208. The three extra objects are identical except `ms` 25040, 24830, 24724. Run 0 of each, then the summary fields:

```json
{
  "ver": "156.0.8078.4",
  "f1": [
    {
      "ms": 7320,
      "trials": 33,
      "reloads": 36,
      "states": 4,
      "keys": ["1|0||0|1|-|0|-", "0|0||0|1|-|0|-", "1|1||0|1|-|0|-", "0|1||0|1|-|0|-"],
      "transitions": [
        {"depth": 1, "action": "click:#agree", "from": "1|0||0|1|-|0|-", "to": "0|0||0|1|-|0|-", "ok": true},
        {"depth": 1, "action": "click:#det summary", "from": "1|0||0|1|-|0|-", "to": "1|1||0|1|-|0|-", "ok": true},
        {"depth": 2, "action": "click:#det summary", "from": "0|0||0|1|-|0|-", "to": "0|1||0|1|-|0|-", "ok": true}
      ],
      "depth2": [],
      "alerts": [],
      "parkTop": "LI",
      "startKey": "1|0||0|1|-|0|-"
    }
  ],
  "extra": [
    {
      "ms": 25040,
      "trials": 91,
      "reloads": 102,
      "states": 11,
      "keys": [
        "-|-||0|0|0|0|0", "-|-||0|0|1|0|0", "-|-||0|0|0|1|0", "-|-|#went|0|0|0|0|0",
        "-|-||0|0|0|0|1", "-|-||0|0|1|1|0", "-|-|#went|0|0|1|0|0", "-|-||0|0|1|0|1",
        "-|-|#went|0|0|0|1|0", "-|-||0|0|0|1|1", "-|-|#went|0|0|0|0|1"
      ],
      "transitions": [
        {"depth": 1, "action": "click:#reveal", "from": "-|-||0|0|0|0|0", "to": "-|-||0|0|1|0|0", "ok": true},
        {"depth": 1, "action": "click:#spawn", "from": "-|-||0|0|0|0|0", "to": "-|-||0|0|0|1|0", "ok": true},
        {"depth": 1, "action": "click:#hashlink", "from": "-|-||0|0|0|0|0", "to": "-|-|#went|0|0|0|0|0", "ok": true},
        {"depth": 1, "action": "hover:#hoverwrap", "from": "-|-||0|0|0|0|0", "to": "-|-||0|0|0|0|1", "ok": true},
        {"depth": 2, "action": "click:#spawn", "from": "-|-||0|0|1|0|0", "to": "-|-||0|0|1|1|0", "ok": true},
        {"depth": 2, "action": "click:#hashlink", "from": "-|-||0|0|1|0|0", "to": "-|-|#went|0|0|1|0|0", "ok": true},
        {"depth": 2, "action": "hover:#hoverwrap", "from": "-|-||0|0|1|0|0", "to": "-|-||0|0|1|0|1", "ok": true},
        {"depth": 2, "action": "click:#hashlink", "from": "-|-||0|0|0|1|0", "to": "-|-|#went|0|0|0|1|0", "ok": true},
        {"depth": 2, "action": "hover:#hoverwrap", "from": "-|-||0|0|0|1|0", "to": "-|-||0|0|0|1|1", "ok": true},
        {"depth": 2, "action": "hover:#hoverwrap", "from": "-|-|#went|0|0|0|0|0", "to": "-|-|#went|0|0|0|0|1", "ok": true}
      ],
      "depth2": [
        {"name": "cold-confirm", "ok": false, "err": "TimeoutError: locator.click: Timeout 400ms exceeded.", "out": "", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|0|0|0"},
        {"name": "cold-menuitem", "ok": false, "err": "TimeoutError: locator.click: Timeout 400ms exceeded.", "out": "", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|0|0|0"},
        {"name": "cold-spawned", "ok": false, "err": "missing", "out": "", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|0|0|0"},
        {"name": "after-reveal-confirm", "ok": true, "err": null, "out": "confirmed", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|1|0|0"},
        {"name": "after-spawn-spawned", "ok": true, "err": null, "out": "spawned-clicked", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|0|1|0"},
        {"name": "after-hover-menuitem", "ok": true, "err": null, "out": "menu", "beforeOut": "", "keyChanged": false, "to": "-|-||0|0|0|0|1"}
      ],
      "alerts": ["sure?", "sure?", "sure?", "sure?", "sure?"],
      "parkTop": "HTML",
      "startKey": "-|-||0|0|0|0|0"
    }
  ],
  "f1ms": {"median": 7208, "min": 7141, "max": 7320, "runs": [7320, 7141, 7208]},
  "extraMs": {"median": 24830, "min": 24724, "max": 25040, "runs": [25040, 24830, 24724]}
}
```

Runs 1 and 2 repeat those objects with F1 `ms` 7141 then 7208, and extra `ms` 24830 then 24724. Keys, transitions, depth2, alerts, trials, and reloads do not change.

## fix.mjs

```js
import { launch, startServers, boot, readSig } from './util.mjs';

const servers = await startServers();
const browser = await launch();
const out = {};
try {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  await boot(page, 'http://127.0.0.1:8801/f1', { f1: true });
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
  const S = (i) => snap.strings[i] ?? '';
  const nodes = snap.documents[0].nodes;
  const click = new Set(nodes.isClickable?.index || []);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const found = {};
  for (const css of ['#det summary', '#pop button', '#rows button', 'summary']) {
    const q = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: css });
    if (!q.nodeId) { found[css] = null; continue; }
    const desc = await cdp.send('DOM.describeNode', { nodeId: q.nodeId });
    const backend = desc.node.backendNodeId;
    let hit = null;
    const backs = nodes.backendNodeId || [];
    for (let i = 0; i < backs.length; i++) {
      if (backs[i] === backend) hit = click.has(i);
    }
    found[css] = { hit, name: desc.node.nodeName, backendFound: hit !== null };
  }
  out.f1Clickable = found;
  await page.locator('#name').focus();
  const name0 = await page.locator('#name').inputValue();
  await page.keyboard.press('Space');
  const name1 = await page.locator('#name').inputValue();
  out.nameSpace = { before: name0, after: name1, grew: name1 !== name0 };
  await context.close();

  const c2 = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const p2 = await c2.newPage();
  await boot(p2, 'http://127.0.0.1:8802/extra', { f1: false });
  async function vis() {
    return p2.evaluate(() => ({
      tip: getComputedStyle(document.getElementById('tip')).display,
      secret: getComputedStyle(document.getElementById('secret')).display,
      menu: getComputedStyle(document.getElementById('menu')).display,
    }));
  }
  const base = await vis();
  await p2.hover('#tipwrap');
  const tip = await vis();
  await p2.mouse.move(520, 560);
  await p2.hover('#focusbox');
  const foc = await vis();
  await p2.locator('#focusbox').focus();
  const foc2 = await vis();
  out.extraVis = { base, afterTipHover: tip, afterFocusHover: foc, afterFocusCall: foc2 };
  await c2.close();
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
console.log(JSON.stringify(out, null, 2));
```

### fix.mjs stdout (the whole output)

```json
{
  "f1Clickable": {
    "#det summary": { "hit": true, "name": "SUMMARY", "backendFound": true },
    "#pop button": { "hit": false, "name": "BUTTON", "backendFound": true },
    "#rows button": { "hit": false, "name": "BUTTON", "backendFound": true },
    "summary": { "hit": true, "name": "SUMMARY", "backendFound": true }
  },
  "nameSpace": { "before": "Ada Lovelace", "after": "Ada Lovelace ", "grew": true },
  "extraVis": {
    "base": { "tip": "none", "secret": "none", "menu": "none" },
    "afterTipHover": { "tip": "block", "secret": "none", "menu": "none" },
    "afterFocusHover": { "tip": "none", "secret": "none", "menu": "none" },
    "afterFocusCall": { "tip": "none", "secret": "block", "menu": "none" }
  }
}
```

## hover.mjs

```js
import fs from 'node:fs';
import { launch, startServers, boot, stats, PARK } from './util.mjs';

async function oneRun(browser) {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  await boot(page, 'http://127.0.0.1:8802/hover100', { f1: false });
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const ids = await page.evaluate(() => ({
    css: [...document.querySelectorAll('.host')].map((el) => el.id),
    js: [...document.querySelectorAll('.jshost')].map((el) => el.id),
  }));
  const forceMs = [];
  const realMs = [];
  let forceCss = 0, forceJs = 0, realCss = 0, realJs = 0;
  async function opened(id) {
    return page.evaluate((i) => {
      const item = document.querySelector('#' + CSS.escape(i) + ' .item');
      if (!item) return false;
      return getComputedStyle(item).display !== 'none';
    }, id);
  }
  const { root } = await cdp.send('DOM.getDocument', { depth: 1 });
  for (const id of [...ids.css, ...ids.js]) {
    const q = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#' + id });
    const t0 = performance.now();
    await cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: ['hover'] });
    const open = await opened(id);
    forceMs.push(Math.round((performance.now() - t0) * 10) / 10);
    if (open && id.startsWith('h')) forceCss++;
    if (open && id.startsWith('j')) forceJs++;
    await cdp.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: [] });
    await page.mouse.move(PARK.x, PARK.y);
    const box = await page.locator('#' + id).boundingBox();
    const t1 = performance.now();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 8));
    const open2 = await opened(id);
    realMs.push(Math.round((performance.now() - t1) * 10) / 10);
    if (open2 && id.startsWith('h')) realCss++;
    if (open2 && id.startsWith('j')) realJs++;
    await page.mouse.move(PARK.x, PARK.y);
  }
  await context.close();
  const fm = forceMs.slice().sort((a, b) => a - b);
  const rm = realMs.slice().sort((a, b) => a - b);
  return {
    forceMedian: fm[Math.floor((fm.length - 1) / 2)],
    realMedian: rm[Math.floor((rm.length - 1) / 2)],
    forceMin: fm[0], forceMax: fm[fm.length - 1],
    realMin: rm[0], realMax: rm[rm.length - 1],
    n: forceMs.length,
    forceCss, forceJs, realCss, realJs,
    cssN: ids.css.length, jsN: ids.js.length,
  };
}

const servers = await startServers();
const browser = await launch();
const ver = browser.version();
const runs = [];
try {
  for (let i = 0; i < 5; i++) {
    console.log('hover', i);
    runs.push(await oneRun(browser));
    console.log(runs[i]);
  }
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
const out = {
  ver,
  runs,
  forceMs: stats(runs.map((r) => r.forceMedian)),
  realMs: stats(runs.map((r) => r.realMedian)),
};
fs.mkdirSync('/tmp/probe2/out', { recursive: true });
fs.writeFileSync('/tmp/probe2/out/hover.json', JSON.stringify(out, null, 2));
console.log('WROTE hover', out.forceMs, out.realMs);
```

### hover.mjs stdout

```
hover 0
{
  forceMedian: 2,
  realMedian: 12,
  forceMin: 1.7,
  forceMax: 7.8,
  realMin: 2.8,
  realMax: 13,
  n: 100,
  forceCss: 95,
  forceJs: 0,
  realCss: 95,
  realJs: 5,
  cssN: 95,
  jsN: 5
}
hover 1
{
  forceMedian: 2,
  realMedian: 12.5,
  forceMin: 1.7,
  forceMax: 6.6,
  realMin: 2.4,
  realMax: 19.9,
  n: 100,
  forceCss: 95,
  forceJs: 0,
  realCss: 95,
  realJs: 5,
  cssN: 95,
  jsN: 5
}
hover 2
{
  forceMedian: 1.8,
  realMedian: 12.6,
  forceMin: 1.6,
  forceMax: 7.5,
  realMin: 2.5,
  realMax: 14.9,
  n: 100,
  forceCss: 95,
  forceJs: 0,
  realCss: 95,
  realJs: 5,
  cssN: 95,
  jsN: 5
}
hover 3
{
  forceMedian: 1.8,
  realMedian: 12.7,
  forceMin: 1.5,
  forceMax: 2.1,
  realMin: 2.6,
  realMax: 14.3,
  n: 100,
  forceCss: 95,
  forceJs: 0,
  realCss: 95,
  realJs: 5,
  cssN: 95,
  jsN: 5
}
hover 4
{
  forceMedian: 1.8,
  realMedian: 12.8,
  forceMin: 1.5,
  forceMax: 2.9,
  realMin: 2.2,
  realMax: 14.3,
  n: 100,
  forceCss: 95,
  forceJs: 0,
  realCss: 95,
  realJs: 5,
  cssN: 95,
  jsN: 5
}
WROTE hover { median: 1.8, min: 1.8, max: 2, runs: [ 2, 2, 1.8, 1.8, 1.8 ] } {
  median: 12.6,
  min: 12,
  max: 12.8,
  runs: [ 12, 12.5, 12.6, 12.7, 12.8 ]
}
```

### hover.json

```json
{
  "ver": "156.0.8078.4",
  "runs": [
    {"forceMedian": 2, "realMedian": 12, "forceMin": 1.7, "forceMax": 7.8, "realMin": 2.8, "realMax": 13, "n": 100, "forceCss": 95, "forceJs": 0, "realCss": 95, "realJs": 5, "cssN": 95, "jsN": 5},
    {"forceMedian": 2, "realMedian": 12.5, "forceMin": 1.7, "forceMax": 6.6, "realMin": 2.4, "realMax": 19.9, "n": 100, "forceCss": 95, "forceJs": 0, "realCss": 95, "realJs": 5, "cssN": 95, "jsN": 5},
    {"forceMedian": 1.8, "realMedian": 12.6, "forceMin": 1.6, "forceMax": 7.5, "realMin": 2.5, "realMax": 14.9, "n": 100, "forceCss": 95, "forceJs": 0, "realCss": 95, "realJs": 5, "cssN": 95, "jsN": 5},
    {"forceMedian": 1.8, "realMedian": 12.7, "forceMin": 1.5, "forceMax": 2.1, "realMin": 2.6, "realMax": 14.3, "n": 100, "forceCss": 95, "forceJs": 0, "realCss": 95, "realJs": 5, "cssN": 95, "jsN": 5},
    {"forceMedian": 1.8, "realMedian": 12.8, "forceMin": 1.5, "forceMax": 2.9, "realMin": 2.2, "realMax": 14.3, "n": 100, "forceCss": 95, "forceJs": 0, "realCss": 95, "realJs": 5, "cssN": 95, "jsN": 5}
  ],
  "forceMs": {"median": 1.8, "min": 1.8, "max": 2, "runs": [2, 2, 1.8, 1.8, 1.8]},
  "realMs": {"median": 12.6, "min": 12, "max": 12.8, "runs": [12, 12.5, 12.6, 12.7, 12.8]}
}
```

## prefilter.mjs

```js
import fs from 'node:fs';
import { launch, startServers, boot, readSig, stats } from './util.mjs';

const URL = 'http://127.0.0.1:8801/f1?targets=1000';

async function sweep(page) {
  return page.evaluate(() => {
    const sig = () => [
      location.href,
      document.getElementById('det').open,
      document.getElementById('agree').checked,
      document.getElementById('name').value,
      document.getElementById('size').value,
      document.getElementsByTagName('*').length,
      document.getElementById('dlg').open,
    ].join('|');
    const items = [...document.querySelectorAll('#many button')].filter((b) => b.textContent.startsWith('Item'));
    const named = ['#agree', '#save', '#under', '#inertbtn', '#name', '#size'].map((s) => document.querySelector(s)).filter(Boolean);
    const summary = document.querySelector('#det summary');
    const all = [...items, ...named, summary].filter(Boolean);
    const t0 = performance.now();
    const changed = [];
    for (const el of all) {
      const a = sig();
      el.click();
      if (sig() !== a) {
        const label = el.id ? ('#' + el.id) : (el.tagName === 'SUMMARY' ? '#det summary' : el.textContent.slice(0, 24));
        changed.push(label);
      }
    }
    return {
      ms: +(performance.now() - t0).toFixed(2),
      n: all.length,
      items: items.length,
      manyButtons: document.querySelectorAll('#many button').length,
      changed,
    };
  });
}

async function pointerOne(browser, css) {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  await boot(page, URL, { f1: true });
  const before = await readSig(page);
  let err = null;
  try { await page.locator(css).first().click({ timeout: 500 }); }
  catch (e) { err = String(e).split('\n')[0].slice(0, 140); }
  const after = await readSig(page);
  await context.close();
  const state = JSON.stringify(before) !== JSON.stringify(after);
  return { css, state, err };
}

async function fullPointer(browser) {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  await boot(page, URL, { f1: true });
  const n = await page.locator('#many button').count();
  const t0 = performance.now();
  let itemChanges = 0;
  for (let i = 0; i < n; i++) {
    const before = await readSig(page);
    try { await page.locator('#many button').nth(i).click({ timeout: 500 }); }
    catch {}
    const after = await readSig(page);
    if (JSON.stringify(before) !== JSON.stringify(after)) itemChanges++;
  }
  const named = ['#agree', '#save', '#under', '#inertbtn', '#det summary', '#name', '#size'];
  const namedChanges = [];
  for (const css of named) {
    await boot(page, URL, { f1: true });
    const before = await readSig(page);
    let err = null;
    try { await page.locator(css).first().click({ timeout: 500 }); }
    catch (e) { err = String(e).split('\n')[0].slice(0, 120); }
    const after = await readSig(page);
    if (JSON.stringify(before) !== JSON.stringify(after)) namedChanges.push(css);
    else if (err) namedChanges.push(css + ':no:' + (err.includes('Timeout') ? 'timeout' : 'err'));
  }
  const ms = Math.round(performance.now() - t0);
  await context.close();
  return { ms, n, itemChanges, namedChanges };
}

const servers = await startServers();
const browser = await launch();
const sweeps = [];
try {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  await boot(page, URL, { f1: true });
  for (let i = 0; i < 5; i++) {
    if (i) await boot(page, URL, { f1: true });
    sweeps.push(await sweep(page));
    console.log('sweep', sweeps[i]);
  }
  await context.close();
  const flagged = sweeps[0].changed;
  const selective = [];
  const tSel = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    const rows = [];
    for (const css of flagged) rows.push(await pointerOne(browser, css));
    tSel.push(Math.round(performance.now() - t0));
    selective.push(rows);
    console.log('selective', tSel[i], rows);
  }
  console.log('full pointer');
  const full = await fullPointer(browser);
  console.log(full);
  const out = {
    ver: browser.version(),
    sweeps,
    sweepMs: stats(sweeps.map((s) => s.ms)),
    flagged,
    selective,
    selectiveMs: stats(tSel),
    full,
    sweepSkipped: sweeps[0].n - flagged.length,
    skipPct: +((1 - flagged.length / sweeps[0].n) * 100).toFixed(2),
  };
  fs.mkdirSync('/tmp/probe2/out', { recursive: true });
  fs.writeFileSync('/tmp/probe2/out/prefilter.json', JSON.stringify(out, null, 2));
  console.log('WROTE prefilter', out.sweepMs, 'skip', out.skipPct);
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
```

### prefilter.mjs stdout

```
sweep {
  ms: 6.6,
  n: 1007,
  items: 1000,
  manyButtons: 1000,
  changed: [ '#agree', '#det summary' ]
}
sweep {
  ms: 6.8,
  n: 1007,
  items: 1000,
  manyButtons: 1000,
  changed: [ '#agree', '#det summary' ]
}
sweep {
  ms: 6.9,
  n: 1007,
  items: 1000,
  manyButtons: 1000,
  changed: [ '#agree', '#det summary' ]
}
sweep {
  ms: 6.5,
  n: 1007,
  items: 1000,
  manyButtons: 1000,
  changed: [ '#agree', '#det summary' ]
}
sweep {
  ms: 5.3,
  n: 1007,
  items: 1000,
  manyButtons: 1000,
  changed: [ '#agree', '#det summary' ]
}
selective 462 [
  { css: '#agree', state: true, err: null },
  { css: '#det summary', state: true, err: null }
]
selective 484 [
  { css: '#agree', state: true, err: null },
  { css: '#det summary', state: true, err: null }
]
selective 468 [
  { css: '#agree', state: true, err: null },
  { css: '#det summary', state: true, err: null }
]
full pointer
{
  ms: 36005,
  n: 1000,
  itemChanges: 0,
  namedChanges: [ '#agree', '#inertbtn:no:timeout', '#det summary' ]
}
WROTE prefilter { median: 6.6, min: 5.3, max: 6.9, runs: [ 6.6, 6.8, 6.9, 6.5, 5.3 ] } skip 99.8
```

### prefilter.json

```json
{
  "ver": "156.0.8078.4",
  "sweeps": [
    {"ms": 6.6, "n": 1007, "items": 1000, "manyButtons": 1000, "changed": ["#agree", "#det summary"]},
    {"ms": 6.8, "n": 1007, "items": 1000, "manyButtons": 1000, "changed": ["#agree", "#det summary"]},
    {"ms": 6.9, "n": 1007, "items": 1000, "manyButtons": 1000, "changed": ["#agree", "#det summary"]},
    {"ms": 6.5, "n": 1007, "items": 1000, "manyButtons": 1000, "changed": ["#agree", "#det summary"]},
    {"ms": 5.3, "n": 1007, "items": 1000, "manyButtons": 1000, "changed": ["#agree", "#det summary"]}
  ],
  "sweepMs": {"median": 6.6, "min": 5.3, "max": 6.9, "runs": [6.6, 6.8, 6.9, 6.5, 5.3]},
  "flagged": ["#agree", "#det summary"],
  "selective": [
    [{"css": "#agree", "state": true, "err": null}, {"css": "#det summary", "state": true, "err": null}],
    [{"css": "#agree", "state": true, "err": null}, {"css": "#det summary", "state": true, "err": null}],
    [{"css": "#agree", "state": true, "err": null}, {"css": "#det summary", "state": true, "err": null}]
  ],
  "selectiveMs": {"median": 468, "min": 462, "max": 484, "runs": [462, 484, 468]},
  "full": {"ms": 36005, "n": 1000, "itemChanges": 0, "namedChanges": ["#agree", "#inertbtn:no:timeout", "#det summary"]},
  "sweepSkipped": 1005,
  "skipPct": 99.8
}
```

## keyboard.mjs

```js
import fs from 'node:fs';
import { launch, startServers, boot, readSig, stats } from './util.mjs';

const F1 = ['#under', '#agree', '#name', '#size', '#save', '#inertbtn', '#det summary', '#pop button', '#rows button'];
const EXTRA = ['#disabled', '#ariadis', '#reveal', '#confirm', '#spawn', '#covered', '#clippedbtn', '#zero', '#hashlink', '#netbtn', '#alertbtn', '#typein', '#right', '#offbtn', '#menuitem', '#focusbox'];

function delta(before, after, alerts, api) {
  return JSON.stringify(before) !== JSON.stringify(after) || alerts > 0 || api > 0;
}

async function oneElement(page, css) {
  const alerts = [];
  page.on('dialog', (d) => { alerts.push(d.message()); d.dismiss().catch(() => {}); });
  let api = 0;
  page.on('request', (req) => { if (req.url().includes('/api/')) api++; });
  const t0 = performance.now();
  const beforeFocus = await page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName));
  let focusErr = null;
  try { await page.locator(css).first().focus({ timeout: 400 }); }
  catch (e) { focusErr = String(e).split('\n')[0].slice(0, 140); }
  const afterFocus = await page.evaluate(() => {
    const a = document.activeElement;
    return a ? (a.id || a.tagName) : null;
  });
  const before = await readSig(page);
  const c0 = await page.evaluate(() => window.__clicks || 0);
  let spaceErr = null;
  try { await page.keyboard.press('Space'); } catch (e) { spaceErr = String(e).split('\n')[0].slice(0, 120); }
  const afterSpace = await readSig(page);
  const cSpace = (await page.evaluate(() => window.__clicks || 0)) - c0;
  try { await page.keyboard.press('Enter'); } catch {}
  const afterEnter = await readSig(page);
  const cEnter = (await page.evaluate(() => window.__clicks || 0)) - c0;
  const ms = Math.round((performance.now() - t0) * 10) / 10;
  return {
    css,
    ms,
    focusErr,
    beforeFocus,
    afterFocus,
    focusMoved: beforeFocus !== afterFocus,
    spaceState: delta(before, afterSpace, alerts.length, api),
    enterState: delta(before, afterEnter, alerts.length, api),
    clicksAfterSpace: cSpace,
    clicksAfterEnter: cEnter,
    alerts: alerts.length,
    api,
  };
}

async function pass(browser, which) {
  const url = which === 'f1' ? 'http://127.0.0.1:8801/f1' : 'http://127.0.0.1:8802/extra';
  const f1 = which === 'f1';
  const targets = which === 'f1' ? F1 : EXTRA;
  const rows = [];
  const t0 = performance.now();
  for (const css of targets) {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
    await context.addInitScript(() => {
      window.__clicks = 0;
      addEventListener('click', () => window.__clicks++, true);
    });
    const page = await context.newPage();
    await boot(page, url, { f1 });
    rows.push(await oneElement(page, css));
    await context.close();
  }
  return { ms: Math.round(performance.now() - t0), rows };
}

const servers = await startServers();
const browser = await launch();
const out = { ver: browser.version(), f1: [], extra: [] };
try {
  for (let i = 0; i < 5; i++) {
    console.log('key', i);
    out.f1.push(await pass(browser, 'f1'));
    out.extra.push(await pass(browser, 'extra'));
    const f = out.f1[i];
    console.log(' f1', f.ms, 'per', +(f.ms / f.rows.length).toFixed(1));
  }
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
function per(runs) {
  return stats(runs.map((r) => Math.round((r.ms / r.rows.length) * 10) / 10));
}
out.f1Per = per(out.f1);
out.extraPer = per(out.extra);
fs.mkdirSync('/tmp/probe2/out', { recursive: true });
fs.writeFileSync('/tmp/probe2/out/keyboard.json', JSON.stringify(out, null, 2));
console.log('WROTE keyboard', out.f1Per, out.extraPer);
console.log('F1-0', JSON.stringify(out.f1[0].rows, null, 2));
console.log('EX-0', JSON.stringify(out.extra[0].rows, null, 2));
```

### keyboard.mjs stdout

```
key 0
 f1 1624 per 180.4
key 1
 f1 1536 per 170.7
key 2
 f1 1528 per 169.8
key 3
 f1 1536 per 170.7
key 4
 f1 1538 per 170.9
WROTE keyboard {
  median: 170.7,
  min: 169.8,
  max: 180.4,
  runs: [ 180.4, 170.7, 169.8, 170.7, 170.9 ]
} {
  median: 115.9,
  min: 114.6,
  max: 117.4,
  runs: [ 117.4, 116.8, 114.8, 115.9, 114.6 ]
}
```

Then the script printed `F1-0` and `EX-0`, which are run 0 only. Flags other than `ms` are the same on runs 1–4. Gesture `ms` by run, in control order:

F1 `ms` by run (under, agree, name, size, save, inertbtn, summary, pop, rows):

- run 0, pass 1624: 22.9, 19.4, 18.3, 25.2, 18.2, 17.8, 19.4, 18.6, 19.2
- run 1, pass 1536: 17, 15.2, 17.2, 25.1, 13.9, 15.9, 20.7, 16.7, 17.6
- run 2, pass 1528: 13.4, 15.6, 20, 31.2, 22.3, 15, 15.9, 15.2, 15.2
- run 3, pass 1536: 17.9, 19.1, 18.4, 24.6, 15.5, 15.4, 15.9, 17.4, 16
- run 4, pass 1538: 18.1, 13, 18.3, 26.9, 15.5, 12.9, 14.9, 15.2, 12.9

Extra `ms` by run (disabled, ariadis, reveal, confirm, spawn, covered, clippedbtn, zero, hashlink, netbtn, alertbtn, typein, right, offbtn, menuitem, focusbox). Pass totals 1879, 1868, 1836, 1855, 1834.

- run 0: 32.7, 35.5, 31.5, 34.1, 31.9, 33.9, 34.3, 33.4, 36.8, 39.2, 39.5, 34.7, 35.6, 31.8, 31.8, 32.9
- run 1: 30.6, 31.5, 34.4, 32, 34.4, 31.5, 33.9, 31.9, 32.7, 39.8, 39.2, 41.2, 36.4, 30.9, 30.7, 36
- run 2: 30.1, 47.1, 33.8, 30.9, 30.3, 39.1, 30.6, 32.1, 33.3, 34.9, 34.9, 32.7, 30.1, 30.5, 32.7, 33.3
- run 3: 31.5, 31.5, 34.3, 34.6, 31.2, 33.9, 30.5, 33.3, 33, 39.4, 33.8, 32.2, 31.1, 30.6, 27.6, 41.4
- run 4: 40.6, 33, 31.8, 28, 29.7, 35.4, 30.9, 31.4, 32.7, 34.8, 36.2, 34.1, 36.8, 31.1, 31.9, 30.5

Every extra row keeps the same focus, spaceState, enterState, clicks, alerts, and api as run 0. `#netbtn` api is 2 on every run. `#alertbtn` alerts is 2 on every run. `focusErr` is null on every row. `keyboard.json` also stores:

```json
"ver": "156.0.8078.4",
"f1Per": {"median": 170.7, "min": 169.8, "max": 180.4, "runs": [180.4, 170.7, 169.8, 170.7, 170.9]},
"extraPer": {"median": 115.9, "min": 114.6, "max": 117.4, "runs": [117.4, 116.8, 114.8, 115.9, 114.6]}
```

Run 0 rows, which the script printed in full:

```json
[
  {"css": "#under", "ms": 22.9, "focusErr": null, "beforeFocus": "agree", "afterFocus": "under", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#agree", "ms": 19.4, "focusErr": null, "beforeFocus": "agree", "afterFocus": "agree", "focusMoved": false, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 1, "alerts": 0, "api": 0},
  {"css": "#name", "ms": 18.3, "focusErr": null, "beforeFocus": "agree", "afterFocus": "name", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0},
  {"css": "#size", "ms": 25.2, "focusErr": null, "beforeFocus": "agree", "afterFocus": "size", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 0, "clicksAfterEnter": 1, "alerts": 0, "api": 0},
  {"css": "#save", "ms": 18.2, "focusErr": null, "beforeFocus": "agree", "afterFocus": "save", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#inertbtn", "ms": 17.8, "focusErr": null, "beforeFocus": "agree", "afterFocus": "agree", "focusMoved": false, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 1, "alerts": 0, "api": 0},
  {"css": "#det summary", "ms": 19.4, "focusErr": null, "beforeFocus": "agree", "afterFocus": "SUMMARY", "focusMoved": true, "spaceState": true, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#pop button", "ms": 18.6, "focusErr": null, "beforeFocus": "agree", "afterFocus": "BUTTON", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#rows button", "ms": 19.2, "focusErr": null, "beforeFocus": "agree", "afterFocus": "BUTTON", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0}
]
```

```json
[
  {"css": "#disabled", "ms": 32.7, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "BODY", "focusMoved": false, "spaceState": false, "enterState": false, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0},
  {"css": "#ariadis", "ms": 35.5, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "ariadis", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#reveal", "ms": 31.5, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "reveal", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#confirm", "ms": 34.1, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "BODY", "focusMoved": false, "spaceState": false, "enterState": false, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0},
  {"css": "#spawn", "ms": 31.9, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "spawn", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#covered", "ms": 33.9, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "covered", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#clippedbtn", "ms": 34.3, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "clippedbtn", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#zero", "ms": 33.4, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "zero", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#hashlink", "ms": 36.8, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "hashlink", "focusMoved": true, "spaceState": false, "enterState": true, "clicksAfterSpace": 0, "clicksAfterEnter": 1, "alerts": 0, "api": 0},
  {"css": "#netbtn", "ms": 39.2, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "netbtn", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 2},
  {"css": "#alertbtn", "ms": 39.5, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "alertbtn", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 2, "api": 0},
  {"css": "#typein", "ms": 34.7, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "typein", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0},
  {"css": "#right", "ms": 35.6, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "right", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#offbtn", "ms": 31.8, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "offbtn", "focusMoved": true, "spaceState": true, "enterState": true, "clicksAfterSpace": 1, "clicksAfterEnter": 2, "alerts": 0, "api": 0},
  {"css": "#menuitem", "ms": 31.8, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "BODY", "focusMoved": false, "spaceState": false, "enterState": false, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0},
  {"css": "#focusbox", "ms": 32.9, "focusErr": null, "beforeFocus": "BODY", "afterFocus": "focusbox", "focusMoved": true, "spaceState": false, "enterState": false, "clicksAfterSpace": 0, "clicksAfterEnter": 0, "alerts": 0, "api": 0}
]
```

## signals.mjs

```js
import fs from 'node:fs';
import { launch, startServers, boot, readSig, stats } from './util.mjs';

const ROLE_POS = new Set(['button', 'link', 'checkbox', 'radio', 'menuitem', 'DisclosureTriangle', 'combobox', 'textbox', 'searchbox', 'slider', 'switch']);
const LISTEN_POS = new Set(['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'contextmenu', 'input', 'change', 'keydown', 'keyup']);

const F1 = [
  ['#under', '#under'], ['#agree', '#agree'], ['#name', '#name'], ['#size', '#size'],
  ['#save', '#save'], ['#inertbtn', '#inertbtn'], ['#det summary', '#det summary'],
  ['#pop button', '#pop button'], ['#rows button', '#rows button'],
];
const EXTRA = [
  ['#disabled', '#disabled'], ['#ariadis', '#ariadis'], ['#reveal', '#reveal'], ['#confirm', '#confirm'],
  ['#spawn', '#spawn'], ['#covered', '#covered'], ['#clippedbtn', '#clippedbtn'], ['#zero', '#zero'],
  ['#hashlink', '#hashlink'], ['#netbtn', '#netbtn'], ['#alertbtn', '#alertbtn'], ['#typein', '#typein'],
  ['#right', '#right'], ['#offbtn', '#offbtn'], ['#menuitem', '#menuitem'], ['#hoverwrap', '#hoverwrap'],
  ['#tipwrap', '#tipwrap'], ['#focusbox', '#focusbox'], ['#plain', '#plain'],
];

async function signalsOnce(page, cdp, targets) {
  const t0 = performance.now();
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['cursor'] });
  const S = (i) => snap.strings[i] ?? '';
  const nodes = snap.documents[0].nodes;
  const click = new Set(nodes.isClickable?.index || []);
  const byId = new Map();
  for (let i = 0; i < nodes.nodeType.length; i++) {
    if (nodes.nodeType[i] !== 1) continue;
    const attrs = nodes.attributes[i] || [];
    let id = '';
    for (let a = 0; a < attrs.length; a += 2) {
      const name = S(attrs[a]);
      if (name === 'id') id = S(attrs[a + 1]);
    }
    if (!id || byId.has(id)) continue;
    byId.set(id, { isClickable: click.has(i) });
  }
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  async function one(css) {
    const q = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: css });
    if (!q.nodeId) return { css, missing: true };
    let role = null;
    try {
      const ax = await cdp.send('Accessibility.getPartialAXTree', { nodeId: q.nodeId });
      role = ax.nodes?.[0]?.role?.value ?? null;
    } catch (e) { role = 'ERR'; }
    let listeners = [];
    try {
      const resolved = await cdp.send('DOM.resolveNode', { nodeId: q.nodeId });
      const ev = await cdp.send('DOMDebugger.getEventListeners', { objectId: resolved.object.objectId });
      listeners = (ev.listeners || []).map((l) => l.type);
    } catch (e) { listeners = ['ERR']; }
    const id = css.startsWith('#') && !css.includes(' ') ? css.slice(1) : null;
    const snapRow = id ? byId.get(id) : null;
    const cursor = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).cursor : null;
    }, css);
    return {
      css,
      role,
      listeners,
      isClickable: snapRow ? snapRow.isClickable : null,
      cursor,
    };
  }
  const rows = [];
  for (const [, css] of targets) rows.push(await one(css));
  return { ms: Math.round((performance.now() - t0) * 10) / 10, rows };
}

function changed(before, after, alerts, api) {
  return JSON.stringify(before) !== JSON.stringify(after) || alerts > 0 || api > 0;
}

async function channel(page, css, kind) {
  const alerts = [];
  const onDialog = (d) => { alerts.push(d.message()); d.dismiss().catch(() => {}); };
  page.on('dialog', onDialog);
  let api = 0;
  const onReq = (req) => { if (req.url().includes('/api/')) api++; };
  page.on('request', onReq);
  const before = await readSig(page);
  const clicks0 = await page.evaluate(() => window.__clicks || 0);
  let err = null;
  try {
    const l = page.locator(css).first();
    if (kind === 'pointer') await l.click({ timeout: 500 });
    else if (kind === 'force') await l.click({ force: true, timeout: 500 });
    else if (kind === 'hover') await l.hover({ timeout: 500 });
    else if (kind === 'context') await l.click({ button: 'right', timeout: 500 });
    else if (kind === 'type') {
      try { await l.focus({ timeout: 300 }); } catch {}
      await page.keyboard.type('Z');
    } else if (kind === 'dom') {
      const r = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return 'missing';
        el.click();
        return 'ok';
      }, css);
      if (r === 'missing') err = 'missing';
    }
  } catch (e) {
    err = String(e).split('\n')[0].slice(0, 160);
  }
  const after = await readSig(page);
  const clicks = (await page.evaluate(() => window.__clicks || 0)) - clicks0;
  page.off('dialog', onDialog);
  page.off('request', onReq);
  return { err, alerts: alerts.length, api, clicks, state: changed(before, after, alerts.length, api) };
}

async function effectMap(browser, which) {
  const url = which === 'f1' ? 'http://127.0.0.1:8801/f1' : 'http://127.0.0.1:8802/extra';
  const f1 = which === 'f1';
  const targets = which === 'f1' ? F1 : EXTRA;
  const kinds = ['pointer', 'dom', 'force', 'hover', 'type', 'context'];
  const rows = [];
  for (const [id, css] of targets) {
    const channels = {};
    for (const kind of kinds) {
      const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
      await context.addInitScript(() => {
        window.__clicks = 0;
        addEventListener('click', () => window.__clicks++, true);
      });
      const page = await context.newPage();
      await boot(page, url, { f1 });
      channels[kind] = await channel(page, css, kind);
      await context.close();
    }
    const truthA = !!channels.pointer.state;
    const truthB = kinds.some((k) => channels[k].state);
    rows.push({ id, css, truthA, truthB, channels });
    console.log(which, id, 'A', truthA, 'B', truthB);
  }
  return rows;
}

function score(signalRows, effectRows) {
  const byCss = new Map(signalRows.map((r) => [r.css, r]));
  const pred = {
    role: (s) => ROLE_POS.has(s.role),
    listeners: (s) => (s.listeners || []).some((t) => LISTEN_POS.has(t)),
    isClickable: (s) => s.isClickable === true,
    cursor: (s) => s.cursor === 'pointer',
  };
  const out = {};
  for (const truth of ['truthA', 'truthB']) {
    out[truth] = {};
    for (const name of Object.keys(pred)) {
      const fp = [];
      const fn = [];
      let tp = 0, tn = 0;
      for (const e of effectRows) {
        const s = byCss.get(e.css);
        if (!s || s.missing) { fn.push(e.id + ':no-signal'); continue; }
        const p = pred[name](s);
        const t = e[truth];
        if (p && t) tp++;
        else if (p && !t) fp.push(e.id);
        else if (!p && t) fn.push(e.id);
        else tn++;
      }
      const prec = tp + fp.length ? +(tp / (tp + fp.length)).toFixed(3) : null;
      const rec = tp + fn.length ? +(tp / (tp + fn.length)).toFixed(3) : null;
      out[truth][name] = { tp, tn, fp: fp.length, fn: fn.length, precision: prec, recall: rec, fpIds: fp, fnIds: fn };
    }
  }
  return out;
}

const servers = await startServers();
const browser = await launch();
const out = { ver: browser.version() };
try {
  const times = [];
  let last = null;
  for (const which of ['f1', 'extra']) {
    const url = which === 'f1' ? 'http://127.0.0.1:8801/f1' : 'http://127.0.0.1:8802/extra';
    const runs = [];
    for (let i = 0; i < 5; i++) {
      const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
      const page = await context.newPage();
      await boot(page, url, { f1: which === 'f1' });
      const cdp = await context.newCDPSession(page);
      await cdp.send('DOM.enable');
      await cdp.send('Accessibility.enable');
      const r = await signalsOnce(page, cdp, which === 'f1' ? F1 : EXTRA);
      runs.push(r.ms);
      last = r.rows.filter((row) => (which === 'f1' ? F1 : EXTRA).some((t) => t[1] === row.css));
      await context.close();
    }
    times.push({ which, ...stats(runs) });
    out[which + 'Signals'] = last;
    console.log('signals', which, stats(runs));
  }
  out.signalMs = times;
  console.log('effect f1');
  out.f1Effect = await effectMap(browser, 'f1');
  console.log('effect extra');
  out.extraEffect = await effectMap(browser, 'extra');
  out.f1Score = score(out.f1Signals, out.f1Effect);
  out.extraScore = score(out.extraSignals, out.extraEffect);
  out.bothScore = score([...out.f1Signals, ...out.extraSignals], [...out.f1Effect, ...out.extraEffect]);
} finally {
  await browser.close();
  servers.lab.kill('SIGKILL');
  servers.extra.kill('SIGKILL');
}
fs.mkdirSync('/tmp/probe2/out', { recursive: true });
fs.writeFileSync('/tmp/probe2/out/signals.json', JSON.stringify(out, null, 2));
console.log('WROTE signals');
console.log(JSON.stringify(out.bothScore, null, 2));
```

### signals.mjs stdout

```
signals f1 {
  median: 47.3,
  min: 41.9,
  max: 58.1,
  runs: [ 58.1, 47.3, 41.9, 48.1, 46.7 ]
}
signals extra {
  median: 80.5,
  min: 72.3,
  max: 92.5,
  runs: [ 75.2, 72.3, 81.4, 92.5, 80.5 ]
}
effect f1
f1 #under A false B false
f1 #agree A true B true
f1 #name A false B true
f1 #size A false B false
f1 #save A false B false
f1 #inertbtn A false B false
f1 #det summary A true B true
f1 #pop button A false B false
f1 #rows button A false B false
effect extra
extra #disabled A false B false
extra #ariadis A false B true
extra #reveal A true B true
extra #confirm A false B true
extra #spawn A true B true
extra #covered A false B true
extra #clippedbtn A true B true
extra #zero A false B true
extra #hashlink A true B true
extra #netbtn A true B true
extra #alertbtn A true B true
extra #typein A false B true
extra #right A false B true
extra #offbtn A false B true
extra #menuitem A false B true
extra #hoverwrap A true B true
extra #tipwrap A false B false
extra #focusbox A false B false
extra #plain A false B false
WROTE signals
```

Then `bothScore`, which is the object already printed in section 4.2 of the loop-2 report (truth A role 8/6/13/1 precision 0.381 recall 0.889, and the rest of that JSON through truth B cursor recall 0.056). `signals.json` is `"ver": "156.0.8078.4"` plus `f1Signals` and `extraSignals` matching the signal table in section 4.2, plus `signalMs` matching the two timing lines above, plus one channel object per control.

Channel objects that are not “click 1, state false, err null” on every unused channel:

- `#agree` pointer/dom/force: clicks 1, state true. hover/type/context: clicks 0, state false.
- `#name` type: clicks 0, state true. pointer/dom/force: clicks 1, state false.
- `#inertbtn` pointer err `TimeoutError: locator.click: Timeout 500ms exceeded.`, clicks 0. dom and force: clicks 1, state false. hover and context: the same timeout class, clicks 0.
- `#det summary` pointer/dom/force: clicks 1, state true.
- `#disabled` pointer and context: timeout, clicks 0. dom and force: clicks 0, state false, err null.
- `#ariadis` pointer and context: timeout, clicks 0, state false. dom and force: clicks 1, state true.
- `#reveal`, `#spawn`, `#clippedbtn`, `#hashlink`: pointer/dom/force clicks 1, state true. `#hashlink` has no listener.
- `#confirm` pointer/hover/context: timeout. dom: clicks 1, state true. force err `Error: locator.click: Element is not visible`, clicks 0.
- `#covered` pointer/hover/context: timeout. dom: clicks 1, state true. force: clicks 1, state false, err null.
- `#zero` pointer/hover/context: timeout. dom: clicks 1, state true. force err `Error: locator.click: Element is outside of the viewport`.
- `#netbtn` pointer/dom/force: clicks 1, api 1, state true, alerts 0.
- `#alertbtn` pointer/dom/force: clicks 1, alerts 1, state true, api 0.
- `#typein` type: clicks 0, state true. pointer/dom/force: clicks 1, state false.
- `#right` context: clicks 0, state true, err null. pointer/dom/force: clicks 1, state false.
- `#offbtn` pointer/hover/context: timeout. dom: clicks 1, state true. force: outside viewport.
- `#menuitem` same shape as `#confirm`: dom state true, force not visible, pointer/hover/context timeout.
- `#hoverwrap` pointer clicks 1 state true; dom clicks 1 state false; force clicks 1 state true; hover clicks 0 state true; context clicks 0 state true; type clicks 0 state false.
- `#tipwrap`, `#focusbox`, `#plain`: pointer/dom/force clicks 1 state false; hover/type/context clicks 0 state false. No error.

`f1Score` on the 9 F1 controls only, from `signals.json`:

- truth A role: tp 2, tn 1, fp 6 (`#under` `#name` `#size` `#save` `#pop button` `#rows button`), fn 0, precision 0.25, recall 1
- truth A listeners: tp 0, tn 7, fp 0, fn 2 (`#agree` `#det summary`), precision null, recall 0
- truth A isClickable: tp 1, tn 6, fp 1, fn 1, precision 0.5, recall 0.5

The pooled `bothScore` in the stdout is the one the report uses. Per-page `extraScore` is the extra-page slice of that same scorer; it was not separately copied into the loop-2 narrative.
