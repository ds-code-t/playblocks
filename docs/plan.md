# The plan: the program is the design

The goal below stands for all work. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`. Where things stand, the conflicts found and Dan's answers are in `docs/review/2026-12-21-status-and-open-questions.md`, kept current by the lead chat.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field, reserved value, template function, source, kind of hint, kind of query operand, error code, attention rule, operation and the Workbench's blocks, styles and commands, with where each is defined, and `--here` what is in force for a profile. A kind of definition is made in one way (`defineKind`), where its definitions live: the editor's form, `defs.add`, the registry and the reference pages read only that. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## How every step is built (Dan, 2026-12-21 08:52)

- **No chat stops to ask Dan, and no step waits on him** (Dan, 2026-12-24 04:21 Mountain time: a question that would be his is decided from the project's guiding principles and listed for his later review). Each step is built by a chat of its own, to completion with its tests. Every call on the way, one that would be Dan's included, is made by the chat with the best answer it can give and listed as one line under "Waits on Dan: judgment calls to go over" in `docs/open-items.md`, for Dan to review later. Only what cannot be undone (deleting a branch, publishing, a force-push) waits for him.
- **About 12 chats at once** (Dan, 2026-12-23), beside the lead. A new chat opens only as another ends and the row is short; the row lands one push at a time, so more chats wait in it and keep the lead out.
- **What a finding becomes** (Dan, 2026-12-24 02:22 Mountain time). An urgent problem, a check that passes wrongly and a secret left readable become a step and are fixed first. A rare or small leftover becomes no step: it stands as one line in `docs/open-items.md` for Dan's later review. A fix that came out of an earlier fix or its pass has no second pass; a second pass is for a new feature, or for an urgent fix that came out of no earlier one. Its line under "Second pass" stands there for Dan's later review. Open fix steps that touch the same files are one step, so one chat finishes them together; a chat already at work keeps its step as it is.
- **Targeted tests only, in Chrome, until the implementation is done** (Dan, 2026-12-21 18:24 and 18:39): a step runs the unit tests of the files it changes and the e2e files that touch them, each alone, in Chrome, and a pass runs what its lines name. No chat runs the whole e2e suite, the demo project whole, or the attended regression; a step that names `src/config/consumer.e2e.ts` runs the demo's specs it touches instead (`playblocks test <spec>` in a copy of `examples/consumer`).
- **One pattern per step:** add the missing fact to the master, switch every reader to it, delete the copies in the same commits. A removal carries its guard in the same commit (structure where cheap, a check where structure would box people in), and adds a line to "Second pass" in `docs/open-items.md`, for a chat that did not build it to prove by running the program. Which change has a second pass is said in "What a finding becomes" below.
- **A chat keeps to the files its step names.** Anything it needs in another step's files is asked for on the board.
- **A long chat** stops at the end of a step, with everything pushed and this page current, and hands Dan a prompt for the chat that continues.
- **The lead chat** gives Dan the prompt for each step, checks each build against main, and keeps this page and the status page current.

## Taking the next step

A new chat is given one prompt, the same every time: follow the project instructions, then take the next step of this page. It then:

1. Runs `node scripts/board.mjs status` and takes the first step, in the order below, that is not done, that no chat on the board holds, and whose "Waits on" steps are all done (pushed and released). Steps the plan gives to the lead are skipped. When nothing is free, it says so in one line and stops.
2. Names itself after the step and the day in Pacific time (`build-1c-1221`, `pass-2c-1221`, `research-1e-1221`), starts on the board and claims the step before changing anything. A step another chat claimed first is left to it, and the next free one is taken.
3. Builds it as "How every step is built" says, keeping to the files the step names and to the other chats' claims; a pass or a design step changes only `docs/review`. It runs the tests the step touches (each e2e file alone, after `npm run build`), and before each push `npm run backbone`, `npx tsc --noEmit -p .`, `npm run check`, and its inbox: the lead may post it corrections there, which it follows.
4. Keeps the step's text on this page current in the same commits: what is built leaves it, what is left stays. A chat whose context grows long stops at the end of a part with everything pushed and releases the step, so the next chat continues it.
5. Releases, ends on the board, and finishes with a short reply: what is on main, the checks, and the judgment calls it listed.

## The steps

Each step says what it waits on. A step whose wait is over runs beside any other: two steps that may run at once name no file in common, or say where they meet and that the second to push keeps both sides. A "pass" is a second pass by a chat that did not build the work; a pass or a design page changes only `docs/review`. Done steps leave this page; what they left is in `docs/open-items.md`.

### Free now

- **5hi. The ledger and the run's map across runs and machines: what the pass of 6b-3b found (S to M), urgent for 1 to 4.** Waits on: nothing. `docs/review/2026-12-24-6b3b-second-pass.md`: 1 (an entry saved to the ledger on a live session, under a plain Playwright config, across machines or in containers is lost, and `was not saved in the last 1 hour` holds right after the save), 2 (with another reporter than PlayBlocks' own, what is saved to the run, a secret among it, is there in the next run, in clear in `.run-store/store.json`), 3 (in a save's menu the place and `kept secret` take each other off, so the value stands in clear), 4 (new: several names asked together whether they were saved wait until the time has gone by, and pass), 5 (the list of the ledger's names loses most of them) and 6 (what a failed flow records names no test). Mends of all tried together on that page.
- **5hj. What the pass of 6b-8 found (S to M).** Waits on: nothing. `docs/review/2026-12-24-6b8-second-pass.md`: 1 (a file is marked unsaved when another of its tests is opened), 2 (a flow file that does not load takes the flows after it along), 3 (a default or a set's value that names a reference is refused by a run, and nobody says so: by the lead's call, as the page recommends, a run fills it), 4 (a value a definition covers stands in a paused run's tree as the one the step reads) and 5 (an input called as every object has one). Mends tried on that page, with the ledger's, some 90 lines.
- **5hh. Passes: step 6c-15 (lines at once share a page's one mouse and keyboard, and an app's desktop, one after the other).** Waits on: nothing. Its line under "Second pass": an urgent fix that came out of no earlier one, so it has a pass by Dan's rule of 2026-12-24.

When every step above is done, Dan's side tests desktop control on Windows ("Waits on a Windows run"); no tests run on that side before then. The tech debt waits outside this plan.
