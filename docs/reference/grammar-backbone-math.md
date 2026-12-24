# The grammar: the math

How the grammar is proved: every line that can be written has at most one reading. The code is `src/backbone/`; every kind, template, word and example reading is on the generated page `docs/reference/grammar-backbone.md`; `npx playblocks grammar.words` lists every word defined anywhere in a project.

## 1. What is proved

**Every line that can be written has at most one reading.** This is checked by a program, not argued: `npx playblocks grammar.prove`.

It prints what it counted: the kinds, the templates, the words and their written forms; the rules and states of the parser built from them, which has no conflict (the larger, exact tables have none either: `--tables lr1`); and how many example sentences read and how many that must be refused are refused.

What the proof does not say:

- It does not say a person will find every sentence easy. It says the machine never finds two meanings.
- It does not check agreement. `the Rows is checked` reads like `the Rows are checked`: agreement is English, not meaning. The reading keeps the number as written, because with no how-many word a check reads it (section 5.5).
- It says nothing about what a word does when it runs. The grammar is the pattern only.

## 2. The layers

1. **The template language and the proof** (`language.ts`, `lr.ts`, `compile.ts`, `engine.ts`). The only fixed layer.
2. **Templates.** PlayBlocks' own are in `definitions.ts`, written exactly as a project would write one. The same proof checks any template a project adds.
3. **Words.** One line each in `definitions.ts`; the element types and the value types are read from their own definitions (the catalog, the lexicon).
4. **A project's own kinds, templates and words** (`project.ts`), the definitions of its profiles on top of the shipped ones, put through the same proof (section 6.1).

Adding a word never touches a template. Changing a template is one edit in one place. Either one changes the hash of the definitions and reruns the proof (section 6).

## 3. The template language

### 3.1 Kinds

A kind is a category of words. It says three things:

- **the forms each of its words has** (its roles). A claim verb has four: `contains` (about one thing), `contain` (about several, and after `does not`), `containing` (the filter), `contained` (the past).
- **how a form is made from the key.** The engine makes plurals, `-s`, `-ing` and past forms by rule; a word gives a form by hand only when the rule would be wrong (`has`, `had`).
- **what each word must be able to make** to be complete. A relation and a claim verb must each make a claim and a filter. A query word is not complete until both forms exist: a word that fills only one is refused.

A kind belongs to one of three layers: structure (`be`, `do`, `reference`), grammar words (`mode`, `condition`, `article`, `quantifier`, `relation`, `claimverb`, `adverb` and the like) and vocabulary (`verb`, `state`, `valuetype`, `type`). The generated page lists them all.

### 3.2 Templates

A template says what may stand next to what, and in what order. It names kinds and other templates' results, never single words. Its pattern is a line of parts:

| Part | Meaning | Example |
|---|---|---|
| `Thing` | a slot: another template's result, a kind's words, or a built-in piece (`TEXT`, `NUMBER`, `TYPE` …) | `Det Core` |
| `Thing:name` | the same, named in the reading | `TEXT:name` |
| `'then'` | a fixed word or mark | `'given' TEXT:name 'is' Any:value` |
| `<ing>` | a form of the word that fills the template | `<ing> {Obj/1}` |
| `<link>`, `<flag>` | a fixed word or phrase that the word itself supplies; the reading names it | `enter "Dan" into …`, `run "x" passing the current context` |
| `<base>~Phrase` | the same, or several such words joined, when they fill the template alike | `hover over and click the Button` |
| `{Obj}` | a slot the word narrows (section 3.5) | `<base> {Obj/s}` |
| `and~Item` | a joiner, read with what follows it (section 4.3) | `and~Filter Filter:what` |
| `X?` | optional | `Mode? Actor? Action Repeat?` |
| `A \| B` | two forms of the same template | `[now] <one> {Obj/1} \| [past] <past> {Obj/1}` |
| `@` | the template is written once and stands in each of its shapes | `ClaimCore@` with `{Obj/@}` |

Templates nest because a slot may name what another template makes. `That` is `'that' ClaimCore1`, and a claim's object may be a noun that carries its own `that`.

Three shapes have a rule of their own, because a plain pattern cannot say them:

