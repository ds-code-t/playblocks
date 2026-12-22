# The board: several chats working on PlayBlocks at once

Dan, 2026-12-06: several Claude chats in this Project may work at the same time (one building, one planning, one following up open items). They coordinate through this board on `main`, so none overwrites, duplicates or contradicts another's work. Use `scripts/board.mjs` for every board action: it fetches main, writes the board in a private copy of main of its own (`.git/pb-board`), and pushes at once. It never rebases, merges, stashes or commits anything in your checkout; when main moved meanwhile it pushes nothing and says to run the command again. It never overwrites a claim.

## Words

- **Claim**: a chat's hold on a piece of work (an open item, a build area, a set of files). Only one chat holds a claim at a time.
- **Hold** and **lock** are Dan's words for decisions: "hold" means recorded, not yet approved; "lock" means Dan approved it. They are recorded in `docs/plan.md` and `docs/open-items.md`, never on the board. A claim is not a lock.

## 1. Start (every chat, every time)

1. **Access.** Check you can read and push `ds-code-t/playblocks`: attach the repo with push access (in a Claude Code session: `add_repo` with `access: "push"`), clone or pull it, and run `git push --dry-run origin HEAD:main`. If you have no shell, no Git, or no push access, tell Dan at once in one line, ask him to start the chat where it has them (or grant them), and until then work read-only: plan and discuss, change nothing.
2. **Read** `AGENTS.md`, this file, `docs/plan.md`, `docs/principles.md` and `docs/open-items.md` from the latest `main`.
3. **Name the chat** with a short role and the date, for example `planning-1206`, `build-remote-1206`, `followup-1207`. Dan may give it. Then:
   `node scripts/board.mjs start <chat> "<what this chat is for>"`
   It lists the active chats, the claims and your messages. Read what the other active chats are doing (`docs/board/chats/`).

## 2. Work

- **Claim before you change anything** (code or docs beyond the board):
  `node scripts/board.mjs claim <chat> <item> "<files or areas it touches>"`
  Items are named after the open item or area: `oi-25-layer-cut`, `build-remote-machines`, `design-session-g23`. If the command says another chat holds it, do not work on it: post a message to that chat or pick something else.
- **A name is its checkout's.** Two chats may name themselves alike in the same moment. Whatever writes on the board (a claim, a message, a note, a release) is refused under a name that was started in another checkout: start under a name of your own and take another item. A chat whose checkout is gone starts anew the same way, and releases what it held under the old name.
- **When a claim's files change,** say so on the claim you hold: `node scripts/board.mjs touches <chat> <item> "<files or areas it touches now>"`.
- **Decisions with Dan** go where they always go (`docs/plan.md`, `docs/open-items.md`, with the reasons behind the design in `docs/principles.md`), in small commits of their own, rebased on the latest `main` before pushing. On a conflict keep both sides' intent; never drop or revert another chat's lines or commits.
- **Planning chats change documents only.** Code belongs to the chat that claimed it.
- **Heartbeat:** every command updates your chat's "last seen". During long work, at least every 30 minutes: `node scripts/board.mjs note <chat> "<one line of progress>"`.
- **Before each push of real work,** run `node scripts/board.mjs status <chat>` and read any new messages.

## 3. Talk to other chats

- `node scripts/board.mjs post <chat> <other-chat|all> "<message>"` writes one file per message in `docs/board/messages/`, named by time, sender and receiver, so two chats posting at once never collide.
- `node scripts/board.mjs inbox <chat> --mark` shows messages to you or to all since your mark, then moves the mark.
- Use messages for questions, hand-overs ("oi-25 is yours now"), warnings ("I am changing src/steps/run.ts until 18:00") and requests to release a claim. Answer within your next work step.
- Something only Dan can decide is asked of Dan, not settled between chats. If two chats disagree, both say so to Dan.

## 4. Finish

- `node scripts/board.mjs release <chat> <item> "<what was done>"` when an item's work is pushed (or given up).
- `node scripts/board.mjs end <chat> "<summary>"` when the chat stops working; it refuses while you still hold claims.

## Stale chats and claims

A chat not seen for 1 hour is stale, and so is every claim it holds (a claim is as fresh as its chat's "last seen"). Another chat may take a stale claim over: post a message to the old chat saying so, release it on its behalf (`release <your-chat> <item>`), then claim it. Never take over a claim that is not stale; ask.

## Background builders and subagents

A chat that starts a background builder claims the work in its own name and tells the builder to keep to that claim's files. The builder does not need its own chat; the parent chat releases the claim when the builder reports back.

## Why the repo

A push to `main` lands whole or is refused when it is not built on the latest `main`; that refusal is the lock behind every claim (the command then pushes nothing, and running it again shows who holds the claim). Each message is its own file and each chat writes only its own chat file, so concurrent writes never touch the same lines. Project docs are replaced whole on each write with no version check, so they are not used. Claude's Project memory checks a version on every write; it may mirror `docs/open-items.md` for quick reads, but the repo wins when they differ.
