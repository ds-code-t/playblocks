# remote

Remote machines (design part 7, 2026-12-06). The machine runs only the lowest layer; the script and everything above the desktop backend stay on the initiator.

- `server.ts`: `startMachineServer` (`playblocks machine.serve`): one server per machine on its own port (4460), TLS (`cert.ts` makes a self-signed certificate initiators pin), an IP allowlist checked before TLS (`allow.ts`), the GitHub organisation or team check once per connection (`github.ts`, cached), the version check (`version.ts`), driver commands only (`MACHINE_COMMANDS`, `DESKTOP_CALLS`), a log of who sent what, tunnels to Playwright's own server and to an app's DevTools port, the run map held for an initiator, and whole runs when the machine allows them (`--whole-run`).
- `client.ts`: `MachineClient` (connect, commands, the queue, tunnels) and `RemoteUiaBackend`, the machine's desktop backend under the initiator's desktop driver.
- `relay.ts`: the relay for machines that may not open a port (`playblocks machine.relay`).
- `queue.ts`: slots and the desktop lease in one queue, by priority; a Selenium Grid's sessions count as the desktop taken.
- `machines.ts`: benching, requirements ("Windows 11 with Edge") and load balancing.
- `facts.ts`: name, OS, IP, screens, scaling and session, the same shape for initiator and machine (screens on Windows through the Windows helper, `src/win-helper`).
- `wholerun.ts`: whole-run mode on the machine: one checkout per repository and branch or commit, cloned once with the caller's GitHub token (in git's environment only) and only updated after, packages installed again when the lockfile changes, the tests run as the test user, and checkouts unused for `--keep-days` (7) deleted. Only the organisation's repositories.
- `install.ts`: `playblocks machine.install`, run on the machine as the test user: installs PlayBlocks for the server (npm run by Node, no shell). With `--autostart` it also starts the server at each logon in the user's session (Windows: a Task Scheduler task through the Windows helper; Linux: a systemd user service; Mac: a launch agent); without it the machine's owner starts the server their own way (guide/running.md, Setting up a machine). No script, no administrator rights; `--plan` only says what it would do.
- `ops.ts`: `machine.serve|status|pause|resume|log|relay|install`. The initiator's `machines.*` (with `machines.run`, which starts a whole run and holds its run map) and `desktop.scan` live in `src/steps/machinesops.ts`.
