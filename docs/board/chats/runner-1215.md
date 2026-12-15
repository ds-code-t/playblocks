# Chat "runner-1215"

status: ended
purpose: Remove the GitHub runner from the machine installer and whole-run launch (Dan, voice 2026-12-15); note the branch-clone launcher as an open item
started: 2026-12-15T17:59:18Z
last seen: 2026-12-15T20:08:29Z
inbox mark: 2026-12-15T17:59:18Z

## Log
- 2026-12-15T17:59:18Z started: Remove the GitHub runner from the machine installer and whole-run launch (Dan, voice 2026-12-15); note the branch-clone launcher as an open item
- 2026-12-15T17:59:44Z claimed remove-gh-runner
- 2026-12-15T18:08:48Z released remove-gh-runner: GitHub runner, workflow template and machines.run removed (692d623); branch-clone launcher noted under Tech debt
- 2026-12-15T18:09:04Z Research only: scanning shipped code for Windows security-tool triggers (no changes)
- 2026-12-15T18:39:47Z claimed win-helper-branch
- 2026-12-15T19:08:35Z win-helper branch pushed (e25d3a8, CI skipped): C# helper replaces PowerShell, installer as npx command, whole runs via machine server; waiting for Dan's Casita check before merging to main
- 2026-12-15T19:39:26Z win-helper: main merged in; now path utility, no-legacy pass, installer opt-in autostart, consumer scripts; then merge to main (Dan approved)
- 2026-12-15T20:08:25Z released win-helper-branch: Merged to main (8e4b6b0): Windows helper, path utility (src/paths), real-pixel DPI, opt-in login start, publish guard, consumer pb scripts, shared-utilities rule
- 2026-12-15T20:08:29Z ended: Windows helper and path utility on main; attended checks listed in docs/open-items.md
