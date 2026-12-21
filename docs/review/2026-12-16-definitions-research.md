# How definitions work today, before they are drawn as blocks

Research for Dan, 2026-12-16 night (chat research-1216). Its six questions are answered by Claude's judgment calls, built on 2026-12-17 and listed for review in `docs/open-items.md` ("Judgment calls in the definitions-as-blocks round"); what stays open is listed there too. I read `main` and ran small experiments; every statement below points at the file it comes from. Section 7 lists the gaps and contradictions, and section 9 the questions, to go through one at a time.

## 1. The short answer

- Every definition already has three parts in the code, even though no file or block shows them together: **who owns it** (where it is looked up), **what it takes** (its inputs on each side), and **its body** (what it does or finds).
- The body is written in one of **three languages**: the **query language** (which elements: `role=checkbox AND NOT css=.disabled`), the **step language** (what to do: `if it is checked, click it, else hover over it`), or **code** (TypeScript in `blocks/`).
- Element types are mostly query language, verbs done a type's way are step language, and value types, comparison words and project steps are code only. That split decides what blocks can do for each kind.
- **Owner and other side** exists, but as several rules. A comparison belongs to the type of the thing on its left. `of` belongs to the whole on its right. A value comparison belongs to the value type. `near`, `above` and `before` belong to no one and cannot be changed. One rule is needed.
- **Inputs and outputs** are only half declared. The grammar says "a thing" or "a value" on the right and nothing on the left. Which element types or value types each side takes (the "allow-lists", locked but not built) is not written anywhere, and nothing declares what a definition gives back.
- **A bug turned up**: saving an element type in the editor throws away its states, verbs and every other part the editor does not show (section 7, G1).

## 2. What is locked about definitions

Quoted from `AGENTS.md` and `docs/principles.md` unless marked.

- **Every definition is a function** (principle 22). *"A type returns everything of its kind, a value returns itself, a state takes one parameter, a coupling word takes its two sides and returns the narrowed set (the whole owns it, like an object owns its method)."* A default is only a default, and every definition can be overridden by a type, a variant, a profile or the project.
- **Built-in definitions are references; editing makes a copy** (principle 20). A built-in is a locked block that can be placed anywhere, even inside an if, and opened to read. "Do the usual" is a reference to it.
- **Blocks for everything practical** (principle 14). That includes queries and category and selector definitions. The blocks write the same plain file. Text the blocks cannot represent opens as a read-only code block.
- **The grammar is the logic** (principle 24). One model decides what can be built and what the menus offer. *"The blocks, the text, the menus and the runner all read the one model."*
- **Grammar and behaviour stay apart** (`docs/reference/grammar-backbone-math.md` §9). The grammar says what may stand where, and a template's slots and what each accepts are a block's inputs. Behaviour is looked up by template and word.
- **An operation never names a specific type; anything specific lives in that type's definition** (principles, "The grammar"). Clicking a checkbox differently is written in the Checkbox type, not inside `click`.
- **Actions name the input a person makes; outcome verbs name an end state each type reaches its own way** (same section). `close` is one word, and each type says how it closes.
- **A variant is accepted wherever its parent is and may only be stricter** (same section, and proved by the grammar, §3.6).
- **A value type can be written as a literal and converted; an element type can only be found in a context** (same section).
- **Every comparison word follows one rule**: a value type's format and tolerance apply the same way to equals, greater than and less than (same section).
- **Locked, not built** (`docs/open-items.md`, "The editor"): *"Per-term allow-lists: defining a term shows the editor's menus with a check box on each entry; both sides must allow a pairing; a refused one is greyed with its reason ("the Textbox does not accept checked")."* This is the closest thing in the repo to "the owner and the other side".

The words "owner", "other side", "inputs" and "outputs" do not appear in the repo as design terms. Principle 22's "the whole owns it" and the allow-lists line above are what is written down. If more was agreed than this, it is not on `main`.

## 3. The kinds of definition

`npx playblocks grammar.words` lists 1,152 entries of these kinds (from the registry, `src/registry/definitions.ts`).