- **A list** (`things`, `checks`, `claims`, `states`, a list of verbs): items joined by `and` or by `or`. One joiner per list; mixing the two needs a group in parentheses, which stands as one item: `visible and (checked or enabled)`. Items, states and claims have groups.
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

- What: `Thing`, `Value`, `Any` (either), `Text` (a written or stored value only), or nothing. What an action acts on is `ActThing` or `ActAny`: the same nouns, with the how-many words an action takes (below).
- Shape: `{Obj/1}` is one, bare. `{Obj}` is one with what describes it. `{Obj/s}` is a list, each item with what describes it.

The kinds of object are told apart by how they are written, never by meaning: a thing is a noun with a type (`the "Save" Button`), a value is a quoted text, a number, a part (`the Row label`) or a value noun (`a number`). So `click the Row label` is refused in the grammar itself.

A claim is written once and stands in two shapes: at the top of a check its object is a list (`contains a number or a date`); inside `that` it is one, bare (`that contains "A"`).

Narrowing follows a small tree: `Thing` and `Value` are inside `Any`; `Text` is inside `Value`; `ActThing` is inside `ActAny`, and a value is inside both `Any` and `ActAny`.

**Acting and asking take different how-many words.** The noun templates are written once and stand in two shapes, like a claim:

| | In front of the noun | Not allowed there |
|---|---|---|
| what an action acts on (`click …`, `for …:`) | `the`, `a`, `every`, `any`, `no`, a plain number (`3 Buttons`), `the only`, nothing | a count word (`at least 3`), `some` |
| what a check or a filter asks about, and what a line looks in (`in …, …`) | `the`, `a`, `every`, `any`, `some`, `no`, a count word (`exactly 3`, `at least 3`), `the only`, nothing | a plain number |

A count does not say which ones to act on, and a bare number does not say whether it means exactly or at least. A filter inside an action asks: `click every Row with at least 2 Cells`. What stands in parentheses takes the words of what it stands in: `click (2 "A" Buttons and the "B" Button)`, `ensure (exactly 2 "A" Buttons and the "B" Button) are visible`. A count in front of a line says how many places there are, and the line is done in each: `in exactly 3 Rows, click the "Pick" Button` waits for three, and stops where there are more or fewer. `no` and `some` name no place, so a line looks in neither.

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
| a number with `of` | `click 3 of the Rows` counts. |
| `#2` with `from last` or `to #3` | `Row #2 from last`. |

For the first row the proof checks that **no word can begin two classes**. This check is what refuses a state spelt like a verb, what showed that an ordering word cannot be a bare filter (section 7, rule 6), and what refuses a verb `end` beside the claim `ends with`. An adverb is passed over: the joiner looks at the word the adverb belongs to. So is an opening parenthesis: a group joins like its first word (`and (checked or enabled)` joins states).

## 5. Why there is exactly one reading

A reading is made in three steps. Each step gives one result or none.

### 5.1 Step 1: the text is cut into words

Cutting is by fixed rules (quotes close at the next matching quote; a capital run is the longest known name; a dot right after a word is a member). There is never a choice, so there is one cut.

### 5.2 Step 2: the parse

The templates and words are turned into rules, and an LR parser is built from them (`lr.ts`, written for this, no dependency). In every state and for every next word, an LR parser has at most one thing it can do. **If the tables can be built with no conflict, every sentence has at most one parse.** This is a known result about LR grammars; it is why the proof is made this way. Proving a grammar unambiguous is impossible in general, and guaranteed inside this class.

Two sizes of table are built:

- the merged tables (LALR(1)): the default, built in a fraction of a second;
- the exact tables (canonical LR(1)), many times larger: built in the tests, in seconds. If the merged tables have no conflict, the exact ones have none either; the test shows it directly.

A conflict is reported in words: `after "return", the next word "3" can be read two ways: it goes on with det.number, or action.do ends before it`.

The table builder is itself checked a second way. A test makes 400 sentences at random from the rules and counts how many ways each can be derived, with a plain counter that uses no tables. Each has exactly one.

### 5.3 Step 3: links are attached

After a noun comes a flat row of links (filters and `that`-clauses). The parse does not nest them; a fixed rule does, one link at a time, left to right:

| The link | Describes |
|---|---|
| a filter with nothing in front | the nearest noun before it |
| `and` or `or` + a filter | the first noun of the phrase |
| `that` + a claim | the nearest noun before it |
| `and that` or `or that` + a claim | the same noun as the `that` before it |

A function of one parse gives one result.

All that describes one noun is one list, so it has one joiner, and the noun keeps the one that was written (`join=or`). Two descriptions with no word between them both hold; `or` after them would mix two joiners and is refused, in the same step of the reading.

A phrase is one item of a slot: one object of an action, one subject of a check, one object of a claim. An opener is a phrase whose first noun is `anything`, unwritten.

Why a rule and not the parser: nesting in the grammar needs every filter and claim template twice (one that ends in a noun, one that does not). The rule gives the same readings with half the templates.

### 5.4 Partners

`else` is read where it stands, and then paired by rule: it answers the nearest `if` before it on the line that has no `else` yet. At the very start of a line the `if` may be on the line before; the reading says so. An `else` with no `if` is an error.

### 5.5 What a reading holds

A reading is a tree. Each node names its template; where a word fills it, the node names the word by its key, whatever form was written. Beyond that a node holds only what was written and carries meaning:

- the fixed words a verb brings to its template, by the name of the part: `link=into`, `flag=passing the current context`. Two phrases of one verb are two readings.
- the number of a type as written: `the Rows` reads `number=many`. With no how-many word a check reads the number: a plural is about every one, a singular about the first found, and one at a place in every one of several (`the 1st Cell in every Row`) about the one in each. An action reads none into it: it stops when more than one thing fits, singular or plural. Where a how-many word owns the form (`every Row`), it is agreement only, and both forms read.

Words that only hold a sentence together (`is`, `than`, `the` before `only`) are not in the reading: the template's name says they were there.

### 5.6 What each step stands under

`scopes(reading)` gives, for each step of a line, the openers and the conditions it stands under. It is a function of the one reading:

| Mark | Reaches |
|---|---|
| a comma after an opener | to the end of its sentence |
| a colon after an opener | to the end of the line, and the lines under it |
| a period | ends the sentence: its comma openers and its conditions; not a colon opener |
| `else` | turns the nearest `if` that has none; the conditions inside that `if` have ended |
| a colon at the end of the line | hands what is in force down to the lines under it |

A condition lasts to the end of its sentence, whichever mark follows it (`then`, a comma, a colon). An `else` at the start of a line answers the `if` of the line before, which the line cannot see; the result says so.

An opener or a condition may stand after a step, for the rest of the sentence (no word is a starter only): in `click the Row, in the Table, click the Cell` only the Cell is looked for in the Table. Openers are listed in the order they were opened, each with the openers it was itself opened under: in `in the Table, verify the "Total" Text exists, in the Row:` the lines under it get the Row, found in the Table.

A mode word with a colon right after it (`verify:`, `try as "login":`) holds like a colon opener: for the rest of its line and the lines under it. A mode word in front of one step is that step's own.

### 5.7 A refused line and the nearest line that reads

A refused line comes with where it stops, what could stand there, and up to three lines that do read, each the line with one small change: a comma put before a joiner or taken away, `that` added after it, two words swapped (`the Row "Dan"`), a grammar word put in (`than`, `the`, `exactly`, a mode word, `that is`), or a word spelt nearly right. Each is checked by reading it. A hint puts in only words that carry no meaning of their own: never a relation, a verb, a name, `not` or `as`, and never a second step. The reader never applies a hint; it only offers it.

## 6. The hash and the kept proof

- The proof result is kept under a hash of all definitions: every kind, template, word and tag, and the engine's version. Text that only explains (`what`, `about`, `example`) is not part of it.
- The passing hash lives in Git: `src/backbone/proof.json`.
- `grammar.prove` answers from it when the hash is the same, and builds again when any definition changed.
- A proof that fails is never kept, and a test fails when the kept hash is not the hash of the definitions. So a change to the grammar cannot be merged without a passing proof.

### 6.1 A project's own definitions

