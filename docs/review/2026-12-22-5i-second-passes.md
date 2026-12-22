# Step 5i: the second passes of steps 3q, 3w and 3y

Chat `pass-5i-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for these steps, by running the program as each line says (held call 57), and changes nothing but this page and its own step's lines in `docs/plan.md`.

The tree under test is main at `dcaa26aa`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of every finding was run again on main at `faafd9dc` (steps 5d, 5e, 5f, 5h, 6c-1a and 3z in it) and stands, but for the frames under "Mended meanwhile". Each put-back was made alone in a scratch copy, run, and taken out again. Pages, projects and secrets are this chat's own, made as `freshProject` makes one, with React and Vue for real frameworks. Nothing ran on Windows; an app's window is a recorded one of this chat's own (`PLAYBLOCKS_UIA_FIXTURE`).

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3q, one line, one answer | Not clean. (1) and (4) hold. (2) and (3) hold but for a slider and a radio (findings 3 and 4). (5) waits on Windows |
| Step 3w, its text part | Not clean. (1) and (3) hold. (2) fails in one file, Playwright's page of the failure, for a secret with a full stop after it (finding 1) |
| Step 3w, its pictures and what a page says late | (1), (3) and all that (2) names hold. A frame made smaller or turned shows the secret (finding 5) |
| Step 3y, a secret read as another kind of value | Not clean. (4) holds. (1) holds but for one of the four put-backs (finding 7). (2) fails where a value reads two ways (finding 2), (3) for rows of more than two or three fields (finding 6) |

No line can be struck as it stands. Findings 1 and 2 leave a secret in clear in ordinary runs and come first. None of the findings is in a step of the plan, but that a radio "is not selected" on a page is step 5g's.

## Findings, most important first

### 1. A secret with a full stop after it stands in clear in Playwright's page of the failure

A test types a masked value, the page says `Your code is Kv7-abc-qZ.`, and a later step fails. The secret stands whole in `error-context.md`: in the test's output folder, in the record, in the HTML and blob reports and in `.playblocks/library.db`.

| What the page writes | In `error-context.md` |
| --- | --- |
| the secret by itself, with a space, a straight quote, a bracket, a comma, `=`, `:`, `/`, `?` or `&` beside it | masked |
| `X.` `X!` `X…` `X’s` `“X”` `X.pdf` `ID-X` `pre_X` `€X` `X%` `*X*` `+X+` `a|X|b`, and the secret typed twice into one field | in clear |

The title of a project's own `step('… X.')` or `test.step('… X!')` goes the same way, into `record.json`, `log.jsonl` and every report.

All else a run leaves is masked in each of these cases. The odd secrets are masked there too: of 300 letters, with a tab, two spaces, a line break, quotes, `<&>`, accents, an emoji.

The cause: the reporter knows a secret by its hash and asks it of whole words (`WORD` in `src/template/pieces.ts`), and a full stop belongs to the word. It looks letter by letter only for a secret whose length it was told, and `onSecretValue` in `src/records/events.ts` tells it for those alone that hold a space, a quote or the like. So the plainest secrets are the ones it misses. No shipped test has a page that writes one inside a sentence.

### 2. A secret that can be read two ways is told by the failure

| The line, with a masked value | The failure says |
| --- | --- |
| `save "{{pin}}" number as "n"`, of `6,841` | `"******" cannot be read as number: it could be 6841 or 6.841` |
| `save "{{born}}" date as "d"`, of `09/11/2047` | `… it could be 2047-09-11 or 2047-11-09` |
| `save "{{d}}" date as "e"`, of `2041-02-30` | `… no calendar has month 2, day 30` |

The same for an amount of money, of time, of data and a percentage, with `mask` and `kept secret`, in a save, a check and a log line. It stands in `launch.json`, the record, `.playblocks/last-run.json` and the HTML report. `through` in `src/steps/convert.ts` makes a secret of what a value is read as; where the reading is refused there is no such value, and its reason (`Refused`, `src/lexicon/valuetypes.ts`) goes out as it is.

### 3. `set` on a slider moves it one step and stops, in an app and on a live session

`set the "Volume" Slider to "50"`, the slider at 30:

| Where | Result |
| --- | --- |
| a page, in a test | 50 |
| a page, on a live session | fails: `the slider stays at 30: its keys do not move it towards 50`; it stands at 31 |
| an app, in a test | the same failure, in a window that moves on at each key |

So no slider of a desktop app can be set, and an agent that tries the line is told that a good line fails. After each key `slideTo` (`src/steps/fields.ts`) looks at the slider again, and the driver's `look` gives the element as it was found before (`look: async (n) => lookOf(n)` in `src/steps/driveradapter.ts`), where the page's reads it anew.

### 4. A chosen radio is `checked` on a page and `selected` in an app, never both

| The line, of the radio that is chosen | A page | An app |
| --- | --- | --- |
| `ensure the "Road" Radio is checked` | holds | fails |
| `click the checked Radio` | clicks it | `nothing matches Radio (checked)` |
| `ensure exactly 1 checked Radio exists` | holds | fails |
| `ensure the "Road" Radio is selected` | fails | holds |

`set the "Sea" Radio to "checked", then ensure it is checked` presses it in an app, and then fails. UI Automation tells a radio by its selection, and `src/driver-windows/uia.ts` writes that as `aria-selected` for every type. The page's half is finding 10 of `docs/review/2026-12-21-5c-second-passes.md`, step 5g's: mended there alone, the two still differ.

### 5. Pictures that show the secret

A secret drawn in red, 28 pages, plain and `dense`; each picture was looked at for red.

- **In a frame that a style makes smaller or turns** (`transform: scale(.6)`, `rotate(30deg)`; previews and embedded pages do this), of the same site or another: the cover is painted where the text would stand without the style, and the secret is seen beside it, in every picture. `boxesShowing` in `src/driver-browser/showing.ts` adds the frame's corner to each box and nothing of its scale or turn. A text or a page that is itself turned or zoomed is covered.
- **The `label` of an `<option>` or an `<optgroup>`**, which the browser draws in the list: not covered. `DRAWN_ATTRIBUTES` in `src/driver-browser/domsnap.ts` holds `placeholder` and `alt` alone.
- **A soft hyphen inside the secret** (`Sekr&shy;et-W9x`), which nobody sees: not covered, and in clear in every text file too.
- **Playwright's own picture of a failure**, where the project says `use: { screenshot: 'only-on-failure' }`: the secret stands in it, and it goes into the record and the reports. The call on step 3w leaves Playwright's trace and video as they are and does not name its pictures. This one is taken while the page is open, so either PlayBlocks covers it or the guide says so.

### 6. A masked reply of a few hundred rows makes a test slow

A reply masked as a whole and read as `json`, then fifteen ordinary steps:

| The reply | The test takes |
| --- | --- |
| not masked, 200 rows of 7 fields | 4.5 s |
| 200 rows of 2 fields | 4.5 to 5 s |
| 200 rows of 4 fields | 9 s |
| 200 rows of 7 fields | 11 s |
| 400 rows of 7 fields | 28 to 31 s, where Playwright stops a test at 30 |
| 1,000 rows of 7 fields | over 5 minutes (at `dcaa26aa`) |

The line's "less than a second" holds for two fields. The cost grows with the square of the values. By a profile of the 200 rows of 7: `secretNumbers` in `src/template/resolve.ts` reads every masked value as a number again each time one value is masked (2.7 s), and each new secret writes a row of its own to the events file, masked against all before it (1.3 s).

### 7. Small points

- **The save seal's own rule does nothing that can be seen.** With `keepSecretsIn` taken out of `src/template/resolve.ts`, `src/steps/readsecret.e2e.ts` passes, and so does a test of this chat's own whose page shows the value in the same worker and never reads it: the run's store says which of its values are secrets, and every test learns them as it starts (`known` in `src/data/runstore.ts`, step 3w's). One of the two goes.
- **`ensure anything containing "Error" is hidden`**, the example the program gives for `anything`, fails where nothing says Error (`Element is not hidden`), on a page and in an app. `ensure the "Error" Text is hidden` holds there, as the lead decided.
- **`given "x" is the "Load" Button. click {{x}}.`** on one line reads, and stops when it runs: `"step.define" has no way to run here`. With the step nested under it, it works.
- **`accept the Dialog` and `dismiss the Dialog` in an app** wait three seconds, whatever `timeout` says; on a page they keep to it.
- **`User "Alice" clicks the "Load" Button`** is refused in a test that knows no Alice, and done on a session.
- **`under the hood, …`** runs in an app in a test, and is refused there on a session as something for a browser.
- **A value saved with `mask` cannot be read as `key`**, and the failure names PlayBlocks' own tag (`"[~mask: pbm-…~]" cannot be read as key`); `kept secret` can. Near the bug that step 3y left to 6a.3.
- **A style sheet that writes the secret** (`content: "…"`) is kept as it is under the run's `assets`.

### Mended meanwhile

**A frame that went to another site after PlayBlocks had looked at it once was gone for every step.** An empty `iframe` that gets its address later, one whose site answers after a second, or one that goes from the page's site to another, as payment and sign-in frames do: `no Button is called "Pay"`, and a masked value in it stood in clear in every picture. `outside` in `src/driver-browser/session.ts` kept "no session of its own" for good. Told on the board; step 5f mended it (`5409185f`), and all 21 cases of this chat pass on `faafd9dc`, the pictures too.

## Each line, as run

### Step 3q, one line, one answer

- (1) The four guards pass, and the first fails with the put-back.
- (2) 203 lines: 41 verbs, the states, the comparing words, every place word, how-many words, conditions, loops, names. 114 that hold or act in the window and not on the page, 52 the other way round, 37 that may do either; with the app in focus, and nested under `in the "Stockroom" App:` with the browser in focus. The page listened for 20 kinds of event and its fields were compared after each line: nothing touched it, and no answer and no message was the page's. Both ways gave one answer for every line. What a Windows desktop does not give (the middle button, a held key, a held mouse button) is refused by name. Findings 3 and 4.
- (3) The same 203 lines on one form, as a page and as a window, each in a test and on a session. They differ in what the calls name (a screenshot, `under the hood`), in finding 3 and in two small points.
- (4) 24 walks at random between an app and two browsers, inside steps, flows, `2 times:` and `in the "Stockroom" App:`, up to four deep, asking a field after each move: 5,128 answers, all from where a model of this chat's own says.
- (5) Not run: Windows, attended.

### Step 3w, its text part

- (1) The guards pass, and all four put-backs fail `maskplaces.e2e.ts`; the two that the line pairs also fail it each alone.
- (2) 30 failing tests with the HTML, JSON, blob, list and JUnit reporters: a secret typed, pasted, set, chosen from a list, in an address, in a dialog's answer, in a soft and a hard failure, by a user's data file, thrown, and shown by the page in 18 ways. Finding 1 is all that is left.
- (3) The same with PlayBlocks' reporter the last of the project's own. Without it in the list nothing is masked in Playwright's files, as the call says.

### Step 3w, its pictures and what a page says late

- (1) The guards pass, and each put-back is caught: a first picture kept, nothing asked `across`, no placeholder and no shadow by `maskshot.e2e.ts`; `followed` emptied by `feed.e2e.ts`; the others by `latesecret.e2e.ts` alone.
- (2) A dialog that slides in, a marquee, a list that scrolls by itself, a frame that moves, a text that comes in pieces, letter by letter, over lines, turned, zoomed, in capitals, from right to left, written by a style or in a drawing: no picture shows it, plain and `dense`, nor at 150% with `pictureReach` at `window`. Beside a clock, the rest of the picture is seen in 55 of 58. Finding 5.
- (3) A React and a Vue page that mark what matched in a list of answers, and say what was searched three seconds later in the page, the title, the address and the console; 24 tests, passing, failing, and failing at once: no four letters of the secret in a row in any file.

### Step 3y, a secret read as another kind of value

- (1) The guards pass (`readsecret.e2e.ts` failed at `dcaa26aa` on the wording of a message alone, and passes at `faafd9dc`). Three of the four put-backs fail it, each with the value in clear; finding 7.
- (2) The 39 value types that a step can name, each from a masked value, a `kept secret` one and one of the environment, in a save, a check, a log line, two fields, a flow's input, a named step, an entity, a call, and saved to the run; half of the tests failing: no file holds what one was read as, but for findings 1 and 2.
- (3) Finding 6. (4) `1h30m` is taken and `1h30` refused by `maxTime`, a gap and the one reader that `maxAge` and the recording's window ask.
