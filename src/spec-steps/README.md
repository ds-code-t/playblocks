# spec-steps

Where the step sentences of a file are. A step sentence is the first argument of a call the library runs it with; this module is the only place that knows those calls by name, and everything that needs a file's steps asks it: the Workbench's spec model, the save check (`check`), the writer of a definition that holds code, the uses of a definition, the nesting check, the runner's failure line, the coverage map, the upgrade check, a profile's standalone rows and the leftover check. It reads no sentence (the grammar does, `src/backbone`) and runs nothing.

The text is read as TypeScript, so a call in a comment or inside a string is not a step.

- `stepCalls(text)` gives every step call in the order written. Each says:
  - `how` the call uses its sentence: `step` (it is run), `test` (it is asked as a claim, true or false; the steps module's `readClaim` reads its sentence), `check` (a named step's `check` option, a sentence of its own).
  - the `sentence` when it is written whole, or its written `pieces` when the test puts it together as it runs (`${ }`, `+`); neither for a sentence kept in a variable. `dynamic` is the step's own `dynamic: true`.
  - its place: the `line` of the call, the call's `start` and `end` in the text, the sentence as written (`text`), the `options` object with the values in it that are plain data, and the inside of the callback that holds its nested steps (`body`). A nested step lies inside the `start` and `end` of the step it is nested in.
  - its scope: `grammar`, the grammar the blocks around it give, outermost first. A block gives one with its own profile (`profile: { grammar: { ... } }` in an options object among a call's arguments); a `profile({ grammar: { ... } })` statement gives one to the statements after it in its body. And `profile`, the named profile switched on around it: by `profile('Pega')` in its body, in one around it or in a `test.beforeEach` beside its test, or by the option `profile: 'Pega'` of a block, written there or in an object that the file names (`const PEGA = { profile: 'Pega' }`, and `dynamic` so too); the save check reads such a step with that profile's types and words.
- `stepCalls(text, { quoted: true })` also reads the code a file holds as strings (a test that writes spec files); such a call is marked `quoted` and its place is the string's.
- `stepCalls(text, { unread })`: text that is not TypeScript gives no call, and `unread` is told the line where the parser stopped and why.
- `stepCallAt(text, at)` is the step call that starts at a place in the text: how the Workbench's spec model tells that a statement is a step.

The module is a shared utility (`src/modules.json`): a pattern or a syntax walk in another module that finds step calls for itself is refused by `npm run check:boundaries`. `scripts/spec-steps.test.ts` keeps a table of spec texts and reads each through every caller.
