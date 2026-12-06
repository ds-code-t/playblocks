**Short plan**

Four questions that matter most (Linux only; no Windows/macOS here):

1. What does an AT-SPI walk via Cache.GetItems actually return and cost on a native GTK/Qt app versus Chromium/Electron hosting F1? Expect roles, names and basic bounds for native widgets; incomplete or empty for canvas/closed-shadow/ink; roughly 0.5–2 ms per element on a few hundred nodes. Surprise: if GetItems is sub-100 ms for 1 000 nodes or surfaces Chromium’s full AX tree cleanly.

2. Can we capture a window’s pixels (native or Chromium) while it stays behind others, using Xvfb or portal methods, without focus or resize events? Expect Xvfb + xwd/scrot works for both; portals may require consent or fail headless. Surprise: GPU-composited Chromium content captures cleanly off-screen, or capture fires page-visible events.

3. Does an Electron (or WebView2-style) debugging port give CDP-equivalent DOMSnapshot/AX/hit-test data for F1 with zero page-side calls? Expect yes, same as browser CDP. Surprise: if the port is blocked or the tree collapses differently than headed Chrome.

4. Which desktop sources miss the things DOMSnapshot + OCR already catch (canvas text, white-on-white, virtual-list length, closed shadow)? Expect AT-SPI misses ink and hidden text; capture + OCR recovers them at known ~125–210 ms cost.

Everything below is IDEA for Build to turn into RAN. No numbers invented.

```
BUILD BRIEF
Session 7 – Desktop Explorer (Linux only). Personality: systems programmer.
Environment note: this machine is Linux. For Windows and macOS write one line each: "not run: no <OS>". Use Xvfb if no real display; record exactly what you did. Fixtures: F4 (tiny GTK or Qt app + Electron with F1 inside) and F1/F2 as needed. Measure wall-clock median of 5 runs + min/max. Install observer before load where relevant. Tag every claim. Tier every technique. Licence of any library. You may go beyond this list.

1. AT-SPI Cache.GetItems cost and completeness on native GTK app (F4).
   Question: How many nodes, what fields (role, name, bounds, states), and wall-clock for a full walk of a tiny GTK app that has button, text box, list and dialog?
   Fixture: F4 GTK (or Qt) app you build. Variant: dialog open and closed.
   Method: python3 with python-atspi (or gi.repository.Atspi). Start app under Xvfb. Get root, then Cache.GetItems or recursive walk. Time the call. Dump role/name/bounds for the four widgets. Observer if the app is browser-like.
   Measure: median/min/max ms (5 runs), node count, which fields present, what is missing (canvas, ink, etc.).
   Stuck: walk returns the four widgets with correct roles/names in < 50 ms. Failed: empty tree, crash, or > 500 ms.
   Tier: out. Page notices: none (external bus). Licence: python-atspi is LGPL (research-only); prefer pure DBus if possible.

2. Same AT-SPI walk on Electron hosting F1.
   Question: Does AT-SPI see Chromium’s accessibility tree for F1 (sticky header, canvas, closed shadow, virtual list, modal, etc.) and at what cost?
   Fixture: F4 Electron app loading F1. Variant: modal open.
   Method: Launch Electron with --remote-debugging-port and accessibility enabled if needed. Walk AT-SPI as in 1. Compare node count and fields to known DOMSnapshot results from shared block.
   Measure: median/min/max ms, nodes returned, which F1 elements appear (canvas text? closed shadow? virtual length?).
   Stuck: sees native chrome + some web content roles. Failed: only browser chrome or empty.
   Tier: out. Notices: none. Licence: same as 1.

3. Off-screen window capture without focus (Xvfb + xwd or similar) for native and Electron.
   Question: Can we grab a correct screenshot of a window that is not focused / is covered, and does Chromium GPU content appear?
   Fixture: F4 GTK and F4 Electron (F1). Variant: window behind another.
   Method: Xvfb :99, start apps, use xwd -id or import/scrot with window id, or ffmpeg x11grab on the window. Do not raise window. Time capture. Check pixels for button text and (for Electron) canvas words. Run observer on Electron page.
   Measure: median/min/max ms (5), pixel correctness (manual or diff), events fired.
   Stuck: clean image of content, no focus/resize events. Failed: black/blank, or events fired.
   Tier: out. Notices: possibly none. Licence: xwd/ImageMagick MIT/Apache-compatible.

4. Electron remote debugging port → CDP DOMSnapshot + Accessibility.getFullAXTree on F1.
   Question: Does the debugging port give the same DevTools capture we already know, with zero page-visible calls?
   Fixture: F4 Electron + F1.
   Method: Launch with --remote-debugging-port=9222. Connect via Playwright or chrome-remote-interface / CDP. Call DOMSnapshot.captureSnapshot and Accessibility.getFullAXTree. Time. Install page observer.
   Measure: median/min/max ms, node counts, observer events (should be 0).
   Stuck: matches prior Chromium numbers, 0 page events. Failed: connection refused or events > 0.
   Tier: out (external port). Notices: none if done correctly. Licence: Playwright Apache-2.0 (shippable).

5. (Creative) Hit-test via AT-SPI or xdotool without mouse move that the page sees.
   Question: Can we query “what is at point (x,y)” externally and does the page notice?
   Fixture: F4 Electron F1 or GTK.
   Method: AT-SPI component.GetExtents / Atspi.Component or xdotool getmouselocation + window query, or pure XQueryPointer. Do not move real pointer if possible. Time 100 queries. Observer.
   Measure: median ms per query, correctness vs known, events.
   Stuck: correct top element, 0 events. Failed: needs focus or fires motion.
   Tier: out. Licence: xdotool GPL (research-only).

6. (Creative) Window class / WM hints / _NET_WM properties as cheap role hints, plus /proc/<pid>/status for process identity.
   Question: Do X11 properties give usable role/name hints faster than AT-SPI for the same windows?
   Fixture: F4 GTK and Electron.
   Method: xprop -id <wid> or python-xlib. Extract WM_CLASS, WM_NAME, _NET_WM_PID, etc. Time. Compare to AT-SPI roles.
   Measure: median ms, which hints present.
   Stuck: class and title match widgets in < 5 ms. Failed: empty.
   Tier: out. Notices: none. Licence: python-xlib LGPL or pure Xlib.

7. (Off-list creative) Does AT-SPI Cache.GetItems see the virtual-list length or only drawn rows? Cross-check with the REST response already known.
   Fixture: F1 virtual list inside Electron.
   Method: Walk AT-SPI, count list items. Compare to Network domain recorded length (200).
   Measure: item count returned vs 200.
   Stuck: reports only drawn (~8). Failed: reports 200 or crashes.
   Tier: out.

8. (Off-list creative) ScreenCaptureKit-equivalent on Linux? Try pipewire/portal screenshot of a specific window id without user prompt if possible; fall back to grim/slurp if Wayland.
   Question: Any portal path that captures one window off-screen?
   Fixture: Electron F1.
   Method: xdg-desktop-portal or pipewire tools. Time and check events.
   Measure: success/fail, ms, events.
   Stuck: image without prompt. Failed: permission dialog or blank (record the error).
   Tier: out. Licence: portal tools vary; note them.

Start with 1–4 (cheapest, highest signal). Record exact OS, Xvfb yes/no, package versions, headless/headed. Paste real output. Failures with error text are results. For Windows/macOS: one line each “not run: no <OS>”.
```

Build may expand or reorder. After results I will merge into the required `docs/research/grok-round3-desktop.md` format.