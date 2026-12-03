# Research: screen blocks (steps written on a frozen copy of the page)

Dan's idea (voice, 2026-12-03 01:40): take a "dead" copy of the page at a moment (the real DOM, frozen: no JavaScript, no network, nothing programmable), put it inside a block, and write the steps on it: click here first, type here, choose this. Typed values are references (`{{account number}}`) to the data table under the step. The same copy is also a visual check: the page as a whole, and chosen elements, should look and sit where they did. An extension of what the recorder and the picture operands (`image=...png`) already do. Question: how practical is it?

Short answer: practical, and most of the hard parts already exist. The one real piece of new work is capturing a frozen copy that *looks* right (styles, images, fonts, form values). The rest is the Workbench and the snapshot engine we have. Nothing here is built.

## 1. What PlayBlocks already has

- **Snapshots** are already a frozen DOM: canonical markup with no scripts, shadow roots flattened, each element carrying its box, visibility, hit test (what covers it), colours, value, checked state and an image hash (`src/driver/capture.ts`, `src/snapshot/`). They are queried offline with the same descriptions steps use (`the "Buy" Button in the "Cart" Section`).
- **Identity and replay**: an element in one snapshot is found again in another by ordered strategies (stable attribute, role + name + section, structural path, visual fingerprint).
- **Pictures**: `image=icons/save.png@0.8` matches by SSIM; `paint~` and colour operands; steps keep screenshots in the log view.
- **Recording** turns clicks and typing into sentences; the palette turns picked elements into phrases (`the "Buy" Button`); "Do it for me" walks steps on the page.
- **Tables on any block** (locked tonight): a block's table is where `{{account number}}` comes from.

What snapshots lack today: **looks**. Capture keeps boxes and colours but drops stylesheets, images and fonts, so a snapshot can be queried but not shown as the page. Showing it today means the step's screenshot plus boxes drawn on top.

## 2. The block, as I'd shape it

A **screen block** is a C-block holding ordinary step rows, with a picture of the page as its face:

