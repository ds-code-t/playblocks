# Step 5ca: the second pass

Chat `pass-5ej-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5ca (what a box holds, whose fault a failure is, a new address with no load, amounts after `before`, what a step read in an app) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page.

The tree under test is main at `7e45137d`, on Linux with the installed Chrome, Node 22.24, two cores. Findings 1 to 6, and 7's drop-downs, were run again at `3e2e4226` (steps 6a.8, 6c-8, 6c-10, 5cu, 5bp, 5eh and 5dm in it) and stand. "New" means that the step brought it, "older" that the tree in front of the step (`a3e19076`), run beside it, does the same, "left" that the step's own words reach it. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows or in a real app.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | all ten put-backs fail a guard, each for its own reason. **Of the nine guards one is red on main, `pastanew.e2e.ts`, since step 6c-6: the guard is what is wrong (finding 6).** Of thirteen put-backs beside the line nine go unnoticed (guards, below) |
| (2) boxes, radio buttons, switches and pressed buttons of real libraries | 4,336 pairs of a claim and its opposite, on Material UI 9, Radix, Ant Design 6, Headless UI with React Aria, and Vuetify 4, on a page and a session: **no check and its opposite both hold.** 72 pairs go against the step's calls for a pressed button (finding 2), 24 for a card whose words stand in its label (finding 3); every box, radio button and switch is right in the rest, but Vuetify's switch, which no line finds as a `Switch` (small points) |
| `is empty` against `has a value` | agree on all of them but a pressed button, and on 24 fields and cells but two drop-downs (finding 7) and a cell with a box alone (small points) |
| a choice drawn as a card, by the words on it | found and pressed in all five. **But a check says that no such card is there, where the words stand in the label (finding 3)** |
| (3) a new address with another view, by three ways and more, with each bell | holds: 144 tests, 360 messages, and 150 histories at random with 966 more: none told of a step before its press. A new address is told as none is. **Not clean: a page that comes in parts (finding 4)** |
| whose fault a failure is | holds: twelve failures that quote a certificate or a proxy, ten told as neither (two small points), where the tree before told eleven as one. **One that is the network's is told by nothing now (finding 5)** |
| amounts after `before` | 6,173 lines read in both trees: 516 more are refused, each an amount after `before` or `after`, and nothing else changed |
| what a step read in an app | 26 lines: the window is kept once for each failure that read it, but for a `given` value (small points) |

The line can be struck once 1 to 5 have a step. **To fix first: 1, 2 and 3, where a check holds wrongly.** Mends of all five were tried together, some 45 lines: all 2,692 pairs of the three libraries the line names are right then, 874 unit tests of `lexicon`, `element-types`, `steps`, `records`, `snapshot` and the network pass (the one more asks for `npm run backbone`), and so do `notso`, `states`, `newaddress`, `networkcause` and `named` in Chrome.

## Findings, most important first

### 1. What a type says of a state is not heard by every line (older, urgent)

A type of a project's own, `define('element type', 'Lamp', { css: '.lamp', states: { checked: '.on' }, … })`, with lamp A on and B off:

| Line | What it does |
| --- | --- |
| `ensure the "A" Lamp is checked`, `ensure exactly 1 Lamp is checked`, `ensure any Lamp is checked`, `click the Lamp that is checked` | right |
| `ensure no Lamp is checked and visible` | **holds** |
| `ensure exactly 1 Lamp is checked and visible`, `ensure the "A" Lamp is checked and visible` | fail |
| `if the "A" Lamp is checked and visible, …` | **takes it for off** |
| `ensure the checked Lamp is the "A" Lamp` | `no Lamp was found` |
| `ensure the "A" Lamp is visible, then ensure it is not checked` | **holds** |

The cause: a line that the evaluator reads asks `state` of its `Adapter`, which is given the element and the word and no type (`src/lexicon/evaluate.ts`, four calls), so `state` in `src/steps/lexrun.ts` goes by the shipped row. The finder and a check of one state know the type.

Tried: `state(n, word, type)` there, in `data.ts` and in `lexrun.ts`. Then all are right but the last: `it` has no type at all, and `stateWay` in `src/snapshot/query.ts` looks for one the element is of only where the state has no shipped row. My recommendation: where nothing says the type, ask the types that say this state their own way first. Not tried.

### 2. A pressed button is `"true"` as a Toggle, and not checked (left)

Bold is pressed, Italic is not; the same in Material UI, Radix, Ant Design and React Aria, on a page and a session.

| Line | |
| --- | --- |
| `ensure the "Bold" Toggle is "true"`, `ensure the "Italic" Toggle is "false"` | hold, new with the step |
| `ensure the "Bold" Toggle is not checked` | **holds** |
| `ensure the "Italic" Toggle is unchecked`, `is empty`, `has no value` | fail |
| `ensure the "Italic" Toggle is filled` | **holds** |
| `click the checked "Bold" Toggle` | `no Toggle is called "Bold"` |
| `ensure the "Bold" Toggle is visible, then ensure it is "true"` | fails: `it is "Bold"` |

The step's call says that a pressed button is ticked as a `Toggle`, and the type's own example is `ensure the "Dark mode" Toggle is checked`. Of a switch or a box named as a Toggle all are right.

The cause: the type says that its value is its tick, and nothing says that `checked` and `empty` show by `aria-pressed` on it. Beside it `hasValue` in `src/steps/lexrun.ts` has a list of roles of its own (`checkbox|radio|switch`), a second copy of what `value: 'checked'` says.

Tried: in `src/element-types/catalog.ts` the pressed button is a variant of its own with `states` (`checked: 'builtin:pressed'` and so on), and `hasValue` asks the state `filled` of the type. With the mend of 1, without which a filter does not hear it, every line but the last is right.

### 3. A card is found by its words, and a check says that no card has them (older, urgent)

Two cards, each a radio button in a label: `Pro plan $15`, `Team plan $40`.

| Line | Material UI, Ant Design, Vuetify | Radix, Headless UI |
| --- | --- | --- |
| `click the Radio containing "$40"` | presses it | presses it |
| `ensure no Radio contains "$40"` | **holds** | fails, as it should |
| `ensure the "Pro plan" Radio does not contain "$15"` | **holds** | fails, as it should |
| `click the Radio with "Team plan"` | `nothing was found` | presses it |

So with a box beside its label, in all five and in plain markup: `click the Checkbox containing "News"` ticks it, and `ensure no Checkbox contains "News"` **holds**. The finder goes by what the thing is called, the evaluator by the words in it, which are none: the cause of 6d-8's first point, seen from the claim. `docs/principles.md` wants one predicate for checks and filters.

Tried, for 6d-8 to take or leave: in `holds` of `src/steps/seen.ts`, a box with no words on it is asked by those of its label (`labelOf`), one line. Then all are right in the five. The message still says `it shows ""`.

### 4. A page that comes in parts is told as something that appeared (left)

The step's call: what stands on a page as it loads is not told. A server that sends the head of a page and the rest later, a press that goes there, a step that looks meanwhile:

| Told as new, of pages loaded | Before the step | Main | With the mend |
| --- | --- | --- | --- |
| rest after 0 to 1.5 s, light bell | 30 of 96 | **24 of 96** (26 at `3e2e4226`) | 0 of 96 |
| the same, heavy bell | 40 of 96 | **32 of 96** | 0 of 96 |
| whole at once, heavy bell | 156 of 360 | 0 of 360 | |
| whole, by way of another address, drawn on as it is left, heavy bell | | **12 of 336** | 2 and 3 of 336 |

`appeared: generic "Text of page 1."` is told of the press, with a picture and a kept page. The third row is what the step has mended.

The cause: `since` in `src/steps/bell.ts` is when the document began, so a read of its first part is one to compare with, and the rest is new beside it.

Tried: on `domcontentloaded` what is known is forgotten and `since` is now, five lines. Messages said 300 ms to 1.5 s after a load are told as before. In the wrong ones looked at without the mend, what was compared with was a read of the same document with no words in it yet, or with a part of them; the two or three left were not looked at one by one. Asking for the document again in `captureAppeared` did not change them.

### 5. A call to a server nobody trusts, with no `expect`, says nothing of the certificate (new)

`call "stock"` to a server with a certificate of its own making comes back with `{ status: 0, error: "apiRequestContext.fetch: self-signed certificate" }`, and the test fails a line later. Before the step the run had the signal `certificate`. Now nothing in it has: no signal, no cause. With `expect` all three are there.

The cause: `byNetwork` in `src/records/signals.ts` wants the words at the start of a line, and here they stand in what the log keeps of the call (`"error":"apiRequestContext.fetch: …`). Tried: the pattern takes them right after `{"status":0,"error":"` too, which no quoted text can say, since its quotation marks are written `\"`. The guards pass, and the signal is there again.

