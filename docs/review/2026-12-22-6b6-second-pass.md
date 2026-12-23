# Step 6b-6: the second pass

Chat `pass-6b6-1222`, 2026-12-22. This chat did not build the step. It proves the line of step 6b-6 (what a flow is handed, a run left for the end, waits) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and the 6b passes' line in `docs/plan.md`.

The tree under test is main at `d23edc7f`, on Linux with Chrome 159, Node 22.24, two cores. The findings were run again at `9791fa5b` (steps 6d-1b, 6c-4, 5bw, 6c-3 and 5br in it) and stand. "New" means that step 6b-6 brought it, "older" that the tree in front of it does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one; the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the ten put-backs | hold: all pass, and each put-back fails one |
| (2) a run left for the end, and in the background, against a model | 600 random programs of flows in groups, loops and flows, left for the end or not, in a line and in code: 65,885 values read, and all are the model's but in 72 programs, for one reason (finding 3). Settings, names of the line and `given` lines are kept too. What a run in the background changes in its context is lost (finding 2) |
| (2) a thing kept, from elsewhere | holds: 37 ways to hand a row over, with the line in its own browser, another, an empty one, another tab and an app; 13 ways to hand over a row of the app, with the line in either; rows handed on after the page sorted, drew them anew or dropped them. No press went to another row, but where the row is kept by its place alone and is gone, which step 5bn has |
| (3) a project's clean-up | holds: 280 orders made in 220 tests, by eleven ways to leave the clean-up and ten ways to end the test (passed, failed, failed softly, ended early, skipped, cut off by its time). None was left, and none was deleted twice |
| (4) every refusal of a wait, and what it advises | 116 waits, and 41 lines that the refusals advise or that ask a wait as a condition, with their values coming late. Three pieces of advice are refused in their turn, and one says something else (small points). As a condition a wait takes the right branch in 288 cases in a test and 304 on a session, but for a saved nothing (finding 1) |
| (5) a run's map on a machine that goes away | holds: away for longer than the wait, twice within it, standing still, and cut or stopped after 300 KB of an answer of 1 MB. Each wait lasts its time, goes on by itself, and has the value once the machine is back |

The line cannot be struck yet: findings 1 to 3 are the step's own. None is urgent. Finding 1 comes first, since a test goes the wrong way and passes.

Mends of 1 to 3 and of the first small point were tried together in a scratch copy; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. `if wait for … or 1 second` says yes to a saved nothing (new)

`reply` is saved and holds `null`, as a part of a service's answer may.

| `if wait for "{{reply}}" or 1 second, return "yes", else return "no"`, where it holds | |
| --- | --- |
| `no`, `0`, `false`, an empty text | `no` |
| `null` | **`yes`**; the tree before the step says `no` |
| nothing: the time runs out | `no` |

The same after `else if`, with steps under `then:`, with a saved time, and on a session. The step's call says that such a condition goes by what came, and that `able to` asks whether it came. The phrase by itself gives `true` too, so `it` after it is `true` and not nothing.

The cause: `(await wait(timed)) ?? true` in `inItsTime` (`src/steps/valuewait.ts`) means a wait that has nothing to give back, and takes a `null` that came for one. Tried: `true` only where the wait gives `undefined`.

### 2. What a run in the background changes in the context it is passed is lost, and nothing says so (new)

A group holds `id` and a list `list`. A flow is run with `passing the current context`:

| The flow does | In a line, the group then has | `in the background`, after `wait for` it |
| --- | --- | --- |
| `set "id" to "changed"` | `changed` | **the old `id`** |
| `insert "b" into {{list}}` | the list with `b` | **the list without it** |
| `forget "id"` | none | **`id` as before** |

Before the step both columns were the same. In code (`inBackground('Upload', () => upload({}, { context: true }))`) they still are. The guide says that `set`, `insert` and `forget` work on the value a read finds, where it is, and the step's call speaks of what is read alone.

The cause: such a run gets a copy of what the groups hold (`asItStands` in `src/data/context.ts`), and the change is made in the copy. My recommendation: what it reads is as it stood, and what it changes is changed where it stands too. Tried: the copy knows where each name stood, and `changeValue` and `forgetValue` in `src/data/place.ts` change it there as well. The other way is to leave it and say so in `guide/library.md`.

### 3. A name first saved after the line is in the context all the same (new)

```ts
await step('an order', async () => {
  await pb('run "Clean up" passing the current context when the test ends');
  await pb('save "A-2" to the parent as "id"');
});
```

`id` is not there when the line runs. At the end the flow has `A-2`, as a reference and as its input, in place of the input's default. If `id` was there at the line, the flow has that one, as it should: so a later save counts or not by whether the name was taken before. The guide says "the context as it was then". It is the one difference from the model in 600 programs (72 of them), and the same in the background.

The cause: the copy hangs in front of the very groups it was made from, so what is not in it is read there. Tried: it hangs from the root around them, holds their `given` definitions too, and takes its settings from the line. Left: what a definition keeps for a pass or a step (`cache.oncePerPass`) finds its loop through the groups gone past, and no test of this chat asks that.

