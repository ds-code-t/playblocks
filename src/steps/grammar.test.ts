import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import {
  agree,
  joinPhrases,
  PHRASES,
  parseSentence,
  registerActorName,
  registerSentence,
  splitPhrases,
  underTheHood,
  writeAction,
  writeSentence,
} from './index.ts';

const one = (s: string) => {
  const p = parseSentence(s);
  assert.equal(p.actions.length, 1, s);
  return p.actions[0];
};

test('vocabulary parses into actions', () => {
  assert.deepEqual(one('navigate to "{{baseUrl}}/shop"'), { verb: 'navigate', value: '{{baseUrl}}/shop' });
  assert.equal(one('navigate to "/x"').verb, 'navigate');
  assert.equal(one('click the 2nd "Save" Button').verb, 'click');
  assert.equal(one('double click the "Row" Cell').verb, 'dblclick');
  assert.equal(one('right-click the "File" Link').verb, 'rightclick');
  assert.equal(one('hover over the "Menu" Button').verb, 'hover');
  assert.deepEqual(one('enter "Ava" into the "Name" Textbox').value, 'Ava');
  assert.equal(one('overwrite the "Name" Textbox with "Bo"').verb, 'overwrite');
  const pasted = one('paste "a long text" into the "Notes" Textbox');
  assert.equal(pasted.verb, 'paste');
  assert.equal(writeAction(pasted), 'paste "a long text" into the "Notes" Textbox');
  assert.equal(one('clear the "Name" Textbox').verb, 'clear');
  assert.equal(one('select "Blue" from the "Color" Dropdown').value, 'Blue');
  assert.deepEqual(one('press "Enter"'), { verb: 'press', value: 'Enter' });
  assert.equal((one('press "Tab" on the "Name" Textbox').target as { text: string }).text, 'Name');
  assert.deepEqual(one('scroll down by 300'), { verb: 'scroll', direction: 'down', amount: 300 });
  assert.equal(one('scroll to the "Footer" Text').verb, 'scroll');
  assert.equal(one('attach "a.txt" to the "Upload" Button').value, 'a.txt');
  assert.deepEqual(one('wait 1.5 seconds'), { verb: 'wait', ms: 1500 });
  assert.equal(one('wait until the "Done" Text is not displayed').until, 'the "Done" Text is not displayed');
  assert.deepEqual(one('ensure the "Saved" Text is visible'), {
    verb: 'assert',
    check: 'ensure',
    target: { exact: true, states: [], context: [], text: 'Saved', category: 'Text' },
    expect: 'visible',
  });
  assert.equal(one('verify the "Total" Text is "$5"').check, 'verify');
  assert.equal(one('ensure the "Name" Textbox is "Ava"').expect, 'shows');
  assert.equal(one('ensure the "Cart" Region contains "pen"').expect, 'contains');
  assert.equal(one('ensure the "Terms" Checkbox is checked').expect, 'checked');
  assert.deepEqual(one('ensure the title contains "Shop"'), {
    verb: 'assert',
    check: 'ensure',
    expect: 'title',
    op: 'contains',
    value: 'Shop',
  });
  assert.equal(one('verify the URL is "http://x/"').expect, 'url');
  assert.equal(one('save the "Total" Text as "total"').saveAs, 'total');
  assert.deepEqual(one('save "{{a}}" as "b"'), { verb: 'save', value: '{{a}}', saveAs: 'b' });
});

test('chains and it', () => {
  assert.deepEqual(splitPhrases('click the "Name" Textbox, then enter "a" into it and press "Enter"'), [
    'click the "Name" Textbox',
    'enter "a" into it',
    'press "Enter"',
  ]);
  const p = parseSentence('click the "Name" Textbox, then enter "a and then b" into it');
  assert.equal(p.actions.length, 2);
  assert.deepEqual(p.actions[1].target, { it: true });
  assert.equal(p.actions[1].value, 'a and then b');
  assert.throws(() => parseSentence('enter "x" into it'), /nothing to refer to/);
});

test('phrases join back into the sentence', () => {
  for (const s of [
    'enter "Ava" into the "Name" Textbox',
    'click the 2nd "Save" Button in the "Orders" Table',
    'select "Blue" from the "Color" Dropdown',
  ]) {
    assert.equal(joinPhrases(parseSentence(s).phrases), s);
  }
  assert.deepEqual(
    parseSentence('enter "Ava" into the "Name" Textbox').phrases.map((p) => p.kind),
    ['action', 'value', 'joiner', 'target'],
  );
});

