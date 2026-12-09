// Batch 16 and 17 (G162 to G166): lazy resolution, everything resolves, cycles, tagged literals,
// expressions with sealed operands and familiar operators, truthiness.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data, withScope } from '../data/index.ts';
import {
  asMask,
  asRaw,
  displayTagged,
  forUse,
  maskText,
  onFill,
  onResolve,
  onTemplateNote,
  registerName,
  resolve,
  resolveRaw,
  rewriteOperators,
  setResolveDepthLimit,
  taggedSpans,
  truthy,
  unmask,
  wrapTag,
} from './index.ts';

test('G162: a root name is looked up only when the expression reaches it', () => {
  let looked = 0;
  registerName('pbLazyProbe', () => {
    looked++;
    return 5;
  });
  assert.equal(resolve('{{(true ? 1 : pbLazyProbe)}}'), 1);
  assert.equal(looked, 0, 'a branch never reached is never looked up');
  assert.equal(resolve('{{(false and pbLazyProbe > 1)}}'), false);
  assert.equal(looked, 0, 'and short-circuits');
  assert.equal(resolve('{{(true or pbLazyProbe)}}'), true);
  assert.equal(looked, 0, 'or short-circuits');
  assert.equal(resolve('{{(false ? 1 : pbLazyProbe)}}'), 5);
  assert.equal(looked, 1);
  // Read twice in one expression: looked up once.
  assert.equal(resolve('{{(pbLazyProbe + pbLazyProbe)}}'), 10);
  assert.equal(looked, 2);
});

test("G166: a sealed '{{x}}' operand resolves only when JSONata reaches it, as one value", () => {
  let looked = 0;
  registerName('pbSealProbe', () => {
    looked++;
    return 'a + b';
  });
  assert.equal(resolve("{{(false and '{{pbSealProbe}}' = 'x')}}"), false);
  assert.equal(looked, 0);
  // Its value is one operand, never syntax: text with operators stays text.
  assert.equal(resolve("{{('{{pbSealProbe}}' & '!')}}"), 'a + b!');
  assert.equal(looked, 1);
  // Its type is kept (a number stays a number).
  assert.equal(resolve("{{('{{n}}' + 1)}}", { values: { n: 41 } }), 42);
  // Reached and missing: no value, false, with a note (not an error).
  const notes: string[] = [];
  onTemplateNote((n) => notes.push(n.kind));
  assert.equal(resolve("{{$truthy('{{pbNoSuchName}}')}}"), false);
  assert.ok(notes.includes('unresolved'));
});

test('G166: a bare {{x}} in an expression is spliced as text; the splice must be self-contained', () => {
  assert.equal(resolve('{{(2 {{op}} 3)}}', { values: { op: '*' } }), 6);
  assert.equal(resolve('{{(a {{cmp}} b)}}', { values: { cmp: '<', a: 1, b: 2 } }), true);
  assert.throws(() => resolve('{{(1 + {{bad}})}}', { values: { bad: '(2' } }), /does not close/);
  // A reference inside a double-quoted string fills the string, escaped.
  assert.equal(resolve('{{("Hi " & "{{who}}")}}', { values: { who: 'A "B"' } }), 'Hi A "B"');
});

test('G166: && || and ?? are rewritten on tokens, never inside quoted text', () => {
  assert.equal(rewriteOperators('(a && b || c)'), '(a and b or c)');
  assert.equal(rewriteOperators('("x && y" & z)'), '("x && y" & z)');
  assert.equal(rewriteOperators('(a ?? 0)'), '($default(a, 0))');
  assert.equal(rewriteOperators('(a ?? b ?? 1)'), '($default($default(a, b), 1))');
  assert.equal(
    rewriteOperators('($f(a ?? 1, b) ? x ?? 2 : 3)'),
    '($f($default(a, 1), b) ? $default(x, 2) : 3)',
  );
  assert.equal(rewriteOperators('($y := a ?? 2; $y)'), '($y := $default(a, 2); $y)');
  assert.equal(resolve('{{(t && f)}}', { values: { t: true, f: false } }), false);
  assert.equal(resolve('{{(f || t)}}', { values: { t: true, f: false } }), true);
  assert.equal(resolve("{{('{{pbMissing1}}' ?? 7)}}"), 7);
  // ?? replaces only a missing value: a real 0, empty string or false stays.
  assert.equal(resolve("{{('{{z}}' ?? 7)}}", { values: { z: 0 } }), 0);
  assert.equal(resolve("{{('{{z}}' ?? 7)}}", { values: { z: '' } }), '');
  assert.equal(resolve("{{('{{z}}' ?? 7)}}", { values: { z: false } }), false);
});

