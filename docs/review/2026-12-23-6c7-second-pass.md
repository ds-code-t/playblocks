# Step 6c-7: the second pass

Chat `pass-5di-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6c-7 (what a CSS selector and an XPath ask of a kept page, and what a definition says wrongly) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `2cd72b30`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 6 were run again at `d17cfd12` (steps 5cx, 5cp, 5ct and 5cg in it) and stand. "Older" means that the tree in front of the step (`ae4523f8^`, built and run beside it) does the same. Each put-back was made alone in a scratch copy. The pages and projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the named put-backs | hold: all pass, and each of the thirty put-backs fails the file the line names. Of 37 more of this chat's own, 14 go unnoticed (small points) |
| (2) selectors and XPaths beside Chrome | holds for a page with no component in it: of 24,000 random selectors, 40 differ where 1,047 did in front of the step; of 16,000 random XPaths, 7. What is left of the first has three causes: `:empty`, which step 6c-9 has (32), finding 2 (5) and a small point (3). In frames and shadow roots a selector that stays inside one is right. One that goes over the edge of one is not (finding 1) |
| (3) five profiles, one inside another and one that includes two | 84 random projects with one to six wrong definitions of 26 sorts. The panel, `defs.show`, `profile.effective` and the menus have every other one, each wrong one is told by its file, and a run stops at a word that is wrong. Not so for a word whose name a joiner could take (finding 3), nor can each be mended in any order (finding 4) |
| (4) wrong definitions of each kind, by `defs.add` and by `check` | 481 of this chat's own. The two never say different things. 111 are told by nobody; the ones that matter are in finding 6, and four of them come from finding 5 |
| (5) edits of one entry at a time, LF and CRLF | holds: 1,150 random files, with comments, tabs, both quotes, code and maps in maps. Saved untouched each is the same byte for byte, and an edit changes its own entry alone. One case is left: a list with code in its maps (finding 7) |

What the step built is right. Its own are 3, 4 and a part of 6; its line can be struck once they have a step. All that lets a line pass wrongly is older.

**Findings 1 and 2 are urgent.** They were sent to the lead as they were found, and stand in step 6c-9.

Mends of 2, 3, 4, 5, 7 and the last row of 6 were tried together in a scratch copy (some 40 lines in seven files), with `:focus-visible` refused: each case is right then. All the guards of the line pass with them, and so do the unit tests of `src/snapshot`, `src/select` and `src/data/definitionfile.test.ts`. One unit test of `src/backbone` does not (finding 5).

## Findings, most important first

### 1. Urgent: on a page of components a selector counts in the tree as drawn, not as written (older; step 6c-9)

`<x-list>` is given three rows, Ada, Bo and Cy, each with a "Pay" button. Its shadow root is `<div>People</div><slot></slot>`.

| A named selector, and `click` on it | In Chrome | In PlayBlocks |
| --- | --- | --- |
| `css=x-item:nth-child(2) button` | Bo's | **Ada's, and the line passes** |
| `//x-list/*[2]/button` | Bo's | **Ada's, and the line passes** |
| `css=x-item:first-child button` | Ada's | nothing, told |
| `//x-list/x-item[2]/button` | Bo's | Bo's |

`<x-card>` is given two buttons, and its slot stands in a box of its own:

| | |
| --- | --- |
| `css=x-card > button`, `//x-card/button[2]` | find nothing, where Chrome finds both |
| `ensure no Card Button exists` (a type with `css: 'x-card > button'`) | **holds** |

What is given to a component takes the place of the slot (the `SLOT` branch in `src/driver-browser/domsnap.ts`), and nothing keeps where it was written. A frame has the same: its page is a `pb-frame`, so `body > ul` and `/html/body/ul` find nothing in it.

From the same cause, `<fieldset disabled><x-pay></x-pay></fieldset>` with a button in the component's shadow root: Chrome has the button on, since a fieldset does not reach into a component. `ensure the "Pay" Button is disabled` holds, and `click the "Pay" Button` presses it and passes. With the step `:disabled` says so too.

My recommendation: keep in the markup where each such element was written, and ask a selector and an XPath of the page as written, each document and each shadow root by itself, as Playwright does. The states `disabled` and `enabled` go by the same tree.

### 2. Urgent: a state asked of a neighbour finds nothing (older; step 6c-9)

`<label class="t">Post</label><input type="checkbox" checked>`, and the state `lit` with `shows: '.t:has(+ input:checked)'`:

