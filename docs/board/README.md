# The board: how several chats work on PlayBlocks at once

Dan, 2026-12-06 16:55: several Claude chats in the same Project may work at the same time (one building, one planning, one following up open items). They share this board in the repo, so none overwrites, duplicates or contradicts another's work.

## Why the repo

A push to `main` is all-or-nothing, and Git refuses a push that is not built on the latest `main`. That refusal is the lock: a chat that pushes second must fetch, rebase and look again before its change lands. Nothing is ever overwritten silently. (A Project doc is replaced whole on each write, with no version check, so it is not used for shared state. Claude's Project memory checks a version on every write and is safe, but it is a quick-read mirror only, never the record.)

## The three parts

1. **`docs/open-items.md`**: the one ordered list of what is open. Any chat may add, close or reword an item, in a small commit of its own.
2. **`docs/board/claims/<item>.md`**: one file per piece of work being done, created by the chat that takes it. The file name is the item (`oi-25-layer-cut.md`, `build-remote-machines.md`). Its first lines:

   ```
   chat: <a short name for the chat, e.g. "build-remote", "planning-dec06">
   since: 2026-12-06 16:55 (Dan's time)
   touches: src/data/, src/steps/lock.ts, docs/design.md part 7
   ```

   The claim is taken by committing and pushing that new file. If the push is refused, fetch and rebase: if a claim file for the same item arrived first, the work is someone else's; drop yours. Delete the claim file, in the commit that finishes the work (or in a commit of its own when giving it up).
3. **`docs/board/chats/<chat>.md`**: one file per chat, written only by that chat: what it is doing, what it decided with Dan, notes for other chats. Append; never edit another chat's file. To ask another chat something, add a line to your own file under "For other chats", naming the chat.

## Rules for every chat

- Start: fetch `main`, read `AGENTS.md`, this file, `docs/open-items.md`, `docs/board/claims/` and the other chats' files.
- Before work that changes code or docs: claim it. Never work on an item another chat holds; ask in your own chat file instead.
- Decisions with Dan go where they always go (`docs/design.md`, `docs/plan.md`, the judgment-call files), in small commits, rebased before pushing; on a conflict, keep both sides' intent and never drop another chat's lines.
- A claim not touched for 12 hours is stale: another chat may take it over, saying so in its own chat file.
- Planning chats change docs only; a building chat owns the code it claimed.
- The Project memory file `areas/playblocks-open-items.md` mirrors `docs/open-items.md` for instant reads; write it with its version check, and the repo wins when they differ.
