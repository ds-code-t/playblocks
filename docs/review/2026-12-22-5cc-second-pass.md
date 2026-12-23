# Step 6c-4: the second pass

Chat `pass-5cc-1222`, 2026-12-23. This chat did not build the step. It proves the line of step 6c-4 (what the pass of 6c-1a and 6c-1b found) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `ed287b06`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main cases of findings 1 to 6 were run again at `a2e7d0ac` (steps 6c-3, 5br, 5bn, 5bb and 5bw in it) and stand. "Older" means that the tree in front of the step (`8307a56b`, built and run beside it) does the same, or that the code at fault is not the step's. Each put-back was made alone in a scratch copy. The pages and projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the named put-backs | hold: all pass, and each of the eight put-backs fails one. Of 28 more of this chat's own, 27 fail one (finding 8) |
| (2) a state, and the `states` of a type and of a variant, told by each kind of operand | 62 ways, each as a state, a type's part and a variant's, on seven buttons: right but for one, an XPath with a place in it (finding 2). A CSS selector for what is ticked reads the page as it was written (finding 1). A picture in a state stops every line (finding 3) |
| (3) a change that breaks a definition somewhere else | holds: 1,250 random changes of twelve kinds in five profiles, against what a run says of each profile after it. None that stands stops a run that went before, each one taken back leaves every file as it was, and where another profile is the reason it is named with its file. Two includes that clash are named too |
| (4) code copied and exported | 30 ways to write a function's code, each copied into a new file, into another folder, over one that is there and exported, in a process of its own; a value type, a user and an adverb too, with the originals gone. Not clean: a line that works on something imported stays behind (finding 4) |
| (5) a wrong one in each part of each kind | 365 cases. `defs.add` and `check` say the same in all but one, and tell of most. What neither tells of, and a run passes over in silence, is finding 3. The demo's own definitions are told nothing of but one constant that stands beside its adverb |
| (6) the window, byte for byte | eight kinds of file, in LF and CRLF: loose code, methods, keys with a backslash and comments all stay, untouched and with one part changed. One does not: a map with code among its values (finding 5) |

Findings 1 and 2 come first, and are urgent: a check holds over what is not so, and a click lands in another row. Both are older than the step. The step's own are 3 (what its line says is told), 4 and 6; its line can be struck once they have a step.

Mends of 1, 2, 4, 5, 7 and the first two rows of 3 were tried together in a scratch copy (some 50 lines in six files): each case is right then. The guards of the line pass with them, and so do the unit tests of `src/snapshot`, `src/select` and `src/data`. The mend of 7 went in last: with it only its own case was run.

## Findings, most important first

### 1. `:checked` in a CSS selector is what the page was written with, not what is ticked now (older, urgent)

```html
<label class="toggle"><input type="checkbox" checked>Mail</label>
<label class="toggle"><input type="checkbox">Post</label>
```

A person clicks both boxes: now Post is ticked and Mail is not. The state `lit` has `shows: '.toggle:has(input:checked)'`, and the type Lit Toggle has the same as its `css`.

| Line | Result |
| --- | --- |
| `ensure the "Post" Checkbox is checked` | holds, rightly |
| `ensure the 1st Toggle is lit` (Mail) | **holds** |
| `ensure the 2nd Toggle is not lit` (Post) | **holds** |
| `ensure no "Post" Lit Toggle exists` | **holds** |
| `ensure the "Mail" Lit Toggle exists` | **holds** |

A named selector goes the same way, so a click by such a type or selector goes to the wrong one. An `option:checked` is right. Styling a switch by its hidden box is common, so this selector is one people write.

The cause: a selector is asked of the kept markup, where `checked` is the attribute. What is ticked now stands beside it (`data-pb-checked`), and `frameCss` in `src/snapshot/select.ts` puts only the focus in place.

Three more are answered wrongly there, and each makes `is not` hold:

| Selector | Now |
| --- | --- |
| `:disabled`, `:enabled` on a button in a `fieldset disabled` | not disabled, and enabled |
| `:focus-within` on the field that has the focus | no |
| `:hover`, `:read-only`, `:optional`, `[onclick]` | none, or others than in Chrome |

Tried: `:checked`, `:focus-within`, `:disabled` and `:enabled` put in place in `frameCss`, all right then. My recommendation for the last row: refuse them, as `:invalid`, `:target` and a dozen others are, since the kept page does not know.

### 2. `//tr[2]` in an XPath is another row than in a browser (older, urgent)

A table with a head row, and the rows Ada and Bo in its body, each with a "Pay" button:

| | In Chrome and in `xpath3=` | In PlayBlocks |
| --- | --- | --- |
| `//table//tr[2]` | Bo | **Ada** |
| a click on `//table//tr[2]//button` | Bo's | **Ada's, and the line passes** |
| `//li[1]` with two lists | the first of each | **the first of the page alone** |

`xpath=//table//tr[2]` is the very example the operand gives (`src/select/operands.ts`). XPaths are copied from a browser's tools, so they mean what a browser means. Against `fontoxpath`, on 12,000 random paths over random documents, 303 with a place after `//` differ. So do these, which are rarer: `//button[@type!="submit"]` takes the buttons with no `type` at all, and `//..` and `//.` leave some out. `[.//b]` is refused, loudly.

The cause: `selectPath` in `src/snapshot/xpath.ts` counts places among everything inside, where `//` means the children of each thing inside. Its comment says that `//li[1]` is each list's first. Tried: the children of each, and a missing attribute is neither the same nor different. The rows above are right then.

### 3. What a definition says wrongly and nobody tells (older)

The line says that `defs.add` refuses these and `check` names them, or that `check` asks. For these, both are silent:

| The definition | What a run does |
| --- | --- |
| a state, or the `states` of a type, with a slip in its words: `shows: 'the disabld Button'` | **`is not …` always holds, and `ensure no … exists` too** |
| an element type's member of a kind there is none of: `due: { read: 'css=.due', kind: 'dat' }` | **compares as text: with `nmber`, `is not "1000"` holds for `1,000`**; with `number` the line stops, since it could be 1000 or 1 |
| a state told by a picture (`image=…`, `paint~…`), by itself or in a named selector | every line stops: `picture operands need a screenshot`. As a type or in a step the same `paint~…` works |
| an example that does not read, of a named selector, a template function, a user, an icon, a shortcut, a verb way, a tag, a tree correction, a secret field or a service | nothing |
| a state with `type: 'Buton'` or a `variant` there is none of | stops when a line says it: `has no meaning for a Button in this profile` |
| a way of a verb that names a type nothing defines (`click the "a" Nopething`) | looked for as an element of that name; in a query `check` asks |

The first: `selectorOf` in `src/snapshot/query.ts` takes any text the grammar does not read for a CSS selector, and `the disabld Button` is one, of a tag `Button` inside a tag `disabld`. In a type's `query` the same words are refused. Tried: words that begin as a thing does, or hold a capitalised name, are refused with what the grammar says of them. The second: `valueLeads` in `src/steps/leadsto.ts` asks for value types alone. Tried: the same for a type and its variants (`is it "date"?`).

For a picture, my recommendation is that `check` and `defs.add` refuse it in a state, since a state is asked of every look at the page and a picture costs a screenshot each time. For examples, that each is read as a line, and a function's as its call.

### 4. A copy leaves behind a line that works on something imported

```ts
import { registry } from '../../../lib/registry.ts';
import { plugin } from '../../../lib/plugin.ts';

registry.extend(plugin);

export default define('template function', 'local', { inputs: { n: { kind: 'number' } }, run: ({ n }) => registry.tripled(Number(n)) });
```

It is how a date library takes its plugins. Copied or exported, the file has the first import and not the other two lines, and the answer says nothing.

| Beside the code | The copy |
| --- | --- |
| `registry.extend(plugin);` | `registry.tripled is not a function` |
| `settings.rate = 3;`, where `settings` is imported | **4 instead of 12, and no word of it** |

In a run that has also read the original it works, since both share the import, so it shows only later. The step's call takes "the lines that work on those", and `needed` in `neededBy` (`src/data/blockfile.ts`) means by that only what is declared in the file. Tried: what the code imports counts too; all 30 ways are right then, but for the next.

A path worked out from the file itself (`new URL('../rates.json', import.meta.url)`) is copied as it is written and leads elsewhere. The first line of a run stops and names the file. The step's call says so of `import('./…')`; `check` could ask of both.

### 5. A map with code among its values is written anew when nothing was changed (older)

```ts
values: {
  // Who may pay.
  role: 'admin',
  email: () => 'a@x.org',
  n: 7,
},
```

Opened in the window and saved untouched, the user has `email` last, everything on lines of its own, and the comment is gone. The same with `defs.add` given what `defs.show` gave. A map whose code comes last is kept.

The cause: the code is given beside the plain values and put in after them (`putCode` in `src/workbench/defsops.ts`), and `sameValue` in `src/data/blockfile.ts` minds the order. Tried: where a map holds code, the order is not asked.

