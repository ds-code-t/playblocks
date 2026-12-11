# Grammar sandbox checks

Small Playwright scripts that open `../index.html` and test the grammar against itself. Each takes the page's path: `node uniq.mjs /full/path/to/sandbox/grammar/index.html action`. They import Playwright from `/opt/npm-tools/node_modules/playwright` and use `/usr/bin/google-chrome`; change the two paths at the top to run them elsewhere.

- `locked.mjs`: sentences from the locked batches, each built from blocks and compared with the exact text the page prints.
- `uniq.mjs <page> action|check|object|claim`: builds about 7,000 small combinations of pieces, keeps those the grammar accepts, prints each and reports any two different shapes that read the same (a group whose parentheses do not print is not counted as a different shape).
- `nest.mjs <page> [states]`: prints every tree of nested filters (3 things deep, 2 filters each; with `states`, 2 deep with after-states mixed in) and reports two trees that read the same.
- `else.mjs <page>`: the else sections: adds them with the vertical plus, drags the if off its line and onto another (the body and sections travel with it), undoes each step, takes a section off with its ×, saves and reloads.
- `ghost.mjs <page>`: drags an if to the end of a line with the mouse and checks the faint C shows while dragging and is gone after the drop.
- `legalall.mjs`: every example on the page passes the grammar's own check.
- `menus.mjs`: nothing a menu offers is refused when placed.
- `deep.mjs`: every drop-down choice has an example; no odd readings; nothing accepted is missing from the menus.
- `q.mjs <page> <file.js>`: prints the text for a list of block structures (the file returns `[[name, json], …]` using the page's builders).
