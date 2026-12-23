# Step 6b-4: the second pass

Chat `pass-6b4-1222`, 2026-12-22. This chat did not build the step. It proves the line of step 6b-4 (saving and flows in the Workbench) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and the passes' line in `docs/plan.md`.

The tree under test is main at `ffa2ba62`, on Linux with Chrome 159, Node 22.24, two cores. The main cases of findings 1 to 4 and 6 to 8 were run again at `d11e6f8a` (steps 5bi, 5bl and 6b-5 in it) and stand. "New" means that step 6b-4 brought it, "older" that the tree in front of it does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the six put-backs | hold: all pass, and each put-back fails one |
| (2) run lines in the Workbench | 525 lines (each verb with each part, alone, in pairs and together) open and are saved byte for byte. 479 are the run block, 46 a line of phrases (`call "getPrice"` with no `Service`, and a `Function`), as the step's call says. Not clean: **a value picked from an input's menu is never saved** (finding 1), undo and redo lose parts (2), a project's own run option takes every menu away (6) |
| (3) a flow's rows | 22 edits on a flow with eight inputs, fifteen ways to lay a flow out, and four random rows of edits, undos and redos of 120 each. The values in the file are what the block says. Not clean: an edit reaches the inputs beside it (3), and an untouched flow can change (4) |
| (4) a run that stops | 1,000 random programs, 4,924 stops: each of 2,280 changes went to the place it names and to no other, and in a real run the steps of that place read it. Not clean: what a run with a key reads is not told as such (7), and the secret stands in the page's address (8) |

The line cannot be struck yet. **Finding 1 is urgent:** it was sent to the lead as it was found, with 2, and is step 6b-7.

Mends of 1 to 4, 6 and 7 were tried together in a scratch copy; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a value picked from an input's menu is thrown away (new)

`run "Checkout" passing "size" set to "90210"`, and in the block a click on the menu of `paid`, then `"yes"`:

| | |
| --- | --- |
| The block's line | `run "Checkout" passing "size" set to "90210" and "paid" set to "yes"` |
| Save says | **No changes** |
| The file | `run "Checkout" passing "size" set to "90210"` |
| The block after Save, or once another test was open | back to the file's line |

The same for "leave it out", for a thing, and for a kind picked by a right-click on a value in a slot. A value typed in its slot, a tick, the name and the key are saved. A pick is saved only if something else of the same block is changed after it.

The cause: `fill_` in `src/workbench/site/flowblocks.js` sets `loaded_` to the line it has just laid out, and `fromBlockly` takes a block whose line is `loaded_` for untouched and gives the old sentence. Tried: `fill_` leaves `loaded_` alone, and `toBlockly` in `site/blocks.js` sets it after `b.fill_(m.run)`, where the line is the file's.

### 2. Undo drops the named set, redo makes every value "…" (undo new, redo older)

`run "Checkout" passing "size" set to "Large" using the "admin" Profile`, `"yes"` picked for `paid`, then:

| Key | The line |
| --- | --- |
| Ctrl+Z | `run "Checkout" passing "size" set to "Large"`: **the set is gone**, and the flow takes its first set's values |
| and Ctrl+Shift+Z | `run "Checkout" passing "size" set to "…" and "paid" set to "…" using the "admin" Profile` |

- The set is dropped as well when another verb (the test, the service) is undone, and by going to the service and back.
- **An ordinary line is worse, and older:** a value read as another kind from its right-click menu, undone and done again, leaves the line empty, and Save writes the step with no words in it.

The causes: `setWord_` sets the `SET` field with an event of its own, so an undo sets it to nothing; and `operandBlock` and `phraseBlock` in `site/sentence.js` give a block its state after the event that says it was made, so a redo makes it empty. Tried: that field is set with nothing recorded, and the set is kept where a verb has no place for it, as the ticks are; `newBlock` loads the state first and tells of the block after.

### 3. An edit of one input reaches the ones beside it (new)

```ts
inputs: {
  // How big.
  size: { kind: 'text', default: 'Small' }, // as sold
  n: { kind: 'number', default: 2, help: 'How many' }, // pieces
},
```

