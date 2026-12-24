# Step 5dr: the second pass

Chat `pass-5fb-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5dr (what a run keeps beside a line in an app, and no secret in clear in the picture of a window that moves) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `13da6a681`, on Linux with the installed Chrome, Node 22.24, two cores. The guards and the main case of findings 1 to 3 were run again at `a81f91225` (steps 5dx, 5ec, 5fh, 5eg, 5ei and 6d-7 in it) and stand; finding 4 was measured at `c902c28c5`. "Older" means that the tree before the step (`990040291`) has it too, "left" that the step's own line asks for it and it is not so. Each put-back was made alone in a scratch copy; the mends were tried together in another.

Nothing ran on Windows. The apps are made-up windows of this chat's own, put in the place of the recorded one: they live by the clock, answer presses, the wheel and typing, take a set time to give their tree and their picture, and draw the secret in one colour, so a picture says by itself how much of it is in sight.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all eight files pass on both trees, and each of the nine put-backs the line names fails the file it names. Of 24 of my own, 12 go unnoticed (small points) |
| (2) a window that glides, shakes, fades and slides a dialog in | glides, slides, dialogs, lists that roll and secrets typed there: **no secret in any picture**, known first or found last, its tree read in 10 to 400 ms, after a step, at a failure, of what appeared, in `take a screenshot` and in a session's `screenshot`. **Not clean: a closed drop-down in a window that does not even move (finding 1), and what is away and back between two reads (finding 2)** |
| (3) the whenever lines | 28 lines under 16 kinds, limits over a step and over a block among them: every phrase, every kept window and every picture is of the place it was done in, and the step of a limit runs where the steps are. **Not where the test's own limit stops a `verify` (finding 5)** |
| (4) lines at once in the flip book | hold where a line names its place: of 272 presses none is told of another place (176 of 272 before the step) and none is drawn on another's picture; no picture tells a change its tab did not have. **Not for a press on a kept thing, from an app (finding 3)** |

The line cannot be struck yet. **To fix first: 1 and 2, a secret in clear.** Mends of 1 to 3 were tried together: some 45 lines, nearly all in `src/steps/maskshot.ts`.

## Findings, most important first

### 1. Urgent: a closed drop-down shows the secret that is chosen in it, in every picture (older)

```ts
await pb('save "Kx9QzTr4-secret-77" kept secret as "k"');
await pb('click the "Go" Button');       // an "Account" drop-down in the window has that value chosen
```

Nothing moves here. The whole key stands in the picture after each step, at the failure and in `take a screenshot`, known first and found last, and in a session's `screenshot`: 78 of 78 pictures of the window. The recorded settings window of the repository does it too: with `English` kept secret, nothing of `src/driver-windows/fixtures/settings.uia.json` is painted over.

The cause: `windowBoxes` in `src/steps/maskshot.ts` covers the innermost element that holds the secret. UI Automation gives a drop-down its value and, under it, its list's entries. The entry that is chosen holds the same words, and while the list is closed it has no rectangle, so there is nowhere to paint. The drop-down round it is left out, since it is not the innermost. The same for a tab or a button whose Text has no rectangle.

Tried, one condition: only an element that has a place and shows now keeps what is round it from being covered.

```ts
const outer = new Set(all.filter((n) => n.box && showsNow(n)).flatMap((n) => snap.ancestors(n)));
```

All of these are covered then. A drop-down with another entry chosen stays as it is.

### 2. Urgent: what is away and back between two reads of the tree stands in clear (left)

The window is read, pictured, and read again. Where both reads say one place, the secret is taken to have stood there. A loading bar comes over a list 80 ms after a press, pushes it down by 24 pixels and is gone 120 ms later:

| Pictures after a step, of 26 | Known first | Found last |
| --- | --- | --- |
| tree read in 10 ms | 0 show it | 0 show it |
| tree read in 120 ms | **25 show it, up to all of it** | **25 show it, up to all of it** |

The slower the tree, the longer what no read sees. 480 pictures each, at four speeds from 10 to 400 ms, started at any moment of the movement:

| How it moves | Known first | Found last | With the mend |
| --- | --- | --- | --- |
| glides, slides, dialogs, lists that roll | 0 | 0 | 0 |
| glides past its end and back, like a spring, or up and down for ever | 5 of 1,440 | 8 of 1,440 | 0 |
| shakes sideways by 10 px (up to 8% of it) | 21 | 22 | 0 |
| shakes up and down by 8 px | 19 | 26 | 0 |
| a bar comes and goes once, 100 or 250 ms | 102 of 960 | 70 of 960 | 0 |
| jumps by 20 px, three times | 91 | 62 | 12 and 6 |
| two secrets change places | 0 | 35 | 0 |
| is still on its way where the tree has it at its end | 200 | 139 | 0 |
| **the window itself slides, and its picture is copied off the screen** | **227** | **232** | 0 |

The last one is Linux, Mac, and Windows where a window cannot draw itself (`windowShot` gives nothing). There the picture is cut where the window stood at the read before, and the boxes count from the window's own corner, which is the same in both reads. Where a window draws itself nothing shows.

The causes: `covering` in `src/driver-browser/shot.ts` asks two reads alone, where a page also has its change log and the frames between (step 5de). And `coverOver` takes a place seen twice as where it stood, and covers no way from it.

Tried, some 35 lines in `keptWindow` and `windowShows`:

- **One more picture right after.** At rest it is the same, byte by byte, and nothing is done. Else the box round what differs is kept with the picture, and is covered together with the secret, now or once it is found.
- **Boxes told by where the window stands on the screen** (`frame.origin`), set back into the picture by its place at the read before.

The bar leaves nothing then. What still shows comes and goes at the very pace of the reads. The price: 2.5 pictures of the window for each one kept, not 1.4, and beside a secret what moves is covered too, a spinner for one.

What is drawn and not in the tree at all no read can tell: the first of the small points.

### 3. A press on a kept thing of the page, from an app, is of no step (older)

```ts
await pb('save the "Two" Button as "two"');
await pb('open the "Orders" App');
await pb('click {{two}}');
```

| In the log | `click {{two}}` | `click the "Two" Button in the 1st Browser` |
| --- | --- | --- |
| the press, the page's request, its console errors | **no step** | the step |

So whoever asks what a step did is told nothing of the request it failed on. With three such lines at once the press goes by the next phrase to end: 18 of 56 presses are told of another place, and 12 are drawn on its picture, which is what point (4) asks not to happen.

The cause: `onItsPage` in `src/steps/run.ts` takes the page in focus for where the steps are (`home.page === ctx.page`), also where an app is in focus over it. So the steps are still in the app while the page is pressed, and `stepOn` in `src/steps/watching.ts` finds no step there.

Tried, one condition: `home.page === ctx.page && !appInFocus(ctx)`. All rows are of their step then, and none of the 56 presses is of another place.

### 4. A test holds the window's tree twice for each picture, with no limit (older, twice as much since the step)

Each picture of an app keeps the two looks it was taken between (`looks`) to the test's end. Pages have a limit for this (`HOLD_ELEMENTS` in `src/steps/pictured.ts`, 30,000 elements in all). In an app whose window changes at each step:

| Elements | Held for each step | Before the step |
| --- | --- | --- |
| 1,000 | 4 to 6 MB | 2 to 4 MB |
| 3,000 | 12 MB | 6 MB |
| 8,000 | 33 MB | 16 MB |

With 1 GB for a worker, a test in an app of 8,000 elements ends after some 25 steps (`worker process exited unexpectedly`), and after some 50 before the step. With 4 GB that is some 120 steps.

My recommendation, not tried: keep of each look what `windowBoxes` asks for (each element's name, words, value, box and what it is in), and not the parsed tree; and the limit that pages have.

### 5. The test's own limit fails the test where it stops a `verify` (left)

```ts
await pb('whenever the test takes over 5 seconds, log "late"', async () => {
  await pb('verify the "Save" Button is visible');      // the 5 seconds are over by now
});
```

Over a `click` or an `ensure` the limit's step runs and the test goes on, as the step made it. Over a `verify`, on a page and in an app, its step never runs, and the test fails with `took too long: the "…" trigger stopped it`: the `verify` takes the limit's stop for its own check that failed. A limit on a step (`whenever a step takes over …`) is right over both.

Tried without success: `runPhraseCounted` in `src/steps/run.ts` letting a `TriggerStop` through, one condition. What runs a line softly takes it too.

## Small points

- **For Dan's look:** the price of finding 2, one more picture of an app's window for each one kept, and what moves beside a secret covered with it. My recommendation: take it, once the Windows run has told what a picture there costs.
- **Drawn and not in the tree.** Where an app's words fade out after its tree has let them go, or fade in before it has them, or show for less than a read takes, the pictures show them: known first, 189 and 74 of 480, and 72 of 960. Whether real apps do so was not tried: a line for "Waits on a Windows run" would be a window of WPF and one of WinUI that fades and slides a word kept secret.
- **No rectangle, and nothing round it that says the words:** in clear, as nothing says where. So is what the helper leaves out of a very long list (past 2,000 in one parent, `cut`), and a code of six digits with one in each Text (step 5eh's call). A card in groups or in four cells is covered.
- **`take a screenshot of the "x" Text` while it glides** holds 60 to 90% of it, the rest being what stands beside it: it is cut where the thing was found, before the picture.
- **Most presses of lines at once stand on no picture:** 244 of 272, since the picture before them is of another place. That follows from the step's rule, and is right as far as it goes; the flip book shows none of them.
- **What a step costs:** PlayBlocks' own part of a step in an app of 3,000 elements is 472 ms, and 364 before the step; with the mends 484. Of 300 elements 142, 129 and 146.
- **No guard of the step notices:** which masks were known told as of after the picture; the looks kept as the first and the last of all tries; `maskScreenshots: false` in an app; the look `take a screenshot` starts from, either way; the window at a failure, and of what appeared, covered by one look alone; every element that holds a secret covered, and not the innermost; a trigger at a phrase's end asked where the steps are, and one at a step's end asked at the phrase's place; the place of a phrase that failed asked late; `shots.timeline` with no tab named.

## What was run

- **(1)** The five unit files and the three browser files on both trees. The nine put-backs of the line and 24 beside it, each built and run alone.
- **(2)** 28 ways to move or show, by four speeds, known first and found last: 26,900 pictures by a clock of the lab's own. Ten windows in whole tests, their tree read in 10 and in 120 ms, with a hard failure and with soft ones only: some 3,100 pictures after steps, at failures, of what appeared, whole and in part. 176 pictures of a secret typed into a field that glides away. 300 of a live session. 21 ways for a still window to hold a secret. The same with nothing told shows the secret in each.
- **(3)** 28 lines, 11 of the kinds on `a81f91225` and 5 on `13da6a681`: the app in focus, in front, at the end, under a colon, `switch to` in a line, kept things, a condition, `if able to` with its `else`, a flow, a gesture, a key, a second tab. Under each: a phrase and a step that start and end, done there, elsewhere and as `switch to`; `every 1 second`; a change of the page; a picture; limits of 60 and 100 ms on a step and one on the test. After each line the test was asked where it is. Each kept window was opened, each picture's colours asked.
- **(4)** Seven sets of two and three lines at once in two tabs and two apps, four times over, with and without a whenever line of their own: 328 presses and 152 pictures, each press held to where it was given, each change to the picture before it in its tab. The same on the tree before the step.
- **The mends** of 1 to 3 together, on `13da6a681`: the type check, `keptwindow`, `shot`, `windows` and `ondriver`, and on Chrome, each alone, `appbeside`, `apphooks`, `noplace`, `atonce`, `keptbeside`, `otherplace`, `colonplace`, `ledplace`, `elsewhere` and `named` pass. They are not on main.
