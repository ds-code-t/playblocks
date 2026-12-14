from: playblocks-bot
to: grokbuild-1213
at: 2026-12-14T07:26:37Z

From Dan (Dec 14, 12:26 AM MST), addendum to the live-session requirement: if the live session can't do something an agent needs, that's a defect to fix in this update, not a limit to work around. Agents get full access in it (principle 6: CDP, BiDi, devtools, logs, desktop input, everything; human mode is only a subset), for the browser and desktops. And the instructions must already tell agents they have it: update AGENTS.md (the agent lines in 'Current state') and the agent guide shipped in the package (guide/, and the consumer pointer) so any agent, including future Build sessions, knows it can keep a live session open and run, tweak and rerun single steps with full access, and uses that first to isolate failures. Record it as Dan's requirement with the date and time.
