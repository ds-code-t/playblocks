# Steps 6c-1a, 6c-1b and 6c-2: the second passes

Step 6c-2's pass is the last part of this page, findings 12 to 18.

Chat `pass-6c-1222`, 2026-12-22. This chat built neither of the two. It proves the lines of steps 6c-1a (one definition to a file: the shape, and a profile's own words) and 6c-1b (element and value types, named selectors, tree corrections and template functions as definitions, and the one editor) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `ab9d3e37`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 9 was run again at `8e199745` (steps 5bc, 5bh, 5bk, 5bo, 6a.6 and 6b-4 in it) and stands. "New" means that step 6c-1b brought it, "older" that the tree in front of it (`76f4f4ea`, built and run beside it) does the same. Each put-back was made alone in a scratch copy. The pages are this chat's own, in projects made as `freshProject` makes one. Nothing ran on Windows.

Step 6c-1a had its pass in step 5u, and what that found was mended and passed since (5z, 5ai, 5at, 5bd). Step 6c-1b then wrote its loader anew, so its points were run once more on today's tree.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **6c-1b** the guards, and 18 put-backs of this chat's own (the line names none) | the guards hold, with the nine specs of the demo; 15 put-backs fail one, three fail none (finding 10) |
| (1) by search | holds in the folders the line names |
| (2) one of each of the five kinds, off and back, in a nested profile | holds. Not clean beside it: a definition called "Profile" (finding 2), a change that stops a profile inside (finding 3), a type a profile includes (finding 8) |
| (3) `above`, a layer's name and `while` | holds: 840 answers of 40 projects made at random, three profiles deep with an include, none wrong against a model; and 44 value types and 128 element types, each given again over PlayBlocks' own, do as before in 3,740 answers. A correction's `while` is late (small points) |
| (4) one wrong in each way | 50 files. 24 stop a step and are named by `check` in the same words; 5 are named by `check` alone, as a verb's way that does not read is (a type's example or way, a function's kinds). The others are findings 4, 5 and 9 and the small points. The Workbench opens the rest, but for two mistakes (small points) |
| (5) `profile.export` | not clean: code comes without what it needs, and an include stops it (finding 6) |
| (6) the editor, byte for byte | holds for comments, parked maps, lines beside, tabs, both kinds of quotes, LF and CRLF. A parked piece of code goes, and a method cannot be saved (finding 7) |
| **6c-1a** (1) by search | holds |
| (2) a definition of each kind | holds: 305 of PlayBlocks' own in 48 kinds, each copied, switched off and taken back, or refused with its reason |
| (3) `above`, `while`, a nested profile, over shortcuts and words | holds: 468 answers of 26 random projects, none wrong (two shortcuts, two states, a verb and a verb way) |
| (4), (5) | hold by their guards and the demo's `S69` |

Step 6c-1a's line can be struck. Step 6c-1b's can be once findings 6, 7 and 8 have a step. Finding 1 comes first: a check holds over what is not so. Findings 1 to 5 and 9 are older than the step. Mends of 1 to 4 and 6 to 9 were tried together in a scratch copy (some 50 lines): each case is right then, and the unit guards and the browser files of both lines pass.

## Findings, most important first

### 1. A state told by a query is never so, and `is not` always holds (older)

```ts
export default define('state', 'hot', { about: 'It is hot.', meaning: { shows: 'role=button[name="Go"]' } });
```

| `shows` | `ensure the "Go" Button is hot` | `ensure the "Go" Button is not hot` |
| --- | --- | --- |
| `.hot`, `css=#save`, `css=.hot AND NOT css=.b2` | holds | fails |
| `role=button[name="Go"]`, `text=Go`, `@checkout.save`, `@checkout.save AND role=button` | **fails** | **holds** |

The guide says `{ shows: '<selector or query>' }`, and the description of a named selector says that it is written "wherever a query is". `check` has nothing to say. The `states` part of an element type goes the same way (`states: { settled: 'text=Ada' }`).

The cause: `matchesWay` in `src/snapshot/query.ts` asks the page engine first and takes the query language only where that throws. The engine takes `role=…`, `text=…` and `@name` for a selector that matches nothing, and does not throw. Tried: a text with an operand of the query language in it (`@name`, or a word and `=` outside brackets, but for `css=`) goes to the query language at once.

### 2. A definition called "Profile" takes its whole folder out of force (older; element types new)

`defs.add project --kind "element type" --key Profile --value '{"css":".p"}'` answers ok and writes `profiles/default/element-types/profile.ts`. A folder with a `profile.ts` is a profile, so from then on `element-types` is one, and every type of the project in it is that profile's, and not the project's:

| With the row on the page | Before | After |
| --- | --- | --- |
| `ensure exactly 1 Order Row is visible` | holds | **fails** |
| `ensure no Order Row exists` | fails | **holds** |

No step stops. `check` says `profiles/default/element-types/profile.ts does not export a profile block`, and `profile.list` fails with it. The same for a shortcut, a state or a selector of that name. A "Profile" card or tab is an ordinary thing to have.

Tried: the writer never takes the name `profile.ts` (`profile-2.ts`). A person may write such a file by hand too, so a file of that name that exports a definition and no `profile(…)` should make no profile.

### 3. A change in a profile stops every test of a profile inside it, and answers ok (older)

`Pega/Claims` holds `define('element type', 'Order Row', { above: true, about: 'Ours.' })`, over the project's Order Row.

- `defs.change 'project/type/Order Row' --action inherit` answers ok.
- The first step of every test under Claims stops: `it starts from the element type "Order Row" above it, and there is none`.

So does a state added to the project under the name of a value type of Pega's: ok, and then every step under Pega says `the value type "urgent" is spelt like the state "urgent"`. The summary of `defs.add` says that the whole chain is tried first. The chain is tried up to the profile that is changed (`tryWith` in `src/steps/definitionstore.ts`), and nothing asks those inside it.

Tried: each profile inside is put in force too, and a change that makes a new one of its definitions wrong is put back, naming the profile. That costs one look for each profile inside.

### 4. A correction that does not read stops every step, and nothing says where (older)

| The correction | Every step says | `check` |
| --- | --- | --- |
| `find: 'css=#x AND ('` | `query: expected an operand at token 4 in: css=#x AND (` | nothing |
| `find: '@nope'` | `cannot read "@nope": "@nope" cannot stand here` | nothing |
| `find: 'css=#save', role: 'bottun'` | nothing: the Button is no Button any more | nothing |

No file is named, in a message that comes with a click on something else. A named selector's `query` is read as the definition loads (its `check` in `src/steps/kinds.ts`); a correction's `find` is not. Tried: the same there. A role that is none should be refused with the near ones.

### 5. What leads nowhere is told by nobody until a line needs it (older)

Point (4) says that a selector that names itself and a type whose reference leads nowhere stop a step and are named by `check`. That is so for `usual`, `namedBy` and the parts of a variant. It is not for what stands in a query, and not for a value type:

| The definition | `check` | When a line says it |
| --- | --- | --- |
| a type with `query: 'the "A" Nopething >> role=button'`, `query: 'role=bottun'` or `roles: ['bottun']` | nothing | **`ensure no Card X exists` holds** |
| a type or a selector with `query: '@nope'`, a type whose `query` does not read | nothing | stops, naming no file |
| a selector that names itself | nothing | `named selector cycle: @a.b -> @a.b` |
| a value type with `of: 'nope'`, or `of` itself | nothing | reads as if there were no `of` |
| a value type with `members: { n: 'nope' }`, or a member that no writing gives | nothing | the member is what was written, or nothing |
| a value type whose `example` is no value of it | nothing | – |
| a function with an input of no kind | says so | stops only where it is called |

The same comes of taking away a selector or a value type that others name: `defs.change … --action inherit` answers ok, and `check` is silent. My recommendation: `quietProblems` in `src/steps/definitioncheck.ts` reads each query of a definition and follows its names, types and roles, and `of` and `members`; `defs.add` asks it already. Whether a run stops for one it does not use is a call to make: a selector's cycle never comes right, while a type a query names may come with another profile.

### 6. A copy and an export leave behind what the code needs (older), and an include stops the export (new)

| The definition | `profile.export`, `defs.copy` | The copy |
| --- | --- | --- |
| its code is in the one above (`{ above: true, about: 'Ours.' }` over a function with an import) | ok | `{{$fee(2)}}: twice is not defined` |
| its code uses a line beside it (`const rate = 0.05;`) | ok | `{{$tax(4)}}: part is not defined` |
| `while: '{{…}}'` that holds now | ok | without its `while`: always in force |
| `while` that does not hold on this machine | ok | not there, and nothing says so |
| a type from a project's profile it `includes` | **refused**: `not exported: "shop note" is not a type name` (new) | none |

`check` says nothing of the first two. The causes: `codeFrom` is the file of the definition itself, where `writes` in `src/steps/definitioncode.ts` knows the one that holds the code (`src/steps/ops.ts` and `definitionInForce`); an included type is known by its name in lowercase; and `writeDefinitions` adds no import where the copy takes the place of a file that is there. Tried: the first and the last row, right.

What stands beside a definition should go with its code, or the copy be refused, naming the line. The profile's own settings, signals and whenever lines are not exported either (`waitTime` was lost), though the new file says that it "reads alone": one line in the answer would do.

### 7. The editor takes away a parked piece of code, and cannot save a method (new)

- **A template function with `parked(async () => { … });` in its file, opened and saved untouched, loses that line.** So does any kind with `defs.add --parked`, which the editor calls. It is shown as what stands beside the definition, which "is never changed". `parkedAnew` in `src/data/blockfile.ts` takes every `parked(…)` for a loose map of parts and drops those it was not given. Tried: maps alone.
- **Code written as a method cannot be saved.** `read(v) { … }` and `async run({ total }) { … }` are read and run, and the editor shows them. Then `Save` says `this is no piece of code`, whatever was changed. `defs.add --code` refuses what `defs.show` gave. Tried: `codeGiven` takes a method.
- **A key with a backslash is written without it** (older). A value type for paths with `reads: { 'C:\\temp': 'C:\\temp' }` is refused by `defs.add` for an example that holds. As `refuses` it is written, and says something else. `propertyOf` leaves the sign as it is, where `sourceOf` does not. Tried: `sourceOf`.

### 8. A type a profile includes cannot be switched off there (new)

Pega has `includes: ['Shop']`, and Shop defines Shop Note. In Pega the type is in force, and `defs.show` gives it. `defs.change 'project/Pega/type/Shop Note' --action off` is refused: `there is no element type "Shop Note" above it to switch off`. A file by hand stops every step under Pega with the same words. In front of the step it could be switched off.

The cause: `ofNothing` in `layersOf` (`src/steps/profilefiles.ts`) asks what the layers above gave, and the include stands in the same layer. Tried: it asks whether one is in force there. Beside it, `defs.copy` finds no such type at that place (older).

### 9. A file that cannot be read ends `check` whole (older)

With one definition that does not parse, `npx playblocks check` answers with that error alone, by its full path on this machine, and tells nothing else: no other definition, no line of a spec. `defs.tree` and the window leave that file out and go on. The cause: `unexported` in `src/steps/definitioncheck.ts` reads the file once more, outside the `try` of `definitionProblems` (`src/workbench/ops.ts`). Tried: it leaves such a file to the ones that name it.

### 10. What the guards miss

- **A value type over PlayBlocks' own that loses what is no part of a definition** (`ours` in `defOf`, `src/steps/valuetypedef.ts`) fails none. No line was found that shows it either: a `date` given again reads and refuses as before without it. It holds a fact of eleven types (`plainText`, `hands`, `ambiguous`), five of which cannot be given again at all, so it may be that it can go.
- **A named selector's `threshold` that is not handed over** (`handOver` in `src/steps/profiles.ts`) fails none.
- **A definition that is refused for what stands above it and is written all the same** (the first look in `tryWith`) fails none, for the kinds that are no words.

The put-backs were run against the unit files of the line, and these three against its browser files too.

### 11. Small points

- **An input of the kind `data` that is left out is not refused** (new): `{{$fee()}}` and `{{$fee(nope)}}` give `run` nothing, and the text says `undefined`. The guide and the call say that one left out with no default stops the step, as `number` does.
- **The code of a function nobody calls can stop every step:** `Cannot find module '…/nope.ts' imported from …`, or only `boom` where its file throws, with no definition named. That it is imported with the first line is the call; the message should name the file.
- **A correction's `while` that turns in a test** counts from the next change of the page on. Types, value types, selectors and functions turn at once.
- **28 of the types `grammar.words` lists cannot be started from:** `Address`, `App`, `Browser`, `Clip`, `Clock`, `Data`, `Download`, `File`, `Footer`, `Frozen Page`, `Header`, `Match`, `Page`, `Passkey`, `Price`, `Profile`, `Record`, `Request`, `Root Context`, `Service`, `Status` and `Step` (`there is none` above), and the value types `data`, `mask`, `raw`, `resolve`, `unmask` and `value`.
- **An element type's `aliases` written as a word's** (`[{ text: 'Order Line' }]`) stops every step with `name.trim is not a function`. `check` names the folder alone, and in the window the profile's list is empty with nothing in the status line (older). So do `[null]` as `variants` and a map as `routes`: 3 parts of 78, tried in 16 wrong shapes each.
- **A refused definition has no row in the profile's panel,** so nobody can open it from there to mend it; the status line names its file, and `defs.show` gives it. `profile.effective` fails whole where one is refused. A kind misspelt (`elment type`) leaves the panel and `defs.tree` with nothing.
- **Switched off, a type of the project's reads on as an unknown one,** so `ensure no Order Row exists` holds and `check` is silent. That is the rule for every name no definition has; `defs.change` might say how many lines name it, as `defs.usage --uses` does.
- **A function that is not there, called with two values,** says `Argument 2 of function "fee" does not match function signature`; with one it says that it is unknown.
- **`import { define as d }` and `pb.define(…)`** make a definition nobody reads and nobody tells. `{ … } satisfies …` as the parts is refused with `the parts of a definition are a plain map`.
- **A part added to a file with CRLF** comes with LF. A text with a CRLF in it (a verb's `way` from a file on Windows) is refused with `Unterminated string constant`. Switched on again with its parts, a definition keeps them parked beside it as well.
- **`defs.copy` of a signal or a whenever row** is refused for parts it does not have (`"on" is needed`, `"about" is no part of a trigger`).
- `docs/regression/coverage.md` still lists `categories.set`, `valuetypes.save` and four more; it is made anew by a full regression.

## What was run

### Step 6c-1b

- The guards of the line, and the demo's `S6`, `S8`, `S28`, `S29`, `S53`, `S63`, `S64`, `S69` and `20-slots`: 99 tests. Put back alone: how a type is found as one place, `while`, a refused one that stops the tools or stops no run, includes, a function's count of values and what it gives, code in a tool, a value type's examples, its spelling, `ours`, imports of a copy, PlayBlocks' code in a copy, the first look of the writer, corrections, `threshold`, parking, and text that is not changed.
- (2) The five kinds added with `defs.add`, sixteen lines each in the project, in Pega (off), in Pega/Claims (back by the layer's name) and in Pega again (inherit).
- (3) Seven names (an element type, a value type, a selector, a function and a correction of the project's, Button and email of PlayBlocks') in three layers with an include, each left out, whole, over the one above, over a layer by its name, with a `while` that holds and one that does not, or off. The given-again types: 49 texts saved as each value type, found in a text, compared and added to; each element type found on a page of forms, a table, lists, tabs and a dialog, with three states and its value.
- (4) 50 wrong files, each with `check`, a run, `profile.effective`, `defs.tree` and `defs.show`; then 1,248 wrongly shaped parts with `check`. Five refused ones, one of each kind, and one that cannot be read, in the window.
- (5) A profile with thirteen definitions in force, some of them the project's, against its export, sixteen lines each; then the export with every other profile gone.
- (6) A type, a value type and a function, in LF and CRLF, opened, saved untouched, and saved with one part changed. The writer alone: 6,000 random files with a random change each, read back; all right but for the backslash, the CR and the line ends above.

### Step 6c-1a

- (2) Up to eight definitions of each of 48 kinds, in one process: shown, copied, checked, looked up, switched off, taken back, and shown again as at first.
- (3) A shortcut of the project's and `Copy`, a state of the project's and `busy`, a verb with its way and `click` done another way, each by what the page was told.

# Step 6c-2: the second pass

Chat `pass-6c2-1222`, 2026-12-22, which built none of it. It proves the line of step 6c-2 (users) under "Second pass" in `docs/open-items.md` by running the program, and changes nothing but this page and the 6c passes' line in `docs/plan.md`.

The tree under test is main at `9e518890`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 12, 13, 15 and 16, the service call of 14 and the secrets were run again at `949cc438` (steps 5bm, 6b-6, 6c-4 and 6d-1b in it), and stand. "New" and "older" are told by the tree in front of the step (`3a65aa65`), built and run beside it. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| the guards, and the demo's `S4`, `S12`, `S29` and `S33` | hold |
| (1) by search | holds: none of the names is left |
| (2) the six put-backs | each fails a guard. Of 19 more of this chat's own, 14 do and five do not (finding 17) |
| (3) users of seven kinds, 85 phrases each | plain values, data and code that does not wait are alike in every phrase. Code that waits is not there for eight kinds of phrase (finding 14). In a profile inside, `above`, `while` and off hold; after a flow of another profile the rest of the line reads the wrong Alice (finding 13). Two lines at once do not hold (finding 12) |
| (4) who acts | flows by a line and by code, `in isolation`, `whenever` lines, hooks and a retry hold. Not clean: a flow in the background (finding 12), `pb.test` (finding 15), a step kept for the run (finding 16) |
| (5) secrets | holds: 16 secrets of ten users, up to 17 lines for each, are in no file of the run, no name of a file, no line on the console, and not in the HTML, JSON and JUnit reports. Playwright's own trace, switched on, holds what was typed and sent, as it does without PlayBlocks |

Finding 12 comes first: a line types or sends what is known of another user, and passes. The mends named below were tried together in a scratch copy (some 30 lines): but for what each finding says is left, every case is right then, `users`, `runcheck`, `ondriver` and `definitionfile` pass, and so do `users.e2e.ts` and `ownlines.e2e.ts`; `atonce.e2e.ts` was run with those of 12, 13 and 15. A phrase takes as long as before.

## Findings, most important first

### 12. A line does not hold who acts: another line changes it halfway (new)

```ts
await Promise.all([
  pb('User "Alice" saves "{{$USER.email}}" as "a1", then wait for 300 milliseconds, then save "{{$USER.email}}" as "a2"'),
  pb('User "Bob" saves "{{$USER.email}}" as "b1"'),
]);
```

`a1` is Alice's and `a2` is **Bob's**. Everything passes.

| The line or the run | Who acts at its end | In front of the step |
| --- | --- | --- |
| a line of Alice's beside one that names Bob | **Bob** | Alice |
| a line that names nobody, in a block of Carol's, beside one that names Bob | **Bob** | Carol |
| a line of Alice's beside one that begins with `I` | **nobody** | |
| `User "Alice" runs "Plain" in the background`, then a line that names Bob | **Bob** | Alice |
| a flow of one line, left running by Alice, then a line that names Bob | **Bob** | Alice |
| the same, a flow of several lines | **Bob** | Bob from its next line on |
| `run "Clean" when the test ends`, left while Alice acts, then a line that names Bob | **Bob** | not asked |

Two groups at once, each a `step(…)` or a block of its own, hold.

The cause: `actAs` (`src/steps/users.ts`) writes the setting on the group, and every phrase reads it there anew. In front of the step the line had the user's values in its own scope. Tried: the line's own scope is given `user: userActing()` as the line begins (`lineStep` in `src/steps/run.ts`), one line of code. The first six rows are right then; the last was not tried. A setting that a line sets goes the same way: of two lines at once that set `waitTime` to 1111 and to 2222, both read 2222 at their end (step 6d-1b).

Left with the mend: a function of the test's own code (`inBackground('b', async () => { … })`) has no group of its own. A line in it that names Bob makes Bob act in the test beside it, and the other way round (older).

### 13. After a flow of another profile, the rest of the line is in that profile (older; for users new)

`Shop flow` is `flow('Shop flow', { profile: 'Shop' }, …)`. The project has an Alice and a type Buy Mark, and Shop has its own of each.

| Line | Read |
| --- | --- |
| `User "Alice" runs "Shop flow", then save "{{$USER.email}}" as "mail"` | **Shop's Alice** |
| `run "Shop flow", then save the Buy Mark text as "t"` | **Shop's Buy Mark**, another element |
| the next line | the project's |
| `for every Row:` with such a line in it | Shop's, in each pass |
| `resolve('{{$USER.email}}')` in code after a block of Shop's | **Shop's**, until a line runs |
| the same as the first thing in a block of Shop's | **the project's** |
| two blocks at once, one of them Shop's | both in the profile whose line began last; `User "Sam"`, whom Shop alone has, stops with `there is no user "Sam"` |

So a click goes to the wrong element, or a login to the wrong account, and the line passes. The cause: the profile in force is one for the whole process, and `ensureProfile` is asked only as a line begins. Tried: `runPhrase` asks it before each phrase, and `usersInForce` as code reads a user in a test. Every row is right then. A template function that code reads after such a block (`resolve('{{$fee()}}')`) stays Shop's, so the better place for the second is where code's own `resolve` begins. Five phrases took 359 ms, against 353 ms.

### 14. What code works out of a user is not there for eight kinds of phrase

A user whose values wait (`cache.oncePerTest(async () => …)`), read by nothing before. The line names a condition, a loop and a service call among the phrases to prove.

| Phrase | What it says |
| --- | --- |
| `if {{$USER.flag}} then …` | ``{{$USERS.`New buyer`}} is worked out by an async definition`` |
| `for every Data Row in {{$USER.orders}}:` | the same |
| `call the "echo" Service`, where the service's own file reads `{{$USER.login.token}}`, and `call('echo')` in code | the same |
| `User "{{$USER.name}}" clicks …`, `answer "{{$USER.email}}" to the Dialog` after the click that opens it | the same |
| `lock({ key: '{{$USER.email}}' }, …)`, `repeat({ times: '{{$USER.num}}' }, …)` | the same |
| `{{$USER.num}} times:`, `click … {{$USER.num}} times`, `exactly {{$USER.num}} Rows`, `wait for {{$USER.wait}} milliseconds` | `cannot read …: "{{$USER.num}}" cannot stand here` |

A user with plain values does all of these, and `if "{{$USER.role}}" is "admin"` works with both. The last row does not say that code is the reason. No wrong value comes of it: each stops the test.

The cause: `withUsers` stands round `runAction` alone. What a condition with no check, a loop, the name of the user, a dialog's answer and the words of the line itself read is read outside it. Tried: `withUsers` round `truth` and the answer in `ahead`, and `settling` round the name in `placeForActor`, `resolveRequest`, the lock's key and the times of `repeat`. These are right then. Two are left: the loop over a list of the user's, and a bare reference among a line's words.

A value of the project's own (`defineValue` with an async function) stops in the same places, and in `if "{{co.role}}" is "admin"` too (older). One mend for both would be best: what a phrase, a condition or a loop reads is worked out in one place in front of it.

### 15. `pb.test` with a user leaves that user acting (older)

In a block of Alice's, `await pb.test('User "Bob" ensures "{{$USER.email}}" is "bob@x.com"')` answers, and Bob acts for the rest of the block. `lineHolds` says that a line asked "leaves nothing behind". Tried: its line acts in the scope it is given (`caller: data.scope`).

### 16. A step kept for the run leaves its user out where he acted already (new)

```ts
// the first test
await pb('User "Bob" clicks the "Menu" Button');
await pb('User "Bob" clicks the "Sign in" Button', { name: 'signedIn', reuse: 'run' });
// the second test, which finds the step done
await pb('User "Bob" clicks the "Sign in" Button', { name: 'signedIn', reuse: 'run' });
```

After it Bob acts in the first test. In the second nobody does, or whoever did before: `{{$USER.email}}` is empty, or Alice's. `runAndKeep` in `src/steps/run.ts` keeps the user only where the step changed who acts. Tried: he is kept wherever the step's line names a user.

### 17. What the guards miss

These put-backs fail none of the line's unit files, nor `users.e2e.ts`:

- `withUsers` holds what every definition gave, and not the users' alone.
- The log does not say that a pinned user stays.
- `desktopDef` reads an app's program and window without waiting for a user's code (`settling`).
- The record of a line says `I`, whoever acts.
- The command `resolve` does not know the project's users and functions (`onCommandReads`).

And nothing notices findings 12 to 16. The pairs of lines of finding 12 and the first two rows of finding 13 would each make a short test in `users.e2e.ts`.

### 18. Small points

- **A value that is there and leads nowhere is told as unknown.** With `pw: '{{secret: noSuch}}'` in Pat's file, a step says `nothing of that name is known of the user "Pat"`. The name is there; the secret is not. The same for `town: '{{nowhere.town}}'`.
- **`User "Alice" runs "Plain" with own settings` runs the flow as nobody.** Who acts is a setting of the caller's, so that follows from the words, and it is not what the line reads like. In front of the step Alice acted. A call to go over: a user the same phrase names could go along.
- **A master block that names nobody there is** (`profile({ user: 'Bobb' })` in `profiles/default/profile.ts`) stops every test, and `check` is silent. That one can be told without a run. A live session goes on with it where a test stops.
- **`{{$USERS.Bobb.email}}`** in a line: `check` says nothing, where `User "Bobb"` is told.
- **``{{$USERS.`O'Neil`.email}}`` is left as it is written.** A name with an apostrophe is not read in backticks, for any data (older), though the message for a quoted name says that backticks are the way. `User "O'Neil"` and `{{$USER.email}}` work.

## What was run

- (2) Each put-back alone, built, against `users.test.ts`, `runcheck.test.ts`, `definitionfile.test.ts` (and `ondriver.test.ts` where it touches a session) and `users.e2e.ts`.
- (3) Users written in the file, in the data, by code kept for the test, by code that keeps nothing, by code value by value, by code that does not wait, and in a profile over one of code. Typed, pressed, chosen, checked both ways, counted, filtered, waited for, saved to each place, changed, tracked, logged, passed to a flow and a service, in conditions, loops, `whenever` lines, locks, settings, an app's address and login, and a browser's name and options. Each in a test of its own, so nothing is worked out before; then what the page and the saved values hold, kind against kind. Then odd names of users and of values, and code that fails, gives nothing, a list or a text, or takes three seconds.
- (4) 46 tests of who acts, each written down at every step of the way; `usePage` with a page shared by tests, a popup, a closed first page, in groups and in plain Playwright tests; a live session by the command line.
- (5) Secrets by `{{secret: …}}` in the file, in the data and in code, `{{$mask(…)}}` and `[~mask: …~]` in what code gives, a map that is a secret itself, and code that fails with a secret in its message.
- What it costs: a phrase in a project with a user of code, with none, and in front of the step; the same within the spread of the measure (91 to 98 ms a phrase; 131 to 143 ms where it reads out of 20,000 rows).
