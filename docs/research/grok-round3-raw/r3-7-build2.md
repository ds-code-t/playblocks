The new runs are in [docs/research/grok-round3-desktop.md](/workspace/docs/research/grok-round3-desktop.md) section 9 (D21–D25). GTK `GetItems`, the covered-window `xwd` result, and the 8-row virtual list were already measured, so they were not repeated.

**D21–D22. CDP on headed Chrome, not Electron.** Electron is not installed. Same Xvfb, `IsEnabled` set first, `--force-renderer-accessibility`, `--remote-debugging-port`. Playwright 1.65.2. Observer installed before load.

| Call | Median / min / max | What came back |
|---|---|---|
| `DOMSnapshot.captureSnapshot` | 2.4 / 2.2 / 2.5 ms | 1 document, 126 nodes, 150 strings |
| `Accessibility.getFullAXTree` | 8.6 / 3.5 / 20.9 ms | 149 nodes |

Both left the page observer at zero. `CANVAS TOTAL 42` is only a `SCRIPT` text node, not painted text. The AX canvas name and description are empty. The closed-shadow label is a real `BUTTON` in the snapshot and is in the AX tree. Hidden, inert, aria-hidden, the closed `<details>` body, and the closed dialog are in the snapshot and absent from AX. Order labels are the 8 drawn rows (`StaticText` plus `InlineTextBox`), not 200. `Order 1020` is absent. AX names contain no `data-truth`. Two snapshot strings contain that substring; they were not printed and were not used to match.

Same Chrome process: AT-SPI app is still 303 nodes, and the `document web` subtree is 88. The CDP AX tree is 149. Those were not paired node by node.

**D23. `xprop` is the window, not the widgets.** Chrome median 6.8 ms (6.5–8.9). GTK median 6.5 ms (5.8–7.1). Class, title, pid, and `WM_WINDOW_ROLE=browser`. No Save button. `/proc/<pid>/status` median 0.0 ms. Slower than the 0.9 ms GTK `GetItems`, and less information.

**D24. Hit-test is not stable, and the page does not see it.** At the centre of Under the glass, 30 document queries: the first 2 return an unnamed section, the next 28 return the inner static named Under the glass. Never the push button. The application object returns None (about 0.1 ms each). Document queries are about 0.19 ms. Observer stayed at zero. The section is still not proved to be `#glass`.

**Not run.** Windows, macOS, Wayland. No `grim`, `slurp`, `xdg-desktop-portal`, or `busctl`. Electron. Qt.

`xwd` through a cover is unchanged: a partial overlap returns the occluder's pixels, and a fully covered GTK window came back black. That did not fire page events either.