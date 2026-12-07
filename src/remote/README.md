# remote

Remote machines (design part 7, 2026-12-06). The machine runs only the lowest layer; the script and everything above the desktop backend stay on the initiator.

- `server.ts`: `startMachineServer` (`playblocks machine.serve`): one server per machine on its own port (4460), TLS (`cert.ts` makes a self-signed certificate initiators pin), an IP allowlist checked before TLS (`allow.ts`), the GitHub organisation or team check once per connection (`github.ts`, cached), the version check (`version.ts`), driver commands only (`MACHINE_COMMANDS`, `DESKTOP_CALLS`), a log of who sent what, tunnels to Playwright's own server and to an app's DevTools port, the run map held for an initiator.
- `client.ts`: `MachineClient` (connect, commands, the queue, tunnels) and `RemoteUiaBackend`, the machine's desktop backend under the initiator's desktop driver.
- `relay.ts`: the relay for machines that may not open a port (`playblocks machine.relay`).
- `queue.ts`: slots and the desktop lease in one queue, by priority; a Selenium Grid's sessions count as the desktop taken.
- `machines.ts`: benching, requirements ("Windows 11 with Edge") and load balancing.
- `facts.ts`: name, OS, IP, screens, scaling and session, the same shape for initiator and machine.
- `install.ts`: the installer scripts (server at logon as the test user, GitHub runner) and the whole-run workflow (`playblocks machine.install`).
- `ops.ts`: `machine.serve|status|pause|resume|log|relay|install`. The initiator's `machines.*` and `desktop.scan` live in `src/steps/machinesops.ts`.
