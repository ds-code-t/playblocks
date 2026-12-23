# Step 5dj: the second pass

Chat `pass-5ee-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5dj (what words stand on, the prompt of a password box, an answer made ready for a Dialog) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page.

The tree under test is main at `e170da98`, on Linux with the installed Chrome, Node 22.24, two cores. The main cases of findings 1 to 8 were run again at `df57d883` (6a.8, 6c-8, 6c-10 and 5cu in it) and stand. "New" means that the step brought it, "older" that the tree before the step (`cef6ab2c~1`), built and run beside it, does the same. Lines ran in a test and on a live session started by its own operation. "In sight" and "lost" are said by the pixels: a picture of the page with its words and one without. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows, and the reader in the page (the fallback without DevTools) was not tried.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | all nine files pass. 14 of the 15 put-backs fail their guard, each for its own reason. **A see-through colour taken for a solid one is noticed by none** (finding 9) |
| (2) real pages in modern colours: Tailwind 4, shadcn in two themes, daisyUI in its 35 themes, Web Awesome, Radix; light and dark, with scrims, sheets, badges, glass | 6,950 texts against the pixels. The tree before says that 135 in sight are not there, main says it of 2 (finding 7). **Not so in a frame on a dark page: finding 1** |
| (2) 36 random pages, 2,420 texts | none in sight is said to be nowhere. 67 that are lost count as seen; those looked at are of the kinds the open items list, or on the edge of the cut-off |
| (2) 5,733 colours as Chrome writes them | 5,715 read, none off by more than 3 of 255. Not read: `hsl(none 0% 50%)`, a grey made by `hsl(from …)`, so its words count as seen |
| (3) what a sheet covers | the same in ten ways to write its colour, at seven strengths, whether it takes the pointer or not |
| (3) what a status message's colour says | right for 379 of 448 alerts in Tailwind's colours, 112 before the step. **On a dark blue card a red one is an Info Banner: finding 4** |
| (4) Dialogs, in lines at random and by hand | in a test 70 random lines do what they say, and none leaves an answer behind. **On a session a line that was stopped does: finding 2. An answer that another takes the place of counts as given: finding 3** |
| (5) thousands of words on see-through grounds | 5,000 words are read in the time they took before; writing them takes 0.2 s more at the worst (a table of 5,000 see-through cells on a sheet, 0.4 s for 0.17 s) |

The line cannot be struck yet. **To fix first: 1 to 4: each passes a check that should fail, or says yes to a Dialog nobody spoke of.** Mends of 1 to 4, 6, 7 and two of 8 were tried together, some 100 lines: nothing of these is left but what 7 names, the guards and 12 neighbouring browser files pass with them (`outside.e2e.ts` fails its tests 15 and 16, as on main: step 5dh), and so do the unit tests of `driver-browser`, `snapshot`, `agent` and `watch`.

## Findings, most important first

### 1. Words in a frame are held against a dark page that does not show through it (new)

Chrome lets a page in a frame stand on what is round it only where both have the same `color-scheme`. Where they differ, the frame has a canvas of its own: white in a dark page, dark in a light one. The step takes what the frame stands on, always.

| Page | In a frame of it, of the same site or a `srcdoc` | What a line says |
| --- | --- | --- |
| `color-scheme: dark`, ground black or Tailwind's slate-950 | black words, in sight on white | `ensure the "…" Text is visible` fails, **`ensure no Text contains "…"` holds** |
| `color-scheme: dark`, no ground | words in `#111` | the same |
| `color-scheme: dark`, any dark ground | white words, lost on white | **visible** |
| light | a page with `color-scheme: dark`, white words on its dark canvas | not there (older) |

The first three are right on the tree before. It is no rare page: `next-themes`, which shadcn's guide sets up, writes `color-scheme: dark` on the root, and a preview, an editor or a help page in a frame says no ground of its own. A frame of another site is read by itself and is right, or not told.

The cause: `canvasOf` and `groundUnder` in `src/driver-browser/domsnap.ts` ask the frame's element whatever the two schemes are.

Tried: `color-scheme` among the styles read (last in `STYLES`, so a kept reply still reads), a page is dark where that says so and else where its root's words are white, and only a frame of the same scheme stands on what is round it (some 15 lines). All eleven frames are right then, and so is a page whose root has `color-scheme: dark` and words of nearly white (`#fafafa`) with no ground, which is said to be empty now. A guard: black words in a `srcdoc` on a black page with `color-scheme: dark`, and white ones.

### 2. On a session, a line that was stopped at a Dialog goes on, and says yes to the next one (older, against the step's promise)

A step on a live session that meets a Dialog its line does not speak of stops and says so. Once that Dialog is answered, the line goes on in all that does not touch the page:

