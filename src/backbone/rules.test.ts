// The rules added when the backbone was completed: the how-many words of an action
// and of a check, the catalog's types, time windows, naming, `then`, and a verb's own fixed words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, DEFINITIONS, type Definitions, engineFor, lookup, read, show } from './index.ts';

const engine = engineFor();
const reading = (text: string): string => {
  const r = read(engine, text);
  assert.ok(r.ok, `${text}: ${r.ok ? '' : r.message}`);
  return show(r.reading);
};
const refused = (text: string): void => {
  assert.equal(read(engine, text).ok, false, `${text} should not read`);
};
const withDefs = (change: (d: Definitions) => void): Definitions => {
  const d = structuredClone(DEFINITIONS);
  change(d);
  return d;
};

test('what an action acts on says which: an article, every, any, no, a plain number, the only', () => {
  const det = (text: string): string => /det=([^ ]+(?:\([^)]*\))?)/.exec(reading(text))?.[1] ?? '';
  assert.equal(det('click the Row'), 'the');
  assert.equal(det('click a Row'), 'a');
  assert.equal(det('click every Row'), 'every');
  assert.equal(det('click any Row'), 'any');
  assert.equal(det('click no Row'), 'no');
  assert.equal(det('click 3 Buttons'), 'det.number(count=3)');
  assert.equal(det('click the only Row'), 'det.only');
  assert.match(
    reading('click 2 of the Rows'),
    /noun\.of\(det=of\.number\(count=2\) of=noun\.thing\(det=the type=Row number=many\)\)/,
  );
  // A count does not say which ones, and `some` asks: neither stands in an action.
  for (const line of [
    'click at least 3 Buttons',
    'click exactly 3 Buttons',
    'click some Rows',
    'click some of the Rows',
    'click at most 2 of the Rows',
    'drag at least 2 Rows to the Cell',
  ])
    refused(line);
  // The same holds for every verb, through its template, and for the opener `for`.
  assert.match(
    reading('drag 2 Rows to the Cell'),
    /a=noun\.thing\(det=det\.number\(count=2\) type=Row number=many\)/,
  );
  assert.match(
    reading('for 3 Buttons:'),
    /relation\.filter\(word=for obj=noun\.thing\(det=det\.number\(count=3\) type=Button number=many\)\)/,
  );
  refused('for at least 3 Buttons:');
});

test('a reading keeps the number of a type as written: with no how-many word it is the meaning', () => {
  // A plural with no how-many word is every one; a singular is the first found.
  assert.equal(
    reading('click the Row'),
    'step.act(action=action.do(word=click obj=noun.thing(det=the type=Row)))',
  );
  assert.equal(
    reading('click the Rows'),
    'step.act(action=action.do(word=click obj=noun.thing(det=the type=Row number=many)))',
  );
  assert.match(reading('click Rows'), /noun\.thing\(type=Row number=many\)/);
  assert.match(reading('click the "Save" Buttons'), /name="Save" type=Button number=many/);
  // Where a how-many word owns the form, the number is English agreement: both read.
  assert.match(reading('click every Row'), /det=every type=Row\)/);
  assert.match(reading('click every Rows'), /det=every type=Row number=many\)/);
  assert.match(reading('ensure the Rows is checked'), /type=Row number=many\) claims=claim\.state/);
});

