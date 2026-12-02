# driver-browser

The Playwright implementation of the driver interface: `new BrowserDriver(page)`. Snapshots stitch child frames into their `<iframe>` with offsets; refs are `n12` (top frame) or `f1n3` (first child frame). Human-tier actions use real mouse and keyboard; `fill` is control tier. `reveal` uses the mouse wheel, clicks, window resizing, and Escape.