| Line | |
| --- | --- |
| `ensure the 2nd Chip Row is not lit` | **holds** |
| `ensure no Lit Row exists` (the same as a type's `css`) | **holds** |
| the same with `:has(+ input:disabled)`, `:has(~ :checked)` | **the same** |

It is the usual way to style a label by the box behind it. The cause is in `css-select`: inside a `:has`, it reads each `:is`, `:where` and `:not` as of what is inside the element, and a neighbour is not. The step writes `:checked` as an `:is(…)`, and so did the library before it. A selector of a person's own goes the same way:

| Over `<li>1</li><li class="x">2</li><li>3</li>` | Chrome | PlayBlocks |
| --- | --- | --- |
| `li:has(+ li:not(.x))` | the 2nd | **the 1st and the 2nd** |
| `li:has(+ :is(.x, .y))` | the 1st | **none** |

Tried for the states: each kept page carries one mark a state (`data-pb-told~="checked"`), so none is an `:is` in the selector. All of `:checked`, `:disabled`, `:required` and the rest are right then in every place. For the second table: refuse such a selector, as `:hover` is, until the library is mended.

### 3. A state called "in progress" empties the panel and the menus (the step's own)

```ts
export default define('state', 'in progress', { about: 'Being worked on.', meaning: { shows: '.busy' } });
```

The grammar refuses it, rightly: after "and", `in` could begin a filter or this state. But the refusal names no file, and what leaves a wrong definition out goes by the file:

| | |
| --- | --- |
| every line of every test | stops: `after "and" or "or", the word "in" could begin Filter or State …` |
| `defs.tree`, the menus of the Workbench | fail whole. The window opens with the message at its foot and nothing under it to mend |
| `profile.effective` | has it in force, and nothing under `refused` |
| `check` | says it of `profiles/default`, or not at all where another word is wrong too |
| `defs.add` of anything else | refused, in the same words |

So do `for sale`, `not paid`, `in stock`, `no show`, `above limit` and `to do`: of 189 words of the grammar tried as the first word of a state's name or alias, 105. Of a verb's, 78. `defs.add` refuses each of them, so such a file is written by hand or comes in by a merge.

The cause: `namedBy` in `src/steps/core.ts` looks for a definition by what the clash is about (`in`, `Filter`, `State`), and none is called so. Tried, in `wrongUnder` (`src/steps/withoutwrong.ts`): where no file is named, the definition without which the grammar stops no more. Each row above is right then, the file is named, and it costs time only where something is wrong. The refusal could also say the way out: a name whose first word is free (`busy`, `sold`, `on hold`).

### 4. A wrong word cannot be mended while a type is wrong beside it (the step's own)

The project has a state `click` (a verb's name) and a type `Lid` with a variant whose `ref` names nothing. Taking the state back, in the window or by `defs.change`:

```
not changed: profiles/default/element-types/lid.ts: the reference "Nope" names no element type
```

It is so for each wrong word and each type or value type that is refused as it is loaded (a tag, a base, a `ref`, a pattern that does not read), in the profile itself, in one above or inside it, and in one it includes. The other way round it goes: the type first, then the word. The line says any order, and the message sends a person to a file they did not touch.

The cause: `tryAmong` in `src/steps/definitionstore.ts` asks what was wrong before the change with the wrong word still there. That stops at the word, so the type looks new. Tried, one line: ask it without the files being changed, too.

### 5. In a process that lives on, a mended definition is still refused, and a wrong one is let in (older)

In one process, such as the Workbench or an agent's server:

| `defs.add`, one after the other | |
| --- | --- |
| state `hot`, `needs: 'nope'` | refused: `"hot" needs the tag "nope"` |
| state `hot`, with no `needs` | **refused, in the same words** |
| state `cold`, right | ok |
| state `cold`, `opposite: 'nope'` | **ok, written, and `check` says nothing** |
| verb `greet`, right | refused: `"cold" says its opposite is "nope"` |

The first can only be written after the process is started anew. After the second, every test of the project stops in the next run.

The cause: the refusals are kept with the grammar's tables (`engineFor` in `src/backbone/prove.ts`), by a key that leaves out `needs`, `supplies`, `opposite`, `ends` and `tags` (`hashDefinitions` in `src/backbone/compile.ts`), since they change no table. Tried: those parts in the key. Each row is right then, but the unit test on word tags wants one set of tables for two grammars that read alike. Better: ask these of the words each time, beside the tables.

### 6. What a definition says wrongly and nobody tells

| The definition | What a run does |
| --- | --- |
| a type's `css` or `round`, or a variant's, with a slip: `buton.save`, `text=Ada`, `..x` | **`ensure no … exists` always holds** (older). The step asks this of a state's words alone (`noElementIn`) |
| in a profile, a type with a `query` and a `css` | the `css` is not asked, with nothing said. In the project the same type is refused, since `registerCategory` asks and `setProfileTypes` does not (older) |
| a variant with both, in either | the same |
| a member read by `attribute:`, with no name | nothing for every element (older) |
| a `while` that names what is not there (`{{$INITIATOR.oss.name = "x"}}`) | never in force (older) |
| a verb's `way` with a template that does not read, or a flow there is none of | the line stops (older) |
| anything, beside a word that is wrong | `check` names the word alone, though the guide says that it names each, once |

For the first, my recommendation: `check` asks (with a `hint`), since a page may have an element of its own. For the last, tried: `definitionProblems` in `src/workbench/ops.ts` read as the panel reads. `check` then named every wrong one of 30 random projects but the types of the second row.

### 7. A list with code in its maps is written anew when nothing was changed (older)

```ts
meaning: [
  // Two numbers.
  { compare: (have, want) => have > want, type: 'number' }, // first
```

Saved untouched, `compare` comes last, each map is on lines of its own, and both comments are gone. The step mended this for a map (`editedInside`). `sameValue` in `src/data/blockfile.ts` still minds the order inside a list. Tried: it does not, where a map holds code.

### 8. Small points

- **`:focus-visible` is told as `:focus`** (older; in step 6c-9). After a press of the mouse the browser draws no ring, and `ensure the "Save" Button is ringed` holds. Until the capture says it, refuse it as `:hover` is.
- **`option[selected]` and `//option[@selected]` are what is chosen now;** in Chrome they are what the page was written with, as `[checked]` is here. The call to go over: the guide says that an XPath finds what a browser finds.
- **An attribute of the page's own that begins with `on`** (`online`, `one-way`) is left out of the markup as a script's (`DROPPED_ATTRIBUTE`). `.user[online]` is refused, in words that are not so. The names of events are known: a list, or `on` with no dash and code in it.
- **`:has(.card > .sale)`** takes the card itself for the `.card` inside it, and `:scope` finds nothing (older, both in the library).
- **An XPath with an axis or a function the small reader does not know** (`following-sibling::td`, `count(…)`, `name()`) is refused, though `xpath3=` reads it. The message could say so, or hand it on.
- **`xpath3=//li[attribute::onclick]`** is answered with nothing; the refusal looks for `@`.
- **A new entry in a file of tabs or of four spaces** is written with two spaces more than the line around it.
- **Fourteen put-backs no guard of the line notices:** in `src/snapshot/framecss.ts`, a box as the page was written (`AS_WRITTEN`), `focus-visible`, a slider that is `required`, and `:read-write`; `frameCss` in `markers.ts` and in `platforms.ts`; in `xpath.ts`, an empty text as 0, `@*` with PlayBlocks' marks, and a yes or no compared as a text; in `tagnames.ts`, a name with a dash, and names inside `[ ]`; in `profiles.ts`, that a type is asked again once one it rests on is lost; in `blockfile.ts`, a file named `.js` that is a `.ts`; and in `prove.ts`, that grammars are let go.

## What was run

- (1) The seven unit files and the two browser files of the line, at both trees. The thirty put-backs it names, and 37 more.
- (2) 113 selectors on a form of every sort of field, after boxes were clicked, lists chosen and fields switched by a person and by a script. Then random selectors, up to three deep, on 130 random pages: standing alone, in frames and in open shadow roots, and 60 of them in front of the step too. 48,000 random XPaths, 32,000 of them with axes and functions: more than half of these are refused, and of the others a few differ, by a path such as `//./..` that nobody writes. Every attribute of a page with some 60 sorts of them. Lines over the pages of findings 1 and 2 in plain runs, on both trees.
- (3) Five profiles: the project, `Pega`, `Pega/Claims`, `Bank`, and one that includes two of them. After each look, each wrong one was mended or taken back in a random order, and all of it asked again. Of 188 mends in 60 of the projects six were refused, all by finding 4. Four wrong words beside ten other wrong definitions, in the same profile and in another.
- (4) 29 wrong queries in each of seven places, 15 wrong selectors in three, and 233 other values of 24 kinds. A dozen of those told by nobody were run in a test.
- (5) Files of a user, a type, a state and a comparing word: one entry changed, taken away or added, at every depth.
- The Workbench opened on a project with the state of finding 3. The panel of seven profiles with five wrong words in it takes as long as one with none, a third of a second.
