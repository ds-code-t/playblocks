# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the Workbench, evening fixes (locked by Dan, 2026-12-16 evening)

Built in this order; each step deleted from here when it is built.

1. **Saving and closing are one rule.** A tab is unsaved only while its text differs from the file, whatever the file type; the dot shows that and nothing else. A tab's ✕ always closes it; with unsaved edits it first asks Save, Discard or Cancel, naming that tab. Saving never reports a grammar error the edit did not cause.
2. **The selection stays** until something else is selected: a click outside the canvas, a menu, Run or Play never clears it.
3. **Play from here works from a fresh browser**: the steps before the playhead run first, quickly and unlit, then the run plays from the playhead.
4. **Playwright's options are rows of Definitions**, each with a plain name and its real key small under it, all searchable. Its tab opens on General, the options people touch (browser, show the browser window, screenshots, video, trace, viewport, base URL, timeout, retries, workers), then tabs in Playwright's own structure; they are the same settings, so a change in one place is the change everywhere.
5. **Inherited values read clearly.** A value still coming from PlayBlocks, however many profiles down, says "default"; one from a profile above says which. The value is real text in its box (select, copy, edit one character); an edit makes it this profile's own. Reset here (the parent's value), reset to any profile above (from the breadcrumb), and reset to default (PlayBlocks' own), on one setting, a group or the whole profile; clearing the box is a value, never a reset. After a PlayBlocks upgrade, a short "defaults changed" list: keep the new value or pin the old one.
6. **New is the same everywhere**: File ▸ New (test, flow, data), a + in each Explorer tab's header, and right-click a folder ▸ New….
7. **The Data tree starts at the data folder.** Add a container by name: under a folder it is a new YAML file, under a file a key. A file is split into a folder by hand.
8. **The profile panel holds only the profile** (breadcrumb, Blocks, Definitions): Picked on the page goes to Page and Record, the value styles key to Help, what the open test uses to the open test.
9. **The page in the Workbench**: Page and Record shows the page as a live mirror of its browser (its screen streamed), and clicks, typing, scrolling and picking on the mirror go back to the page; the browser's own window can still be shown.