test('errors and custom sentences', () => {
  assert.throws(() => parseSentence('dance with the "Save" Button'), /cannot read step/);
  // Unknown type names go to Custom * (lexicon row 9); a lowercase word is never taken for one.
  assert.equal((parseSentence('click the "x" Gizmo').actions[0].target as { custom?: boolean }).custom, true);
  assert.throws(
    () => parseSentence('click the "x" gizmo thing'),
    /cannot read|unknown element category|lowercase/,
  );
  registerSentence('login', /log in as "(.+)"/);
  assert.deepEqual(parseSentence('log in as "ava"').actions[0], {
    verb: 'custom',
    custom: 'login',
    args: ['ava'],
  });
});

test('playblocks parse', async () => {
  const env = await main(['parse', 'click', 'the', '"Save"', 'Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.equal((env.items![0] as { actions: { verb: string }[] }).actions[0].verb, 'click');
});

test('every example in the phrase table parses to its verb', () => {
  for (const p of PHRASES) {
    const plan = parseSentence(p.example);
    if (p.verb === 'if') {
      assert.ok(
        plan.actions.some((a) => a.verb === 'if'),
        p.example,
      );
      continue;
    }
    if (p.example.includes(' -> ')) {
      assert.equal(plan.actions[0].verb, p.verb, p.example);
      assert.ok(
        plan.actions.slice(1).every((a) => a.gesture),
        p.example,
      );
      continue;
    }
    if (p.example.includes(';')) {
      assert.equal(plan.actions[0].verb, p.verb, p.example);
      assert.ok(
        plan.actions.slice(1).every((a) => a.chained),
        p.example,
      );
      continue;
    }
    // A loop leads the rest of its sentence (batch 28).
    assert.equal(plan.actions.length, p.verb === 'context' || p.verb === 'repeat' ? 2 : 1, p.example);
    const v = plan.actions[0].verb;
    assert.equal(v, p.verb, `${p.example}: ${v}`);
  }
  const verbs = new Set(PHRASES.map((p) => p.verb));
  for (const v of [
    'navigate',
    'click',
    'enter',
    'select',
    'press',
    'scroll',
    'attach',
    'wait',
    'assert',
    'save',
  ])
    assert.ok(verbs.has(v), v);
  // Dropped verbs (held 2026-12-12): check/uncheck (click the box), type (enter with no target).
  for (const w of ['check', 'uncheck', 'type', 'go to', 'visit', 'choose', 'upload', 'move to'])
    assert.ok(!PHRASES.some((p) => 'words' in p && (p.words as string[]).includes(w)), w);
  for (const s of [
    'go' + ' to "/x"',
    'check' + ' the "A" Checkbox',
    'type' + ' "x"',
    'softly' + ' click the "A" Button',
  ])
    assert.throws(() => parseSentence(s), s);
});

test('round trip: writing a parsed example gives the example back', () => {
  for (const p of PHRASES) {
    const plan = parseSentence(p.example);
    assert.equal(writeSentence(plan.actions), p.example, p.example);
    assert.deepEqual(parseSentence(writeSentence(plan.actions)).actions, plan.actions, p.example);
  }
});

test('lossless: aliases, joiners and spelling are kept unless a phrase changes', () => {
  for (const s of [
    'navigate to "/x"',
    'click on the "Save" Button and then hover over the "Menu" Button',
    'click the "Name" Textbox, enter "a" into it, press "Enter"',
    'enter "x" in the "Name" Textbox then verify that the title is "Shop"',
    "enter 'then, and' into the 'Name' Textbox",
  ]) {
    const p = parseSentence(s);
    assert.equal(writeSentence(p.actions, p.raw, p.actions), s, s);
  }
  const p = parseSentence('navigate to "/x", then click on the "Save" Button');
  const edited = structuredClone(p.actions);
  edited[1] = { ...edited[1], verb: 'dblclick' };
  assert.equal(
    writeSentence(edited, p.raw, p.actions),
    'navigate to "/x", then double click the "Save" Button',
  );
});

test('quoted values with "then" and commas survive the phrase rows', () => {
  const s = 'enter "a, then b" into the "Name" Textbox, then click the "Save" Button';
  assert.equal(joinPhrases(parseSentence(s).phrases), s);
});

test('new forms: checks, negation, comparisons, counts, text match modes', () => {
  const a = (s: string) => parseSentence(s).actions[0];
  assert.deepEqual(a('ensure the "Error" Text is not visible'), {
    verb: 'assert',
    check: 'ensure',
    target: a('click the "Error" Text').target,
    expect: 'visible',
    not: true,
  });
  assert.equal(a('ensure the "Panel" Button is expanded').expect, 'expanded');
  assert.equal(a('ensure the "Draft" Text does not exist').not, true);
  assert.deepEqual(a('ensure "{{n}}" is greater than 3'), {
    verb: 'assert',
    check: 'ensure',
    expect: 'compare',
    subject: '{{n}}',
    op: 'gt',
    value: '3',
    numbers: ['value'],
  });
  assert.deepEqual(a('verify "{{a}}" is not "b"'), {
    verb: 'assert',
    check: 'verify',
    expect: 'compare',
    subject: '{{a}}',
    op: 'is',
    not: true,
    value: 'b',
  });
  assert.equal(a('ensure the title does not contain "Error"').not, true);
  assert.equal(
    writeSentence(parseSentence('ensure the Rows count in the "Orders" Table is at least 2').actions),
    'ensure the Rows count in the "Orders" Table is at least 2',
  );
  assert.equal(a('ensure there is no "Error" Text').expect, 'none');
  assert.equal(a('ensure the "Total" Text ends with ".50"').op, 'ends');
  // A pattern in front of the type (locked 2026-12-12 01:45), read by the lexicon.
  assert.equal(
    writeSentence(parseSentence('click the /Order \\d+/ Link').actions),
    'click the /Order \\d+/ Link',
  );
  assert.equal((a('click every "Remove" Button').target as { every: boolean }).every, true);
  assert.equal(a('ensure the Dialog says "Saved"').expect, 'dialog');
});

test('new forms: history, tabs, dialogs, drag, typing, keys, waits, saves', () => {
  const a = (s: string) => parseSentence(s).actions[0];
  assert.equal(a('go back').verb, 'back');
  assert.equal(a('reload the page').verb, 'reload');
  assert.deepEqual(a('switch to the new Tab'), { verb: 'switch', kind: 'tab', tab: 'new' });
  assert.deepEqual(a('switch to the "Checkout" Tab'), { verb: 'switch', kind: 'tab', value: 'Checkout' });
  assert.deepEqual(a('accept the next Dialog with "Ava"'), {
    verb: 'dialog',
    dialog: 'accept',
    value: 'Ava',
  });
  assert.deepEqual(a('dismiss the next Dialog'), { verb: 'dialog', dialog: 'dismiss' });
  assert.equal(a('drag the "Card" Item to the "Done" Region').verb, 'drag');
  assert.deepEqual(a('enter "hello"'), { verb: 'type', value: 'hello' });
  assert.equal(a('press "Tab" 3 times').times, 3);
  assert.equal(a('wait up to 2 minutes for the "Report" Link').timeout, 120_000);
  assert.equal(a('wait 500 ms').ms, 500);
  assert.equal(a('wait for loading to finish').loading, true);
  assert.deepEqual(a('select "Red", "Blue" from the "Colors" Listbox').values, ['Red', 'Blue']);
  assert.equal(a('save the "Id" Text as "id" to the parent step').saveTo, 'parent');
  assert.equal(a('save the Rows count as "n"').lexValue, 'the Rows count');
  assert.deepEqual(a('open the "Notepad" App'), { verb: 'open', kind: 'app', value: 'Notepad' });
  assert.deepEqual(a('run "checkout.pay"'), { verb: 'run', value: 'checkout.pay' });
});

test('leading context and the bare comma', () => {
  const p = parseSentence(
    'in the "Orders" Table, click the 2nd "View" Link, then ensure the "Open" Text is visible',
  );
  assert.deepEqual(
    p.actions.map((x) => x.verb),
    ['context', 'click', 'assert'],
  );
  assert.throws(() => parseSentence('in the "Orders" Table'), /no phrase follows/);
  assert.deepEqual(splitPhrases('select "a", "b" from the "X" Listbox, click the "Go" Button'), [
    'select "a", "b" from the "X" Listbox',
    'click the "Go" Button',
  ]);
});

test('actors: subjects, agreement, unknown names, clashes', () => {
  registerActorName('Alice');
  registerActorName('Support Agent', 'support');
  const a = (s: string) => parseSentence(s).actions[0];
  // Dan, 2026-12-02: the keyword User names an actor; the name is the capitalized words after it.
  assert.deepEqual(a('User Alice clicks the "Save" Button'), {
    actor: 'Alice',
    ...a('click the "Save" Button'),
  });
  assert.equal(a('User Support Agent presses "Enter"').actor, 'Support Agent');
  assert.equal(a('User Alice verifies the title is "Shop"').check, 'verify');
  assert.equal(a('User Alice goes back').verb, 'back');
  assert.equal(a('I click the "Save" Button').actor, 'I');
  assert.equal(a('User clicks the "Save" Button').actor, 'User', 'a plain User is the default actor');
  assert.equal(a('User Alice click the "Save" Button').actor, 'Alice', 'non-agreeing form is read too');
  const p = parseSentence(
    'User Alice clicks the "Send" Button, then User Support Agent ensures the "New" Text is visible',
  );
  assert.deepEqual(
    p.actions.map((x) => x.actor),
    ['Alice', 'Support Agent'],
  );
  assert.equal(writeAction(p.actions[0]), 'User Alice clicks the "Send" Button');
  assert.equal(writeAction({ ...p.actions[0], actor: 'I' }), 'I click the "Send" Button');
  assert.equal(writeAction({ ...p.actions[0], actor: 'User' }), 'User clicks the "Send" Button');
  // Users are data: an unknown name parses (it may be in data/users/), and fails when it runs.
  assert.equal(a('User Alicia clicks the "Save" Button').actor, 'Alicia');
  // Without the keyword, a capitalized first word is not an actor: the old form says how to write it.
  assert.throws(() => parseSentence('Alice clicks the "Save" Button'), /write "User Alice clicks/);
  assert.throws(() => registerActorName('Click'), /keyword/);
  assert.throws(() => registerActorName('User'), /keyword/);
  assert.equal(agree('double click'), 'double clicks');
  assert.equal(agree('verify'), 'verifies');
  assert.equal(agree('press'), 'presses');
  assert.equal(agree('go back'), 'goes back');
});

test('a project sentence that also matches a built-in step is an error unless it overrides', () => {
  registerSentence('mine', /click the "Special" Button/);
  assert.throws(() => parseSentence('click the "Special" Button'), /matches both/);
  registerSentence('mine2', /hover over the "Special" Button/, { override: true });
  assert.equal(parseSentence('hover over the "Special" Button').actions[0].verb, 'custom');
});

test('a project sentence that reads like "Word verbs ..." is not an unknown actor', () => {
  registerSentence('cart', /Cart totals "(.+)"/);
  const a = parseSentence('Cart totals "12"').actions[0];
  assert.equal(a.verb, 'custom');
  assert.deepEqual(a.args, ['12']);
  assert.equal(parseSentence('User Alicia clicks the "Save" Button').actions[0].actor, 'Alicia');
});

test('quoted values keep backslashes that do not escape a quote', () => {
  const a = parseSentence('enter "C:\\\\temp\\\\a.txt and \\\\d+ and \\"q\\"" into the "Path" Textbox')
    .actions[0];
  assert.equal(a.value, 'C:\\temp\\a.txt and \\d+ and "q"');
  const b = parseSentence('enter "a\\nb" into the "Path" Textbox').actions[0];
  assert.equal(b.value, 'a\\nb');
});

test('" _ " separates two phrases wherever they would run together, and is written back as typed', () => {
  const p = parseSentence('click the "Save" Button _ ensure the "Saved" Text is visible');
  assert.deepEqual(
    p.actions.map((a) => a.verb),
    ['click', 'assert'],
  );
  assert.equal(
    writeSentence(p.actions, p.raw, p.actions),
    'click the "Save" Button _ ensure the "Saved" Text is visible',
  );
  // Inside quotes an underscore is text.
  assert.equal(parseSentence('enter "a _ b" into the "Name" Textbox').actions[0].value, 'a _ b');
  // A blank template value cannot become a separator: values resolve after the split.
  assert.equal(parseSentence('enter "{{x}}" into the "Name" Textbox').actions.length, 1);
});

test("the schema has help for every action and every one of PlayBlocks' $ functions", async () => {
  const { schema } = await import('./grammar.ts');
  const { FUNCTION_HELP, queryFunctionNames } = await import('../template/index.ts');
  for (const v of schema().verbs) assert.ok(v.help, `no help for ${v.verb}`);
  for (const f of queryFunctionNames()) assert.ok(FUNCTION_HELP[f], `no help for $${f}`);
});

test('get reads what to collect, where from, and the key; a bare save as saves "it"', () => {
  const g = parseSentence(
    'get "ref" matching "R-\\\\d+", the "caseId" pattern from "{{email}}" as "all" to the test',
  ).actions[0];
  assert.equal(g.verb, 'get');
  assert.deepEqual(g.get?.items, [{ match: 'ref', pattern: 'R-\\d+' }, { match: 'caseId' }]);
  assert.deepEqual(g.get?.from, { value: '{{email}}' });
  assert.equal(g.saveAs, 'all');
  assert.equal(g.saveTo, 'test');
  const el = parseSentence('get every Row as "rows"').actions[0];
  assert.equal(el.get?.items.length, 0);
  assert.ok(el.get?.from?.target);
  assert.throws(() => parseSentence('get the thing from "{{x}}"'), /cannot read what to get/);
  const s = parseSentence('click the "Save" Button, then save as "btn"').actions[1];
  assert.equal(s.fromIt, true);
  assert.equal(writeSentence([s]), 'save as "btn"');
  assert.equal(parseSentence('save it as "x"').actions[0].fromIt, true);
});

test('inline ifs: if, else if and else split the rest of the sentence (Dan, 2026-12-03)', () => {
  const p = parseSentence(
    'click the "Menu" Button, if the "Plan" Text is "Pro", click the "Upgrade" Link, else click the "Buy" Button',
  );
  assert.deepEqual(
    p.actions.map((a) => a.verb),
    ['click', 'if', 'click', 'else', 'click'],
  );
  assert.equal(p.actions[1].cond?.verb, 'assert');
  const v = parseSentence('if {{x}} has no value, save "1" as "x"');
  assert.equal(v.actions[0].truth, 'novalue');
  assert.equal(v.actions[0].value, '{{x}}');
  assert.throws(() => parseSentence('else click the "A" Button'), /no "if" before it/);
  assert.throws(
    () => parseSentence('if {{a}}, click the "A" Button, if {{b}}, click the "B" Button'),
    /one "if"/,
  );
  assert.throws(() => parseSentence('click the "A" Button, if {{a}}'), /no phrase after it/);
});

test('combined pills and waits that end on time (Dan, 2026-12-03)', () => {
  const or = parseSentence('click the "Accept" Button or the "OK" Button').actions[0];
  assert.equal((or.target as { list?: { quantifier: string; joined: string } }).list?.quantifier, 'any');
  const and = parseSentence('click the "A" Checkbox and the "B" Checkbox').actions[0];
  assert.equal((and.target as { list?: { joined: string; items: unknown[] } }).list?.items.length, 2);
  assert.throws(
    () => parseSentence('click the "A" Button or the "B" Button and the "C" Button'),
    /mixes "or" and "and"/,
  );
  const w = parseSentence('wait for the "Done" Text or the "Error" Text or 20 seconds').actions[0];
  assert.equal(w.orTime, true);
  assert.equal(w.timeout, 20_000);
  assert.equal((w.target as { list?: { items: unknown[] } }).list?.items.length, 2);
  const l = parseSentence('wait for loading to finish or 5 seconds').actions[0];
  assert.deepEqual([l.loading, l.orTime, l.timeout], [true, true, 5000]);
  // "and" before a verb still starts a new phrase.
  assert.equal(parseSentence('click the "A" Button and click the "B" Button').actions.length, 2);
});

test('run: a quoted {{reference}} after "with" is the map; plain text names a set of defaults', () => {
  const a = parseSentence('run "Sign in" with "{{users.admin}}"').actions[0];
  assert.equal(a.input, '{{users.admin}}');
  assert.equal(a.set, undefined);
  const b = parseSentence('run "Sign in" with {{({"name": "Ada"})}} using the "admin" profile').actions[0];
  assert.equal(b.set, 'admin');
  assert.equal(b.input, '{{({"name": "Ada"})}}');
});

test('a comma ends a phrase and the verb carries over; a missing comma is an error (Dan, 2026-12-03)', () => {
  const p = parseSentence('ensure the "Terms" Checkbox is checked, the "Pay" Button is enabled');
  assert.deepEqual(
    p.actions.map((a) => [a.verb, a.check, a.expect]),
    [
      ['assert', 'ensure', 'checked'],
      ['assert', 'ensure', 'enabled'],
    ],
  );
  assert.deepEqual(
    parseSentence('User Alice clicks the "A" Button, the "B" Button').actions.map((a) => [a.verb, a.actor]),
    [
      ['click', 'Alice'],
      ['click', 'Alice'],
    ],
  );
  assert.throws(
    () => parseSentence('ensure the "Terms" Checkbox is checked and the "Pay" Button is enabled'),
    /a comma separates them/,
  );
  // Commas inside parentheses and quotes stay where they are.
  assert.equal(parseSentence('ensure all of (the "A" Button, the "B" Button) are visible').actions.length, 1);
  assert.equal(parseSentence('enter "a, the b" into the "Name" Textbox').actions.length, 1);
});

test('tense and the time window on checks read and write back (2026-12-04)', () => {
  for (const s of [
    'ensure the "Saved" Text was visible',
    'ensure the "Saved" Text was not visible in the last 5 seconds',
    'ensure the "Saved" Text has appeared',
    'ensure the "Saved" Text has not appeared in the last 2 minutes',
    'ensure the "Status" Text has become "Done"',
    'ensure the "Name" Textbox was "Ada"',
    'verify the "Cart" Region did not contain "pen"',
    'ensure the "Cart" Region contained "pen"',
  ])
    assert.equal(writeSentence(parseSentence(s).actions), s);
  assert.throws(
    () => parseSentence('ensure "{{a}}" is "b" in the last 5 seconds'),
    /a time window goes with a past or new check/,
  );
});

test('colons and periods (2026-12-04): a colon after a context phrase, at the end too; a stray period is left out', () => {
  const p = parseSentence('in the "Orders" Table: click the "View" Button');
  assert.deepEqual(p.raw.joins, [': ']);
  assert.equal(p.actions[0].verb, 'context');
  assert.equal(parseSentence('in the "Orders" Table:').colon, true);
  assert.equal(writeSentence(parseSentence('click the "Save" Button.').actions), 'click the "Save" Button');
  assert.throws(() => parseSentence('run "Checkout":'), /takes no colon/);
  // Two at the end: said plainly (R12-10).
  assert.throws(
    () => parseSentence('click the "Save" Button..'),
    /can end in one period; remove the extra "\.\."/,
  );
  assert.throws(
    () => parseSentence('in the "Orders" Table'),
    (e: Error & { possibleCause?: string }) =>
      /the colon that makes it the context of nested steps is missing/.test(e.possibleCause ?? ''),
  );
});

test('"is fully resolved" reads and writes back, as a check and as a condition', () => {
  const back = (s: string) => parseSentence(s).actions.map(writeAction).join(', ');
  assert.equal(back('ensure "Hi {{x}}" is fully resolved'), 'ensure "Hi {{x}}" is fully resolved');
  assert.equal(back('verify "{{m}}" is not fully resolved'), 'verify "{{m}}" is not fully resolved');
  assert.match(
    back('if "{{m}}" is fully resolved, click the "A" Button'),
    /^if \{\{m\}\} is fully resolved, click/,
  );
});

test('under the hood: attributes, page queries and named selectors are flagged (call 19)', () => {
  const hood = (s: string) => underTheHood(parseSentence(s).actions[0]);
  assert.equal(hood('ensure the "Name" Textbox has the value attribute "Ada"'), 'the value attribute');
  assert.equal(
    hood('click the Button where the query is "css=[data-id=x]"'),
    'the page query "css=[data-id=x]"',
  );
  assert.equal(hood('click the @save'), 'the named selector @save');
  assert.equal(hood('click the "Save" Button'), undefined);
  assert.equal(hood('ensure the "Name" Textbox is "Ada"'), undefined);
  const m = parseSentence('ensure the "Email" Textbox has an error "required"').actions[0];
  assert.equal(m.expect, 'marker');
  assert.equal(m.marker, 'error');
  assert.equal(m.value, 'required');
  assert.equal(parseSentence('ensure the "Email" Textbox has no warning').actions[0].not, true);
});
