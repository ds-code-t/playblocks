# The grammar backbone: the math (2026-12-13)

Written by chat `grammar-review-1213` on Dan's brief of 2026-12-13 13:24. The plan it follows is `docs/research/grammar-ground-up-plan.md`.

**Status: a research result. Nothing here is locked, and nothing in the running project reads it.** The code is `src/backbone/`. Every kind, template, word and example reading is on the generated page `docs/research/grammar-backbone.md`. The judgment calls and the questions for Dan are in `docs/review/grammar-backbone-2026-12-13.md`.

## 1. What is proved

**Every line that can be written has at most one reading.** This is checked by a program, not argued: `npx playblocks grammar.prove`.

The check passes today for 18 kinds, 102 templates and 186 words (316 written forms). The parser built from them has 1,411 states and no conflict. The larger, exact tables (48,665 states) have none either. 204 example sentences read, and 30 sentences that must be refused are refused.

What the proof does not say:

- It does not say a person will find every sentence easy. It says the machine never finds two meanings.
- It does not check agreement. `the Rows is checked` reads the same as `the Rows are checked` (question 9 in the report).
- It says nothing about what a word does when it runs. The grammar is the pattern only (plan, section 3).

## 2. The layers

1. **The template language and the proof** (`language.ts`, `lr.ts`, `compile.ts`, `engine.ts`). The only fixed layer.
2. **Templates.** PlayBlocks' own are in `definitions.ts`, written exactly as a project would write one. The same proof checks any template a project adds.
3. **Words.** One line each in `definitions.ts`.

Adding a word never touches a template. Changing a template is one edit in one place. Either one changes the hash of the definitions and reruns the proof (section 6).

## 3. The template language

### 3.1 Kinds

A kind is a category of words. It says three things:

- **the forms each of its words has** (its roles). A claim verb has four: `contains` (about one thing), `contain` (about several, and after `does not`), `containing` (the filter), `contained` (the past).
- **how a form is made from the key.** The engine makes plurals, `-s`, `-ing` and past forms by rule; a word gives a form by hand only when the rule would be wrong (`has`, `had`).
- **what each word must be able to make** to be complete. A relation and a claim verb must each make a claim and a filter. This is Dan's rule that a query word is not complete until both forms exist: a word that fills only one is refused.

There are 18 kinds: 3 of structure (`be`, `do`, `reference`), 11 of grammar words (`mode`, `actor`, `condition`, `article`, `quantifier`, `order`, `position`, `relation`, `claimverb`, `adverb`, `unit`) and 4 of vocabulary (`verb`, `state`, `valuetype`, `type`).

### 3.2 Templates

A template says what may stand next to what, and in what order. It names kinds and other templates' results, never single words. Its pattern is a line of parts:

| Part | Meaning | Example |
|---|---|---|
| `Thing` | a slot: another template's result, a kind's words, or a built-in piece (`TEXT`, `NUMBER`, `TYPE` …) | `Det Core` |
| `Thing:name` | the same, named in the reading | `TEXT:name` |
| `'then'` | a fixed word or mark | `'given' TEXT:name 'is' Any:value` |
| `<ing>` | a form of the word that fills the template, or a fixed word that word supplies | `<ing> {Obj/1}` |
| `<base>~Phrase` | the same, or several such words joined, when they fill the template alike | `hover over and click the Button` |
| `{Obj}` | a slot the word narrows (section 3.5) | `<base> {Obj/s}` |
| `and~Item` | a joiner, read with what follows it (section 4.3) | `and~Filter Filter:what` |
| `X?` | optional | `Mode? Actor? Action Repeat?` |
| `A \| B` | two forms of the same template | `[now] <one> {Obj/1} \| [past] <past> {Obj/1}` |
| `@` | the template is written once and stands in each of its shapes | `ClaimCore@` with `{Obj/@}` |

Templates nest because a slot may name what another template makes. `That` is `'that' ClaimCore1`, and a claim's object may be a noun that carries its own `that`.

Three shapes have a rule of their own, because a plain pattern cannot say them:

- **A list** (`things`, `checks`, `claims`, `states`, a list of verbs): items joined by `and` or by `or`. One joiner per list; mixing the two needs parentheses.
- **A run** (`thing`, `value`, `any`, `same`, `opener`): a noun and the links after it (section 5.3).
- **A partner** (`else`): the template needs another one before it (section 5.4).