test('what a check or a filter asks about says how many in words: a count word, some, every, any, no', () => {
  assert.match(reading('ensure at least 3 Rows are visible'), /det=order\.count\(word=at least count=3\)/);
  assert.match(reading('ensure exactly 3 Rows are visible'), /det=order\.count\(word=exactly count=3\)/);
  assert.match(reading('ensure some Rows are checked'), /det=some/);
  assert.match(reading('ensure no Row is checked'), /det=no/);
  assert.match(
    reading('ensure at least 2 of the Rows are checked'),
    /noun\.of\(det=order\.of\(word=at least count=2\)/,
  );
  assert.match(
    reading('ensure the Row contains exactly 3 Cells'),
    /obj=noun\.thing\(det=order\.count\(word=exactly count=3\) type=Cell number=many\)/,
  );
  assert.match(
    reading('click the Row with at least 2 Cells'),
    /claimverb\.filter\(word=with obj=noun\.thing\(det=order\.count/,
  );
  // A plain number is refused where something is asked: it would not say at least or exactly.
  for (const line of [
    'ensure 3 Rows are visible',
    'ensure the Row contains 3 Cells',
    'click the Row with 2 Cells',
    'ensure 2 of the Rows are checked',
    'if 3 Rows are visible then click the Link',
  ])
    refused(line);
  // Inside an action, what a filter asks follows the asking rule, not the acting one.
  assert.match(
    reading('click every Row with some Cells'),
    /det=every type=Row filters=\[claimverb\.filter\(word=with obj=noun\.thing\(det=some/,
  );
});

test("the catalog's types are words of the backbone: several words, plurals, other names", () => {
  assert.match(reading('click the Date Picker'), /type=Date Box\)/);
  assert.match(reading('click the "Total" Sort Control'), /name="Total" type=Sort Control/);
  assert.match(reading('ensure the Active Element is the "Name" Textbox'), /type=Active Element/);
  assert.match(reading('click every Checkbox in the Data Grid'), /type=Checkbox .*type=Table/);
  // Two type names never stand side by side, whatever their length.
  refused('click the Table Row');
  refused('click the Date Box Button');
  const hit = lookup('Date Picker').hits[0];
  assert.ok(hit.is === 'word' && hit.key === 'Date Box' && hit.kind === 'type');
});

test('a time window is a noun, and one filter may follow a claim that takes no object', () => {
  assert.match(
    reading('in the last 5 seconds, ensure the Toast was displayed'),
    /relation\.filter\(word=in obj=noun\.window\(det=the position=position\.end\(word=last count=5\) unit=second\)\)/,
  );
  assert.match(
    reading('ensure the Toast was displayed in the last 5 seconds'),
    /claim\.state\.where\(tense=is\/past states=displayed where=relation\.filter\(word=in obj=noun\.window/,
  );
  assert.match(
    reading('ensure the Row exists in the Table'),
    /alone\.claim\.where\/now\(word=exists where=relation\.filter\(word=in/,
  );
  // After a claim with an object, a filter describes that object.
  assert.match(
    reading('ensure the Row contains a Cell in the Table'),
    /claimverb\.claim\/now\(word=contains obj=noun\.thing\(det=a type=Cell filters=\[relation\.filter\(word=in/,
  );
  // One filter only: a second one would have two nouns to choose from. A time is no second place.
  refused('ensure the Row exists in the Table above the Footer');
  refused('ensure the Row was visible in the last 5 seconds in the Table');
  assert.match(
    reading('ensure the Row was visible in the Table in the last 5 seconds'),
    /claim\.state\.when\(tense=is\/past states=visible where=relation\.filter\(word=in obj=noun\.thing\(det=the type=Table\)\) when=noun\.window/,
  );
});

test('a time ends a claim that looks back, whatever the claim ends with, and stands nowhere else', () => {
  const window = 'noun.window(det=the position=position.end(word=last count=5) unit=second)';
  assert.equal(
    reading('ensure the "State" Cell was "Saving" in the last 5 seconds'),
    `step.check(mode=ensure checks=check(subject=noun.thing(det=the name="State" type=Cell) claims=claim.is(tense=is/past what=value.when(head="Saving" when=${window}))))`,
  );
  for (const line of [
    'ensure the Cell was not {{state}} in the last minute',
    'ensure the Cell was "Saving" or "Saved" in the last 5 seconds',
    'ensure the Cell contained "Sav" in the last 5 seconds',
    'ensure the Cell did not contain "Sav" in the last 5 seconds',
    'ensure the Cell was greater than 5 in the last 5 seconds',
    'ensure the Row contained a Cell in the last 5 seconds',
    'ensure the Checkbox was in the "A" Row in the last 5 seconds',
    'ensure the Cell was between 3 and 5 in the last 5 seconds',
    'ensure the Row was visible in the 2nd Table in the last 5 seconds',
    'ensure the Row did not exist in the Table in the last 5 seconds',
    'ensure the Row was not between the 1st Row and the 3rd Row in the last 5 seconds',
    'ensure the Cell was greater than {{x}} plus 5 in the last 5 seconds',
    'ensure the "Due" Cell date was the "Start" Cell date plus 3 days in the last 5 seconds',
    'if the Cell was "Saving" in the last 5 seconds, click it',
    'in the last 5 seconds, if the Cell was "Saving", click it',
    'in the last 5 seconds:',
    'whenever the page is blocked, dismiss the Dialog',
  ])
    reading(line);
  const why = (text: string): string => {
    const r = read(engine, text);
    assert.equal(r.ok, false, `${text} should not read`);
    return r.ok ? '' : `${r.message} at ${r.at}`;
  };
  assert.match(why('ensure the Cell is "Saving" in the last 5 seconds'), /a claim about now .* at 31/);
  assert.match(why('ensure the Row is visible in the last 5 seconds'), /a claim about now/);
  assert.match(why('ensure the Row is visible in the Table in the last 5 seconds'), /a claim about now/);
  assert.match(why('ensure the Cell is between 3 and 5 in the last 5 seconds'), /a claim about now/);
  for (const line of [
    'enter "Ada" in the last 5 seconds',
    'click the Row in the last 5 seconds',
    'ensure the Cell was ("5" in the last 5 seconds) plus 3',
    'ensure "{{x}}" in the last 5 seconds was "y"',
    'click the Row that was visible in the last 5 seconds',
    'in the last 5 seconds, click the Row',
    'in the last 5 seconds, ensure the Row is visible',
  ])
    assert.match(why(line), /nothing here looks back over it/, line);
  // A length of time is no place that something stands in, so a check of one never passes unasked.
  for (const line of [
    'ensure the "Never" Button is not visible for 3 seconds',
    'ensure the Heading is visible in 5 seconds',
    'ensure the Row is in 5 seconds',
    'click the "Save" Button for 3 seconds',
  ])
    assert.match(why(line), /nothing stands in a length of time/, line);
  for (const line of ['wait for 3 seconds', 'ensure "{{due}}" date is after "{{sent}}" date plus 3 days'])
    reading(line);
});

test('a name for what a step found, `then` between steps, and a step that opens a block', () => {
  assert.match(
    reading('click the "Save" Button as "save"'),
    /step\.act\(action=action\.do\(.*\) naming=naming\(name="save"\)\)/,
  );
  assert.match(
    reading('User "Bob" clicks the Row as "r"'),
    /actor=actor\.named\(word=User name="Bob"\).* naming=naming\(name="r"\)/,
  );
  const two =
    'steps(items=[step.act(action=action.do(word=click obj=noun.thing(det=the type=Row))) mark.step/then step.act(action=action.do(word=click obj=noun.thing(det=the type=Cell)))])';
  assert.equal(reading('click the Row then click the Cell'), two);
  assert.equal(reading('click the Row, then click the Cell'), two);
  assert.match(reading('click the Row:'), /^chain\.block\(steps=step\.act/);
  // The count ends the action; the name comes before it.
  assert.match(reading('click the Row as "r" 3 times'), /naming=naming\(name="r"\) repeat=/);
  refused('click the Row 3 times as "r"');
});

test("a reading names the fixed words a verb brings to its template: the link and the verb's own phrase", () => {
  assert.equal(
    reading('enter "Dan" into the "Name" Textbox'),
    'step.act(action=action.put.optional(word=enter a="Dan" b=noun.thing(det=the name="Name" type=Textbox) link=into))',
  );
  assert.equal(reading('enter "Dan"'), 'step.act(action=action.put.optional(word=enter a="Dan"))');
  assert.equal(
    reading('run "Checkout" passing the current context'),
    'step.act(action=action.options(word=run a="Checkout" options=runopts(list=passing the current context)))',
  );
  assert.equal(
    reading('run "Checkout" using the "admin" Profile'),
    'step.act(action=action.options(word=run a="Checkout" options=runopts/using(profile=noun.thing(det=the name="admin" type=Profile))))',
  );
  // The phrase is the verb's own: no other verb takes it, and it is written whole.
  refused('click "Checkout" passing the current context');
  refused('run "Checkout" passing the context');
  // A verb with two phrases of its own: each is its own reading, told apart by the phrase.
  const two = build(
    withDefs((d) => {
      const run = d.words.find((w) => w.key === 'run');
      run?.uses?.push({
        template: 'action.flag',
        accepts: { A: 'Text' },
        words: { flag: 'keeping the session' },
      });
    }),
  );
  assert.deepEqual(two.problems, []);
  const kept = read(two, 'run "Checkout" keeping the session');
  assert.ok(kept.ok);
  assert.match(show(kept.reading), /flag=keeping the session/);
});

test('`end the test here` is refused: `end` would begin both a claim and a step after a joiner', () => {
  refused('end the test here');
  const withEnd = build(
    withDefs((d) => {
      d.words.push({
        key: 'end',
        kind: 'verb',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
      });
    }),
  );
  assert.deepEqual(withEnd.problems.map((p) => p.message).sort(), [
    'after "and" or "or", the word "end" could begin Claim or Phrase: a joiner must know what it joins from the word after it',
    'after "and" or "or", the word "ends" could begin Claim or Phrase: a joiner must know what it joins from the word after it',
  ]);
});

test('one joiner in a list, and a group to mix them: items, states and claims alike', () => {
  refused('ensure the Row is visible and checked or enabled');
  assert.equal(
    reading('ensure the Row is visible and (checked or enabled)'),
    'step.check(mode=ensure checks=check(subject=noun.thing(det=the type=Row) claims=claim.state(tense=is/now states=states(join=and items=[visible state.group(group=states(join=or items=[checked enabled]))]))))',
  );
  assert.match(
    reading('ensure the Row is (visible and checked) or enabled'),
    /states\(join=or items=\[state\.group\(group=states\(join=and items=\[visible checked\]\)\) enabled\]\)/,
  );
  // `not` over a list takes the group.
  assert.match(
    reading('ensure the Row is not (checked and enabled)'),
    /not=not states=state\.group\(group=states\(join=and items=\[checked enabled\]\)\)/,
  );
  refused('ensure the Row is not checked and enabled or visible');
  // Claims: the joiner tells what it joins from the first word inside the group.
  assert.match(
    reading('ensure the Row (contains "A" or contains "B") and is enabled'),
    /claims\(join=and items=\[claim\.group\(group=claims\(join=or items=\[claimverb\.claim\/now\(word=contains obj="A"\) claimverb\.claim\/now\(word=contains obj="B"\)\]\)\) claim\.state/,
  );
  assert.match(
    reading('ensure the Row contains "A" and (is enabled or is checked)'),
    /claims\(join=and items=\[claimverb\.claim\/now\(word=contains obj="A"\) claim\.group\(/,
  );
  // Items; and groups nest.
  assert.match(
    reading('click the Row and (the Cell or the Link)'),
    /things\(join=and items=\[noun\.thing\(det=the type=Row\) noun\.group\(/,
  );
  assert.match(
    reading('ensure the Row is (checked or (enabled and visible))'),
    /state\.group\(group=states\(join=or items=\[checked state\.group\(/,
  );
  // A group joins like its first word: a state does not join a thing.
  refused('ensure the Row is visible and (the Cell)');
  refused('ensure the Row is (checked or enabled');
});

test("`save` is a verb like any other: the name is the step's own `as`, and may be left out", () => {
  // A save with no `as` is named after what it found.
  assert.equal(
    reading('save the "Total" Text'),
    'step.act(action=action.do(word=save obj=noun.thing(det=the name="Total" type=Text)))',
  );
  assert.equal(
    reading('save the "Total" Text as "t"'),
    'step.act(action=action.do(word=save obj=noun.thing(det=the name="Total" type=Text)) naming=naming(name="t"))',
  );
  // The same `as` as after any other step (with or without `save`).
  assert.match(reading('click the Row as "r"'), /\) naming=naming\(name="r"\)\)$/);
  assert.match(reading('save every phone in the Address as "phones"'), /naming=naming\(name="phones"\)/);
  assert.match(reading('save "abc"'), /action\.do\(word=save obj="abc"\)/);
  // What is saved is written: `it`, not nothing.
  refused('save as "total"');
  assert.match(reading('save it as "total"'), /obj=noun\.ref\(word=it\)\) naming=/);
  // No template is bound to one verb only: every action template is shared.
  const templates = DEFINITIONS.templates.filter((t) => t.boundTo === 'verb').map((t) => t.id);
  assert.deepEqual(templates, [
    'action.do',
    'action.put',
    'action.put.optional',
    'action.flag',
    'action.options',
    'action.options.after',
  ]);
});