| Kind | Example | Where it is written | Body language |
|---|---|---|---|
| Element type, with variants | Checkbox, Dropdown › searchable | `*.selectors.yaml` | query (find, states, comparison routing, `when`/`unless`/`keep`), step (verbs), data (routes, plural, where …) |
| Value type | date, money, colour | `src/lexicon/valuetypes.ts`; a project's `valuetypes.selectors.yaml` | code (read, write, diff, tolerance, units, generate, parts); a file can give only a pattern and a `mustMatch` regex |
| State | checked, blank | grammar word; meaning built in, or a type's `states` slot | query (per type) or built-in |
| Verb | click, enter, close | grammar word (`src/backbone/definitions.ts`); behaviour in the runner (`src/steps/run.ts`, `bind.ts`) | code (built in, `defineBinder`); step (a type's or variant's `verbs`, a profile's verb way) |
| Verb way | `{ click: 'hover over it, then click it' }` | `profile.ts` `verbs` | step |
| Comparison word (coupling) | contains, equals, starts with | grammar word; meaning in `src/lexicon/definitions.ts` | code (`defineDefinition('coupling', …)`); a file can only say `like` another word |
| Comparison modifier (adverb) | loosely, precisely | the same | code; a file can only say `like` |
| Quantifier | every, any, no | the same | code; a file can give `atLeast`/`atMost` |
| Acting word | ensure, verify | the same | data (`soft: true/false`) |
| Relation | in, of, near, above, before | grammar word; meaning in `src/steps/lexrun.ts` `relate` | built in; only `of` can be changed, by the whole's type (`of` slot) |
| Word kind, template | claimverb, action.put | `grammar.json` | the grammar's own template language |
| Named value, `given` line | `given "orderId" is …`, `defineValue` | spec lines; `blocks/` | step (`given`) or code (caching functions) |
| Flow | Checkout | `flows/*.ts` | step (its body), with a map of named inputs and a `return` |
| Project step | `defineStep('set the {theme} theme', …)` | `blocks/` | code, matched by a regular expression |
| Function | `$parseDate(…)` | `blocks/` (`defineFunction`) | code |
| Service, call | Create order | `calls/`, `profile.ts` `services` | data (typed fields) |
| Signal, trigger, cause, shortcut, program, icon, secret field, setting | | `profile.ts` and settings | data; a trigger's step is a whenever line (step) |

## 4. The three body languages

**The query language** (`src/select/parse.ts`, operands in `src/steps/pagequery.ts` and `src/snapshot/select.ts`). It says which elements:

- Joined by `AND`, `OR`, `NOT`, `>>` (search inside) and parentheses.
- Operands:
  - a description in step words (`the "Save" Button in the Row containing "Ada"`)
  - `role=`, `text=`, `css=`
  - XPath 1 (`xpath=`, `xpath1=`, or a leading `/`) and XPath 3 (`xpath3=`, or picked by its syntax; it needs the optional `fontoxpath` and runs on a snapshot)
  - colours `fg~#d32f2f<12` and `bg~red`
  - pictures `image=icons/save.png@0.8` and `paint~#d32f2f>40%`
  - `severity=error`, `words=Textbox:"Email"` (the type's own way of matching words), `ref=`, named selectors `@checkout.saveIcon`
  - `builtin:<state>` and `usual`/`ref` references to other definitions
- Each operand has a cost (index, dom, style, box, pixels, ocr), and AND runs the cheap ones first.

It is used for:

- a type's find rule
- its two queries: the human one and `unrestricted`, which may use what a person cannot see
- each state (`states: { required: '.is-required' }`)
- each comparison word's routing (`words: { is: … $words … }`)
- a variant's `find`, `when`, `unless` and `keep`
- `where "<query>"` in a step

**The step language**: the same sentences as tests, read by the one grammar (the backbone). It says what to do. It is used for:

- a type's or variant's `verbs`, with `it` for the element and `{{value}}` for what the step typed or chose
- a profile's verb ways
- flow bodies
- whenever lines and `given` lines

I checked that a verb way can already hold an if, an else and a return. The grammar reads `if it is checked, click it, else hover over it`, `click it, then enter "{{value}}" into it` and `return the "Total" Text`.

**Code**: TypeScript in `blocks/`. Used for value types' functions, comparison words and modifiers, project steps and functions, and named values with caching.

## 5. Owner and other side: what the code does

One question per definition: whose definition is used, given what is on each side?

| Word | Owner (looked up by) | Other side | Order of lookup |
|---|---|---|---|
| A state (`is checked`) | the type of the thing on the left | none (a state takes one parameter) | matched variant, type, default element, each by source (`slotOf`, the steps module's predicate) |
| A comparison word on an element (`contains "Ada"`) | the type on the left (`words` routing; `defineDefinition` with `type`/`variant`) | what it holds on the right: text, number, regex or element (`holds`) | variant, type, innermost profile, global; for the same level one that names what it holds wins (`definitionOf`, `src/lexicon/definitions.ts`) |
| A comparison of values (`"{{total}}" is about 10`) | the value type both sides are read as (its read, diff, tolerance) | the same value type | the value type in force for the profile |
| `of` (`the Label of the "Email" Textbox`) | the whole, on the right: the Textbox's `of` slot names how a Label belongs to it | the part's type, on the left | the whole's type; anything not named means "inside" |
| `in`, `near`, `above`, `below`, `left of`, `right of`, `before`, `after`, `between` | nobody: fixed in `relate` | | cannot be overridden |
| A verb (`click the Checkbox`) | the type of what it acts on | the value it types or chooses (`{{value}}`) | matched variant's way, type's way, profile's verb way, built in ("depending on", `src/steps/run.ts` `dependingOn`) |

The table shows that "the whole owns it" covers states, comparisons and verbs, where the thing on the left is the whole being described. It covers `of`, where the whole stands on the right. It says nothing about the words that relate two equals (`near`, `before`), and those cannot be overridden at all, which goes against principle 22.

## 6. Inputs and outputs: what is declared

**Inputs.**

- The grammar declares the **right side** of every word coarsely: `Thing`, `Value`, `Any`, `Text`, or `ActThing` for what an action acts on. For example, `enter` takes a Value, then `into`, then an ActThing, and `equals` takes a Value. Menus are built from these.
- The **left side** is any noun.
- No word says which element types or value types it takes on either side. `ensure the Textbox is checked` reads and runs. The locked allow-lists would refuse it, with the reason "the Textbox does not accept checked".
- A verb way's inputs are implicit: `it` and `{{value}}`.
- A flow takes one untyped map of named values (`src/data/context.ts`).
- `defineStep` slots can be typed (a choice with values), and `defineFunction` params carry a type for the Workbench's pills.

**Outputs.**

- *"Every phrase gives back a value that fits it"* (`src/steps/README.md`): a check gives true or false, a save what it saved, an element action the element, a get what it collected.
- `return` hands a value back from a flow or a called step.
- Nothing declares what a definition gives back. `FunctionDef.returns` is help text only.

## 7. Gaps and contradictions

**G1. Bug: saving an element type in the editor throws away what the editor does not show.**

- The editor sends only names, plural, where, query and variants to `categories.set`, which replaces the whole entry (`src/steps/ops.ts` ~1050).
- Experiment (`/tmp/exp1`): a project type with `states`, `verbs` and `of` was saved through `categories.set` with its query, plural and aliases. The file kept only the query, plural and aliases.
- The same happens to `routes`, `words`, `content`, `defaultValue`, `mousePath` and the rest.
- Why it matters: opening a type and pressing Save silently breaks how it clicks and how its states read.

**G2. The editor shows 5 of about 30 parts of a type.**

- `Category` in `src/element-types/categories.ts` has about 30 slots: find rule, unrestricted query, states, comparison routing, `of`, content, default value, verbs, routes, mouse path, look, wait-for, movable and more. A variant has its own `when`, `unless`, `keep` and `verbs`.
- `categories.show` returns only the find rule, routes, a summary of the comparison words, and where/hidden names/mouse path.
- So the "Checkbox" block Dan opened shows its query and an empty variants slot, but not how it is checked or clicked.

**G3. The query language is a second language outside the grammar.**

- It has its own parser (`src/select/parse.ts`), and the description inside it has a third reader (`parseDescription` in `src/describe`; open item "fold it into the backbone's reading").
- Principle 24 wants one model that also drives the menus. Today the type editor's query is a text field.
- A block builder for queries exists (`q_op`, `q_and`, `q_or`, `q_not`, `q_within` in `src/workbench/site/blocks.js`, used by the Query builder tab), but:
  - the type editor does not use it;
  - its operand list has no `severity=`, `words=`, `ref=`, explicit `xpath3=` or `builtin:` reference;
  - its menus come from a fixed list, not from a grammar.
- There is an `ocr` cost class but no OCR operand.

**G4. Some behaviour can only be written in code.**

- Value types (how a value is read, written, compared, its tolerance and units), comparison words and modifiers (a file can only say `like` another word), project steps and functions.
- So "everything definable as blocks" needs either step-language bodies for these, or a code block.
- `defineStep` matches its sentence with a regular expression, a second way to read a sentence beside the grammar (`parseSentence` in `src/steps/grammar.ts` tries both and refuses a clash).

**G5. Ownership is several rules, not one.**

- See the table in section 5: left side for states, comparisons and verbs; right side (the whole) for `of`; the value type for values; nobody for `near`, `before` and the rest.
- Two smaller differences:
  - The comparison lookup counts profiles between the type and the default; the state lookup counts the default element type.
  - The three lookups (`slotOf`, `definitionOf`, `dependingOn`) are written separately, in the same order in spirit.

**G6. Inputs are typed only as "thing" or "value", and outputs not at all.**

- The allow-lists (both sides must allow a pairing) are locked and not built.
- Without them a definition block cannot say "takes a Textbox on the left and a date on the right", and menus cannot grey what does not fit.

**G7. "If it is a checkbox, do this" belongs to the Checkbox, not to the verb.**

- The principle that an operation never names a type means a verb's own body never branches on element type. The type, or its variant chosen by `when`/`unless`, holds its own way.
- My suggestion on the call ("conditions like *if it's a checkbox* in the body") contradicts this.
- The blocks can still show it from both ends: Checkbox › click in the type's block, and on the verb a read-only list of every type that does it its own way.

**G8. A verb way is one sentence.**

- A type's `verbs` and a profile's verb way are one line of text in YAML or TypeScript, so a way cannot hold nested lines (a colon with steps under it) as a flow can.
- A multi-line way needs either a flow (`run <key>`) or the slot to hold several lines.

**G9. Definitions live in four file shapes.**

- YAML (types, value types), JSON (`grammar.json`: words, templates, meanings), TypeScript maps in `profile.ts` (verbs, signals, causes, services …) and TypeScript code (`blocks/`).
- Each block must write back to its own file byte for byte (principles 13 and 14). This is why G1 happens: the block writes only what it reads.

**G10. Small: the names.** Aliases are one text field split by commas, and the plural one field. The type has a list of aliases and one declared plural, so this matches the data, but it reads as "one rule only".

## 8. What this suggests for the blocks (for discussion, not decided)

- **One definition block for every kind.**
  - A header: what it is, who owns it, what it takes on each side, what it gives back.
  - Its parts as sockets, added with right-click "Add…" as many as the kind allows: aliases, variants, states, comparison words, verbs. The menu offers only the parts that kind has, the others greyed with the reason.
- **Each part's body in one of the three languages**, by what the part is:
  - **Query blocks** for "which elements": find rule, states, `when`/`unless`/`keep`, comparison routing. These are the `q_` blocks, grown to every operand.
  - **Step blocks**, the same sentence blocks as tests, for "what to do": verbs and verb ways, flows, triggers.
  - **A code block** for what only code can say, opened in place.
- **Built-ins** show as locked blocks that open to read (principle 20). The "Edit: make it the project's own" button is the copy.
- **Missing parts are saved as they are.** What the editor does not show yet is kept as it is in the file, never dropped (fixes G1). A part the blocks cannot draw shows as a read-only code block (principle 14).

## 9. Questions for Dan, one at a time

1. **One ownership rule.** Is it "the whole owns it", stated for every word? Then for words between two equals (`near`, `before`, `equals`), is it the left side, or both sides must allow it (the allow-lists)?
2. **The query language and the grammar.** Should the query language become part of the one grammar (so its menus come from it, as the steps' do), or stay its own small language with its own block builder?
3. **Value types and comparison words.** Should their behaviour be writable in steps (for example `read` as a step that returns the plain form), or stay code with a code block?
4. **Typed sides.** Do we build the allow-lists now, so each definition declares which element types and value types it takes on each side, and what it gives back?
5. **Verb ways with nested lines.** Should a type's verb hold several lines (a colon with steps under it) instead of pointing to a flow?
6. **G1.** Fix the editor so it keeps every part it does not show, now, before the redesign?
