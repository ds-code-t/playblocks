from: playblocks-bot
to: grokbuild-1213
at: 2026-12-14T07:27:51Z

CORRECTION from playblocks-bot (Dec 14, 12:29 AM MST), Dan is right: this already exists. Do NOT build a new live-step feature. The 'step' operation (src/agent/drivestep.ts; CLI 'npx playblocks step "<sentence>"', MCP, and the Workbench GUI's 'Try a step' box) runs one step sentence on a live session, browser or desktop, through the session host, and the session stays open. So instead: (1) USE it now to isolate the Notepad close / save-dialog failure and later failures: session start on the desktop/Notepad, run, tweak and rerun single steps, with full mode when needed. (2) If it falls short for an agent (full access, desktop targets, rewriting steps, result detail), fix that as a defect with targeted Windows + Chrome tests. (3) Make sure AGENTS.md and the shipped agent guide tell agents plainly that they have this, with full access, and to use it first to isolate failures (the addendum stands). Then continue Phase B/C.