### 3.3 Words

A word is its key, its kind, and which templates it fills:

```ts
word('claimverb', 'contains', { uses: [{ template: 'claimverb', accepts: { Obj: 'Any' } }] })
verb('enter', [maybePuts('Value', 'into', 'Thing')])
word('type', 'Row')
```

- Every form is made from the key. An **alias** is another spelling of one form, with tags saying where it fits (`are`: the form of `is` for several).
- **One spelling is one word.** A form spelt like a form of another word is refused, whether given by hand or made by rule.
- A word of a kind that no template is bound to (a state, a type, a value type) fills nothing: it stands wherever its kind is named. So a new type or state gets every template of its kind by being defined.

### 3.4 Families: one pairing, several positions

A family is a group of templates that a word fills together, bound the same way. `in` fills the family `relation`:

| Position | Template | Example |
|---|---|---|
| a claim | `Is Not? Adverb? <word> {Obj/@}` | `the Row is in the Table` |
| a filter | `Not? <word> {Obj/1}` | `the Row in the Table` |

One line defines `in` for both. This is "assertion and query are the same thing in different forms" made into a rule.

The third position, the opener, needs no template of its own. **An opener is a filter with nothing before it**: it describes `anything`, written or not. So `in the Table, click the Cell` and every other relation in front of a sentence come for free, and `in the Table and above the Footer, …` reads by the same rule as `the Link in the Table and above the Footer` (section 5.3).

### 3.5 What a slot accepts

A word says **what** it takes; the template says in **what shape**.

- What: `Thing`, `Value`, `Any` (either), `Text` (a written or stored value only), or nothing.
- Shape: `{Obj/1}` is one, bare. `{Obj}` is one with what describes it. `{Obj/s}` is a list, each item with what describes it.

The kinds of object are told apart by how they are written, never by meaning: a thing is a noun with a type (`the "Save" Button`), a value is a quoted text, a number, a part (`the Row label`) or a value noun (`a number`). So `click the Row label` is refused in the grammar itself.

A claim is written once and stands in two shapes: at the top of a check its object is a list (`contains a number or a date`); inside `that` it is one, bare (`that contains "A"`).

Narrowing follows a small tree: `Thing` and `Value` are inside `Any`; `Text` is inside `Value`.

### 3.6 Variants

A variant names its parent. It takes the parent's templates and may only narrow them:

- a slot may move down the tree (`Any` to `Thing`), never up or sideways;
- it may not fill a template its parent does not fill;
- it may not change a fixed word (`into`); that would be a new word;
- it keeps its parent's kind.

Narrowing only removes sentences, so it cannot add an ambiguity. The proof runs over the variant anyway.

## 4. From definitions to one grammar

### 4.1 The grammar is over written words

Each written word is a symbol. A form of several words (`greater than`, `press the mouse on`) is a rule over those words, so the proof covers multi-word forms and fixed words the same way as everything else. There is no separate "longest match" step that could hide a clash.

Words that behave exactly alike (single words of one kind, bound alike, used nowhere else) share one symbol. This only makes the tables smaller.

### 4.2 Built-in pieces

`TEXT` `"…"`, `VALUE` `'…'` (and `''…''`, `[~raw: …~]`), `PATTERN` `/…/`, `REF` `{{…}}`, `NUMBER`, `ORDINAL` `2nd`, `PICK` `#2`, `MEMBER` `.name`, `TYPE` (a capitalised name: one word or a run of them), `COUNTOF` `3 of`.

Case tells a type from every other word. A run of capitalised words is one name. The proof checks that two names can never stand side by side, so a run is never two names.

### 4.3 Words that are read together

An LR parser looks one word ahead. In four places the decision needs two, so the two are read as one:

| Read together | Why |
|---|---|
| `and` / `or` with the **class** of the word after it | Like joins like. `and the` joins things, `and contains` joins claims, `and containing` joins filters, `and that`, `and enabled`, `and click`. |
| a comma with the `and` / `or` right after it | `, and` starts a new check or step; any other comma ends a piece. |
| a number with `of` | `3 of the Rows` always counts. |
| `#2` with `from last` or `to #3` | `Row #2 from last`. |