```
click the "Twice" Button, then accept the Dialog, then accept the Dialog    stops at the second: "Two?"
dialog dismiss
click the "Delete" Button                                                   "Delete all?" is accepted
```

The second `accept the Dialog` has made its answer ready meanwhile, and waits as long as a step waits (5 s by default). The same after `if able to click the "Ask" Button, accept the Dialog`, and after 3 of the first 30 random lines. And `click the "Ask" Button, then save "late" as "x"`, stopped at the click and answered, saves `late` over what `x` held. A service call or a flow behind the click would run too (by the code; not tried).

The cause: `runNoted` in `src/agent/drivestep.ts` refuses what a stopped line asks of the driver, and nothing else.

Tried: the host says at each phrase whether its line was stopped, and takes no answer from one that was (six lines there and in `src/steps/ondriver.ts`). Then the next Dialog stops its step, nothing is saved, and the 30 lines are right.

### 3. An answer that another takes the place of counts as given (older, against the step's call)

A browser holds one answer. A second made ready takes the place of the first, and the first line then finds its own gone and takes it for given:

| Line | What happens |
| --- | --- |
| `run "Its own", then accept the Dialog`, a flow that answers one Dialog itself and opens no other | **passes**, where the call says that it fails |
| `run "Two of its own", then accept the Dialog`, a flow that answers its first and then opens a prompt | the prompt is dismissed, and the line **passes** |
| in the background `click the "A" Button, then accept the Dialog`, beside it `click the "Late" Button, then dismiss the Dialog` | both pass with no Dialog; in the same test the next line's "Delete all?" is accepted |

The cause: `armed` in `src/steps/session.ts` is one slot, and `answerGiven` in `src/steps/run.ts` asks only whether its own is still in it.

Tried: an answer knows the one made ready before it, and whether a Dialog has it (some 25 lines). The last made ready is given first, so a flow's own come before its caller's. Then the first line fails, the prompt is accepted, and of two at once the one that had no Dialog says so. Which of two lines at once a Dialog belongs to is still a guess: the last to make its answer ready has it.

### 4. On a dark blue card a red alert is an Info Banner (new for `oklch`, older for hex)

`<div role="alert">` in red-400 on Tailwind's slate-800:

```
ensure no Error Banner exists                              holds
ensure the "Payment failed" Error Banner is visible        fails
ensure no Info Banner exists                               fails
```

The same for amber and green, on slate-800 cards, on indigo-950 and on a navy of one's own; 69 of 448 alerts. `ensure no Error exists` is right, since that type goes by the role. On the tree before, Tailwind 4's colours are not read and every alert of these is an Error Banner, a green one too; in hex it has this fault.

The cause: `severityOf` in `src/snapshot/wordsfirst.ts` asks the ground before the letters, and the ground is what the message stands on, its own or not. Slate-800 is blue enough to say `info`.

Tried: the letters first (two lines change places). 448 of 448 are right, and `attention.e2e.ts` and `iconlooks.e2e.ts` pass. White letters say nothing, so a message on a red ground still goes by that.

### 5. `click every "Delete" Button, then accept the Dialog` answers the first and dismisses the rest (older; for review)

Three rows, each asks: the first is deleted, the other two are not, and the line **passes**. So do `click the 1st to 3rd …` and `click the 1st "Drop" Button and the 2nd "Drop" Button, then accept the Dialog`. On a session the line stops at the second. The listed call says that of `2 times` the last is answered, so here the two differ. `for every "Delete" Button, click it, then accept the Dialog` answers each.

My recommendation: where one phrase acts on several things, the Dialog of each has the answer, as a person reads it. Else the line is refused with the loop as the way to write it. Not tried.

### 6. Two lines at once on one page lose a press, and both pass (older; found on the way)

`inBackground('Back', () => pb('click the "A" Button'))` beside `click the "B" Button`: in 8 of 12 tests one of the two was never pressed, and no test failed. Two `click()` of Playwright at once do the same, 27 of 30: there is one mouse, and the second moves it before the first has pressed.

Tried: a page is given its input in turn (`giveGesture` in `src/driver-browser/gesture.ts`, ten lines). 12 of 12, and 15 of 15 for two lines side by side.

### 7. Words in sight that are said to be nowhere, where the reply does not say what is under them (older)

Each fails `is visible` and holds `ensure no Text contains …`; each is the same on the tree before.

