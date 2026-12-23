# Step 6c-9: the second pass

Chat `pass-5el-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6c-9 (a selector and an XPath find in a kept page what a browser finds in the page) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `e08544c2`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 4 were run again at `e91ab750` (steps 6a.8, 6c-8, 5cu and 5bp in it) and stand. "Older" means that the tree in front of the step (`7d225f96^`, built and run beside it) does the same. Each put-back was made alone in a scratch copy. The pages and projects are this chat's own. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the named put-backs | hold: all pass, and each of the fifteen put-backs fails the file the line names. Of 33 more of this chat's own, 17 go unnoticed (small points) |
| (2) selectors and XPaths beside Chrome, on Shoelace, Material Web, Vaadin's grid and Spectrum, in both readers, and after a script moved, added and took away what components were given | holds but for a few words and one kind of XPath. Of 16,800 random selectors 60 differ, and of 8,400 XPaths 11, by findings 1, 2 and 4, small points and what step 6c-12 has. In a frame, of the page's own site and of another, the same. Of 8,400 in XPath 3, 401 (small points) |
| (3) a check of the past by a place in a selector | does not hold where a component's slots change (finding 3): of 216,000 questions 521 are answered wrongly. With the mends 109 are, by what step 6c-12 has and small points |
| (4) what it costs | a selector is far quicker than it was. A page of components costs more than the step's call says (finding 5) |
| (5) a secret in what the markup leaves out, and one of a few digits | holds: eight secrets in classes, ids, data attributes, JSON and addresses, each known from the first line and from the last alone. None stands in clear in the 1,400 files of a run (of the two shortest, `3` and `12`, only the places were looked at), and the places hold in every stored frame |

What the step built is right: its reader of CSS answers 104 of 128 odd ways to write a selector as Chrome does. It answers one of the others wrongly (`:defined`, finding 4). The rest it refuses, or Chrome does.

**Findings 1 to 3 are urgent, and so is `:defined` in finding 4.** They went to the lead as they were found, and are step 6c-14's. Mends of 1 to 3 and of a part of 4 were tried together, some 60 lines in six files. Each case marked as tried is right then. The guards of the line pass with them, and so do all 1,884 unit tests and ten browser files beside, but for four tests that are red on main without them (step 5dh's; none comes from this step).

## Findings, most important first

### 1. Urgent: the kept page is parsed by rules that close an element early (older)

`parseMarkup` in `src/snapshot/snapshot.ts` reads the markup with linkedom's parser. That one closes an element as soon as certain others begin in it. The browser has the one inside the other; the kept page has them side by side.

Plain HTML, and the shipped words alone:

```html
<button><input type="radio" name="x"> One</button>
<button><input type="radio" name="x" checked> Two</button>
```

| Line | |
| --- | --- |
| `ensure no Radio exists in the 2nd Button` | **holds** |
| `ensure the Radio in the 2nd Button is checked` | no Radio was found |

| It closes | where one of these begins right in it |
| --- | --- |
| `button`, `select`, `option` | `button`, `input`, `select` |
| `p` | `div`, `ul`, `p`, `form`, `section`, `table`, `h1` to `h6`, `hr` |
| `li`, `td`, `tr`, `dd` | another of its kind |

The browser's own parser makes only some of these. A script makes them all, and frameworks do: React puts a `<div>` in a `<p>` with no more than a warning in the console. So does a component whose root is `<p><slot></slot></p>`, once it is given a `<div>`:

| Line | |
| --- | --- |
| `ensure no "Delete" Button exists in the 2nd Card`, with that button in the card | **holds** |
| `click the "Delete" Button in the 2nd Card` | nothing matches |
| `ensure no "Delete" Button exists in the 1st Button`, a tile that is a button with a button in it | **holds** |
| `ensure exactly 0 Items in the 1st Item are visible`, with two in it | **holds** |

Tried, some ten lines there: the markup closes each element itself, so while it is read no tag that opens closes the one round it (`emitOpenTag` of the parser, with an empty stack). Every line above is right then.

### 2. Urgent: an XPath over `*` that asks an address stops on nearly every page (the step's own)

The markup leaves out a `<link>` and a `<script>`, and keeps no address of theirs. Asked for one, the line stops. But an XPath asks each element that it goes over, and those are never what is found. A page with a `<link href="…">` in its head:

| Named selector, and a line with it | In front of the step | With it |
| --- | --- | --- |
| `//*[@href="/orders"]`, `click` | presses the link | **stops: `[href] of a <link> cannot be asked of a page as it is kept`** |
| `//*[contains(@src, "logo")]`, `exists` | holds | **stops**, by a `<script src="…">` |
| `//*[@href]`, `(//*[@href="/orders"])[1]` | right | **stop** |
| `//a[@href="/orders"]`, `css=[href="/orders"]`, `xpath3=//*[@href="/orders"]` | right | right |

