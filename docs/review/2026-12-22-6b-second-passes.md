# Steps 6b-1 and 6b-3a: the second passes

Chat `pass-6b-1222`, 2026-12-22. This chat built neither of the two. It proves the lines of steps 6b-1 (one kind of map, one look-up, and where a save goes) and 6b-3a (`get` reads, and `it` as a value) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `4ba4d10a`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 8 was run again at `9896be3d` (steps 5ay, 5ao, 5ba, 6b-2 and the wait of 6b-3b in it) and stands, finding 5 in the shape step 6b-2 gives it. "New" means that one of the two steps brought it, "older" that the tree before them does the same: the commits in front of both steps were built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, in projects made as `freshProject` makes one, on a live session (the driver's side of the runner) and in the recorded window `notepad.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **6b-1** (1) the guards and the nine put-backs | the guards hold; eight put-backs fail one. `putBack` telling of no secret fails none (finding 9) |
| (2) each kind of name, each way to read it | holds in 1,078 look-ups of ten kinds of name with thirteen kinds of value, but for an index after what was saved once (finding 8) and the values of a paused test (finding 7) |
| (3) where saves go, in a test, flows, groups, loops, lines with nested steps | holds: 85 random programs, up to four blocks deep, against a model of the rules; after each line every name is read, by itself, by its history and under each key. The model leaves out what a named line's nested steps change (finding 4) |
| (3) a `whenever` line, a background run, a loop in a loop | hold |
| (3) on a live session | 1,200 random lines hold, but for `to the step` (small points) |
| (3) two runs at once never mix | what they save never does. What is told of them goes by which ends last (finding 5) |
| (4) nothing outside `src/data` walks the scopes for a value | holds. The line names `workOutFused` in `src/steps/run.ts`; the look for a definition is `workOutGiven` in `src/steps/givenline.ts` |
| **6b-3a** (1) the guards and the four put-backs | the guards hold; three put-backs fail one. `gaveAtStart` fails none (finding 9) |
| (2) `it` in each value slot, on a page, a session and in an app | 783 pairs of a phrase and the one after it, on a page and on a session, and 196 in the app, in a test and on a session: a value goes where it should. Not clean: `contains it` (finding 1), what found nothing (finding 3), a loop over it (finding 6) |
| (3) lines at once and a flow in the background, each with a `get` of its own | holds: 72 lines, six at a time, beside a flow of 25 rounds |
| (4) the four specs of the demo | hold, 12 of 12 |
| (5) `3 times, click …, then log "{{page: $count(elements)}}"` | holds: 5, 6, 7 |

Neither line can be struck yet. Findings 1 to 3 come first: in each, a check holds or a test goes on over what is not so. Findings 2 to 4 are new. Mends of 1 to 4 were tried together in a scratch copy on `0f5e535d`: each case is right then, and these pass: the unit tests of `src/data` and `src/lexicon`, `onelookup`, `itvalue`, `nameas`, `ondriver`, `narrowed` and `focus`, and on Chrome `itvalue`, `saveplace`, `narrowed`, `relations`, `ownlines`, `runkinds` and `givenline`.

## Findings, most important first

### 1. `contains it` is always no, so `does not contain it` always holds (older)

A table whose 2nd Row has the Cells `A-2` and `$7.00`:

| After `click the "A-2" Cell, then …` | It should | It does |
| --- | --- | --- |
| `ensure the 2nd Row contains it` | hold | **fails**: `it holds for 0 of 1` |
| `ensure the 2nd Row does not contain it`, `ensure no Row containing it exists` | fail | **hold** |
| `if the 2nd Row contains it, …` | be taken | **is not** |
| `click the 2nd Cell in the Row containing it`, `… the Row with it` | press `$7.00` | **nothing was found** |
| `ensure it is in the 2nd Row` | hold | holds |

The same after `get`, `hover over` and a check, with `them`, on a page, on a session and in an app; and where there is no `it` at all, `does not contain it` holds too. With a value (`get "A-2", then …`) and with a kept element (`contains {{cell}}`) it is right.

The cause: `couple` in `src/lexicon/evaluate.ts` answers `false` for anything under `contains` and `with` that is not of the kind `thing`, and `it` is of its own kind. Tried: ask for what it is (`this.set(object, scope)`) and whether one of those stands inside.

### 2. In a flow behind an opener, `it` is the opener's thing on every line (new)

```ts
flow('Look', async () => {
  await pb('get "5"');
  await pb('save it to the test as "got"');
});
await pb('run "Look"');                    // got is 5
await pb('in the 2nd Row, run "Look"');    // got is the Row, and the test goes on
```

`for every Row, run "Look"` does the same. Before step 6b-3a both kept 5. A flow also takes its caller's thing there: `in the 2nd Row, run "Alone"`, whose one line is `save it to the test as "alone"`, keeps the Row, where the same flow after `get "x"` or a click is told that there is no `it`, as the call and the test "a flow has none of its caller's" say.

The cause: `gaveAtStart` in `src/steps/run.ts` takes the place the steps look in (`itsThing`) before what the line before gave, unless the line is nested under another; a flow's lines are not. Tried: what was given goes first. Then `Look` keeps 5 in all three. That is the very put-back of the line, and no test fails with it (finding 9). That a flow starts with no `it` of its caller needs one thing more: the place its lines look in is where they look, and no `it` of theirs.

### 3. What found nothing types the letters `{{it}}` (new)

`get "{{nope}}", then enter it into the "Amount" Textbox`, where nothing has saved `nope`, puts `{{it}}` into the field and passes. So do `set the "Amount" Textbox to it` and `paste it`, and `save "{{nope}}" as "y", then enter it into …`. The step is flagged, as for any unfilled reference (`unresolved: warn`), but with `{{it}}` as the one that is missing, which tells nobody what to look for; `enter "{{nope}}" into …` names `{{nope}}`.

The call says that a phrase that gives nothing leaves nothing, and that the next one stops and says so. The cause: a reference that finds nothing is `null`, and `withValues` in `src/steps/itvalue.ts` stops for `undefined` alone. Tried: `null` stops it too, and an empty text goes on as the value it is. The message should name the reference of the phrase before.

### 4. As a line with a name ends, what its nested steps changed under that name is put back (new)

```ts
await pb('save "5" as "total"', { name: 'order' }, async () => {
  await pb('set "order.total" to "9"');   // {{order.total}} is 9 here
});
// {{order.total}} is 5, {{$all(order.total)}} is 9, 5
```

A nested `save "9" as "total"` ends the same way. In front of the nested steps `{{order.total}}` is nothing yet, though the line has saved it.

The cause: `record` in `lineStep` (`src/steps/run.ts`) links what the line itself saved into its map once the whole of it is over, so the older save goes in last. Tried: linked as the nested steps begin, and not again. Then it is 5 there, and 9 after.

### 5. What is told of a run is of the one that ends last, not of the latest (older)

```ts
await pb('run "Pay" passing "{{slow}}" in the background');
await pb('try run "Pay" passing "{{fast}}"');   // this one fails: no stock
await pb('wait for 2 seconds');
await pb('ensure the "Pay" Step is passed');    // holds
```

The call says that what is told of a run is of its latest run alone. The latest one failed; the one in the background ended after it, passed, and says so in its place. The other way round, a run that passed is said to have failed. The same where both have one key (`as "pay"`): `{{pay.$status}}` is `passed`, `{{pay}}` what the first gave back, and `{{pay.id}}` what the second saved. With a key for each all is right.

At `4ba4d10a` the record was half of each run (`$status` `passed`, `$passed` `false`), since `inBackground` in `src/steps/background.ts` tells by the name, and the name leads to the map of the latest run. Before step 6b-1 it was wholly that of the run that ended last, and so it is again with step 6b-2, for runs with no key. My recommendation: a run is told of only while none of its name has begun after it; or the call says that the last to end is meant.

### 6. `for every Data in it` goes over the note of a click (older)

`click the "Go" Button, then for every Data in it as "d", save "{{d}}" as "y"` keeps `{"element":"the \"Go\" Button","locator":"locator('pb={…}')"}`. After `ensure the "Name" Textbox is visible`, a text, a number or `wait for 1 millisecond` it stops with `{{$}}: Cannot use 'in' operator to search for '$current' in true`, and so does `for every Data in "x"` without `it`. After `get "{{rows}}"`, `get every Cell` and a kept thing it is right. The call says that `save it` after a click keeps the thing and not a note of it; a loop should ask the same. The message is JavaScript's own (`k in input` in `src/template/query.ts`): one that says that a text is no list belongs there.

### 7. A paused test shows the values of the test and the run alone (older)

Paused in a group that holds `x` (`save "g" to the parent as "x"`) over the test's own:

| | Shown | The next line reads |
| --- | --- | --- |
| `x` | `t`, the test's | `g` |
| what only the group holds, a row of the loop, an input of the line, a worker's value | nothing | the value |

A person who changes `x` there changes the group's, as the call says, and the panel goes on showing `t`. What a flow and a named group save is right, shown by its address and changed where the step reads it. The cause: `valueMap` in `src/steps/valuemap.ts` begins at the test, whatever scope it is given. My recommendation: the maps from the paused line outwards first, each name once.

### 8. `data.get('id[0]')` is a letter where `{{id[0]}}` is the first save (older)

After one `save "Ada" as "id"`, `{{id[0]}}` is `Ada` and `data.get('id[0]')` is `A`; after two saves both are `Ada`. So code that reads the first of a loop's saves works until the loop runs once. Of a number, `false` or a map the reference gives the value and `data.get` nothing (209 of the 1,078 look-ups, all of this one kind). The cause: `follow` in `src/data/lookup.ts` asks for more than one entry, then walks into the value, where a text has letters. The reference takes one value as a list of one.

### 9. What the guards miss

- **`putBack` telling of no secret** passes `src/steps/saveplace.e2e.ts`. Its secret is written in the line (`save "K-1" kept secret`), and since step 5al a line that keeps a written text secret makes it one by itself, in the second test too. With a secret that a definition gives (`save "{{odd}}" kept secret as "key"`) and `maskText` asked in the second test, the put-back shows: the secret stands there in clear. The program is right.
- **`gaveAtStart` taking what the line before gave first** passes `itvalue.e2e.ts`, `relations.e2e.ts`, `ownlines.e2e.ts` and the unit tests. It is the mend of finding 2: a test of a flow behind an opener would hold it.

### 10. Small points

- **A value is never the same as a thing on its right** (older): `ensure "Ada" is it` after `get the "Name" Textbox` fails with `it holds for 0 of 1; it is "Ada"`, and `ensure "Ada" is not it` holds; so does `ensure "Blue" is not the "Blue" Button`. `ensure it is "Ada"` is right. `get` makes such a line likely.
- **On a live session `save … to the step as "x"` stays** (older) and is what `{{x}}` gives from then on, over the test's own `x`; in a test it ends with its line. So a line an agent has tried does otherwise in the test it writes.
- **On a live session `get … as "y"` drops what was saved as `y`**, with its history (new). The call says that the name stays there, not that it takes the saved value's place.
- **After a check on values alone `it` is `true` on a page and nothing on a session.** The call says `true`.
- **Where there is no `it`,** a check on a page says `it was removed` or `it is not visible`; a session says `"it" has nothing to refer to` (older).
- **What a line saved and let go stays under its name** (older): after `pb('save "5" as "x", then forget "x"', { name: 'o1' })`, `{{x}}` is nothing and `{{o1.x}}` is 5. The same by a step's ID.
- **A step's name with a dot** (`{ name: 'v1.2' }`): the record of a save and the panel give the address `v1.2.id`, which reads nothing, and a value changed there makes a new `v1`. `` {{`v1.2`.id}} `` reads it (older; the address is new).
- **An override that holds a template** is given as written by `{{x}}` and `data.get`, and filled by `{{$all(x)}}` (new).
- **`data.all()`** has nothing of an override, the run's map, a definition or a data file, though it says "every visible value"; the names that `data.require` offers are its own (older).
- Beside the two steps: `press "{{blank}}" on …` with an empty value presses Space; `select "Nope" from the "C" Dropdown`, with no such option and no wait time, waits until the test's own time is up; and a Row whose middle falls in the gap between two of its Cells cannot be pressed or hovered over (`locator.click: Timeout`, in a plain table with two short columns). All older; the message of the second is in the pass of step 3n.

## What was run

### Step 6b-1

- (1) Put back alone: the nine of the line. `keyedMap` was put back both ways.
- (2) An override, a line's, a group's, a flow's (inside and by its name), a named step's, the test's, a worker's, the run's, a definition and a data file; a text, a number, 0, false, an empty text, null, a list, a list of one, an empty list, a map, a text and a map with a template, a list of lists, and names saved three times. Each by itself, by four places in it, as an expression, by `$all`, `$first` and `$last`, by `data.get` and `data.has`, and as a paused test shows it.
- (3) The programs: plain saves, each place, `set`, `insert`, `forget`, a path under a key, the run's names; in steps, named steps, flows, `if`, `verify`, loops by a line and by `repeat`, lines with nested steps, with a name and without. By hand: a `whenever` line that saves, sets and forgets, background runs, a loop in a loop in lines and blocks, three flows with a named step inside at once, three groups at once.
- On a session: 40 sessions of 30 lines, each of one to three phrases.

### Step 6b-3a

- (1) Put back alone: the four of the line.
- (2) 29 phrases (values, things, checks, a flow, a list, a map, what gives nothing) in front of 27 with `it` or `them`, on a page made anew for each, with what the field, the list and the names held after it; 14 in front of 14 in the app, with what the app was told. Then some 130 lines by hand, 24 of them on `contains`, and 27 flows of one and two lines behind an opener, a loop and nothing.
- (3) Six lines at once, twelve times, each in a step of its own, by `then`, by a second line, nested and by `return`, beside a flow in the background.
