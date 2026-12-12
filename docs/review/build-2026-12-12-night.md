# The night build of 2026-12-12

Dan, voice, 2026-12-12 03:24 to 03:25: "make it a full release candidate … on the path to at least look like a polished, no bugginess. All the editor should work as expected … the stuff that we're touching, we should test … you have all night." And 03:24: "invest a lot of time building really a nice interface" (an editor for everything).

**Testing:** targeted only, on what each change touches, in Chrome (and Windows through CI when it is read). No broad testing until Dan says so explicitly (03:21).

**Dan, voice, 03:26:** "don't stop … I don't want to see a message saying we did this, this, and except not that for no reason … make your own judgment calls. Keep a record of your judgment calls … you have a lot of leeway … it's on Git, so we can always undo things. But please finish it … And maybe after you finish everything one hundred percent, if I'm not awake, then go ahead and start the broad testing … limited to Windows and Chrome." So: finish every item below; then, if Dan has not written since, run the broad tests (the whole unit suite, the Chrome end-to-end suites, the example project, and read the Windows CI job), Chrome and Windows only, and fix what they find.

**Source of what to build:** the holds and locks of 2026-12-11 23:10 to 2026-12-12 03:24 in `docs/design.md`, and the review walk-through in `docs/research/grammar-review-2026-12-12.md`. Judgment calls are listed at the end of this file, numbered, for Dan's review.

## Order of the work

1. **Drop what was dropped** (core lexicon, the older sentence reader, the sandbox): second spellings with no hint (`go to`, `visit`, `open "url"`, `otherwise`, `softly`, `try to`, `choose`, `upload`, `hover`, `move to`, `is present`, `readonly`, `that contains`, `that is containing`, `named` / `called` / `labeled`, `has text`, `has value`, `the number of`, `count of`, `which`, `within` / `inside` as a place, `under`, `shown`, `to disappear`, `gone`), `do not` with an action, the part word `name`, `check` / `uncheck` and `type` as verbs, `exactly` as a name match, `open` / `closed` as states, `matches` / `matching` as comparison words, the description's `where "…"`, `as if nested`, `passing the parent's map`.
2. **The new forms:** `where` compares a part (`where the label is "Name"`, `where the attribute "href" contains "/help"`), replacing `with the label …`; `the Button label`, `the Rows count`; a pattern compared with `is` / `equals` / `contains` / `starts with` / `ends with`; `the /…/ matches in the Price`, `the /…/ match in …`, and a value type in a pattern's place; a pattern in front of a type (`the /^Case/ Field`); `save "x" mask as "pw"`; `enter "x"` with no target (the context's, else the Active Element) and the Active Element type; `passing the current context`; `using the "admin" profile`; the `given` block; outcome verbs `open`, `close`, `minimize`, `maximize`, `expand`, `collapse`; states `minimized`, `maximized`, `displayed` (rendered) against `visible` (in the viewport), `invisible`, `hidden` (inside something collapsed); `has a value` for containers; `if <step>` reads the step's result; a Cell's row header; the identifier as a list.
3. **Human mode:** two queries per definition, a phrase's exception (tinted), and the aria-label Checkbox bug (fail clearly).
4. **The sandbox** in line with all of it.
5. **The Workbench:** one menu for adding to a block (no left / right + marks); the new forms as rows.
6. **The editor for everything:** one zoomable view of the project: profiles and what each holds, the files and folders as one nested tree, value types with their regexes, checks and generators.
7. **Polish pass** on what was touched: errors, empty states, the editors working as expected.

## Built

(filled in as the work goes)

## Judgment calls

(numbered from 1, for Dan)

## Checks run

(targeted, with clock times)