| Edit | What the file gets |
| --- | --- |
| `size` gets another name | all inputs written anew on one line, **every comment gone** |
| an input is added | the comment `// pieces` now stands beside the new input |
| `n`, the last one, gets another name | `// pieces` goes, and `// as sold` stands beside it |
| `size` gets another default | `n` is written anew too, with `help` in front of `default` (and without a comment inside it) |
| `n` is called `size` as well | **`size` is lost:** one input is saved, `n`'s, under the name `size`; nothing is said |
| the name of `n` is emptied | `n` is lost, and nothing is said |
| `size` is taken off | its comment above stays, over `n` |

The step's call says that an edit keeps the comments. The causes are in `withInputs` of `src/workbench/spec.ts` (an input under another name in front of one that stays counts as another order; a new one goes in front of the comment; two inputs are compared by the order of their parts), and in `readInputs_`, which makes one map of the rows. Tried: a rename changes the name alone, a new input goes after what is said beside the last, and the order of an input's parts counts for nothing. `spec.test.ts` has one check that writes the loss down as right (`inputs: \{ big: …`); it goes with the mend. Left: two rows of one name, and a row with none, have to be said on the block and not saved.

### 4. An untouched flow changes on Save, and a first input takes comments with it (new; the way it is written older)

- `flow('A', { inputs: {} }, async () => { … })`, opened and saved: `{ inputs: {} }` goes, and with it the comment above the flow, the blank line, and a comment behind a step (`await pb('log "x"'); // say it`). In the tree before, Save said "No changes".
- A flow with no options that gets its first input, the first thing anyone does with the new button, loses the same comments. So does one that gets another title or name.

The causes: no inputs and an empty map are told apart in `emitBlock`, and a flow whose head has no options yet is written anew. Tried: they are the same, and the first options go in behind the title with all else as it stands. Another title still writes the flow anew.

### 5. The block saves what no run takes, without a word (new)

| Edit on the flow's block | The block | `check` | Every run of the flow |
| --- | --- | --- | --- |
| `size` renamed or taken off, and a set fills `size` | nothing | `"Checkout" takes no input "size"`, at the caller's line | fails |
| the kind of `n` made `text`, its default 2 left | nothing | nothing | fails |
| an input called `n.x` or `page` | nothing | nothing | fails |
| its kind emptied | nothing | nothing | fails |

`checkInputs` in `src/data/inputs.ts` refuses the names when the file is run, so the words are there. My recommendation: the block says them as it says a kind that is none, and `check` says them at the flow. A rename could also offer to rename what a set fills; the steps' `{{size}}` and the callers stay the person's.

### 6. One run option of a project's own takes every menu from the Workbench (new)

`defs.add project --kind "run option" --key quietly` says ok. From then on `phrases.schema` fails for that project (`step.act(…) has no wording in the grammar`), and the page has no schema: no run line opens as its block, a new run block writes nothing, and what the Workbench's menus are made from is not there. In the tree before, the page had it.

The cause: `runWords` in `src/steps/runline.ts` asks the writer for a line with each option, and one that nothing gives a meaning is in no line. Tried: such an option is left out. No option of a project's own can be in a line today (`only the options PlayBlocks ships do anything yet`), so "a run option the project adds" cannot be proved; `defs.add` should refuse it with those words. Options and verbs switched off, and the words around the parts given anew (`given "size" being "Large" taking the "admin" Profile`), are on the block at once.

### 7. In a run with a key, the tree does not say what the step reads (new)

The run stops in a flow run `as "first"` that saved `total`:

- `{{total}}` there is the flow's. The tree has it as `first › total`, inside "the test", and above it the test's own `total` if there is one: the only thing called `total`, and not what the step reads. So it was at 1,253 names of the random stops.
- With `in isolation` too, that branch stands under **"the test (the step does not read it: its flow runs in isolation)"**, and it is exactly what the step reads (235 of them).
- In a flow in isolation run from another in isolation, it stands nowhere: the tree lacks a value that `data.get` gives.

The cause: `places` in `src/steps/valuemap.ts` leaves out a map that has a key, since it is a branch of the place it is in. Tried: it is a place of its own besides, called by its key, with its names as its steps write them. All three are right then; a value of that run is told twice, there and in its branch, and a change in one shows in the other.

### 8. The secret stands in `.playblocks/paused.json` (older)

In a run that saved a masked `pin`, every value, save, title and `from` is masked. What is not:

- **the page's address:** `"url": "http://…/in?token=hunter2"`, written as it is (`maybePause` in `src/steps/breakpoints.ts`);
- a map whose key is the secret (`{ "hunter2": 1 }`), which finding 21 of `docs/review/2026-12-22-5bj-second-passes.md` has too (step 5bw);
- its base64.

