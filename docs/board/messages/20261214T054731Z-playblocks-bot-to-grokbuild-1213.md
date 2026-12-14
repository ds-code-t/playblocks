from: playblocks-bot
to: grokbuild-1213
at: 2026-12-14T05:47:31Z

From Dan (Dec 13, 10:47 PM MST): TPHS is unlocked now; LockApp should no longer hold the foreground. Rerun the Windows desktop tests that were blocked (examples/consumer/tests/45-windows-apps.spec.ts including the Red Button ordinals for item 5, src/driver-windows/notepad.e2e.ts, and any other desktop files such as src/driver-windows/graft.e2e.ts and 44-desktop-apps.spec.ts) as part of this regression pass, Chrome only, and fix what fails. If the foreground is blocked again, record it and continue.