```
┌ On the "Open account" screen ─────────────── [picture ▾] [check: layout ▾] ┐
│  [frozen page, scaled to the block, with numbered markers]                   │
│   ① "Account number" Textbox   ② "Branch" Dropdown   ③ "Open" Button        │
├──────────────────────────────────────────────────────────────────────────────┤
│ 1  type {{account number}} into the "Account number" Textbox                 │
│ 2  choose {{branch}} in the "Branch" Dropdown                                │
│ 3  click the "Open" Button                                                   │
├ table ───────────────────────────────────────────────────────────────────────┤
│ account number | branch                                                      │
│ 10442          | Mesa                                                        │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Click an element in the picture: a menu offers what fits its kind (click, type, choose, check, ensure...). Picking one adds a row with the element already filled in, as the palette writes it. "Type" asks for the value; the default is a new `{{column}}` named after the field's label, and the column appears in the table.
- Markers are numbered in step order; dragging rows renumbers them. Hovering a row lights its element and the reverse.
- **The steps stay the truth.** The rows are ordinary sentences; the code is ordinary code. The picture never decides what runs. Delete the picture and the test still runs the same. This keeps PlayBlocks' rule that the Workbench only produces finished tests.

In code, something like:

```ts
await screen('open-account', async () => {
  await pb('type "{{account number}}" into the "Account number" Textbox');
  await pb('choose "{{branch}}" in the "Branch" Dropdown');
  await pb('click the "Open" Button');
}, { with: { table: table([...]) }, look: 'layout' });
```

`screen()` is the log container with a name that points at `screens/open-account/` (the frozen page, its screenshot, and for each row the identity of the element it was written against). Without `look`, `screen()` only logs; it needs no files to run.

## 3. The frozen copy that looks right

Two ways to show it, and I'd do both, in this order:

1. **Screenshot plus snapshot (cheap, works now).** Show the capture's screenshot; the snapshot's boxes make every element clickable on top of it. Pixel-exact, no new capture work, works for desktop apps too. Weakness: one picture per scroll position; content below the fold needs a full-page screenshot (Playwright does this).
2. **A real frozen DOM (the "dead page" Dan described).** At capture, also write a self-contained HTML: computed stylesheet rules inlined (`document.styleSheets` → text; cross-origin sheets fetched through Playwright), images, canvases and background images as data URLs, fonts embedded, input values, checked and selected states written into attributes, open shadow roots as declarative shadow DOM, scripts and `on*` handlers removed, same-origin frames frozen recursively. The Workbench shows it in a sandboxed iframe (`sandbox` without scripts, CSP `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`), so nothing in it can run or call out. This is what tools like SingleFile do; Chromium also has MHTML (`Page.captureSnapshot`), but only in Chromium and it keeps less control.
   Gains: zoom without blur, select text, inspect an element, see hidden states (a closed menu can be opened by toggling `hidden`, since there's no JS), and it is the same DOM the snapshot engine queries.
   Costs: 0.5–5 MB per screen (fonts and images dominate; dedupe by hash across screens), cross-origin fonts and images may need fetching, canvas/WebGL/video come out as still pictures, closed shadow roots can't be read.

Both keep `data-pb-id` on every element, so a click in either view maps to a snapshot element and then to its description and identity.

## 4. Running it: what the picture checks

Steps run as always (live page, real locators). The `look` setting adds checks at the moment the screen block starts (and optionally after each row):

- **`same elements` (cheapest, most robust).** Each row's element, found live by its description, must be the element the row was written against (identity replay against the frozen snapshot). Catches "the description now hits a different button". I'd make this the default; it isn't visual at all and is nearly free.
- **`layout`.** Boxes of the screen's elements (or the marked ones) keep their order and relative positions within a tolerance: left-of, above, aligned, roughly the same size. Survives font and anti-aliasing differences between machines, which pixel checks don't.
- **`looks`.** A picture compare (SSIM, which we have) of the whole screen and/or each marked element, with masks for parts that change (dates, ads, avatars) drawn on the picture, and a threshold. Baselines per browser and OS, because rendering differs; a failed compare saves the three pictures (expected, actual, difference) to the run record and the log view. Playwright's `toHaveScreenshot` does the pixel part well; using it for the file handling and adding our masks and per-element crops is less work than our own.
- **Updating**: "Accept the new look" in the log view rewrites the baseline after a person looks (an agent can propose, never accept).

## 5. How practical, honestly

Works well for: forms, settings pages, wizards, admin screens, desktop dialogs (the Windows driver already snapshots), and teaching (the picture explains the test to a reader who never opened the app). Exactly Dan's "simple, straightforward DOM" case.

Hard or poor fits:
- **Pages that change between capture and run** (feeds, dashboards with live numbers, A/B tests): `layout` with masks copes; `looks` will be noisy. `same elements` still works.
- **States you can't see at once**: a menu that opens on hover, a modal after a click, a second page. Answer: one screen block per state; the recorder starts a new screen when the page changes enough (navigation, a dialog opens), so a recorded flow becomes a few screen blocks in a row.
- **Long pages**: full-page captures and scroll inside the block's view.
- **Rendering differences** between Dan's machine, CI and Linux containers: `looks` baselines per platform; `layout` and `same elements` don't care.
- **Size in git**: frozen pages and pictures add up. Keep them in `screens/` with hash-deduped assets, and make the frozen HTML optional per screen (screenshot-only screens are small).
- **Secrets**: a frozen page can hold a typed password or personal data. Capture already hides secret field values; the freezer must too, and a "blur this area" mask before saving.

Cost estimate (rough): screenshot-based screen blocks with `same elements` and `layout`: one phase. The full frozen DOM: one more phase (most of it the style/asset inliner and its tests). `looks` with masks and accept: one phase. All three reuse existing capture, identity, SSIM, recording, palette and the tables locked tonight.

## 6. Questions for Dan

1. Start with the screenshot view (cheap, pixel-exact) and add the true frozen DOM second, or go straight to the frozen DOM?
2. Default check: `same elements` only, with `layout` and `looks` opt-in? (My recommendation.)
3. Should recording make screen blocks automatically (a new one per page state), or stay sentences with "make this a screen block" on a selection?
4. Where baselines live: `screens/<name>/` next to the tests (my pick), or the run records?
