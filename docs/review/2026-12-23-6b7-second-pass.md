# Step 6b-7: the second pass

Chat `pass-6b7-1223`, 2026-12-23. This chat did not build the step. It proves the line of step 6b-7 (what the Workbench saves, undoes and does again) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and the 6b passes' line in `docs/plan.md`.

The tree under test is main at `c46edb80`, on Linux with Chrome, Node 22.24, two cores. The main cases of findings 2 to 6 were run again at `30516cc3` and stand; finding 1 is mended there (step 6b-11). "New" means that step 6b-7 brought it, "older" that the tree in front of it does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the nine put-backs | hold: all pass, and each put-back fails one |
| (2) random edits by mouse and keys, undone and done again | what the step mended holds: a value picked, a kind, a clip, an `else`, a line deleted with its steps, a copy, another name on the run block. Not clean: a step taken from among several under a line is not saved (finding 1), nested steps dragged out can leave the test for good (3), a phrase dropped in front of the first one is four steps to undo (4), and a typed value is two (5) |
| (3) a flow with many inputs | 20,000 random flows through the writer, 120 rows of edits, undos and redos in the page: the values in the file are what the rows say, and all else in it stays. Not clean: beside a `//` comment that ends a shared line, an input is lost (2) |

The line cannot be struck yet. Finding 1, urgent and older, was sent to the lead as it was found; step 6b-11 has mended it since. Findings 2 and 4 are the step's own. 2 is step 6b-8's now, 3 to 5 are step 6b-11's; 6 and the small points wait for a step.

Mends of 1 to 5 were tried together in a scratch copy; each case is right then. They, and what passes with them, are at the end of the page.

## Findings, most important first

### 1. Urgent, mended since: a step taken from among several under a line is not saved (older)

`click the "Top" Button` has two steps under it. Delete one of them, and Save:

| Edit | Save says | The file |
| --- | --- | --- |
| one of the two deleted | **No changes** | both steps, and both are back on the canvas |
| one dragged out, to stand before the line | Saved | the step stands **twice**: where it went and where it was |
| the only step deleted (what 6b-7 mended) | Saved | right |

It is the same under a group, an `if`, an `else`, a loop, a log block, `repeat`, a screen, a run block and a line in a line, and for steps put in another order. If something else of the test changes too, it is still wrong for the first and the last step under a line.

The cause: `bodyChanged` in `src/workbench/spec.ts` asks each nested block whether its own text changed, not whether it still holds the same steps; and `sameMembers` takes any run of the steps for the whole (`raw.includes`). Tried: one function compares the steps a block holds with those its own text has.

At `30516cc3`, with step 6b-11 in it, all of it is right: 13 kinds of place, each with the first, the middle, the last and all steps taken out and with their order turned round, and the two edits of the table by mouse and keys.

### 2. An input is written into a comment, and lost (new)

An input that shares its line, with the brace or with another input, and a `//` comment that ends the line:

```ts
inputs: { size: { kind: 'text' }, // how big
},
```

| Edit | The file |
| --- | --- |
| an input is added | `// how big input: { kind: 'text' },`: **the new one is in the comment**, and Save says "Saved" |
| of `a, b // both` and `c, d` on the next line, `c` is taken off | `// both d: { kind: 'text' },`: **`d` is gone too** |
| the same, where `d` is written over several lines | the file cannot be read any more |

In 20,000 random flows it was so at 161 edits. A formatter gives each input a line of its own, and there all is right. The tree in front of the step keeps the input in each of these.

The cause: `withParts` in `src/workbench/spec.ts` puts a new part behind what is said beside the last one, with a space where that one has no line of its own; and a part that goes takes along the line break in front of it, also where another part follows on its line. `withProp` goes the same way when an option is taken off.

### 3. Nested steps dragged out, undone, done again and undone lie loose, and Save parks them (older)

Both steps under `click the "Top" Button` are dragged off, to an empty place or to two lines further up:

| Key | Where they are |
| --- | --- |
| Ctrl+Z | under the line again |
| Ctrl+Shift+Z | where they were dragged to |
| Ctrl+Z | **loose on the canvas**; Save writes them as `parked(…)`, so the test does not run them |

Dropped right before the line, or taken from an `if`, it is right. After the first drop the line keeps an empty place for steps, which the redo closes without a word to the undo stack; the next undo has nowhere to put them.

The same drop leaves an empty place under each run block, typed step and setting that stands below it, until the next drag.

The cause: at the end of a drag `enableNesting` in `src/workbench/site/blocks.js` passes over every line, and over each block that hangs on the dragged one, which after a drop are all those below it.

### 4. A phrase dropped in front of a line's first one is four steps to undo (new)

`enter "Ada" …` dropped on the first place of `click the "Save" Button …`: the line is right. One Ctrl+Z then takes the pushed phrase out, and it lies loose; two more show nothing; the fourth brings the lines back. **A Save after the first leaves the step out of the file**, as a loose phrase is not kept (finding 6). In the tree in front of the step one undo took it back, though the redo was wrong.

The same happens more seldom elsewhere, wherever something lies loose close by: a line dropped after the last step under a run block (two steps), a thing that goes back to its slot (three), a value picked beside a pasted copy (two), a pasted run block or phrase (two). Those of a thing that goes back and of a pasted block were so before the step. Once in some 400 acts the undo itself was put on the stack, and nothing could be done again.