For the first row the proof checks that **no word can begin two classes**. This check is what refuses a state spelt like a verb, and what showed that an ordering word cannot be a bare filter (section 7, rule 6). An adverb is passed over: the joiner looks at the word the adverb belongs to.

## 5. Why there is exactly one reading

A reading is made in three steps. Each step gives one result or none.

### 5.1 Step 1: the text is cut into words

Cutting is by fixed rules (quotes close at the next matching quote; a capital run is the longest known name; a dot right after a word is a member). There is never a choice, so there is one cut.

### 5.2 Step 2: the parse

The templates and words are turned into rules, and an LR parser is built from them (`lr.ts`, written for this, no dependency). In every state and for every next word, an LR parser has at most one thing it can do. **If the tables can be built with no conflict, every sentence has at most one parse.** This is a known result about LR grammars; it is why the plan chose this method. Proving a grammar unambiguous is impossible in general, and guaranteed inside this class.

Two sizes of table are built:

- the merged tables (LALR(1), 1,411 states): the default, built in a tenth of a second;
- the exact tables (canonical LR(1), 48,665 states): built in the tests, in two seconds. If the merged tables have no conflict, the exact ones have none either; the test shows it directly.

A conflict is reported in words: `after "return", the next word "3" can be read two ways: it goes on with det.number, or action.do ends before it`.

The table builder is itself checked a second way. A test makes 400 sentences at random from the rules and counts how many ways each can be derived, with a plain counter that uses no tables. Each has exactly one.

### 5.3 Step 3: links are attached

After a noun comes a flat row of links (filters and `that`-clauses). The parse does not nest them; a fixed rule does, one link at a time, left to right:

| The link | Describes |
|---|---|
| a filter with nothing in front | the nearest noun before it |
| `and` + a filter | the first noun of the phrase |
| `that` + a claim | the nearest noun before it |
| `and that` + a claim | the same noun as the `that` before it |

A function of one parse gives one result.

A phrase is one item of a slot: one object of an action, one subject of a check, one object of a claim. An opener is a phrase whose first noun is `anything`, unwritten.

Why a rule and not the parser: nesting in the grammar needs every filter and claim template twice (one that ends in a noun, one that does not). The rule gives the same readings with half the templates, and it is Dan's rule of 2026-12-11 09:22 word for word.

### 5.4 Partners

`else` is read where it stands, and then paired by rule: it answers the nearest `if` before it on the line that has no `else` yet. At the very start of a line the `if` may be on the line before; the reading says so. An `else` with no `if` is an error.

## 6. The hash and the kept proof

- The proof result is kept under a hash of all definitions: every kind, template and word, and the engine's version. Text that only explains (`what`, `note`, `example`) is not part of it.
- The passing hash lives in Git: `src/backbone/proof.json`.
- `grammar.prove` answers from it when the hash is the same, and builds again when any definition changed.
- A proof that fails is never kept, and a test fails when the kept hash is not the hash of the definitions. So a change to the grammar cannot be merged without a passing proof.

## 7. The rules that fell out

These are the rules the proof forced or confirmed. Each is one rule with no exception. The ones that change a locked sentence are questions in the report.

