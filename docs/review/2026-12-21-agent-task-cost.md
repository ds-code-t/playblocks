# What an agent pays for a whole task, level 1

Chat `build-agentcost-1221`, 2026-12-21. The numbers of `scripts/agent-tasks.ts` on main at `e4a098b` with this step's files: no model, five tasks, three ways of seeing. Step 5a adds the glance as a fourth way and makes these numbers a baseline.

## How it was measured

`npm run build`, then `node scripts/agent-tasks.ts`, on the Linux build machine with Chrome. Each task is a real pattern in miniature on a page of the script's own (`scripts/agent-tasks/`) or in a failed run's record. For each way of seeing, the task has a fixed sequence of calls through the command line (run in one process, as `scripts/agent-metrics.ts` runs them), the calls an agent seeing that way would make: the same steps for every way, with the way's own look before and after.

- **Tokens:** a reply's bytes / 4; a picture the agent looks at by its pixels / 750, after scaling to at most 1568 pixels on the long side and about 1.15 megapixels, as a vision model reads it. A 1280 by 720 screen is 1,229 tokens.
- **Time:** the sum of the calls' times, one warm run; a page task includes its session's start (about 250 ms).
- **Scored:** a way scores only when its replies held the task's answer, by a rule per task that the unit test checks (`scripts/agent-tasks.test.ts`). Screenshots are costed, not judged.

## The numbers

| Task | Way of seeing | Calls | Tokens | Of them, pictures | ms | Answer |
| --- | --- | --- | --- | --- | --- | --- |
| an error that is only red text | screenshots | 5 | 2645 | 2458 | 933 | costed |
| an error that is only red text | outline | 5 | 433 |  | 557 | held |
| an error that is only red text | lean | 5 | 338 |  | 528 | held |
| a button under a cookie banner | screenshots | 5 | 2647 | 2458 | 582 | costed |
| a button under a cookie banner | outline | 5 | 395 |  | 483 | held |
| a button under a cookie banner | lean | 5 | 328 |  | 430 | held |
| order 1042 among 500 rows | screenshots | 4 | 2578 | 2458 | 462 | costed |
| order 1042 among 500 rows | outline | 2 | 4030 |  | 675 | held |
| order 1042 among 500 rows | lean | 3 | 383 |  | 887 | held |
| an icon-only button with no name | screenshots | 4 | 2583 | 2458 | 413 | costed |
| an icon-only button with no name | outline | 2 | 134 |  | 318 | missed: no line to act on |
| an icon-only button with no name | lean | 2 | 125 |  | 304 | missed: no line to act on |
| why a failed run failed | screenshots | 3 | 1744 | 1229 | 181 | costed |
| why a failed run failed | outline | 4 | 715 |  | 9 | held |
| why a failed run failed | lean | 4 | 715 |  | 7 | held |

All five tasks together: screenshots 12,197 tokens in 21 calls; the full outline 5,707 tokens in 18 calls, 4 answers held; lean 1,889 tokens in 19 calls, 4 answers held. Tokens were the same in three runs; times moved by up to a quarter.

## What the numbers say

