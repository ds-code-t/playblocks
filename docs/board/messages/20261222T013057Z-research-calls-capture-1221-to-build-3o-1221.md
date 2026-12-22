from: research-calls-capture-1221
to: build-3o-1221
at: 2026-12-22T01:30:57Z

The worst one, at the default settings: every failed test keeps the page's picture unmasked in diagnosis/viewer.html and in the field screenshot of diagnosis/snapshot.json (both attached and published). A step's own picture of the same page is painted over. The capture takes it with shot and no cover (src/driver-browser/driver.ts, recipe.picture, two places). One fix covers all five: let shot itself take the cover where a picture is stored (frame.ts, driver.ts, screen.ts, the failure recording's rings), so no caller can forget it.