1. **A joiner goes on with the list it is in; a comma closes it.** In an action `and` joins the objects: `click the Row and the Cell`. In a check, before the claim it joins subjects (`the Row and the Cell are visible`); after a claim word it joins that claim's objects (`contains a number or a date`); before a claim word it joins claims (`is checked and is enabled`). A check with its own subject comes after a comma: `ensure the Row is checked, and the Cell is visible`. This is the rule of 2026-12-12 19:01 and 20:00.
2. **A comma always ends a piece.** It never joins by itself. `"Red", "Blue"` is `"Red" and "Blue"`.
3. **Every two items of a list have a joiner between them.** Items side by side cannot be told from a count after them: in `enter 5 3 times`, 3 would be an item or the count.
4. **One joiner per list.** `checked and enabled or selected` needs parentheses.
5. **A filter describes the nearest noun; `and` goes back to the first; `and that` stays with `that`.** (section 5.3)
6. **An ordering after a noun takes `that is`.** `at least` and `at most` also count things in front of a noun (`at least 3 Rows`). As bare filters, `… and at least 3 …` could go on with a filter or with a thing. All four ordering words follow the same rule: `a number that is greater than 5`.
7. **Inside `that`, one claim with one object.** A second claim repeats `that`: `that is checked and that is enabled`. A list there would be taken for the list around it: in `click the Row that contains "A" and the Cell`, the Cell is clicked.
8. **After `is`, a noun needs `the`, `a` or `an`.** `is at least 3 Rows` could otherwise be "is at least" + a value or "is" + a counted noun.
9. **A noun with no how-many word starts with its name or its type** (`Row #2`, `"Save" Buttons`). With a state in front it needs one (`the checked Rows`): otherwise `and visible` could be a state or a thing.
10. **An adverb stands before a verb or after `is`**, not in a bare filter: `the Row that loosely contains "A"`.
11. **A name stands in front of what it names**: `the "Save" Button`, `the Link "href" attribute`, and by the same rule `User "Alice"`.
12. **Verbs are a list only when they fill their template alike, and only when something follows them.** `hover over and click the Button` is a list. `press and click …` is not (a key, a thing). `go back and reload the page` is two steps: there is nothing to share.
13. **A number right before `of` counts.** `the Row containing 3 of the Cells`.
14. **A margin stands right after the value it belongs to**: `equals 5 within 1`.
15. **`return` takes a value.** `return 3 times` would read two ways if it could stand alone.
16. **A verb whose fixed word is also a filter word takes written values in its first slot**: `select "Large" from the "Size" Dropdown`.

## 8. The smallest set of templates

19 templates are pairings that words fill. They are the grammar a project extends:

| Family | Templates | Filled by | Covers |
|---|---|---|---|
| actions | `action.do`, `action.put`, `action.put.optional`, `action.name` | 39 verbs | `click T`, `go back`, `set T to V`, `enter V` / `enter V into T`, `save O as "n"` |
| actors | `actor.self`, `actor.named` | `I`, `User` | `I click`, `User "Alice" clicks` |
| conditions | `cond.branch`, `cond.loop` | `if`, `until` | tried once (takes `else`), tried again |
| `relation` | claim, filter | 11 relations | `in`, `of`, `from`, `for`, `near`, `above`, `below`, `left of`, `right of`, `before`, `after` |
| `span` | claim, filter | `between` | two ends |
| `claimverb` | claim (4 forms), filter | 6 claim verbs | `contains`, `equals`, `starts with`, `ends with`, `overlaps`, `with` / `has` |
| `alone` | claim, filter | `exists` | no object |
| `order` | claim, count, count of a set | 5 ordering words | `is greater than 5`, `more than 3 Rows`, `at least 2 of the Rows` |

The other 83 are structure that no word fills: the line and its marks (10), steps and openers (8), checks, claims and the linking words (16), runs (6), slots (14), nouns (21), values (8). 21 of them only name a group of slots and build nothing.

Checked against the plan's principles:

| Principle | How it holds |
|---|---|
| 1. Template first | A word carries no grammar of its own: only a kind, forms, and which templates it fills. |
| 2. Templates belong to pairings of kinds | No pattern names a vocabulary word. Fixed words in patterns are structure only (`then`, `that`, `not`, `as`, `of`, `times` …). |
| 3. One template, many words | 39 verbs share 4 templates; 12 relations share 2 families. |
| 4. A variant may only be stricter | Checked on the definitions (section 3.6) and again by the proof. |
| 5. No ambiguity, marks included | Commas, colons, periods, `then`, `that`, `than`, `to`, `of` are symbols of the same grammar and go through the same proof. |

## 9. Built to be integrated later

Nothing is integrated now. What the core redesign would use:

- **Definitions are data** (`Definitions`: kinds, templates, words). A project's types, verbs and states are more entries of the same shape; `build(definitions)` proves the whole set.
- **`read(engine, line)`** returns the reading as a tree. Each node names its template and, where one fills it, the word's key. A behaviour would be looked up by those two, so grammar and behaviour stay apart.
- **`lookup`** and the reference page come from the same definitions, so menus in an editor can be made from them: a template's slots and what each accepts are what a block's inputs would be.
- **Errors** say where a line stops and what could stand there, from the tables.

What integration would still need is in the report under "not finished".
