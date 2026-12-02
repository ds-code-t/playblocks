import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { joinPhrases, PHRASES, parseSentence, registerSentence, splitPhrases } from './index.ts';

const one = (s: string) => {
  const p = parseSentence(s);
  assert.equal(p.actions.length, 1, s);
  return p.actions[0];
};

test('vocabulary parses into actions', () => {
  assert.deepEqual(one('navigate to "{{baseUrl}}/shop"'), { verb: 'navigate', value: '{{baseUrl}}/shop' });
  assert.equal(one('go to "/x"').verb, 'navigate');
  assert.equal(one('click the 2nd "Save" Button').verb, 'click');
  assert.equal(one('double click the "Row" Cell').verb, 'dblclick');
  assert.equal(one('right-click the "File" Link').verb, 'rightclick');
  assert.equal(one('hover over the "Menu" Button').verb, 'hover');
  assert.deepEqual(one('enter "Ava" into the "Name" Textbox').value, 'Ava');
  assert.equal(one('overwrite the "Name" Textbox with "Bo"').verb, 'overwrite');
  assert.equal(one('clear the "Name" Textbox').verb, 'clear');
  assert.equal(one('select "Blue" from the "Color" Dropdown').value, 'Blue');
  assert.equal(one('check the "Terms" Checkbox').verb, 'check');
  assert.equal(one('uncheck the "News" Checkbox').verb, 'uncheck');
  assert.deepEqual(one('press "Enter"'), { verb: 'press', value: 'Enter' });
  assert.equal((one('press "Tab" on the "Name" Textbox').target as { text: string }).text, 'Name');
  assert.deepEqual(one('scroll down by 300'), { verb: 'scroll', direction: 'down', amount: 300 });
  assert.equal(one('scroll to the "Footer" Text').verb, 'scroll');
  assert.equal(one('attach "a.txt" to the "Upload" Button').value, 'a.txt');
  assert.deepEqual(one('wait 1.5 seconds'), { verb: 'wait', ms: 1500 });
  assert.equal(one('wait for the "Done" Text to disappear').gone, true);
  assert.deepEqual(one('ensure the "Saved" Text is visible'), {
    verb: 'assert',
    check: 'ensure',
    target: { exact: true, states: [], context: [], text: 'Saved', category: 'Text' },
    expect: 'visible',
  });
  assert.equal(one('verify the "Total" Text has text "$5"').check, 'verify');
  assert.equal(one('ensure the "Name" Textbox has value "Ava"').expect, 'value');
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
  assert.throws(() => parseSentence('click the "x" Gizmo'), /unknown element category/);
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
    assert.equal(plan.actions.length, 1, p.example);
    const v = plan.actions[0].verb;
    assert.equal(v, p.verb, `${p.example}: ${v}`);
  }
  const verbs = new Set(PHRASES.map((p) => p.verb));
  for (const v of [
    'navigate',
    'click',
    'enter',
    'select',
    'check',
    'press',
    'scroll',
    'attach',
    'wait',
    'assert',
    'save',
  ])
    assert.ok(verbs.has(v), v);
});
