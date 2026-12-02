# driver-windows

Windows UI Automation driver behind the shared driver interface. `new WindowsDriver(backend, { app } | { window } | { pid })`.

- The UI Automation tree is converted into canonical markup (`uiaToMarkup`): control types become tags/roles, AutomationId becomes `automationid`, states become attributes, rectangles become `data-pb-box` relative to the window, scroll patterns become scroll data, and each node carries its native path in `data-pb-path`. Children of collapsed items are hidden behind an `aria-expanded="false"` controller, so reveal expands them.
- Human-tier input: mouse at element centers, keyboard (SendKeys), wheel. `fill` uses the Value pattern (control tier).
- Backends: `PowerShellUiaBackend` (Windows) and `RecordedUiaBackend` (fixtures, any OS). Set `PLAYBLOCKS_UIA_FIXTURE=<file>` to use a recording.

**Real-Windows verification is pending** (see docs/plan.md, Phase 8).
