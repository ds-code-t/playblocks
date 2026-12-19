# Desktop apps on Linux

PlayBlocks drives Linux apps the same way as Windows apps (Phase 64): the same sentences, the same
desktop driver, with AT-SPI (the Linux accessibility API) underneath.

**Status:** built and tested on real apps (gedit) on a virtual display, in CI's `linux-desktop` job
(`src/driver-linux/linux.e2e.ts`). X11 only; Wayland sessions are not supported yet.

## Setting up (Ubuntu and Debian)

```sh
sudo apt install python3-gi gir1.2-atspi-2.0 at-spi2-core xdotool imagemagick
```

- A desktop session already runs the accessibility bus. Without one (a server, CI), start a virtual
  display with its own bus:
  `xvfb-run -a dbus-run-session -- bash -c '/usr/libexec/at-spi-bus-launcher --launch-immediately & sleep 1; npx playwright test'`.
- The helper needs a Python with the AT-SPI bindings. PlayBlocks tries the system's `python3`, then
  `python3.13`, `python3.12` and `python3.11`; `PLAYBLOCKS_PYTHON` names another.

## How it works

- `src/driver-linux/helper.py` reads the elements through AT-SPI; `src/driver-linux/atspi.ts` maps its
  roles (push button, entry, text, check box, page tab, menu, table, ...) to the driver's shape. An
  element that is not showing (a closed menu's items) is hidden.
- Input is real, through the X server: AT-SPI's own mouse and typing events; key chords with xdotool.
- Pictures with ImageMagick's `import`.
- Built-in names: Notepad and Text Editor are gedit, Calculator is gnome-calculator, Terminal.
- `in the Root Context` is the desktop shell's panel (GNOME Shell, Xfce, KDE, MATE, LXDE), when one runs.

## Known limits

- Typing: any Unicode text works (accents, dashes, emoji). Characters that are not on the keyboard
  map are typed one at a time with a short pause between them (each borrows a spare key code), so
  long non-ASCII text types more slowly than plain ASCII.
- With no window manager (a bare virtual display), bringing a window to the front does nothing; the
  pointer decides where keys go, and clicks still land.
- Pasting is not built (typing is).
- GTK 4 apps put many menus in popovers that only exist while open: open the menu first, as a person
  does.