A project writes each kind, template and word as a definition of a profile, one to a file (`define(<kind>, <name>, { … })` in `profiles/default/` or another profile's folder), with the parts the shipped ones have. The innermost definition of each name in the chain of profiles in force stands over the shipped set, and the same proof runs over the whole: `grammar.prove --profile <name>` shows it (`default` is the project's own), and `--try <file>` puts one definition on top before it is in a profile. A word's own `example` is a line that must read. A set that does not pass never loads: every step, and every command that reads with it, stops with the first problem and names the file it is in.

What a project may do, and what it may not:

- add a kind, a template or a word;
- switch a shipped one off, or give it again: a definition takes the place of one of its own kind and name. What rests on what is switched off goes with it, unless it is given again: a word's variants, a kind's words, the templates bound to it, and what only that word's lines could hold (`having … set to …`, once nothing opens a thing);
- not give a name that a word of another kind has: a name is one word, so nothing shipped is lost by accident;
- not take out or replace a word marked fixed (`is`, `does`, `it`, `anything`, `return`, the words that end a test or a flow, and types the runner itself asks for, such as `Element`, `Data` and `Loading`), nor a word of a structure kind.

The shipped example lines are read with the project's set too. A line whose outcome changed (a shipped line that stops reading because the project took a word out; a refused line that now reads because the project added a name) is listed for the project to see, and is not a failure.

## 7. The rules that fall out

These are the rules the proof forces or confirms. Each is one rule with no exception.

1. **A joiner goes on with the list it is in; a comma closes it.** In an action `and` joins the objects: `click the Row and the Cell`. In a check, before the claim it joins subjects (`the Row and the Cell are visible`); after a claim word it joins that claim's objects (`contains a number or a date`); before a claim word it joins claims (`is checked and is enabled`). A check with its own subject comes after a comma: `ensure the Row is checked, and the Cell is visible`.
2. **A comma always ends a piece.** It never joins by itself. `"Red", "Blue"` is `"Red" and "Blue"`.
3. **Every two items of a list have a joiner between them.** Items side by side cannot be told from a count after them: in `enter 5 3 times`, 3 would be an item or the count.
4. **One joiner per list; a group mixes them.** `checked and enabled or selected` is refused; `checked and (enabled or selected)` reads. `not` over a list takes the group: `is not (checked and enabled)`. Items, states and claims have groups.
5. **A filter describes the nearest noun; `and` or `or` goes back to the first; `and that` stays with `that`.** One joiner for all that describes one noun. (section 5.3)
6. **An ordering after a noun takes `that is`.** `at least` and `at most` also count things in front of a noun (`at least 3 Rows`). As bare filters, `… and at least 3 …` could go on with a filter or with a thing. All four ordering words follow the same rule: `a number that is greater than 5`.
7. **Inside `that`, one claim with one object.** A second claim repeats `that`: `that is checked and that is enabled`. A list there would be taken for the list around it: in `click the Row that contains "A" and the Cell`, the Cell is clicked.
8. **After `is`, a noun needs `the`, `a` or `an`.** `is at least 3 Rows` could otherwise be "is at least" + a value or "is" + a counted noun.
9. **A noun with no how-many word starts with its name or its type** (`Row #2`, `"Save" Buttons`). With a state in front it needs one (`the checked Rows`): otherwise `and visible` could be a state or a thing.
10. **An adverb stands before a verb or after `is`**, not in a bare filter: `the Row that loosely contains "A"`.
11. **A name stands in front of what it names**: `the "Save" Button`, `the Link "href" attribute`, and by the same rule `User "Alice"`.
12. **Verbs are a list only when they fill their template alike, and only when something follows them.** `hover over and click the Button` is a list. `press and click …` is not (a key, a thing). `go back and reload the page` is two steps: there is nothing to share.
13. **A number right before `of` counts, by the rule of what it stands in**: an action takes a plain number (`click 3 of the Rows`), a check or a filter a count word (`the Row containing exactly 3 of the Cells`).
14. **A margin stands right after the value it belongs to**: `equals 5 within 1`.
15. **`return` always names what it returns**, a value or a thing. `return 3 times` would read two ways if it could stand alone.
16. **A verb whose fixed word is also a filter word takes written values in its first slot**: `select "Large" from the "Size" Dropdown`.
17. **An action says which things; a check says how many.** `click 3 Buttons`, `click every Row`; `ensure exactly 3 Rows are visible`. `click at least 3 Buttons` and `ensure 3 Rows are visible` are refused (section 3.5).
18. **A name for what a step found ends the action, before a count:** `click the Row as "r"`, `click the Row as "r" 3 times`. `save` is a verb like any other and takes the same name: `save the "Total" Text as "t"`; with none, it is named after what it found.
19. **`then` stands between two steps, with or without a comma before it.** `and then` is refused: a joiner and a mark for one job.
20. **A claim that takes no object may end with one filter, which narrows the claim:** `was displayed in the last 5 seconds`, `exists in the Table`. After a claim with an object, a filter describes that object, as everywhere.
21. **A time window is a noun:** `the last 5 seconds`, after `in`.
22. **A verb's own phrase is written whole and belongs to that verb:** `run "Checkout" passing the current context`.
23. **An opener or a condition may stand wherever a step may**, and holds for the rest of the sentence: `click the Row, if the Cell is visible then click it`.
24. **A mode word with a colon holds for the lines under it:** `try as "login":`.

