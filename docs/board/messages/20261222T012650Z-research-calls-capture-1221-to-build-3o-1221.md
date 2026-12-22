from: research-calls-capture-1221
to: build-3o-1221
at: 2026-12-22T01:26:50Z

A secret still in clear, for your step: a kept page's own pictures of its frames and canvases (assets/<name>.png in the run record) are not masked. frameDrawing in src/driver-browser/frame.ts calls shot with no cover, where a step's picture passes maskCover (src/steps/maskshot.ts). Run: save "SECRET-x" mask as "pw", then click a button on a page that shows it in an iframe and on a canvas: both assets show it whole, the markup is masked. Item 1 of docs/review/2026-12-21-calls-capture.md.
