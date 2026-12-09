# Build 2026-12-09: the test pages and the desktop (G149, G150, G153, G154)

Built by a background builder under the board claim `build-2026-12-09` (chat `planning-1206b`), from `docs/design.md`, "batch 11" (G149, G150) and "batch 13" (G153, G154), after Dan's go-ahead of 02:58 (`docs/review/judgment-calls-2026-12-09.md`). The uncommitted pages from the build Dan stopped on 2026-12-07 were reviewed, finished, tested and committed here.

**Not built, or built in part (read first):**

- **G153 and G154 are attended.** This machine is Linux: the desktop ordinals are tested on recorded snapshots and a drawn picture, and the overlay with the PowerShell side mocked (as the existing driver tests do). Neither has run on Windows. To check on Casita: `examples/consumer/tests/45-windows-apps.spec.ts` (the test app's new "Red buttons" tab), and the overlay by hand (`npx playblocks session start --app ...`, `guide.mode overlay`, `guide.place`, `ask`): it should stay on top of the app, let clicks through, never take the focus, follow the window when it moves, hide when it is minimized, and go away with `guide.clear` or `session stop`. The helper's C# has never been compiled by Windows PowerShell 5.1; a compile error turns only the overlay off (`$OverlayOk`), with its message in the error.
- **G154, only `guide.place`, `guide.clear` and `ask` draw on a desktop.** `guide.walkthrough`, `point`, `demo` and `record` stay browser-only: the overlay lets every click through, so nothing on it can be clicked (see call 13).
- **G154, the Mac and Linux helpers draw no overlay** (`E_UNSUPPORTED`; the chat window guides there).
- **G152 was not built** (attended on Casita, as the scope said).
- Colour words in steps (`the 2nd red Button`) are not in the grammar (another builder's area); G153 is written with the picture operand, `the 2nd Button where "paint~#d32f2f>40%"`, and counts the same way once the grammar reads colour words into it.

## What was built

| Gap | What | Where | Commit |
| --- | --- | --- | --- |
| G149 | sixteen platform test pages, written from scratch with generic names, all carrying one shared element and state list (14 steps); the coverage table with a "why each miss" list | `scripts/fixtures/platforms/<page>/index.html`, `scripts/fixtures/platforms/steps.json`, `scripts/platform-coverage.ts`, `docs/regression/platform-coverage.md` | e0861b3 |
| G150 | eighteen everyday kinds of page with their own steps, in the same table | `scripts/fixtures/everyday/<kind>/` | e0861b3 |
| G149, G150 | checks: every page from scratch (no external resources, no logos, no product names in the words, titles, comments or font names), every shared step marked on every page; e2e on three platform pages and every everyday page with its known misses | `scripts/platform-pages.test.ts`, `src/steps/platforms.e2e.ts` | e0861b3 |
| G153 | desktop ordinals (`the 1st`, `the 2nd`, `the last`, `every`) count the drawn boxes in reading order, plain and picture operands alike; the test app's "Red buttons" tab (five red buttons and a grey one, added in a scrambled order) | `src/steps/ondriver.ts` (`inReadingOrder`, `targetQuery`, `locateOn`), `src/steps/ordinals.test.ts`, `examples/consumer/winapp/TestApp.cs`, `examples/consumer/tests/45-windows-apps.spec.ts` | 74c01cf |
| G154 | overlays on desktop apps: `Driver.overlay(items)`; the Windows helper's see-through, always-on-top, click-through window that never takes the focus and follows the app; the setting `desktopGuide` (`chat window`, the default, or `overlay`); the operation `guide.mode` (per session); `guide.place`, `guide.clear` and question cards drawn on a desktop session in overlay mode | `src/driver/types.ts`, `src/driver-windows/{backend,driver,powershell}.ts`, `src/steps/settings.ts`, `src/workbench/collab.ts` (`desktopMode`, `setDesktopMode`, `drawDesktop`), `src/workbench/ops.ts` (`guideMode`), `src/workbench/desktopoverlay.test.ts`, `src/driver-windows/windows.test.ts`, `guide/workbench.md` | d864f8e |

## Dan's rules for the pages: what was checked

Every page and its steps were read through for Dan's rules (no logos, branding, trademarks or copied markup; nothing company-specific in coverage reports):

- **Names.** The platform pages' folders were named after the platforms; they are now named after what they look like, and the coverage table's columns with them: `automation-ids`, `blog-admin`, `canvas-app`, `case-work`, `classic-desktop`, `cms-admin`, `component-zoo`, `enterprise-suite`, `erp-record`, `grid-zoo`, `issue-tracker`, `main-frame-form`, `model-driven-form`, `object-page`, `record-page`, `web-components`. Each page's own comment says which structure it imitates in neutral words.
- **Words.** No product name in any page's visible words, title, comments or font names. Fixed: one page title named a design system, two icon-font names were product-derived, one comment named four component libraries. `scripts/platform-pages.test.ts` now checks titles, comments and font names too.
- **Colours.** Several pages used real products' exact colours (error reds and success greens). Every six-digit colour on every page was shifted by a small fixed amount (red −7, green +6, blue −5), so none is a product's exact value while the hue (and the severity clue it gives) stays.
- **Markup.** Nothing is copied: every page is a few lines of hand-written HTML. What the pages imitate is the structure and the markers the built-in profiles look for (class prefixes, `data-` attributes, a frame's id or name), with neutral content: "Order 1002", "Ada", "Spain".
- **No external resources, no logos, no images of products.**

## Judgment calls (what, why, how to undo)

1. **G149, generic page names** instead of the platform names `docs/design.md` gives the folders (`scripts/fixtures/platforms/<platform>/`), because Dan's rule says nothing company-specific in coverage reports and the table's columns are the folder names. The order of the design's list maps to: case-work, record-page, main-frame-form, blog-admin, model-driven-form, object-page, automation-ids, enterprise-suite, grid-zoo, component-zoo, web-components, issue-tracker, erp-record, cms-admin, classic-desktop, canvas-app. Undo: rename the folders and the two test lists.
2. **G149, markers kept.** Class prefixes, attribute names and frame ids that the shipped built-in profiles detect stay on the pages even where they spell a product's short name (a frame id prefix, a `sapM` class), because the pages exist to test that detection and those strings are the platforms' public markers, never shown on screen. Undo: replace them on the page and drop the matching marker test.
3. **G149, the colours shifted** as above rather than replaced by a palette of my own, so the severity colours stay near what the pages imitate.
4. **G149, the blog-style admin page has no editor canvas frame.** With it, the built-in profile's Main Area (that frame) made every step start inside it, so the admin form around it was out of reach (0 of 14). The page now tests the admin form; the finding is below. Undo: put the `iframe name="editor-canvas"` back.
5. **G150, steps say what a person sees.** The earlier build's steps named icon-only buttons and fields by their hidden `aria-label`, which human mode does not read (as locked: names must be drawn unless the type allows hidden names). They now use the look-named types (`the Show password Button`, `the Copy Button`, `the Favourite Button`, `the Add Button`, `the Like Button`, `the Play Button`) or the words on screen (`the "9" Cell`, `the "1x" Button`, `the Searchbox`, `the Textbox in the "Message body" Frame`, `the Link containing "Cart"`, `the "Material" Field`).
6. **G150, realistic words added where real pages show them:** a placeholder on the assistant chat's message box; placeholders drawn by `::before` on the block editor's title and paragraph and the team chat's message box; "Chat with us" beside the chat launcher's icon; "Cart" beside the cart icon; a size for the photo grid's images (they were 0 by 0, so nothing could be clicked). The cookie banner now hides instead of removing itself, so the page can still tell which element the step reached.
7. **G150, video controls shown on hover:** the steps hover over the player (its "Skip ad" button) before clicking a control, as a person does (batch 11, Q5).
8. **G149, G150, the e2e asserts the known misses.** Three platform pages (grid zoo 14/14, record page 14/14, canvas app 0/14) and every everyday page are run; an everyday page must miss exactly the steps listed in `EVERYDAY_MISSES` (the findings below), so a regression and a fix both show. The full table is a script (about 8 minutes), not part of the e2e run.
9. **G149, the table lists why each step missed** (the step's first error line) under the table.
10. **G153, reading order on the desktop only.** `the Nth`, `the last` and `every` on a desktop session (saved tests' apps and the Workbench's desktop sessions) take every match and count them with the snapshot's reading order (rows from the top, two boxes in one row when their middles are within half the smaller height, each row left to right; boxes measured from the window). A browser session through the same runner keeps the query's page order, as before. Undo: `inReadingOrder` and the `readingOrder` argument of `targetQuery`.
11. **G153, the test window** is a fourth tab of the existing test app rather than a new program, so the Windows spec compiles one app; the grey button proves a colour filter leaves it out; a status line lists the buttons in the order they were clicked.
12. **G154, the overlay window** is a Windows Forms window made by the helper (compiled with `Add-Type`, kept apart so a failure loses only the overlay), with one colour as the transparency key and no anti-aliasing (blended edge pixels would show in the key colour), styles layered, transparent, topmost, no-activate and tool window, `HTTRANSPARENT` and `MA_NOACTIVATE` answers, shown without activation, its own message loop on its own thread, moved onto the app's window every 100 ms and hidden while the app is minimized or gone.
13. **G154, question cards are read, not clicked.** A window that lets every click through cannot take a click on its card, so a question drawn on the overlay says "(answer in the chat window)" and the answer comes from the chat window, which shows every question either way. Undo or change: make the card's area take clicks (a second, small window without `WS_EX_TRANSPARENT`).
14. **G154, the setting and the operation.** The inherited setting is `desktopGuide: chat window | overlay` (master block, launch block, the environment's `PLAYBLOCKS_DESKTOP_GUIDE`); an agent chooses per session with `guide.mode` (no mode: tells the current one). Choosing the overlay on a driver without one is refused; leaving it takes the overlay away.
15. **G154, what each placement kind looks like.** highlight, border, spotlight, magnifier, cursor and caret: an outline round the element; arrow: an arrow pointing at its left side; label: a dark tag above it; comment, checklist and question: a light card beside it (or at the window's top right with no element); badge: a numbered circle on its corner. Placements whose element was lost are not drawn.

## Findings while testing (not fixed)

- **A built-in Main Area can put the rest of the page out of reach.** The blog-style profile's Main Area is the editor canvas frame; once it shows, every step starts inside it, so anything around it (in a real block editor, the Save and Publish buttons and the settings sidebar) needs a context named in the step. Worth a look with G129's rule.
- **Banners:** the error or success banner is not recognised on case-work, object-page, main-frame-form, classic-desktop and web-components (each page builds it its own way; see the pages).
- **The More button drawn by an icon font** (a private-use glyph in `::before`) is not found on blog-admin, cms-admin, classic-desktop, enterprise-suite and web-components.
- **Dropdowns:** `select "Spain" in the "Country" Dropdown` fails on component-zoo, enterprise-suite, erp-record, object-page and classic-desktop (custom selects whose list lives elsewhere or opens on a separate shown value).
- **A hidden native input behind a styled box** (component-zoo's checkbox and select, opacity 0) is judged not seeable, so the step refuses it, though a person clicks the drawn box.
- **Required marks:** not read on object-page and classic-desktop.
- **classic-desktop** (one table per row, `x-` everywhere): typing into its field times out.
- **An emoji in front of a button's words** breaks the exact quoted match: `the "2 replies" Button` and `the "Chat with us" Button` miss buttons that show "💬 2 replies" and "💬 Chat with us".
- **No look-named Send button** (a paper-plane icon), and **no Article or Post type**: a social post built from scrambled class names is not a Card.
- The canvas-drawn app is 0 of 14, as expected: only pictures and reading the drawn text could reach it.

## Tests

- `node --test scripts/platform-pages.test.ts`, `src/steps/ordinals.test.ts`, `src/workbench/desktopoverlay.test.ts`, `src/driver-windows/windows.test.ts`: pass.
- `node --test --test-force-exit src/steps/platforms.e2e.ts`: pass (Chromium).
- `npm run test:unit`: pass. `npx tsc --noEmit -p .`: clean. `npm run lint`: my files clean; `src/template/README.md` and `src/template/resolve.ts` (another builder's, in progress) fail the formatter.
- `node scripts/platform-coverage.ts --everyday --write`: the table in `docs/regression/platform-coverage.md`.