The same for `@content` (a `<meta>`), and for `@value` where a component was given something with a value that no slot takes. In CSS only `html:has([href="/orders"])` stops so.

Tried, some 25 lines in `src/snapshot/xpath.ts`: what the markup leaves out is asked nothing where it could only be the answer. A place after it (`(…)[1]`) still stops. My recommendation is to do both: that, and an address of up to 100 letters kept in the mark, as every other attribute is (`wroteIn` in `src/snapshot/written.ts`). The mask reads it there (point 5).

### 3. Urgent: a check of the past counts by what a component's slots showed before (the step's own)

The marks of what the page wrote in a component are kept with the component, and are written again only when it is given something. They hang on its slots too. A panel that draws its slot once it is open:

```html
<x-acc><style></style><p class="line">Ada</p><p class="line">Bo</p></x-acc>   <!-- its root: <h3>Rows</h3><div class="body"></div> -->
```

`open()` puts `<slot></slot>` into `.body`. With the state `marked`, `shows: 'p.line:nth-child(2)'`, which is Ada in Chrome all along:

| Line, after it was opened | |
| --- | --- |
| `ensure the "Ada" Line is marked` | holds, rightly |
| `ensure the "Bo" Line was marked in the last 20 seconds` | **holds** |

The same where a slot is given another name. Four things leave a mark as it was, all in `changed` of `src/watch/stood.ts`:

- a slot that comes, goes or has another name, unless it stands right in the root;
- the `slot` attribute of something given, which takes it out of sight or brings it back: it counts with no tag then, so `:nth-of-type` is wrong;
- a class or another attribute of what the markup leaves out (`<style>`, `<template>`);
- what a slot shows by itself, as it changes.

Tried, some 13 lines: each writes the component, or what the slot stands in, again. One case is left: what is given on to an inner component that does not show it is still named by its ref (`kind` in `stood.ts` asks `assignedSlot` alone).

### 4. Words a selector still finds otherwise

| Asked | Chrome | PlayBlocks |
| --- | --- | --- |
| **urgent, new:** `:not(:defined)`, a component that is not built yet | finds it | nothing, so `ensure no Waiting Part exists` **holds** while the page loads. In front of the step it stopped |
| `md-outlined-button:disabled`, `:enabled`: a component that is a field of a form, as the buttons and fields of Material Web are; also one in a fieldset that is off | finds it | nothing, so `ensure no Off Knob exists` **holds** (older). `is disabled` is right |
| `x-knob:focus`, a component that hands the focus on (`delegatesFocus`) | finds it | nothing (older) |
| `sl-input:empty`, a component given nothing | finds it | nothing, since what stands in its shadow root counts (older) |
| `svg[viewBox="0 0 24 24"]`, the usual way to name an icon with no name | finds it | nothing, since the name is asked in small letters (older) |

`:defined` answers yes for every element. Tried: it is refused, as `:hover` is, until a read tells it. The better way, for the first three: `fieldsTold` in `src/driver-browser/domsnap.ts` asks each document and root once for `:user-invalid`; it can ask `:not(:defined)`, `:disabled` and `:focus` of the names with a dash there too.

Tried for the last: an attribute is asked in small letters and then as it is written, in `attribute` of `src/snapshot/css.ts`. An XPath (`//*[@viewBox]`) needs the same in `xpath.ts`. For `:empty` a mark has to say whether words were given too.

### 5. What a page of components costs

