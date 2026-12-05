# Desktop apps on a Mac

PlayBlocks drives Mac apps the same way as Windows apps (Phase 64): the same sentences
(`open the "Calculator" App`, `in the "TextEdit" App, click ...`), the same desktop driver, with the
macOS accessibility API underneath instead of UI Automation.

**Status:** built and checked against recorded trees (`src/driver-mac/mac.test.ts`); not yet run on
a real Mac. The first run on a Mac is an attended check (tech debt in `docs/plan.md`).

## Setting up

1. macOS 13 or later, Node 22 or later.
2. Give the program that runs PlayBlocks (Terminal, iTerm, VS Code, or the Claude desktop app) these
   permissions in **System Settings > Privacy & Security**:
   - **Accessibility**: to read apps' elements and to click and type.
   - **Screen Recording**: for pictures of a window (picture operands, failure pictures).
   - **Automation > System Events**: macOS asks the first time; allow it.
3. Nothing to install: the helper is a JavaScript for Automation script run by `/usr/bin/osascript`.

## How it works

- `src/driver-mac/helper.jxa` reads each app's elements through System Events (`AXButton`,
  `AXTextField`, ...); `src/driver-mac/ax.ts` maps them to the shape the desktop driver reads
  (buttons, text fields, check boxes, tabs, dialogs and sheets, tables, outlines, menus).
- Input is real: Core Graphics mouse events, System Events key strokes.
- **Keys**: `Control` is the real Control key and `Meta` (or `Command`) the Command key, as on every
  system. For keys that differ by system, use a shortcut (`press "Select all"`, `Copy`, `Paste` …: Command
  on a Mac, Control elsewhere) or a key block: `press "Meta+A" for Mac, "Control+A" for others`. The
  driver's own clear and select steps use Select all.
- Built-in names: Notepad and TextEdit are TextEdit, Calculator, Terminal, Finder. Any other app by
  its name (`open the "Safari" App`) or a path (`/Applications/X.app`).
- `on the desktop` is the Dock.

## Known limits

- Reading a large window's tree through System Events takes about a second per few hundred
  elements.
- Scrolling with the wheel is sent as arrow keys (Core Graphics' scroll event takes a variable
  number of arguments, which the JavaScript bridge cannot pass).
- Pasting is not built (typing is): `paste` says so.