| White words | Tried |
| --- | --- |
| in a `<dialog>` or a popover with no ground, or a glass one, over a dark `::backdrop` (a picture's lightbox with its caption and Close) | under what stands in the top layer the ground is not told (one line), since DevTools' reply has no backdrop |
| with `mix-blend-mode`, on a sheet beside them (Tailwind's `mix-blend-screen` on a hero: the 2 of the real pages) | the blend is held against what is under the words, not the boxes round them (five lines) |
| on a dark sheet over which a white one lies that is cut off there: the next slide of a carousel, a section cut by `clip-path`, a turned box | a sheet is where those round it leave it (`clipTo`, which the hit tests have), and one cut to a shape or turned may lie there or not (some 12 lines moved, five new) |
| over a mask, an inset shadow, a thick border, a `backdrop-filter`, in a `filter: invert()` | not tried; rare |

### 8. Other answers to a Dialog (older)

- **`accept the Dialog` empties a prompt:** `prompt('Name?', 'Bo')` gives the page an empty text, where a person who presses OK gives `Bo`. In a test, on a session and by the operation `dialog`. Tried for a line, in a test and on a session: the prompt's own text where the line gives none (two lines).
- **A Dialog a new tab opens as it loads is sometimes dismissed before anybody hears it,** and the line fails: `click the "Tab" Button, then accept the Dialog` on a session, 7 of 40 on main, 2 of 40 before. In a test it came once in some 30. The listener is put on each page once it is told of; one on the browser's context hears all. Tried in a test alone (24 of 24, which its rate does not prove).
- **Two Dialogs from one press cannot be answered in a test:** the second is dismissed before `then accept the Dialog` stands ready, and the line fails and says that none opened. My recommendation: the answers that follow one another are made ready together.
- **A test's own `page.on('dialog', …)` cannot answer:** PlayBlocks dismisses the Dialog first, and the test fails with Playwright's `Cannot accept dialog which is already handled`. My recommendation: with no answer ready and a listener of the test's own on that page, it is left to that.
- `if able to click the "Ask" Button, accept the Dialog` fails: the condition's press has no answer ready. It says so.

### 9. Put-backs no guard notices

28 were made, the line's 15 among them; six are noticed by none. A line for each, the first three tried:

| Put back | A line that notices |
| --- | --- |
| a see-through colour is a solid one in `effectiveBg` (the line's own) | in `GROUNDS` of `wordsground.e2e.ts`: `rgba(0, 0, 0, 0.1)` with words in `rgb(230, 230, 230)`, not seen, for `own` and `drawn` |
| it is none in `effectiveBg` alone | the same with `0.9` and `rgb(26, 26, 26)` |
| a phrase that fails after its Dialog does not say that the answer was given (`withAnswer` in `src/steps/loop.ts`) | in `readyanswer.e2e.ts`: `try click the "Slow" Button, then accept the Dialog, then click the "A" Button`, where Slow asks and then keeps the page busy for longer than the step has |
| `showsBeside` compares a ground by its colour and not by what it comes to | a bar with no ink on a ground like the one under it |
| a frame read by itself stands on white | white words in a frame of another site |
| a picture under words is not told (`data-pb-bgimg`) | a photo beside the words |

`beside` cannot have the first two rows: words that show on the boxes round them and not on a sheet over those are the kind the open items list.

## Small points

- The step's call on a root with white words names one side. On a light canvas, with `html { color: #fff }` and `body { color: #111 }` and no ground, the dark words in sight are said to be nowhere, which holds a check that something is not there. The mend of 1 leaves it where no `color-scheme` is said.
- White words on a white gradient of their own box, in a dark page, count as seen: the kind the open items list for a sheet, on any ground that is no plain colour.
- Letters weaker than the ground lets see (`rgb(255 255 255 / 0.1)` on light grey) are held at full strength, so they count as seen (older).
- A gradient nothing shows through, on a sheet that lets the pointer through, covers nothing; the same in a plain colour does (older).
- A field's prompt is a Text, and `ensure the Page contains "Your name"` does not find it (older).
- A see-through ground under the cut-off is none, so shadcn's dark outline button is told as standing on `10,10,10` where it is `20,20,20`. It loses no words.
- The call's own way out, `whenever the page is blocked, accept the Dialog`, never acts as a line inside a test: step 6d-7 has it.

## What was run

- The nine files of guards as they are and with 28 put-backs, one at a time.
- 12 pages of Tailwind 4 and shadcn's class strings, two of daisyUI in 35 themes, four of Web Awesome and Radix Themes, on both trees; 48 grounds of special kinds, eleven frames of the same site among them, three frames of another site, 36 pages at random (boxes in boxes, sheets, fades, gradients, frames; six ways to write a colour).
- 448 alerts: eight pages, seven ways to colour one, eight hues.
- Some 30 lines with Dialogs by hand, 70 at random against a model of what each should do, in a test and on a session, each followed by a Dialog no line speaks of; 24 tests in a project of its own (flows, the background, two browsers, tabs, pages that ask as they load or as they are left).
- Six pages of 5,000 words each, timed on both trees.