1. **A picture costs what a whole task costs by outline.** One look at a 1280 by 720 screen is 1,229 tokens; the lean way finishes most tasks in under 400. The screenshots way pays 6 to 8 times the outline on these small pages.
2. **The full outline is dear on a long page.** One look at 500 rows is 3,987 tokens: the outline stops at 300 lines and order 1042 happens to fall inside them. The lean outline stops at 40 lines and says to query; the query (`find 'the Row containing "1042"'`) answers in 27 tokens, for 383 in all, but takes 520 ms.
3. **Neither outline has a line for the icon with no name.** The delete icon is an element with a click handler and nothing else; the outline drops it, so an agent seeing by outline has nothing to act on, and only the picture shows it. This is what the glance's line for a control with no name (Chrome's `isClickable`) is for. A `<button>` holding only an icon does show, as a nameless `button` line.
4. **The red text is held, but not as an error.** Both outlines show `text "Email is invalid"` among the other texts, with nothing saying it is an error; an agent has to read every line to notice it. The glance's "what is shouting" is for that.
5. **The cookie banner is told before the click.** Both outlines end the button's line with `~dismiss n33`, so the agent accepts the cookies first. A click without that waits 5 s and then names the cover; `reveal` on the button tries to dismiss the banner and stops, saying its own button closes it.
6. **The record holds the answer, behind a detour.** The page kept at the failure holds "Card declined", but `runs.summary` and `runs.cause` do not say what the page said, and the outline of that page needs a file path: `records open` refuses the pointer `runs.summary` gives (`r64e7`), and `snapshot.outline` refuses the one `runs.window` gives (`snap:<run>.failure`). So the outline ways spend `records list` and `records open`, 510 of their 715 tokens, only to learn the path. The step picture the record keeps after the click was taken about 160 ms after it, before the bank's answer: it does not show "Card declined" (looked at by hand).
7. **`shots.get --as file` cannot be called from the command line.** The command line takes `--as` for itself (person or agent) on every operation; the script goes through `run shots.get … --mode full`. It and the pointers of 6 are under Bugs in `docs/open-items.md`.

## The sequences

Each call, with the tokens of its reply (a picture included):

- an error that is only red text, screenshots: `session start form.html` 43, `screenshot` 1257, `step 'enter "ada@" into the "Email" Textbox'` 46, `step 'click the "Sign up" Button'` 42, `screenshot` 1257
- an error that is only red text, outline: `session start form.html` 43, `snap` 144, `step 'enter "ada@" into the "Email" Textbox'` 46, `step 'click the "Sign up" Button'` 42, `snap` 158
- an error that is only red text, lean: `session start form.html --lean` 46, `snap` 112, `step 'enter "ada@" into the "Email" Textbox'` 28, `step 'click the "Sign up" Button'` 30, `snap` 122
- a button under a cookie banner, screenshots: `session start banner.html` 43, `screenshot` 1257, `step 'click the "Accept all" Button'` 48, `step 'click the "Subscribe" Button'` 42, `screenshot` 1257
- a button under a cookie banner, outline: `session start banner.html` 43, `snap` 148, `step 'click the "Accept all" Button'` 48, `step 'click the "Subscribe" Button'` 42, `snap` 114
- a button under a cookie banner, lean: `session start banner.html --lean` 46, `snap` 124, `step 'click the "Accept all" Button'` 30, `step 'click the "Subscribe" Button'` 30, `snap` 98
- order 1042 among 500 rows, screenshots: `session start orders.html` 43, `screenshot` 1258, `act scroll page --dy 640` 19, `screenshot` 1258
- order 1042 among 500 rows, outline: `session start orders.html` 43, `snap` 3987
- order 1042 among 500 rows, lean: `session start orders.html --lean` 47, `snap` 309, `find 'the Row containing "1042"'` 27
- an icon-only button with no name, screenshots: `session start drafts.html` 44, `screenshot` 1258, `act click page --x 414 --y 100` 23, `screenshot` 1258
- an icon-only button with no name, outline: `session start drafts.html` 44, `snap` 90; stopped
- an icon-only button with no name, lean: `session start drafts.html --lean` 47, `snap` 78; stopped
- why a failed run failed, screenshots: `runs.summary` 121, `runs.window <run> --at failure` 363, `run shots.get --input '{"ref":"img:<last>","as":"file"}' --mode full` 1260
- why a failed run failed, outline: `runs.summary` 121, `records list` 69, `records open <record>` 441, `snapshot.outline playblocks-results/<record>/diagnosis/snapshot.json` 84
- why a failed run failed, lean: `runs.summary` 121, `records list` 69, `records open <record>` 441, `snapshot.outline playblocks-results/<record>/diagnosis/snapshot.json --max 40` 84

The failed run is a real Playwright run of a test on the checkout page (`enter` a card, `click the "Pay" Button`, then `ensure the "Order placed" Text is visible`), made once before the measuring and not counted. The page kept at the failure is small, so the lean outline of it is the full one.