test('G166: ?? evaluates its left side once ($default, never $exists(x) ? x : 0)', () => {
  let n = 0;
  registerName('pbOnceProbe', () => {
    n++;
    return 3;
  });
  assert.equal(resolve("{{('{{pbOnceProbe}}' ?? 0)}}"), 3);
  assert.equal(n, 1);
});

test('G166: every resolution is traced in order, expressions before and after preparing', () => {
  const events: { ref: string; order?: number; expression?: unknown }[] = [];
  onResolve((e) => events.push(e));
  const fills: { before: string; after: unknown; order: string[] }[] = [];
  onFill((e) => fills.push(e));
  resolve("{{(a ?? 1)}} and {{('{{b}}' & c)}}", { values: { a: 2, b: 'x', c: 'y' } });
  const exp = events.find((e) => e.expression);
  assert.ok(exp, 'an expression event carries its before and after');
  const last = fills.at(-1)!;
  assert.equal(last.before, "{{(a ?? 1)}} and {{('{{b}}' & c)}}");
  assert.equal(last.after, '2 and xy');
  assert.deepEqual(last.order, ['(a ?? 1)', "('{{b}}' & c)", 'b']);
});

test('G163: a value saved during the run that holds a reference resolves it when read', async () => {
  await withScope('test', 'pb-g163', async () => {
    data.set('greeting', 'Hi {{who}}');
    data.set('who', 'Ada');
    assert.equal(resolve('{{greeting}}'), 'Hi Ada');
    // Chains are followed.
    data.set('a1', '{{a2}}');
    data.set('a2', '{{a3}}');
    data.set('a3', 'end');
    assert.equal(resolve('{{a1}}'), 'end');
    // Inside lists and objects, only the part read resolves.
    data.set('rec', { name: '{{who}}', other: '{{pbNeverRead}}' });
    assert.equal(resolve('{{rec.name}}'), 'Ada');
    assert.equal(resolve('{{(rec.name & "!")}}'), 'Ada!');
    // A cycle is a hard error naming it.
    data.set('c1', '{{c2}}');
    data.set('c2', '{{c1}}');
    assert.throws(() => resolve('{{c1}}'), /reference loop: \{\{c1\}\} -> \{\{c2\}\} -> \{\{c1\}\}/);
    // A depth limit backs it up for chains that grow without repeating.
    setResolveDepthLimit(3);
    try {
      data.set('d1', '{{d2}}');
      data.set('d2', '{{d3}}');
      data.set('d3', '{{d4}}');
      data.set('d4', 'x');
      assert.throws(() => resolve('{{d1}}'), /deeper than 3/);
    } finally {
      setResolveDepthLimit(50);
    }
  });
});

test('G164: tagged literals: fence-length closing, nothing inside resolves, the wrapper kept', () => {
  assert.deepEqual(
    taggedSpans('a [~raw: {{x}}~] b').map((s) => [s.tag, s.text]),
    [['raw', '{{x}}']],
  );
  // Text holding ~] uses more tildes; no escaping.
  assert.deepEqual(
    taggedSpans('[~~raw: a~]b~~]').map((s) => s.text),
    ['a~]b'],
  );
  assert.equal(wrapTag('raw', 'x ~] y'), '[~~raw: x ~] y~~]');
  // An opening with no closing is plain text.
  assert.deepEqual(taggedSpans('[~raw: open'), []);
  // Nothing inside resolves; the wrapper stays while the value is combined.
  const v = resolve('Path [~raw: C:\\{{dir}}~] and {{x}}', { values: { x: 1, dir: 'no' } });
  assert.equal(v, 'Path [~raw: C:\\{{dir}}~] and 1');
  // It comes off when an action uses the value.
  assert.equal(forUse(v), 'Path C:\\{{dir}} and 1');
  assert.deepEqual(forUse({ a: ['[~raw: x~]'] }), { a: ['x'] });
  // A log shows a raw span as written.
  assert.equal(displayTagged('[~raw: {{x}}~]'), '[~raw: {{x}}~]');
});