### 4. What the guards miss

- No test waits for a saved `null` (finding 1), changes a value from a run with the context (2), or saves a name after such a line (3).
- **The new test of `src/steps/remote.e2e.ts` never ends when it fails.** It stops the machine's server with `SIGSTOP`, and only the test's own next lines let it go on, so a server that stands still is left, and later the one started in its place: with its put-back the file hung for 20 minutes, until this chat ended both by hand. My recommendation: an `after` that lets the first go on and ends the second.

### 5. Small points

- **Single quotes in a wait's length:** `wait for '{{x}}' seconds` is told `wait for "'{{x}}' seconds" duration`, which the run refuses: it holds `'2' seconds`. The step mended this advice for double quotes and for none. Tried: `amountWhole` in `src/backbone/engine.ts` takes single quotes off as it does double ones.
- **Three more pieces of advice do not do it:** `wait for {{x}} seconds or the "Done" Text` is told to say `duration`, and only then that the time stands last (new); `wait for -2 seconds` is told `wait for "-2 seconds"` (older); `wait for "{{a}}", "{{b}}" and 2 seconds` is told `wait for "{{a}}", ensure "{{b}}" and 2 seconds`, which reads and asks something else (older).
- **A saved time without the word `duration`** (older): `wait for the "Done" Text or {{pause}}` says `"visible" is a state of elements, not of values`, and only when the text is not there at the first look; `wait for {{pause}}` looks for a thing called "2 seconds" for its whole time. With quotes, `or "{{pause}}"`, the advice is a loop over two values. None says `{{pause}} duration`.
- **A reference misspelt in an input that may be left out:** with `default: null`, `passing "note" set to "{{ordr.note}}"` is nothing and the run goes on (new, by the step's call). For any other input it stops. Its log could name the reference.
- **`check` is silent on what can be told from the line** (older): a thing of another type (`the 1st Cell` for a Row), a value that says its kind (`2 seconds` for a Row, `"2026-01-02" date` for a number, `"true" boolean` for a text), and a set that gives `null` where the input has no such default. Every line it does refuse, 129 of 406, the run refuses in the same words, and it refuses none that runs.
- **A `given` name does not fill an input** (older): after `given "id" is "9"`, `run "Clean up" passing the current context` gives the input `id` its default, though `{{id}}` in the flow is 9 where it declares none.
- **A slot is no way to hand a thing over** (older): `passing "buyer" set to 'Row: {{row}}'` is refused, `a value stands there, and what fills 'Row: {{row}}' is a thing`. `{{row}}` alone does it.
- **`get {{row}}, then run … set to it`** is refused now where the input is a Row, since `get` of a reference gives what the row holds. That is as the calls have it; `get (the 3rd Row in the "One" Browser), then …` hands the row over.
- **`if able to wait for the "Done" Text`, with no time beside it,** looks once and does not wait (older), as every `able to` does. The guide could say so beside the waits.

## What was run

- (1) Put back alone: the ten of the line. The words that are gone are in no file of `src`, `examples`, `guide` or `scripts`.
- (2) The programs: saves (plain, `to the parent`, `to the test`), `set`, `forget`, groups with a key and without, loops, and flows up to five deep, each run by a line or in code, in front, in the background or at the end, with a key, in isolation and with the context in every mix, with an input given by a text, by a reference or left out. After each piece every name is read with its whole history, by itself and under each key. The model was written from the guide and the calls. Beside them, by hand: settings of a group and `with own settings`, names a line gives, `given` lines, rows of a loop, and what a run does once its test's time is over: nothing begins, and a test with no limit waits.
- (2) Rows: by place, by name, by what they hold, in a kept table, in lists, maps and parts of maps, under a key, by `$last`, `$all` and `$default`, given back by a flow, by `it`, by a name of the line, handed on once and twice, in code, in isolation, in the background, at the end, and in loops. A server of this chat's own writes down which button was pressed on which page.
- (3) Left by a line with the context, by an input, by a service's path, on the page, in code, under a key, in a loop of three, by a flow that makes the order and leaves its own clean-up, and in isolation; the test ends inside the group and after it. The server counts what was made and deleted.
- (4) Each line with a page on which `Done` shows after 0.9 s, and values saved after 0.9 s.
- (4) `check` beside the run: 406 run lines on sixteen flows with inputs of fourteen kinds.
- (5) A machine server over loopback behind a line that refuses, stands still, cuts and stops at will; four waits at once; a save of its own beside a wait. Any other read, and a save to the run, fail at once while it is away, as the call says.

### The mends

Tried together: findings 1, 2 and 3 and the first small point. These pass with them, on `d23edc7f`: the unit tests of `src/steps`, `src/data`, `src/template`, `src/backbone`, `src/lexicon` and `src/workbench` (923), 60 of the random programs against the model without its one difference, and on Chrome `flowplaces`, `flowruns`, `waitvalue`, `atonce`, `runkinds`, `givenline`, `saveplace` and `testsend`. They are not on main.
