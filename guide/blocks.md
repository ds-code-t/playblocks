# The Workbench's blocks (what each writes)

The spec file is the truth; blocks are a view of it. Each block writes ordinary code, and code the blocks can't show stays as a code block, unchanged.

- **Step**: one sentence, `await pb('click the "Save" Button')`. Its phrases show as rows; values are pills. Right-click: Settings…, Audit this block, Table…, Pause here, disable, Make into a flow, test or service call.
- **Pills**: a value in a slot: plain text, a `{{reference}}`, a typed value, a file or key, the page as data. Click to edit; drop steps on a pill to fold them into it. Outlines show where a value comes from (external reference, constant, live, secret).
- **Log / container**: `log(message, fn, { type })`; a container holds steps and passes its settings to them.
- **Repeat**: `repeat(...)`: a number, while, until, for every item, for every row.
- **If / ensure / verify blocks**: conditions and checks around steps.
- **Run block**: runs a flow, a test or a service call (`run "X"`), optionally in the background.
- **Table and data blocks**: tables on steps and blocks; JSON, YAML and XML values.
- **Test and flow blocks**: `test(...)`, `flow(...)` with their defaults and sets.
- **The root block**: every work area has one, saying what it holds (a test, a file's setup, an element type, a profile's collection); it is always there and cannot be deleted.
- **Parked blocks**: a block left loose beside the root is kept in the file at its top level, `parked(async () => { ... })`, drawn greyed; it never runs and is never a test. Drag it back into the root to use it again. A value pill is never left loose: it goes back to its slot.
- **Picture mode**: each page step shown on the page as it was saved; click an element to add a step; right-click to mark it required.
- Settings panel (a block's menu, Settings…): pauses, waits, focus, the failure recording, the audit toggle and its submenu, and hooks (inherited ones shown faintly, with "Off here" and "+ Add"). Blocks that set hooks have a dashed amber edge.
- Agents edit blocks through the same model: `spec_open`, `spec_save`, `spec_parse`, `spec_emit`, and drive the GUI with `wb_open`, `wb_view`, `wb_select`, `wb_state`.
- Picture mode's pages come from the frozen pages saved before element actions: `frozen_steps`, `frozen_page`, and `frozen_accept` (a run's page becomes a check's new saved page). `capture_screen` saves a session's page as a screen block's picture.