test('G164: a masked span keeps only its key; logs never show the text; actions get it', () => {
  const v = resolve('pw [~mask: Hunter-77~]') as string;
  assert.match(v, /^pw \[~mask: pbm-[a-z0-9]+-[a-f0-9]{8}~\]$/);
  assert.ok(!v.includes('Hunter-77'));
  assert.equal(forUse(v), 'pw Hunter-77');
  // The text is in the mask map: a log of it anywhere shows the mask.
  assert.equal(maskText('typed Hunter-77'), 'typed ******');
  // An unsealed span shows as dots in a log.
  assert.equal(displayTagged('[~mask: abc~]'), '[~mask: ******~]');
});

test('G165: raw and mask as value types, with their reverses resolve and unmask', () => {
  assert.equal(asRaw('{{x}}'), '[~raw: {{x}}~]');
  assert.equal(asRaw('[~raw: y~]'), '[~raw: y~]');
  assert.equal(resolveRaw('[~raw: {{x}}~]!', { values: { x: 'go' } }), 'go!');
  const m = asMask('S3cret-pw');
  assert.match(m, /^\[~mask: pbm-/);
  assert.equal(maskText('S3cret-pw'), '******');
  const notes: { kind: string; message: string }[] = [];
  onTemplateNote((n) => notes.push(n));
  assert.equal(unmask(`x ${m}`, 'step 3'), 'x S3cret-pw');
  assert.ok(notes.some((n) => n.kind === 'unmask' && /step 3/.test(n.message)));
  // Unmasked: the text was hidden only by the tag, so it leaves the mask map.
  assert.equal(maskText('S3cret-pw'), 'S3cret-pw');
});

test('G166: truthiness, the batch 17 algorithm merged with the false-values rule', () => {
  const falsy = [
    '',
    '  ',
    'false',
    'FALSE',
    'no',
    'null',
    'nil',
    'undefined',
    'none',
    'off',
    'NaN',
    '0',
    '0.00',
    '-0',
  ];
  for (const x of falsy) assert.equal(truthy(x), false, JSON.stringify(x));
  for (const x of ['"(\'false\')"', '((no))', '[ off ]', '`none`', '{0}', "''"])
    assert.equal(truthy(x), false, x);
  for (const x of ['no no', 'Nono', 'No thanks', '100', '(no', 'yes', 'true', 'x', '"a" "b"'])
    assert.equal(truthy(x), true, x);
  assert.equal(truthy(null), false);
  assert.equal(truthy(undefined), false);
  assert.equal(truthy(0), false);
  assert.equal(truthy([]), false);
  assert.equal(truthy({}), false);
  assert.equal(truthy([0]), true);
  assert.equal(truthy(1), true);
});

test('G164: a save keeps only the mask key; a service request leaves with the wrapper off', async () => {
  await withScope('test', 'pb-g164-save', async () => {
    data.set('pw', 'is [~mask: Zebra-991~]');
    const stored = String(data.get('pw'));
    assert.ok(!stored.includes('Zebra-991'));
    assert.equal(forUse(resolve('{{pw}}')), 'is Zebra-991');
  });
  const { resolveRequest } = await import('../calls/call.ts');
  const req = resolveRequest(
    { url: 'http://x/[~raw: {{id}}~]', body: { pw: '[~mask: Q-77-z~]' } } as never,
    {},
  );
  assert.equal((req as { url: string }).url, 'http://x/{{id}}');
  assert.deepEqual((req as { body: unknown }).body, { pw: 'Q-77-z' });
});