Beside it: change one entry of a map (one member of a type), and the whole map is written anew, with every comment in it gone. The principle is that what was not edited stays byte for byte. `mapEdited` does that for the parts of a definition, and could for the entries of a part.

### 6. One wrong word empties the profile's panel, and the profile's view does not say so

For the kinds with no word of the grammar, a refused definition has its row in the panel. For a state, a verb or a verb way that is wrong it does not work so:

| The definition | `defs.tree`, the panel | `profile.effective` |
| --- | --- | --- |
| a state with an alias that names no role | fails whole: no definition of the project can be opened | **ok, the state among what is in force, nothing under `refused`** |
| a state spelt like a verb | the same | **the same** |
| a state with a part it does not have, a verb way of no verb | the same | fails whole |

The status line names the file, so a person can mend it by hand, but not here. The step's call says that `profile.effective` lists what is not in force, with why. Under these no step runs at all. My recommendation: what `stepEngine` refuses goes under `refused` with its file, and the tree gives the rows it can read from the files.

### 7. Every grammar tried stays in memory (older)

Each new word added in a project of five profiles with words of their own keeps some 48 MB for as long as the process lives: 690 MB after twelve. The Workbench is one process, for a day's work. A word given again as it was adds nothing to speak of, and a refused one stays as well. One of this chat's runs of random changes was ended by the system, out of memory.

The cause: `engines` in `src/backbone/prove.ts` and `built` in `src/steps/core.ts` never let one go. Tried: the last twelve of each. The heap then stands at 197 MB after 24 words.

### 8. What the guards miss

`stopsUnder` in `src/steps/definitionstore.ts` without its `stepEngine(…)` fails none. Then a state `settle` added to the project under Pega's verb `settle` is ok, and so is taking away a tag that a word of Pega's carries, and every step under Pega stops. The guard needs a word on both sides; it has types and a value type.

### 9. Small points

- **A verb of the project's own with a `way` and no `uses`** is written with no word of it, and `check` is silent. A line that says it: `"greet" is not a known word`. With an example the definition is refused, in the same words.
- **`while: 'never'`**, a text and no template, always holds.
- **A shortcut `Contrl+Q`** is told by nobody until a line presses it (`unknown key "Contrl"`). So is a user whose `values` do not read (`{{(1 +}}`).
- **A variant whose `ref` names no type** (`ref: 'Nope.old'`) is refused by `defs.add`; written by hand, `check` says nothing and the type works as if it were not there.
- **`routes` of a variant** with a route there is none of is silent, where the type's own is refused. So are `verbs: { clik: … }`, a member read by `builtin:nope`, and `unit: 'kg'` that is none of the `units`.

## What was run

- (1) The five unit files and the two browser files of the line. The eight put-backs it names, and 28 more: which file writes a piece of code, what a copy takes and refuses, `while` joined, what an export leaves, parking, methods, line ends, signs, names of `define`, what was wrong before, includes, variants, a way back, members, asking, words of a state, one that cannot be read.
- (2) 62 ways: 19 CSS selectors, roles, texts, five XPaths of both engines, colours, words, `builtin:`, named selectors of one and of several, things in words by state, place and section, and each joined by AND, OR, NOT, `>>` and brackets. Each as a state, a type's and a variant's: `is` and `is not` of seven buttons, and how many there are. Seven of them again in 18 kinds of line (`it`, a kept thing, `any`, `every`, `no`, a condition, two states joined), after the page changed, in a shadow root and in a frame. Then 78 CSS selectors on seventeen elements of a form whose fields had been changed, against what Chrome itself says.
- (3) 900 random changes from a project where all is right and 350 from one with three wrong definitions in it: add, off and inherit of element types, value types, states, tags, verbs, verb ways, selectors, shortcuts, functions, icons, users and corrections, in the project, a profile, one inside it, one that includes it, and one that includes both. A change costs some 70 ms for each profile it reaches, as the call says.
- (4) The 30 ways: a method, a name, a pattern, a chain of constants, statements before and after, types, a class, overloads, imports of each form, JSON, `playblocks`' own under its name and another; from the file itself and from the one above. The value type reads, writes, narrows and makes one up by code in two files; the user has code in a map and as a whole.
- (5) 14 wrong queries in each part that holds one of an element type, a variant, a state, a selector, a correction and an attention rule, and 99 other wrong values. Each by `defs.add`, and by hand with `check`; those told by nobody in a run too.
- (6) A function, a value type, an element type, a user, a state, a selector, a correction and an adverb, with comments between the parts, double quotes, `satisfies`, `define` under another name and `pb.define`.
