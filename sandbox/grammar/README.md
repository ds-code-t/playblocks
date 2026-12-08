# Grammar sandbox

A static Blockly page for working out the grammar of step sentences (Dan, 2026-12-07 17:54). No backing code: it only reads blocks back as sentences and as chains of filters. Open `index.html` in a browser. The words and their meanings are in `docs/research/grammar-dictionary.md`. Hosted copy: https://claude.ai/artifact/PKrggiMsZgTLvCbFeQNEVG (private to Dan until shared).
blockly.min.js: Blockly 11.2.1 (Apache-2.0), copied from the npm package so the page loads it from its own files.

Live link with Claude (2026-12-07 21:05): the published page declares the artifact database. Claude writes a command to `repl/cmd` (`seq` plus `op`: `workspace`, `append`, `example`, `css`) and the open page runs it at once, answering in `repl/out`; the page saves its workspace and reading to `repl/state` a second after each change, so Claude can read what was built. No code is run from the database: only these data commands.