## 8. The smallest set of templates

These templates are pairings that words fill. They are the grammar a project extends:

| Family | Templates | Filled by | Covers |
|---|---|---|---|
| actions | `action.do`, `action.put`, `action.put.optional`, `action.options`, `action.options.after` | the verbs | `click T`, `go back`, `set T to V`, `enter V` / `enter V into T`, `save O to the run`, `run "x" passing the current context` |
| actors | `actor.self`, `actor.named` | `I`, `User` | `I click`, `User "Alice" clicks` |
| conditions | `cond.branch`, `cond.loop` | `if`, `until` | tried once (takes `else`), tried again |
| `relation` | claim, filter | the relations | `in`, `of`, `from`, `for`, `near`, `above`, `below`, `left of`, `right of`, `before`, `after` |
| `span` | claim, filter | `between` | two ends |
| `claimverb` | claim (4 forms), filter | the claim verbs | `contains`, `equals`, `starts with`, `ends with`, `overlaps`, `with` / `has` |
| `alone` | claim, claim with one filter after it, filter | `exists` | no object |
| `order` | claim, count, count of a set | the ordering words | `is greater than 5`, `more than 3 Rows`, `at least 2 of the Rows` |

The others are structure that no word fills: the line, its marks and its steps; openers; checks, claims, groups and the linking words; runs; slots; nouns; values. Each is listed with its pattern on the generated page.

Checked against the grammar's principles:

| Principle | How it holds |
|---|---|
| 1. Template first | A word carries no grammar of its own: only a kind, forms, and which templates it fills. |
| 2. Templates belong to pairings of kinds | No pattern names a vocabulary word. Fixed words in patterns are structure only (`then`, `that`, `not`, `as`, `of`, `times` …). |
| 3. One template, many words | The verbs share the five templates of actions, and none belongs to one verb; the relations share two families; types, states and value types fill no template of their own. |
| 4. A variant may only be stricter | Checked on the definitions (section 3.6) and again by the proof. |
| 5. No ambiguity, marks included | Commas, colons, periods, `then`, `that`, `than`, `to`, `of` are symbols of the same grammar and go through the same proof. |

## 9. How the project uses it

Every step is read by the backbone; the binder (`src/steps/bind.ts`) turns the one reading into the plan the runner runs. What the rest of the project uses:

- **Definitions are data** (`Definitions`: kinds, templates, words). A project's are more entries of the same shape, a file each; `loadProject` gives an engine only when the whole set passes (section 6.1).
- **`read(engine, line)`** returns the reading as a tree. Each node names its template and, where one fills it, the word's key. A behaviour is looked up by those two, so grammar and behaviour stay apart.
- **`scopes(reading)`** says what each step stands under (section 5.6): what a runner needs to know before it runs a step.
- **`lookup`** and the reference page come from the same definitions, so the editor's menus are made from them: a template's slots and what each accepts are a block's inputs.
- **Errors** say where a line stops, what could stand there, and the nearest lines that read (section 5.7).

The element types are the catalog's (`src/element-types/catalog.ts`): the backbone reads their names from their definitions and holds no list of them. The kept proof covers their names, so `backbone.test.ts` fails until `npm run backbone` has run after a type is added, renamed or given another name; their tags are not part of the proof.