The cause: Blockly pushes aside what lies near a block that is drawn anew, and tells it as a move. `b.render()` in `enableNesting`, and `render` after a phrase was put in, stand outside the group of the act, so the push is a step of its own in the middle of it. Giving the push the act's group alone is not enough: told with nothing recorded, it swallows the move back into the slot, and a redo then leaves the value out. Tried: a push tells nothing at all.

### 5. A value typed in a slot is two steps to undo (older)

`"Enter"` typed over with `Tab`: the first Ctrl+Z brings `"Enter"` back, the second does nothing that can be seen, and only the third reaches the change before it. So it is for every value typed, the commonest edit there is, and for a setting's value picked from its menu (`strict` in place of `full`).

The cause: the field tells its change in the editor's group, and `commit_` of the value (`src/workbench/site/sentence.js`) writes the value a moment later in none; the menu of a setting's choices does the same.

### 6. A phrase or a thing that lies loose is lost on Save, without a word (older)

- A thing dropped on a filled slot pushes the one there out; it lies on the canvas, and Save drops it.
- A phrase or a thing copied and pasted (or duplicated) lies loose. Save says "No changes", and it is gone.

A line in the same place is kept, as `parked`; and `docs/principles.md` says that nothing on a canvas is lost on save. A phrase dropped loose by the mouse becomes a line of its own. My recommendation: a pasted phrase and a pushed one do the same, and a pushed thing goes to the slot the other came from, or says that it goes, as a value dropped loose does.

### 7. What the guards miss

- `undostep.e2e.ts` drags one phrase off and nothing else: no phrase onto a filled slot (4), no nested steps out (3); and it types no value by the keys (5).
- `spec.test.ts` took out the only nested step, never one of several (1; step 6b-11 has added that), and has no flow with two inputs to a line and a comment behind them (2).

### 8. Small points

- **Two rows of one name** (or a row with none): adding or taking off any other input writes the name it is saved under into the row, so what the person typed goes, and the warning with it; an undo does not bring it back. The extra state of the flow's block holds the saved names alone.
- **A kind that is none** is said once for the whole block: a right kind picked in another row takes the warning away (older).
- **An input called `2`** jumps in front of all others, and all inputs are written anew on one line with every comment gone, since a map's number names come first.
- **A name in the `→` field that is no name in code** (`two words`) is saved as `const two words = await pb(…)`: Save says "Saved", the file does not run, the step opens as code, and `check` says nothing of it (older).
- **A verb changed and undone** keeps the look of the other one (`press` in the quiet colour of `save`) until the line is read again: a line that says what the file says is not (older).

## What was run

- (1) Put back alone: the nine of the line. The names that are gone are in no file of `src`, `examples`, `guide` or `scripts`.
- (2) By mouse and keys, picked at random: a word from a menu, a value and a name typed, each item of the right-click menus that changes the step (with their lists of kinds, options and parts), the run block's verb, ticks, inputs and menus, a step from the list, Delete, copy and paste, `+ else`, a part's ×, and drags of phrases, lines (alone and with those after them) and things. Each was undone and done again as it was made; then all of them one by one to the start and to the end, then to stops picked at random with no wait between the keys; then saved and the file held against the blocks. Two test files: lines, run blocks, an `if` with its `else`, `in …`; and settings, lists, a loop, a group and steps with a profile. 381 acts in 57 rows on main; 862 in 127 rows on the copy with the mends as they grew, the last 398 of them with all but the menu of 5 in it, where no stop differed and only that menu was two steps.
- (3) Through the writer: flows of 1 to 7 inputs, one to a line, two to a line, all on one, from the brace on, with comments above, beside, between the parts and at the end, with tabs, Windows line ends, blank lines, names in quotes, with and without the last comma; one to three edits each, held against a model of this chat's own (the values, their order, the place of every comment, every other byte). In the page: 1,080 edits of a flow with seven inputs in 120 rows, with undo and redo. 15 other ways to lay a flow's call out, by nine edits.

### The mends

Tried together, on `c46edb80`:

1. `src/workbench/spec.ts`: `sameSteps(b)` holds the steps of `stepLists(b)` against those of `stepLists(parseStatement(b.raw))`, asked in `bodyChanged` and in `emitBlock`; `emptied` and `sameMembers` go.
2. `withParts` there: a new part behind a `//` comment goes on a line of its own, with the file's line end and the indent of the line it stands under; a part taken off in front of another on its line leaves that one the line break.
3. `enableNesting` in `site/blocks.js`: at the end of a drag the blocks below it are looked at too, and a line that holds no step any more is laid out again (`refresh_`) in the drag's own group.
4. `site/sentence.js`: Blockly's `bumpNeighbours` runs with its events off.
5. `commit_` there takes the group along that it was called in, and a choice picked opens one (`openStep`).

These pass with them: all unit tests of `src/workbench`, `tsc`, and on Chrome `undostep`, `flowinputs`, `settingmenu`, `runblock`, `flowsets`, `sentence`, `slotkinds`, `stepblocks`, `editor`, `split`, `runbranches`, `refs`, `blockstab`, `phraseoptions`, `repeatlists`, `whenever`, `sentenceprofile`, `workbench`, `tableshere`, `valuestyles`, `selection` and `screenblock`. They are not on main.
