# Investigations, one file each

Each file here is one investigation, written so it can be handed to a fresh chat or model as it is (Dan, voice, 2026-12-11 16:18). The index is [../investigations.md](../investigations.md), which also holds the locked instruction.

## How to run one

1. Attach `ds-code-t/playblocks` with push access and read `AGENTS.md` from the latest main. It is the top authority.
2. Follow `docs/board/README.md`: name the chat, `node scripts/board.mjs start <chat> "<purpose>"`, and claim the investigation before writing. Never work on an item another chat has claimed.
3. Read the file's "Read first" list, then work the question.
4. **Investigate only.** Do not build, change the sandbox or the code, and do not hold or lock anything. Holds and locks come only from Dan.
5. Write the result under "Findings" in the same file, with the date and the chat name. Small findings are judgment calls; a finding that points to a large change is written up for Dan and stops there (the locked rule in `../investigations.md`).
6. Small commits rebased on the latest main; read the board inbox before each push; release the claim and end on the board when done. Never drop or revert another chat's lines or commits.

## Prompt to paste

Replace `N` and the file name:

> You are working on PlayBlocks (repo ds-code-t/playblocks, branch main). Attach the repo with push access, read AGENTS.md from the latest main, then follow docs/research/investigations/README.md to run investigation N, `docs/research/investigations/NN-name.md`. Investigate only: do not build, change code or the sandbox, and do not hold or lock anything. Write your findings in that file under "Findings", commit and push. If a finding points to a large change, write it up for Dan and stop there. When done, give me a short plain-words summary of what you found and what needs my decision.
