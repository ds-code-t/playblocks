# Unusual and OS-automatic modes (research, call 14)

Dan, 2026-12-06 01:47 (locked): research the modes a page or app can be shown in that the operating system or the user switches on, and how PlayBlocks can try each one. Research only; the agent operations `resize`, `device` and `variants` are the first pieces built.

## What a page can react to

A page reacts only to what its style sheets or scripts ask about. So the first step is always the same: read the page's own list of conditions (`variants`, built: DevTools `CSS.getMediaQueries`, read from outside), and try exactly those. A mode the page never asks about cannot change it.

| Mode | How the page sees it | How PlayBlocks can try it | State |
| --- | --- | --- | --- |
| Window width and height | `min-width`, `max-width`, range syntax | resize; both edges of each width the page uses | built (`resize`, `variants --try`) |
| Phone, tablet, desktop | size, touch, mobile flag, user agent | `device phone|tablet|desktop` or any Playwright device | built (`device`) |
| Portrait, landscape | `orientation` | a swapped viewport | built (`variants`) |
| Touch, no hover | `pointer`, `hover`, `any-pointer` | DevTools touch emulation and media features | built (`variants`) |
| Dark and light | `prefers-color-scheme` | emulated media feature (Playwright `colorScheme`) | built (`variants`) |
| Reduced motion | `prefers-reduced-motion` | emulated media feature | built (`variants`) |
| More or less contrast | `prefers-contrast` | emulated media feature (Playwright `contrast` since 1.50) | built (`variants`) |
| High contrast (Windows) | `forced-colors: active` | emulated media feature (Playwright `forcedColors`) | built (`variants`) |
| Reduced transparency | `prefers-reduced-transparency` | emulated media feature (Chromium) | built (`variants`) |
| Print | `@media print` | emulated media type | built (`variants`) |
| Text scaling and zoom | rem and em sizes grow; layouts reflow | a larger default font size, or a page zoom (device scale) | to build: a `zoom` variant (200% is the WCAG reflow check) |
| Right to left | `dir="rtl"`, `:dir()`, logical properties | a locale that reads right to left, or `dir` on the copy | to build: on the copy only (changing the live page is intrusive) |
| Foldables | `horizontal-viewport-segments`, `vertical-viewport-segments`, `device-posture` | Chromium's DevTools foldable devices; not a plain media feature | listed by `variants`; trying them waits for a DevTools path |
| TV and other inputs | `pointer: coarse`, large viewports, `hover: none` | covered by touch and size variants | covered |
| OS version differences | user agent, client hints | device identities (user agent and client hints) | partly: `device` sets the user agent; client hints to build |

Sources: [Playwright emulation](https://playwright.dev/docs/emulation), [Playwright test options (contrast, forced colours, reduced motion)](https://playwright.dev/docs/api/class-testoptions), [Chrome DevTools: emulate CSS media features](https://developer.chrome.com/docs/devtools/rendering/emulate-css), [MDN: Viewport Segments API](https://developer.mozilla.org/docs/Web/API/Viewport_segments_API), [Chrome: foldable APIs](https://developer.chrome.com/blog/foldable-apis-ot).

## Desktop apps

- **Windows high contrast and dark mode** change every app's colours. They are system settings, so trying them changes the whole machine; only on a machine the test owns (a VDI), and never by default (principle 19). UI Automation reports the same tree either way; only pixels change, so the pixel and OCR sources are the ones that notice.
- **Text scaling (Windows "Make text bigger", macOS larger text)** changes layout and can push controls off screen. The composite already measures what is on screen, so a run on a scaled machine shows the difference. The DPI note (G29) applies.
- **Screen readers** do not change rendering and need no simulation (Dan, call 14).

## Recommendations for Dan

1. Add a `zoom` variant (200% text) to `variants`, since reflow at 200% is a standard accessibility check and needs no change to the page.
2. Right to left on the copy only: the complete copy with `dir="rtl"` set, viewed with the other-sizes view.
3. Desktop modes stay machine settings: a VDI profile can say "high contrast", and the remote-machines work (separate research) can pick such a machine.