### 6. `pastanew.e2e.ts` is red, and only its guard is wrong (since 6c-6)

`it that is a value, which is no place to look in` passes at `7d225f96` and fails from `4be5b422` (step 6c-6) on. `get {{bob}}` gives the row itself as `it` now, so there is a place to look in, and the line is right: `the "Saving" Cell in it was visible` holds, `was not visible` fails, and the same for `Failed` the other way round. With `get {{bob.text}}` or `get "Bob"` the line says `"it" has nothing to refer to`, which is what the guard means. For step 5dh.

### 7. A drop-down that shows its prompt is filled, in Radix and in a plain `<select>` (left)

The step's call: one that shows `Pick a town` with nothing chosen is not filled. So it is in Material UI and Ant Design. In Radix (and so shadcn), and in a `<select>` whose first option is `disabled` with an empty value, `is filled` and `has a value` hold and `is empty` fails. Radix marks it (`data-placeholder` on the control), and `promptOf` in `src/steps/seen.ts` knows the `<select>`'s already, for its label. Not tried.

## Small points

- **An unticked box is empty, and what was kept of it is not:** `ensure the "News" Checkbox is empty` holds; after `save the "News" Checkbox as "k"`, `ensure {{k}} is empty` fails, and `{{k}} has a value` holds. Older. A call: a kept value goes by the rule of values, where false is one.
- **A Cell that holds a ticked box alone** `is ""`, `is empty` and `has a value`. As the step's call has it, but a Paid column is the plainest table there is. My recommendation: a cell with one control and no words holds what that holds.
- **`before 3 months` and `before 3 years` are not refused as the line is read,** where seconds to weeks, dollars and percent are. The run stops with `"2026-12-24" cannot be read as calendar-span: it is a date`, which says nothing of `before`.
- **`before about 40 seconds`** is refused with `the value "40 second"`: `agreed` in `src/backbone/fits.ts` knows the forms of a measure and not of a unit of time.
- **A thing against another thing's value says neither:** `ensure the "Name" Textbox is the "Other" Textbox value: it holds for 0 of 1`. Older. With an app beside the page it is what a reader wants first.
- **`given "n" is the "Name" Textbox value in the "Orders" App`,** then a check of the page against `{{n}}` that fails: read in the app at that moment, and nothing of the window is kept.
- **What a test logs in its own words** (`log "GET /a net::ERR_CERT_DATE_INVALID"`, or a value that says so) still rings the signal. Older.
- **A request in the test's code under a step** (`request.get`, `fetch` in a `pb` with a colon) has the signal at most, and never the `likely root cause`. Older.
- **Where a view and a message are drawn at one moment beside each other,** the view alone is told. The same with no new address.
- **Vuetify 4's switch says that it is a checkbox,** so `the "Dark mode" Switch` finds none; `Toggle` and `Checkbox` do. Older, and the type's.

