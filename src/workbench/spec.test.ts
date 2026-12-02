import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { type Block, emitSpec, parseSpec, splitStatements } from './index.ts';

const fixture = readFileSync(join(import.meta.dirname, 'fixtures', 'shop.spec.ts'), 'utf8');
const find = (bs: Block[], pred: (b: Block) => boolean): Block | undefined => {
  for (const b of bs) {
    if (pred(b)) return b;
    const inner =
      ('body' in b ? find(b.body, pred) : undefined) ??
      (b.kind === 'if' && b.else ? find(b.else, pred) : undefined);
    if (inner) return inner;
  }
  return undefined;
};

test('a spec opens as blocks and saves back byte for byte', () => {
  const m = parseSpec(fixture);
  assert.equal(emitSpec(m), fixture);
  const kinds = (bs: Block[]): string[] =>
    bs.flatMap((b) => [
      b.kind,
      ...('body' in b ? kinds(b.body) : []),
      ...(b.kind === 'if' && b.else ? kinds(b.else) : []),
    ]);
  assert.deepEqual(
    new Set(kinds(m.blocks)),
    new Set(['code', 'component', 'step', 'data', 'describe', 'test', 'loop', 'if', 'group']),
  );
});

test('JSON round trip through the wire format keeps exactness', () => {
  const m = JSON.parse(JSON.stringify(parseSpec(fixture)));
  assert.equal(emitSpec(m), fixture);
});

test('editing one step rewrites only that step', () => {
  const m = parseSpec(fixture);
  const add = find(m.blocks, (b) => b.kind === 'step' && b.sentence === 'click the "Add" Button') as Extract<
    Block,
    { kind: 'step' }
  >;
  add.sentence = 'click the "Add to cart" Button';
  const out = emitSpec(m);
  assert.ok(out.includes(`    await pb('click the "Add to cart" Button');`));
  assert.equal(
    out.replace(`await pb('click the "Add to cart" Button');`, `await pb("click the \\"Add\\" Button");`),
    fixture,
  );
});

test('adding, removing, and editing containers', () => {
  const m = parseSpec(fixture);
  const t = find(m.blocks, (b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  t.body.push({ kind: 'step', sentence: 'verify the "Thanks" Heading' });
  t.body = t.body.filter((b) => !(b.kind === 'code' && b.code.startsWith('const weird')));
  const g = find(m.blocks, (b) => b.kind === 'group') as Extract<Block, { kind: 'group' }>;
  g.title = 'Pay now';
  g.box = true;
  const out = emitSpec(m);
  assert.ok(out.includes('\n    await pb(\'verify the "Thanks" Heading\');\n  });'));
  assert.ok(!out.includes('const weird'));
  assert.ok(out.includes("await step('Pay now', async () => {"));
  assert.ok(out.includes('}, { box: true });'));
  assert.equal(emitSpec(parseSpec(out)), out, 'stable after a second round trip');
});

test('new blocks are written in the predictable shape', () => {
  const out = emitSpec({
    blocks: [
      { kind: 'code', code: "import { test, pb } from 'playblocks';" },
      {
        kind: 'test',
        title: "it's new",
        fixtures: '{ page }',
        body: [
          { kind: 'data', name: 'user', format: 'json', text: '{"name":"Ava"}' },
          {
            kind: 'loop',
            keyword: 'for',
            head_: 'const n of [1, 2]',
            body: [{ kind: 'step', sentence: 'click the "Plus" Button' }],
          },
          {
            kind: 'if',
            cond: 'flag',
            body: [{ kind: 'code', code: 'a();' }],
            else: [{ kind: 'code', code: 'b();' }],
          },
          { kind: 'step', sentence: 'save the "Total" Text as "total"', saveAs: 'total' },
        ],
      },
    ],
    trailer: '\n',
  });
  assert.equal(
    out,
    `import { test, pb } from 'playblocks';
test('it\\'s new', async ({ page }) => {
  const user = {
    "name": "Ava"
  };
  for (const n of [1, 2]) {
    await pb('click the "Plus" Button');
  }
  if (flag) {
    a();
  } else {
    b();
  }
  const total = await pb('save the "Total" Text as "total"');
});
`,
  );
  const back = parseSpec(out);
  assert.equal(emitSpec(back), out);
});

test('unknown code is kept exactly, including odd formatting', () => {
  const src = `const x = foo(
  1,
  2) // trailing
;label: for (;;) { break label }
class A { m() { return \`\${1}}\` } }
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  assert.ok(m.blocks.every((b) => b.kind === 'code' || b.kind === 'loop'));
  assert.ok(splitStatements('a\n.b()\nc()').stmts.length === 2);
});