| | In front of the step | With it |
| --- | --- | --- |
| a read, 1,000 components given two things each | 183 to 211 ms | 227 to 255 ms |
| a read, 3,000 | 484 ms | 636 to 708 ms |
| finding a button on it, 1,000 | 68 ms | 149 to 157 ms |
| finding a button on it, 3,000 | 191 to 201 ms | 384 to 414 ms |
| its markup, 3,000 | 1,234 KB | 1,803 KB |
| `:is(li, p):has(~ .nope)` over 5,000 rows | 9.4 s | 0.6 s |
| `li:nth-child(4000)` over the same | 1.1 s | 0.03 s |

The call says that a read of a thousand takes a sixth longer. It says nothing of the finding, which takes twice as long at each look: the marks are read anew for each kept page. A page with no component costs what it did. For Dan's look, with the call.

Two smaller ones:

- One more row given to a component that has 5,000 costs 11.7 KB in a stored frame, where it cost 0.3 KB: its mark names each of them.
- A head of 600 `<style>` takes 14 MB more in the page as 200 are added, one by one, where it took 0.5 MB.

### 6. Small points

- **XPath 3 takes a component's shadow root for its own children** where the component stands in another's root and shows nothing it was given: `xpath3=//md-outlined-button//md-ripple/div` finds what `//md-outlined-button//md-ripple//div` alone should. DevTools' reply does not say that it has a root (`hasRoot` in `domsnap.ts`). The 401 of the table are nearly all by this.
- **XPath 3 reads an address that is not kept as empty,** where XPath 1 stops: `xpath3=//html[not(head/link[@href="/y"])]` finds the page with that link in it.
- **What a slot shows by itself** is found by `#frame > h5` and not by `#frame:has(> h5)`. Chrome finds it by neither.
- **The reader in the page fails on an open `sl-dropdown` with anything under its menu** (older): `Cannot read properties of undefined (reading 'x')`, from `landing` in `domsnap.ts`, for an element with no box of its own. One line tried. It reads only where DevTools does not.
- **The same reader takes 55 s for one line of 1,000 small components with no blank between them,** and 0.2 s from outside (older).
- **`:root` and `:scope` are also each element the markup leaves out,** so `:has(:root)` is true of what holds a `<style>`. One line tried.
- **`[xmlns]` finds an `<svg>`,** which Chrome does not.
- **A comment in a selector** (`li /* a */ .x`), `:is()` with nothing in it and `:dir()` stop, where Chrome reads them. Each is told.
- **Seventeen put-backs no guard of the line notices.** In `css.ts`: `|=` as `=`, and `:link` of an `<a>` with no address. In `written.ts`: a class as the tree puts it together, a long value kept whole, and `content` and `value` kept. In `domsnap.ts`: `givenTold` that never asks the page as a whole, one that always does, one that leaves out a component in a fieldset, PlayBlocks' own layer counted, and a closed root that nobody reads counted. In `driver.ts`: what is given in a frame of another site. In `inpage.ts`: the ring. In `stood.ts`: each of the three ways a slot is written again, and one that no slot takes told as kept. In `markers.ts`: a look that is no selector. The first two of `givenTold` change the time alone.

## What was run

- (1) The six unit files and the two browser files of the line. The fifteen put-backs it names and 33 more, each against all eight.
- (2) Shoelace 2.20, Material Web 2.5, Vaadin's grid 25.4 and Spectrum 1.12, bundled as they are published, 220 to 530 elements a page, half or more of them in shadow roots. Six pages of each, half of them by the reader in the page (with its failure under the small points mended), four of the six after changes at random. No page had a `<link>` in its head, so the counts say nothing of finding 2. Selectors up to three deep with `:has`, `:not`, `:is` and places, made of what stands on the page. What each compound finds was asked of Chrome's own `matches`, root by root, and put together as the step's first two calls say (in what the page wrote it in, and in what draws it). The same pages in a frame of the same site and of another, 2,400 selectors.
- (3) 75 pages of components, one in another, with 24 changes each: rows, styles and templates put in, taken out and moved, a slot's name, a `slot`, a class, a tick, a field switched off. After each change Chrome was asked 80 selectors and 40 XPaths, and at the end the past page of that moment was asked the same.
- (4) Each time of a read and of finding is the middle of nine, twice on both trees by turns.
- (5) Two workers, `dense`, the HTML and the JSON report beside PlayBlocks' own. In each test a place is asked now and of the past, before and after a `<style>` with the secret in its class comes in front of the rows.