## Guards

- **`newaddress.e2e.ts` does not notice what the step mended:** it passes with `readAt(f) < b.since` left out of `remember`, with `readAt(before) < b.since` left out of `captureAppeared`, and with the document not waited for there. With the first two left out together, 71 of 120 pages loaded are told as new under the heavy bell. It wants a load with that bell, and a page that comes in two parts.
- `network.test.ts` passes where a login asked for with no proxy in use is told as the proxy's; it wants that row beside the one with a proxy.
- `tags.test.ts` has no unit that no kind of value reads (`if (said.unit && !own.length)` in `fits.ts`).
- `notso.e2e.ts` has no `between` on a box, and no box held against one of several values, so `holds` put back to `text` in either place goes unnoticed (`src/lexicon/evaluate.ts`).
- `oneanswer.e2e.ts` passes where a `verify` that fails keeps no window of the app it read in, and where one failure keeps the same window again for each step round it (`keepFailedApp` in `src/steps/run.ts`).

## What was run

- (1) The guards at `7e45137d`; the ten put-backs of the line and thirteen beside it. What each failed with was read.
- (2) Each library's own controls, bundled as published: boxes ticked, not, partly and switched off; radio buttons beside a label, as cards, as buttons of a group; switches with words on them and without; pressed buttons alone and in a group. 22 to 25 claims of each, both ways, held against what the calls say. Then 24 fields and cells (text, number, date, drop-downs of three libraries and the browser's own, a bar, a table) for `empty`, `filled`, `blank`, `has a value` and both sides of `is` and `contains`. In the past, kept, as `it`, and in filters by hand.
- (3) `pushState`, `replaceState`, the hash, the Navigation API and going back, a load and a reload, each with the message at once, after 0.3 s and 1 s, and with the view the same, drawn anew at once or later. The histories: seven presses each, of ten ways to go on (another site, a redirect, a form, a slow page), five forms of line. The page writes down when each press began and each message showed.
- Whose fault: 24 tests that fail, with a server nobody trusts and one that asks for a login, in the test's code, in a step, a link pressed, a script of the page and a service call.
- Amounts: 9 things, 19 comparing words, 18 units, one and many.
- The app is the recorded window `orders.uia.json`.
- Not run: Chrome behind a real proxy that lets a page through; a certificate asked of the client.