The file is deleted when the run goes on, and stays when the run is killed while it stops. My recommendation: the whole of it goes through `maskText` as it is written.

### 9. What the guards miss

- `flowinputs.e2e.ts` changes a field after each pick from a menu, so finding 1 passes. A pick, Save, and the file read would hold it.
- No test undoes a pick, or does anything again (finding 2).
- The one flow with a comment beside an input has it on the first; a comment beside the last, a rename in the middle and `help` behind `default` are in none (finding 3). No untouched flow has `inputs: {}` (finding 4).
- `valuemap.test.ts` stops in a flow without a key and in one in isolation, never in one with a key (finding 7).

### 10. Small points

- **A pattern, a date object and a Map show as `{}`** (older). A pattern and a Map can be changed there, from `{}`.
- **A value JSON cannot write takes the whole tree away** (older): one number such as `10n` in a reply, and no value is shown, with no word why (`shown` throws, `maybePause` leaves the values out).
- **A text of digits becomes a number when it is changed** (older): `"90210"` changed to 90211 is the number, and a flow whose input is a `text` then refuses it. The box shows `5` for both, so nobody can see which it was.
- **`pause.resume` with a place there is none of** (`"in": "9"`) changes the value where the step reads it, and says nothing.
- **The two places of a flow in isolation have one title,** its name: its inputs, and what it saved.
- **A key inside the same key:** in `j › k › j`, the tree's `j.x` is not what `{{j.x}}` reads there, since the nearest `j` answers. The tooltip says that it is.
- **For an input of several kinds the menu offers what the block then refuses:** each date offered for `Row/date` is `more than one of them`, since a text may also name a Row; so are the numbers for `text/number`, and most of what stands there for a tag of values (`@sized`, `@orderable`, `@dated`), some of it twice. Written with its type a date and a number fit there (`"2026-12-12" date`); for `@orderable`, `"42" number` still does not, as it is an integer too. For the 211 other kinds there are, every offer reads and fits, but `the "…" Match`, which has to say what it is looked for in.
- **The steps' indent is not kept** in a file that uses four spaces or tabs, when an input is edited: they are written with two. The call says it is. (Any other block does the same, older.) In a file with Windows line ends, a changed line gets the other kind (older).
- **Another title** is saved, and the status says `no test "A" in flows/a.ts` in place of "Saved" (older).
- **What a run line costs:** each reading of one parses every file of the project that has a flow: 0.2 s with 300 flow files, where another line takes 7 ms. It is asked at each change of the block. Kept by the files' times, it would cost nothing.

## What was run

- (1) Put back alone: the six of the line. The words and fields that are gone are in no file of `src`, `examples`, `guide` or `scripts`.
- (2) 567 lines written, of which the grammar reads 525. 456 random edits without undo (name, verb, key, set, ticks, values of fifteen kinds, inputs added, dropped and emptied, a whole map, a copy, another test opened and back), each line held against a model of this chat's own; then, on the mended copy, 307 with undo and redo. By mouse and keys: a key typed, a value dragged from one input to another, each kind of thing picked to run. What the block says is wrong of 30 lines, beside `check`: the same words each time. 795 offers of the menus, each put in a line and read. Lines with a result kept, with options, with steps under them, over several lines and in double quotes: an edit changes the sentence alone.
- (3) Kinds: a value type, an element type, a tag, words, several, `data`, and an element type and a value type of the project's.
- (4) Programs of groups and flows, with a key, in isolation, both and neither, four deep, saving to the step, the test and the root; at each stop every value of the tree beside `data.get`, and half the time one of them changed. One real run on Chrome that stops twice in a loop, in three flows and at the end, after 3,000 saves of one name and with values of 3 MB, bytes, dates and secrets.

### The mends

Tried together: findings 1, 2, 3 (but for two rows of one name and a row with none), 4 (but for another title), 6 and 7. These pass with them, on `ffa2ba62`: `runline`, `valuemap`, `pause` and `lib` of the step's unit tests, `spec.test.ts` but for the check named in finding 3, and on Chrome `flowinputs`, `runblock`, `flowsets`, `breakpoints`, `sentence`, `slotkinds`, `stepblocks`, `editor`, `split`, `runbranches`, `tableshere`, `refs`, `blockstab`, `phraseoptions`, `repeatlists`, `whenever`, `sentenceprofile` and `workbench`. They are not on main.
