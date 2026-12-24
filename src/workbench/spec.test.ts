import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Inputs } from '../data/index.ts';
import type { Envelope } from '../registry/index.ts';
import { type Block, emitSpec, importedFlows, parkedLines, parseSpec, splitStatements } from './index.ts';
import { isInside } from './ops.ts';
import { profilesAt, stepLists, twiceNamed } from './spec.ts';
import { packageNames } from './structures.ts';
import { yaml } from '../data/index.ts';
import { parseSentence, savePlaces } from '../steps/index.ts';

const fixture = readFileSync(join(import.meta.dirname, 'fixtures', 'shop.spec.ts'), 'utf8');
const find = (bs: Block[], pred: (b: Block) => boolean): Block | undefined => {
  for (const b of bs) {
    if (pred(b)) return b;
    const inner =
      ('body' in b ? find(b.body ?? [], pred) : undefined) ??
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
      ...('body' in b ? kinds(b.body ?? []) : []),
      ...(b.kind === 'if' && b.else ? kinds(b.else) : []),
    ]);
  assert.deepEqual(
    new Set(kinds(m.blocks)),
    new Set(['call', 'code', 'flow', 'step', 'data', 'describe', 'test', 'loop', 'if', 'group']),
  );
});

test("a block made again with its keys in another order is still the file's own text", () => {
  // The Workbench's blocks give a block back with its keys in their own order: that marks no test
  // unsaved, and a save keeps a repeat's table and its comment.
  const m = parseSpec(fixture);
  const shuffle = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(shuffle)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .reverse()
              .map((k) => [k, shuffle((v as Record<string, unknown>)[k])]),
          )
        : v;
  assert.equal(emitSpec(shuffle(m) as typeof m), fixture);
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
          { kind: 'step', sentence: `ensure the "Name" Textbox's label is "Name"` },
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
  await pb(\`ensure the "Name" Textbox's label is "Name"\`);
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

test('spec files must be in the project, not in a sibling folder that shares its name', async (t) => {
  const base = tempDir(t, 'pb-wb-');
  const proj = join(base, 'shop');
  mkdirSync(proj);
  writeFileSync(join(proj, 'a.spec.ts'), fixture);
  mkdirSync(join(base, 'shop-other'));
  writeFileSync(join(base, 'shop-other', 'b.spec.ts'), fixture);
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: proj, env: {} });
  assert.ok((await cli('spec', 'open', 'a.spec.ts')).ok);
  mkdirSync(join(proj, 'tests', 'sub'), { recursive: true });
  writeFileSync(join(proj, 'tests', 'sub', 'c.spec.ts'), fixture);
  // Listed with `/` on every OS, and the listed name opens.
  assert.deepEqual((await cli('spec', 'list')).items, ['a.spec.ts', 'tests/sub/c.spec.ts']);
  assert.ok((await cli('spec', 'open', 'tests/sub/c.spec.ts')).ok);
  for (const f of [
    '../shop-other/b.spec.ts',
    join(base, 'shop-other', 'b.spec.ts'),
    '../shop/../shop-other/b.spec.ts',
  ]) {
    const r = await cli('spec', 'open', f);
    assert.equal(r.err?.code, 'E_INPUT', f);
  }
  assert.ok(isInside(proj, join(proj, 'sub', 'c.spec.ts')));
  assert.ok(isInside(proj, proj));
  assert.ok(!isInside(proj, join(base, 'shop-other')));
  assert.ok(!isInside(proj, base));
});

test('calls to flows become flow-call blocks and round-trip', () => {
  const src = `import { test, flow, pb } from 'playblocks';
import { login as signIn } from './flows.ts';

const checkout = flow('Checkout', async (page, item) => {
  await pb('click the "Pay" Button');
});

test('buy', async ({ page }) => {
  await signIn(page, 'ava');
  const order = await checkout(page, { sku: 'A-1' });
  await other(page);
});
`;
  const model = parseSpec(src, { flows: ['signIn'] });
  const body = (model.blocks.find((b) => b.kind === 'test') as { body: { kind: string }[] }).body;
  assert.deepEqual(
    body.map((b) => b.kind),
    ['call', 'call', 'code'],
  );
  assert.deepEqual(
    { ...body[1], raw: undefined, sig: undefined },
    {
      kind: 'call',
      name: 'checkout',
      args: "page, { sku: 'A-1' }",
      saveAs: 'order',
      raw: undefined,
      sig: undefined,
    },
  );
  assert.equal(emitSpec(model), src, 'unchanged blocks are kept byte for byte');
  (body[0] as unknown as { args: string }).args = "page, 'bo'";
  assert.ok(emitSpec(model).includes("\n  await signIn(page, 'bo');\n"));
  // Without the imported name, that call stays code.
  const plain = parseSpec(src);
  const tb = (plain.blocks.find((b) => b.kind === 'test') as { body: { kind: string }[] }).body;
  assert.deepEqual(
    tb.map((b) => b.kind),
    ['code', 'call', 'code'],
  );
});

test("a flow's options stand before its steps or after them, and are written before them once edited", () => {
  const head = "import { flow, pb } from 'playblocks';\n\n";
  const first = `${head}const pay = flow('Pay', { inputs: { id: { kind: 'text' } }, sets: { a: { id: '1' } } }, async () => {
  await pb('click the "Pay" Button');
});
`;
  const last = `${head}const pay = flow('Pay', async () => {
  await pb('click the "Pay" Button');
}, { inputs: { id: { kind: 'text' } }, sets: { a: { id: '1' } } });
`;
  for (const src of [first, last]) {
    const model = parseSpec(src);
    const flow = model.blocks.find((b) => b.kind === 'flow') as Extract<Block, { kind: 'flow' }>;
    assert.deepEqual([flow.kind, flow.name, flow.params, flow.sets], ['flow', 'pay', '', { a: { id: '1' } }]);
    assert.equal(emitSpec(model), src, 'unchanged it is kept byte for byte');
    flow.asTest = true;
    assert.ok(emitSpec(model).endsWith(first.slice(head.length).replace('{ inputs', '{ test: true, inputs')));
  }
});

test("a flow's inputs are read from its options, and an edit changes only what it is about", () => {
  const src = `import { flow, pb } from 'playblocks';

export const pay = flow(
  'Pay',
  {
    inputs: {
      // How big.
      size: { kind: 'text', default: 'Small' }, // as sold
      buyer: { kind: 'Row', help: 'Who buys' },
    },
    box: true,
  },
  async ({ size }) => {
    await pb('log "{{size}}"');
  },
);
`;
  const open = () => {
    const model = parseSpec(src);
    const flow = model.blocks.find((b) => b.kind === 'flow') as Extract<Block, { kind: 'flow' }>;
    return { model, flow };
  };
  const { model, flow } = open();
  const { size, buyer } = flow.inputs!;
  assert.deepEqual(
    [size, buyer],
    [
      { kind: 'text', default: 'Small' },
      { kind: 'Row', help: 'Who buys' },
    ],
  );
  assert.equal(flow.params, '{ size }');
  assert.equal(emitSpec(model), src);
  /** The options as the file has them once the inputs are these. */
  const written = (inputs: typeof flow.inputs) => {
    const { model: m, flow: f } = open();
    f.inputs = inputs;
    return emitSpec(m);
  };
  // One that changes, and one that is new, on lines of their own; the rest and its comments stay.
  assert.ok(
    written({
      size: { kind: 'text', default: 'Large' },
      buyer,
      when: { kind: 'date' },
    }).includes(`    inputs: {
      // How big.
      size: { kind: 'text', default: 'Large' }, // as sold
      buyer: { kind: 'Row', help: 'Who buys' },
      when: { kind: 'date' },
    },
    box: true,`),
  );
  assert.ok(
    written({ size }).includes(
      "size: { kind: 'text', default: 'Small' }, // as sold\n    },\n    box: true,",
    ),
  );
  // The steps, and all else around the inputs, stay as they are laid out.
  assert.ok(written({ buyer }).includes("    box: true,\n  },\n  async ({ size }) => {\n    await pb('log"));
  // In front of one that stays a new one goes in there, and one in another order has them written anew.
  assert.ok(
    written({ big: { kind: 'date' }, size, buyer }).includes(
      "    inputs: {\n      big: { kind: 'date' },\n      // How big.\n      size: {",
    ),
  );
  assert.match(
    written({ buyer, size: { kind: 'text' } }),
    /inputs: \{ buyer: \{ kind: 'Row', help: 'Who buys' \}, size: \{ kind: 'text' \} \},/,
  );
  assert.ok(written(undefined).includes("  'Pay',\n  {\n    box: true,\n  },\n  async ("));
  // A flow with none gets them, before its steps.
  const bare = parseSpec("const go = flow('Go', async () => {\n  await pb('go back');\n});\n");
  (bare.blocks[0] as Extract<Block, { kind: 'flow' }>).inputs = { 'full name': { kind: 'text' } };
  assert.ok(
    emitSpec(bare).includes(
      "const go = flow('Go', { inputs: { 'full name': { kind: 'text' } } }, async () => {",
    ),
  );
});

test('an edit of one input leaves the ones beside it as they are written, with what is said of each', () => {
  const inputs = `inputs: {
      // How big.
      size: { kind: 'text', default: 'Small' }, // as sold
      n: { kind: 'number', default: 2, help: 'How many' }, // pieces
    }`;
  const src = `// Sells.
export const pay = flow('Pay', { ${inputs} }, async () => {
  await pb('log "x"'); // say it
});
`;
  /** The inputs in the file once the block's are these (`from`: the name in the file of one that has another). */
  const written = (now: Inputs, inputsFrom?: Record<string, string>, of = src) => {
    const model = parseSpec(of);
    const flow = model.blocks.find((b) => b.kind === 'flow') as Extract<Block, { kind: 'flow' }>;
    Object.assign(flow, { inputs: now, ...(inputsFrom ? { inputsFrom } : {}) });
    const out = emitSpec(model);
    assert.ok(
      out.includes('// Sells.\nexport const pay') && out.includes(`log "x"'); // say it\n});\n`),
      out,
    );
    return out;
  };
  const size = { kind: 'text', default: 'Small' };
  const n = { kind: 'number', help: 'How many', default: 2 };
  // As its block gives them, the parts of each in another order than the file has them.
  assert.equal(written({ size, n }), src);
  assert.equal(written({ big: size, n }, { big: 'size' }), src.replace('size:', 'big:'));
  assert.equal(written({ size, 'how many': n }, { 'how many': 'n' }), src.replace('n: {', "'how many': {"));
  // Two that change names with each other.
  assert.equal(
    written({ n: size, size: n }, { n: 'size', size: 'n' }),
    src.replace('size:', 'X:').replace('n: {', 'size: {').replace('X:', 'n:'),
  );
  const large = { ...size, default: 'Large' };
  assert.equal(written({ size: large, n }), src.replace('Small', 'Large'));
  assert.equal(
    written({ size, n: { ...n, help: 'Pieces', default: 3 } }),
    src.replace('default: 2', 'default: 3').replace('How many', 'Pieces'),
  );
  assert.equal(written({ size, n: { kind: 'number', help: n.help } }), src.replace(' default: 2,', ''));
  assert.equal(
    written({ size: { ...size, help: 'How big' }, n }),
    src.replace("'Small' }", "'Small', help: 'How big' }"),
  );
  // A new one goes under what is said beside the last, and one that goes takes what is said of it along.
  const more = { kind: 'text' };
  assert.equal(
    written({ size, n, more }),
    src.replace('// pieces\n', "// pieces\n      more: { kind: 'text' },\n"),
  );
  assert.equal(
    written({ n }),
    src.replace("      // How big.\n      size: { kind: 'text', default: 'Small' }, // as sold\n", ''),
  );
  assert.equal(
    written({ size, more }),
    src.replace("n: { kind: 'number', default: 2, help: 'How many' }, // pieces", "more: { kind: 'text' },"),
  );
  // On one line, with no comma behind the last, or with one.
  for (const [as, becomes] of [
    [
      "a: { kind: 'text' }, b: { kind: 'date' } /* when */",
      "a: { kind: 'text' }, b: { kind: 'date' }, /* when */ more: { kind: 'text' }",
    ],
    [
      "a: { kind: 'text' }, b: { kind: 'date' },",
      "a: { kind: 'text' }, b: { kind: 'date' }, more: { kind: 'text' },",
    ],
  ]) {
    const of = src.replace(inputs, `inputs: { ${as} }`);
    const [a, b] = [{ kind: 'text' }, { kind: 'date' }];
    assert.equal(written({ a, b, more }, undefined, of), of.replace(as, becomes));
    assert.match(written({ b }, undefined, of), /inputs: \{ b: \{ kind: 'date' \}/);
    assert.match(written({ a }, undefined, of), /inputs: \{ a: \{ kind: 'text' \},? \}/);
  }
  // A comment to the end of its line takes in nothing that is put behind it, or that is left when what stood between goes.
  const [a, b] = [{ kind: 'text' }, { kind: 'date' }];
  for (const [as, now, becomes] of [
    ['{ a: A, b: B // when\n    }', { a, b, more }, '{ a: A, b: B, // when\n      more: A\n    }'],
    ['{ // all\n      a: A, b: B }', { b }, '{ // all\n      b: B }'],
    ['{\n      a: A, // one\n      b: B }', { a }, '{\n      a: A, // one\n      }'],
    ['{\n      a: A, b: B,\n    }', { b }, '{\n      b: B,\n    }'],
    ['{\n      a: A,\n      b: B }', { a }, '{\n      a: A }'],
  ] as [string, Inputs, string][]) {
    const laid = (x: string) =>
      src.replace(
        inputs,
        `inputs: ${x.replace(/\bA\b/g, "{ kind: 'text' }").replace(/\bB\b/g, "{ kind: 'date' }")}`,
      );
    assert.equal(written(now, undefined, laid(as)), laid(becomes));
  }
});

test('an edited set of values keeps what is said around the others, and an input takes its new name to them', () => {
  const src = `flow('Pay', {
  inputs: { size: { kind: 'text' }, n: { kind: 'number' } },
  sets: {
    // What most buy.
    usual: { size: 'M', n: 1 }, // one
    // A shop's.
    bulk: {
      n: 40, // a box
      size: 'L',
    },
  },
}, async () => {
  await pb('log "x"');
});
`;
  type Flow = Extract<Block, { kind: 'flow' }>;
  const [usual, bulk] = [
    { size: 'M', n: 1 },
    { n: 40, size: 'L' },
  ];
  const written = (now: Partial<Flow>) => {
    const model = parseSpec(`const pay = ${src}`);
    Object.assign(model.blocks.find((b) => b.kind === 'flow') as Flow, now);
    return emitSpec(model).slice('const pay = '.length);
  };
  assert.equal(written({ sets: { usual, bulk } }), src);
  assert.equal(written({ sets: { usual, bulk: { ...bulk, n: 50 } } }), src.replace('40', '50'));
  assert.equal(
    written({ sets: { usual, bulk, none: {} } }),
    src.replace("size: 'L',\n    },\n", "size: 'L',\n    },\n    none: {},\n"),
  );
  assert.equal(
    written({
      inputs: { fit: { kind: 'text' }, n: { kind: 'number' } },
      inputsFrom: { fit: 'size' },
      sets: { usual: { fit: 'M', n: 1 }, bulk: { n: 40, fit: 'L' } },
    }),
    src.replaceAll('size:', 'fit:'),
  );
});

test('a flow with no inputs stays as it is written, and its first ones, or another title, change nothing around them', () => {
  const around = (head: string) => `import { flow, pb } from 'playblocks';

// The shop's.

${head}
  // First.
  await pb('log "x"'); // say it
  // Last.
});
`;
  const first = { a: { kind: 'text' } };
  /** The file once the block of its flow says this. */
  const written = (head: string, now: object) => {
    const model = parseSpec(around(head));
    Object.assign(model.blocks.find((b) => b.kind === 'flow') as object, now);
    return emitSpec(model);
  };
  const empty = "export const a = flow('A', { inputs: {} }, async () => {";
  // As its block gives it: no inputs at all.
  assert.equal(written(empty, { inputs: undefined }), around(empty));
  assert.equal(
    written(empty, { inputs: first }),
    around("export const a = flow('A', { inputs: { a: { kind: 'text' } } }, async () => {"),
  );
  for (const [head, becomes] of [
    [
      "const a = flow('A', async () => {",
      "const a = flow('A', { inputs: { a: { kind: 'text' } } }, async () => {",
    ],
    [
      "const a = flow(\n  'A',\n  async () => {",
      "const a = flow(\n  'A',\n  { inputs: { a: { kind: 'text' } } },\n  async () => {",
    ],
  ]) {
    assert.equal(written(head, { inputs: first }), around(becomes));
    // Taken off again, the call is as it was.
    assert.equal(written(becomes, { inputs: undefined }), around(head));
    assert.equal(written(head, { title: 'B' }), around(head.replace("'A'", "'B'")));
    assert.equal(
      written(head, { name: 'b', exported: true }),
      around(head.replace('const a = flow(', 'export const b = flow(')),
    );
  }
});

test('inputs that code works out are kept as that code', () => {
  for (const code of ['inputs', '{ size: { kind: KIND } }', '{ ...common }']) {
    const src = `const go = flow('Go', { inputs: ${code}, box: true }, async () => {\n  await pb('go back');\n});\n`;
    const model = parseSpec(src);
    const flow = model.blocks[0] as Extract<Block, { kind: 'flow' }>;
    assert.deepEqual([flow.kind, flow.inputs, flow.inputsCode], ['flow', undefined, code]);
    flow.box = false;
    assert.ok(emitSpec(model).includes(`const go = flow('Go', { inputs: ${code} }, async () => {`));
  }
});

test('flows imported from the project are found by name and alias', () => {
  const files: Record<string, string> = {
    './flows.ts': "export const login = flow('Log in', async (page) => {});\nexport const helper = 1;\n",
  };
  assert.deepEqual(
    importedFlows(
      "import { login as signIn, helper } from './flows.ts';\nimport { x } from 'pkg';",
      (p) => files[p],
    ),
    ['signIn'],
  );
});

test('YAML data blocks round-trip, parse at run time, and are checked on save', async (t) => {
  const src =
    "import { yaml } from 'playblocks';\n\nconst users = yaml`\n  - name: Ava\n    role: admin\n`;\n";
  const m = parseSpec(src);
  const d = m.blocks.find((b) => b.kind === 'data') as { format: string; name: string; text: string };
  assert.deepEqual([d.format, d.name], ['yaml', 'users']);
  assert.equal(emitSpec(m), src);
  assert.deepEqual(yaml(d.text), [{ name: 'Ava', role: 'admin' }]);
  d.text = '\n  - name: Bo\n';
  (d as { sig?: string }).sig = 'edited';
  assert.ok(emitSpec(m).includes('const users = yaml`\n  - name: Bo\n`;'));
  const dir = tempDir(t, 'pb-yaml-');
  d.text = 'a: [1, 2';
  const e: Envelope = await main(['spec', 'save', 'x.spec.ts', '--model', JSON.stringify(m)], {
    out: () => {},
    cwd: dir,
    env: {},
  });
  assert.equal(e.err?.code, 'E_INPUT');
  assert.match(e.err!.msg, /YAML data "users"/);
});

test('generics, regular expressions, and template literals do not confuse the blocks', () => {
  const src = `import { test, pb } from 'playblocks';

test('tricky', async ({ page }) => {
  const re = /[)"}{]/g; // a regex with brackets and a quote
  const items: Array<{ name: string }> = [{ name: '}' }];
  const t = \`a \${items.map((i) => \`\${i.name}}\`).join(',')} b\`;
  await pb('click the "Save" Button');
  if (re.test(t)) {
    await pb('click the "OK" Button');
  }
});

function id<T extends { a: number }>(x: T): T {
  return x;
}
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as { body: Block[] };
  assert.deepEqual(
    t.body.map((b) => b.kind),
    ['code', 'code', 'code', 'step', 'if'],
  );
  const inner = (t.body[4] as { body: Block[] }).body[0] as { kind: string; sentence: string };
  assert.deepEqual([inner.kind, inner.sentence], ['step', 'click the "OK" Button']);
  assert.equal(m.blocks.at(-1)?.kind, 'code');
  (t.body[3] as { sentence: string }).sentence = 'click the "Send" Button';
  const out = emitSpec(m);
  assert.ok(out.includes(`await pb('click the "Send" Button');`));
  assert.ok(out.includes('const re = /[)"}{]/g; // a regex with brackets and a quote'));
  assert.equal(out.replace('"Send"', '"Save"'), src);
});

test('repeat blocks: a number or a while / until slot, at the top or the bottom', () => {
  const src = `import { test, pb, repeat } from 'playblocks';

test('r', async () => {
  await repeat(3, async () => {
    await pb('click the "Next" Button');
  });
  const n = await repeat({ until: 'the "Done" Text is visible', check: 'bottom', counter: 'round', max: 20 }, async ({ round }) => {
    await pb('click the "More" Button');
  });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const [a, b] = t.body.filter((x) => x.kind === 'repeat') as Extract<Block, { kind: 'repeat' }>[];
  assert.deepEqual([a.slot, a.value, a.bottom], ['times', '3', undefined]);
  assert.deepEqual(
    [b.slot, b.value, b.bottom, b.counter, b.extra, b.saveAs],
    ['until', '\'the "Done" Text is visible\'', true, 'round', 'max: 20', 'n'],
  );
  // Edit: move the slot to the bottom of the first; flip the second to while at the top.
  a.bottom = true;
  b.slot = 'while';
  delete b.bottom;
  const out = emitSpec(m);
  assert.match(
    out,
    /await repeat\(\{ times: 3, check: 'bottom' \}, async \(\) => \{\n {4}await pb\('click the "Next" Button'\);/,
  );
  assert.match(
    out,
    /const n = await repeat\(\{ while: 'the "Done" Text is visible', counter: 'round', max: 20 \}, async \(\{ round \}\) => \{/,
  );
});

test("a block's own profile on steps, log blocks and repeats: read from code and written back", () => {
  const src = `import { test, pb, log, repeat } from 'playblocks';

test('s', async () => {
  await pb('click the "A" Button', { name: 'a', profile: { phrasePause: 200 } });
  await log('Quiet', async () => {
    await pb('click the "B" Button');
  }, { type: 'container', profile: { whenever: { screenshot: 'off' }, focus: { normal: 'any' } } });
  await repeat({ times: 2, profile: { stepPause: 10 } }, async () => {
    await pb('click the "C" Button');
  });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const [st, lg, rp] = t.body.filter((b) => b.kind !== 'code') as [
    Extract<Block, { kind: 'step' }>,
    Extract<Block, { kind: 'log' }>,
    Extract<Block, { kind: 'repeat' }>,
  ];
  assert.deepEqual(st.settings, { phrasePause: 200 });
  assert.deepEqual(
    [lg.type, lg.settings],
    ['container', { whenever: { screenshot: 'off' }, focus: { normal: 'any' } }],
  );
  assert.deepEqual(rp.settings, { stepPause: 10 });
  st.settings = { phrasePause: 300, waitTime: 500 };
  lg.settings = {};
  delete rp.settings;
  const out = emitSpec(m);
  assert.match(
    out,
    /await pb\('click the "A" Button', \{ name: 'a', profile: \{ phrasePause: 300, waitTime: 500 \} \}\);/,
  );
  assert.match(out, /\}, \{ type: 'container' \}\);/);
  assert.match(out, /await repeat\(2, async/);
  // A step without options gains them; removing the only setting removes the options.
  const one = parseSpec(`await pb('click the "A" Button');\n`);
  (one.blocks[0] as Extract<Block, { kind: 'step' }>).settings = {
    whenever: { 'keep page': 'off' },
  };
  assert.equal(
    emitSpec(one).trimStart(),
    `await pb('click the "A" Button', { profile: { whenever: { 'keep page': 'off' } } });\n`,
  );
  const two = parseSpec(
    `await pb('click the "A" Button', { profile: { whenever: { 'keep page': 'off' } } });\n`,
  );
  (two.blocks[0] as Extract<Block, { kind: 'step' }>).settings = {};
  assert.equal(emitSpec(two).trimStart(), `await pb('click the "A" Button');\n`);
});

test('tables on blocks: steps, log blocks and repeat for every row', () => {
  const src = `import { test, pb, log, repeat, table } from 'playblocks';

test('t', async () => {
  await pb('enter "{{name}}" into the "Name" Textbox', { table: table([["name"], ["Ada"]]) });
  await log('Fill', async () => {
    await pb('click the "Next" Button');
  }, { type: 'container', table: table([["size"], ["M"]]) });
  await repeat({ forEveryRow: table([["sku"], ["A-1"], ["B-2"]]) }, async () => {
    await pb('click the "{{sku}}" Link');
  });
  await repeat({ forEveryRow: 'buyers' }, async () => {
    await pb('click the "{{name}}" Link');
  });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const [st, lg, r1, r2] = t.body.filter((b) => b.kind !== 'code') as [
    Extract<Block, { kind: 'step' }>,
    Extract<Block, { kind: 'log' }>,
    Extract<Block, { kind: 'repeat' }>,
    Extract<Block, { kind: 'repeat' }>,
  ];
  assert.deepEqual(st.table, { rows: [['name'], ['Ada']] });
  assert.deepEqual(lg.table, { rows: [['size'], ['M']] });
  assert.deepEqual([r1.slot, r1.table?.rows.length], ['rows', 3]);
  assert.deepEqual([r2.slot, r2.value], ['rows', "'buyers'"]);
  st.table = { rows: [['name'], ['Bo'], ['Cy']] };
  delete lg.table;
  r1.table = { rows: [['sku'], ['Z-9']] };
  const out = emitSpec(m);
  assert.match(out, /\{ table: table\(\[\["name"\], \["Bo"\], \["Cy"\]\]\) \}\);/);
  assert.match(out, /\}, \{ type: 'container' \}\);/);
  assert.match(out, /await repeat\(\{ forEveryRow: table\(\[\["sku"\], \["Z-9"\]\]\) \}, async/);
});

test('the table block writes its save place where the grammar reads it, for every place the grammar has', () => {
  const places = savePlaces();
  assert.ok(places.length > 1, 'the grammar has save places');
  const empty = `import { pb, table, test } from 'playblocks';\n\ntest('t', async () => {\n});\n`;
  type Table = Extract<Block, { kind: 'table' }>;
  const tableIn = (src: string) =>
    find(parseSpec(src).blocks, (b) => b.kind === 'table') as Table | undefined;
  for (const place of [undefined, ...places]) {
    const block: Table = {
      kind: 'table',
      saveAs: 'users',
      ...(place ? { saveTo: place } : {}),
      rows: [
        ['name', 'role'],
        ['Ada', null],
      ],
    };
    const m = parseSpec(empty);
    (m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>).body.push(block);
    const out = emitSpec(m);
    // The line the block writes is one the grammar reads: one save, to that place, under the name.
    const line = /await pb\('((?:[^'\\]|\\.)*)'/.exec(out)![1];
    assert.equal(line, `save "{{table}}"${place ? ` ${place}` : ''} as "users"`);
    const [save, ...more] = parseSentence(line).actions;
    assert.deepEqual(
      [save.word, save.value, save.saveAs, more.length],
      ['save', '{{table}}', 'users', 0],
      line,
    );
    assert.equal(save.saveTo ? place?.endsWith(` ${save.saveTo}`) : place === undefined, true, line);
    // And the same line reads back into the same block, which writes the same text again.
    const back = tableIn(out);
    assert.deepEqual(
      [back?.saveAs, back?.saveTo, back?.rows],
      [block.saveAs, block.saveTo, block.rows],
      line,
    );
    assert.equal(emitSpec(parseSpec(out)), out);
  }
  // A place after the name, and a place the grammar does not have, are no table block: kept as code.
  const written = (line: string) =>
    `import { pb, table, test } from 'playblocks';\n\ntest('t', async () => {\n  await pb('${line}', {\n    with: {\n      table: table([["name"], ["Ada"]]),\n    },\n  });\n});\n`;
  assert.ok(tableIn(written(`save "{{table}}" ${places[0]} as "users"`)));
  for (const line of [
    `save "{{table}}" as "users" ${places[0]}`,
    'save "{{table}}" to the moon as "users"',
  ]) {
    assert.equal(tableIn(written(line)), undefined, line);
    assert.throws(() => parseSentence(line), line);
    assert.equal(emitSpec(parseSpec(written(line))), written(line));
  }
});

test('screen blocks round-trip', () => {
  const src = `import { test, pb, screen } from 'playblocks';

test('s', async () => {
  await screen('Open account', async () => {
    await pb('click the "Open" Button');
  }, { look: 'layout' });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const sc = t.body.find((b) => b.kind === 'screen') as Extract<Block, { kind: 'screen' }>;
  assert.deepEqual([sc.name, sc.look], ['Open account', 'layout']);
  sc.look = 'looks';
  assert.match(emitSpec(m), /\}, \{ look: 'looks' \}\);/);
});

test('a flow call run in the background round-trips', () => {
  const src = `import { test, flow, inBackground } from 'playblocks';

const upload = flow('Upload', async ({ file }) => {});

test('b', async () => {
  inBackground('upload', () => upload({ file: 'a.txt' }));
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const c = t.body.find((b) => b.kind === 'call') as Extract<Block, { kind: 'call' }>;
  assert.deepEqual([c.name, c.args, c.background], ['upload', "{ file: 'a.txt' }", 'upload']);
  delete c.background;
  assert.match(emitSpec(m), /\n {2}await upload\(\{ file: 'a\.txt' \}\);/);
});

test('disabling groups, log blocks and repeats: skip: true reads and writes back', () => {
  const src = `import { test, pb, log, repeat, step } from 'playblocks';

test('t', async ({ page }) => {
  await step('Group', async () => {
    await pb('click the "A" Button');
  }, { skip: true });
  await log('Quiet', async () => {
    await pb('click the "B" Button');
  }, { type: 'container', skip: true });
  await repeat({ times: 2, skip: true }, async () => {
    await pb('click the "C" Button');
  });
  await repeat({ times: 3, skip: slow }, async () => {
    await pb('click the "D" Button');
  });
});
`;
  const m = parseSpec(src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  type Kind<K> = Extract<Block, { kind: K }>;
  const [g, l, r, coded] = t.body as [Kind<'group'>, Kind<'log'>, Kind<'repeat'>, Kind<'repeat'>];
  assert.equal(g.kind, 'group');
  assert.equal(g.skip, true);
  assert.equal(l.kind, 'log');
  assert.equal(l.skip, true);
  assert.deepEqual([r.skip, r.extra], [true, undefined]);
  // Worked out in code, it is no switch of the block's.
  assert.deepEqual([coded.skip, coded.extra], [undefined, 'skip: slow']);
  assert.equal(emitSpec(m), src);
  g.skip = false;
  l.skip = false;
  r.skip = false;
  g.head = undefined as never;
  const out = emitSpec(m);
  assert.match(out, /await step\('Group', async \(\) => \{[\s\S]*?\}\);/);
  assert.match(out, /await repeat\(2, async/);
  assert.doesNotMatch(out, /skip: true/);
});

test('the one condition block: try and verify ask with steps, and round-trip', () => {
  const src = `import { test, pb, verify, attempt } from 'playblocks';
test('t', async () => {
  if (await verify('the form is ready', async () => {
    await pb('ensure the "Name" Textbox is visible');
  })) {
    await pb('click the "Save" Button');
  } else {
    if (await attempt('close the popup', async () => {
      await pb('click the "Close" Button');
    })) {
      await pb('click the "Save" Button');
    }
  }
});
`;
  const model = parseSpec(src);
  assert.equal(emitSpec(model), src, 'unchanged: byte for byte');
  const t = model.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const cond = t.body[0] as Extract<Block, { kind: 'if' }>;
  assert.equal(cond.form, 'verify');
  assert.equal(cond.title, 'the form is ready');
  assert.deepEqual(
    cond.question?.map((b) => (b as { sentence?: string }).sentence),
    ['ensure the "Name" Textbox is visible'],
  );
  const inner = cond.else?.[0] as Extract<Block, { kind: 'if' }>;
  assert.equal(inner.form, 'try');
  // A changed question is written back from the steps.
  (cond.question![0] as { sentence: string }).sentence = 'ensure the "Email" Textbox is visible';
  const out = emitSpec(model);
  assert.match(
    out,
    /if \(await verify\('the form is ready', async \(\) => \{\n\s+await pb\('ensure the "Email" Textbox is visible'\);\n\s+\}\)\) \{/,
  );
  assert.equal(parseSpec(out).blocks.length, model.blocks.length);
});

test('loose blocks are kept at the file top level in parked(...): read back as parked, never a test', () => {
  const src = [
    "import { parked, pb, test } from 'playblocks';",
    '',
    "test('Buy', async ({ page }) => {",
    '  await pb(\'click the "Buy" Button\');',
    '});',
    '',
    'parked(async () => {',
    '  await pb(\'click the "Later" Button\');',
    "  test('Not a test', async () => {});",
    '});',
    '',
  ].join('\n');
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src, 'an unchanged file is saved byte for byte');
  const p = m.blocks.find((b) => b.kind === 'parked') as Extract<Block, { kind: 'parked' }>;
  assert.deepEqual(
    p.body.map((b) => b.kind),
    ['step', 'test'],
  );
  assert.deepEqual([...parkedLines(src)], [7, 8, 9, 10]);
  // Further in, parked(...) is code like any other call: only the file's top level parks.
  const inner = parseSpec(
    "test('T', async () => {\n  parked(async () => {\n    await pb('click the \"X\" Button');\n  });\n});\n",
  );
  const t = inner.blocks[0] as Extract<Block, { kind: 'test' }>;
  assert.equal(t.body[0].kind, 'code');
  // A new loose stack is written in the predictable shape, and the import gains parked.
  const out = emitSpec({
    blocks: [
      { kind: 'code', code: "import { pb, test } from 'playblocks';" },
      { kind: 'parked', body: [{ kind: 'step', sentence: 'click the "Later" Button' }] },
    ],
    trailer: '\n',
  });
  assert.equal(
    out,
    "import { pb, test, parked } from 'playblocks';\nparked(async () => {\n  await pb('click the \"Later\" Button');\n});\n",
  );
  assert.equal(parseSpec(out).blocks[1].kind, 'parked');
});

test('a profile around steps reads and writes back, and a step moved into it takes its indent', () => {
  const src = `import { pb, test, log } from 'playblocks';

test('t', async () => {
  await pb('click the "A" Button');
  await log('using the "admin" Profile', async () => {
    await pb('click the "B" Button');
  }, { type: 'container', profile: 'admin' });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const wrap = find(m.blocks, (b) => b.kind === 'log') as Extract<Block, { kind: 'log' }>;
  assert.equal(wrap.profileName, 'admin');
  // Move the first step into the wrapper, as the Workbench does: its own text, one level deeper.
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const first = t.body!.shift()!;
  wrap.body!.unshift(first);
  assert.match(
    emitSpec(m),
    /\n {4}await pb\('click the "A" Button'\);\n {4}await pb\('click the "B" Button'\);/,
  );
});

test("a log block's steps for when it is done and when it fails round-trip, as nested steps", () => {
  const src = `import { test, pb, log } from 'playblocks';

test('t', async () => {
  await log('Delete', async () => {
    await pb('click the "Delete" Button');
  }, { done: async () => {
    await pb('log "deleted"');
  }, failed: async () => {
    await pb('log "not deleted: {{$error.message}}"');
  }, ifItFails: 'ignore' });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const lg = t.body.find((b) => b.kind === 'log') as Extract<Block, { kind: 'log' }>;
  const said = (l?: Block[]) => (l ?? []).map((b) => (b as { sentence?: string }).sentence);
  assert.deepEqual(said(lg.doneSteps), ['log "deleted"']);
  assert.deepEqual(said(lg.failedSteps), ['log "not deleted: {{$error.message}}"']);
  // A step changed inside: written again in place.
  (lg.failedSteps![0] as Extract<Block, { kind: 'step' }>).sentence = 'log "kept"';
  delete (lg.failedSteps![0] as { raw?: string }).raw;
  assert.match(emitSpec(m), /failed: async \(\) => \{\n {4}await pb\('log "kept"'\);\n {2}\}/);
});

test('a step whose last nested step was taken out is written with none, and one that never held any as it was', () => {
  const src = `import { test, pb } from 'playblocks';

test('t', async () => {
  await pb('click the "A" Button', async () => {
    await pb('click the "B" Button');
  });
  await pb('click the "C" Button', async () => {});
});
`;
  const m = parseSpec(src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const [a, c] = t.body as Extract<Block, { kind: 'step' }>[];
  // As the blocks give a step with nothing under it: no list at all.
  delete c.body;
  assert.equal(emitSpec(m), src);
  delete a.body;
  assert.equal(
    emitSpec(m),
    src.replace(`, async () => {\n    await pb('click the "B" Button');\n  });`, ');'),
  );
  // A comment that stood under the step is no step: it stays, and its place with it.
  const noted = src.replace(`"B" Button');\n`, `"B" Button');\n    // later\n`);
  const n = parseSpec(noted);
  const [with_] = (n.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>).body;
  delete (with_ as { body?: Block[] }).body;
  assert.equal(emitSpec(n), noted.replace(`\n    await pb('click the "B" Button');`, ''));
});

test('the lock block round-trips: its key, slots, gap and weight, and the steps it holds', () => {
  const src = `import { test, pb, lock } from 'playblocks';

test('t', async () => {
  await lock({ key: '{{$PAGE.host}}', slots: 2, gap: 500 }, async () => {
    await pb('click the "Save" Button');
  });
});
`;
  const m = parseSpec(src);
  assert.equal(emitSpec(m), src);
  const t = m.blocks.find((b) => b.kind === 'test') as Extract<Block, { kind: 'test' }>;
  const lk = t.body.find((b) => b.kind === 'lock') as Extract<Block, { kind: 'lock' }>;
  assert.deepEqual(
    [lk.key, lk.slots, lk.gap, lk.weight, lk.body.length],
    ['{{$PAGE.host}}', 2, 500, undefined, 1],
  );
  lk.weight = 2;
  delete lk.slots;
  assert.match(
    emitSpec(m),
    /await lock\(\{ key: '\{\{\$PAGE\.host\}\}', gap: 500, weight: 2 \}, async \(\) => \{/,
  );
});

/** Around three steps: every kind of place a block holds steps in, and where the block has them. */
const HOLDERS: [place: string, open: string, close: string, of?: (b: any) => { list: Block[] }][] = [
  ['a line', `await pb( "click the 'Top' Button", async () => {`, '} );'],
  [
    'a line with options',
    `const x = await pb('click the "Top" Button', { timeout: 300 }, async () => {`,
    '});',
  ],
  ['a run line', `await pb('run "tests/pay.spec.ts > Pays"', async () => {`, '});'],
  ['a group', `await step( 'g', async () => {`, '}, { box: true } );'],
  ['a log block', `await log('l', async () => {`, `}, { type: 'container', name: 'n' });`],
  ['a check', `await ensure('l', async () => {`, '});'],
  ['a lock', `await lock({ key: 'k', slots: 2 }, async () => {`, '});'],
  ['a screen', `await screen('s', async () => {`, '});'],
  ['a repeat', `await repeat({ while: 'ok', max: 5 }, async ({ pass }) => {`, '});'],
  ['a loop', 'for (const x of [1, 2]) {', '}'],
  ['an if', 'if (isTrue(a)) {', '}'],
  ['an if with an else', 'if (isTrue(a)) {', `} else {\n    await pb('click the "H" Button');\n  }`],
  [
    'an if with an else if',
    'if (isTrue(a)) {',
    `} else if (isTrue(b)) {\n    await pb('click the "H" Button');\n  }`,
  ],
  [
    'an else',
    `if (isTrue(a)) {\n    await pb('click the "H" Button');\n  } else {`,
    '}',
    (b) => ({ list: b.else }),
  ],
  [
    'an else if',
    `if (isTrue(a)) {\n    await pb('click the "H" Button');\n  } else if (isTrue(b)) {`,
    '}',
    (b) => ({ list: b.else[0].body }),
  ],
  [
    'a question',
    `if (await attempt('q', async () => {`,
    `})) {\n    await pb('click the "H" Button');\n  }`,
    (b) => ({ list: b.question }),
  ],
  [
    'steps for when it is done',
    `await log('l', async () => {\n    await pb('click the "H" Button');\n  }, { done: async () => {`,
    '} });',
    (b) => ({ list: b.doneSteps }),
  ],
  [
    'steps for when it fails',
    `await log('l', async () => {\n    await pb('click the "H" Button');\n  }, { failed: async () => {`,
    '} });',
    (b) => ({ list: b.failedSteps }),
  ],
];

test('a step taken out, put in or moved in any place is written so, and what nobody edited stays as it is', () => {
  const one = `\n    await pb("click the 'A' Button");`;
  const two = `\n\n    // about B\n    await pb('click the "B" Button');`;
  const three = `\n    await pb('click the "C" Button');`;
  const out = `\n  await pb('click the "Z" Button');`;
  const inner = (s: string) => s.replace(/\n {2}(?=\S)/g, '\n    ');
  const outer = (s: string) => s.replace(/\n {4}/g, '\n  ');
  for (const [place, open, close, of] of HOLDERS) {
    const src = (held: string, after = out) =>
      `import { pb } from 'playblocks';\n\ntest('t', async () => {\n  ${open}${held}\n  ${close}${after}\n});\n`;
    /** The file with an edit of the three steps there, and of what stands after the block. */
    const edited = (edit: (list: Block[], after: Block[]) => void) => {
      const m = parseSpec(src(one + two + three));
      const t = m.blocks[1] as Extract<Block, { kind: 'test' }>;
      const list = of ? of(t.body[0]).list : (t.body[0] as { body: Block[] }).body;
      assert.equal(list.length, 3, place);
      edit(list, t.body);
      // Blocks come back from the Workbench as JSON. The imports a file lacks are not asked here.
      return emitSpec(JSON.parse(JSON.stringify(m))).replace(
        /^import .*/,
        `import { pb } from 'playblocks';`,
      );
    };
    const says: [string, Parameters<typeof edited>[0], string][] = [
      ['untouched', () => {}, src(one + two + three)],
      ['the first deleted', (l) => l.splice(0, 1), src(two + three)],
      ['the second deleted', (l) => l.splice(1, 1), src(one + three)],
      ['the last deleted', (l) => l.pop(), src(one + two)],
      ['two deleted', (l) => l.splice(1, 2), src(one)],
      ['two swapped', (l) => l.reverse(), src(three + two + one)],
      ['one twice', (l) => l.push(l[0]), src(one + two + three + one)],
      ['one dragged out', (l, t) => t.push(...l.splice(1, 1)), src(one + three, out + outer(two))],
      [
        'one dragged in',
        (l, t) => l.splice(1, 0, ...t.splice(1, 1)),
        src(one + inner(out) + two + three, ''),
      ],
    ];
    // Options that hold steps are written anew where those change; so is the code around a question.
    for (const [edit, act, want] of says) assert.equal(edited(act), want, `${place}: ${edit}`);
  }
});

test('an edit leaves the steps beside it at the indent, the lines and the texts the file gives them', () => {
  const src = (unit: string) =>
    [
      `import { pb, step, test, yaml } from 'playblocks';`,
      '',
      `test('t', async () => {`,
      `${unit}// Over the first.`,
      `${unit}await pb('click the "A" Button');`,
      '',
      `${unit}await step('g', async () => {`,
      `${unit}${unit}await pb('click the "B" Button');`,
      '',
      `${unit}${unit}const d = yaml\``,
      'a:',
      '        b: 1',
      '`;',
      `${unit}});`,
      '',
      `${unit}if (isTrue(a)) {`,
      `${unit}${unit}await pb('click the "C" Button');`,
      `${unit}}`,
      '});',
      '',
    ].join('\n');
  for (const unit of ['  ', '    ', '\t']) {
    const was = src(unit);
    const m = parseSpec(was);
    const t = m.blocks[1] as Extract<Block, { kind: 'test' }>;
    // The comment above a step stays when the step says something else.
    (t.body[0] as { sentence: string }).sentence = 'click the "X" Button';
    let want = was.replace('"A"', '"X"');
    assert.equal(emitSpec(m).replace(/^import .*/, ''), want.replace(/^import .*/, ''), JSON.stringify(unit));
    // A step put into the group and a text taken out of it: each at its new indent, the text itself as it is.
    const g = t.body[1] as Extract<Block, { kind: 'group' }>;
    g.body.unshift((t.body[2] as Extract<Block, { kind: 'if' }>).body.pop()!);
    t.body.push(g.body.pop()!);
    want = want
      .replace(`${unit}${unit}await pb('click the "C" Button');\n`, '')
      .replace(`async () => {\n${unit}${unit}await`, (at) =>
        at.replace('\n', `\n${unit}${unit}await pb('click the "C" Button');\n`),
      )
      .replace(/\n\n[ \t]+const d = [\s\S]*?`;/, '')
      .replace(/\n\}\);\n$/, `\n\n${unit}const d = yaml\`\na:\n        b: 1\n\`;\n});\n`);
    assert.equal(emitSpec(m).replace(/^import .*/, ''), want.replace(/^import .*/, ''), JSON.stringify(unit));
  }
});

test('an else taken off is gone, and an else if stays one until its else holds more', () => {
  const src = `test('t', async () => {
  if (isTrue(a)) {
    await pb('click the "A" Button');
  } else if (isTrue(b)) {
    await pb('click the "B" Button');
  } else {
    await pb('click the "C" Button');
  }
});
`;
  const edited = (edit: (b: Extract<Block, { kind: 'if' }>) => unknown) => {
    const m = parseSpec(src);
    edit((m.blocks[0] as Extract<Block, { kind: 'test' }>).body[0] as Extract<Block, { kind: 'if' }>);
    const out = emitSpec(m).replace(/^import .*\n/, '');
    assert.equal(emitSpec(parseSpec(out)), out);
    return out;
  };
  const last = `  } else {\n    await pb('click the "C" Button');\n  }`;
  assert.equal(
    edited((b) => delete b.else),
    `test('t', async () => {\n  if (isTrue(a)) {\n    await pb('click the "A" Button');\n  }\n});\n`,
  );
  assert.equal(
    edited((b) => delete (b.else![0] as typeof b).else),
    src.replace(last, '  }'),
  );
  assert.equal(
    edited((b) => b.else!.push({ kind: 'step', sentence: 'click the "D" Button' })),
    `test('t', async () => {
  if (isTrue(a)) {
    await pb('click the "A" Button');
  } else {
    if (isTrue(b)) {
      await pb('click the "B" Button');
    } else {
      await pb('click the "C" Button');
    }
    await pb('click the "D" Button');
  }
});
`,
  );
});

test("a file with a flow's call in a question, or in a log block's steps for its end, is saved as it is", () => {
  const src = `test('t', async () => {
  // before
  if (await attempt( 'q', async () => { // why
    await pay( 'x' );
  })) { // odd
    await pb( 'click the "B" Button' );
  }
  await log( 'm', async () => { // odd
    await pb('click the "A" Button');
  }, { done: async () => { // why
    await pay( 'x' );
  }, type: 'container' } );
});
`;
  assert.equal(emitSpec(parseSpec(src, { flows: ['pay'] })), src);
});

test('a step moved from beside another gets a line of its own where it cannot follow what stands before it', () => {
  const m = parseSpec(`test('t', async () => {
  await step('g', async () => { await pb('log "x"'); await pb('log "y"') })
  await pb('log "z"')
})
`);
  const t = m.blocks[0] as Extract<Block, { kind: 'test' }>;
  t.body.push((t.body[0] as Extract<Block, { kind: 'group' }>).body.pop()!);
  assert.equal(
    emitSpec(m).replace(/^import .*\n/, ''),
    `test('t', async () => {
  await step('g', async () => { await pb('log "x"'); })
  await pb('log "z"')
  await pb('log "y"')
})
`,
  );
});

test('an edit keeps what stands around it: comments, blank lines, the indent and the line ends of the file', () => {
  const src = `import { pb, test } from 'playblocks';

// The first.
test('a', async () => {
  // about one
  await pb('log "1"'); // beside one

  /* about two */
  await pb('click the "A" Button', async () => {
    await pb('log "2"');

    // about three
    await pb('log "3"');
    // at the end
  });

  for (const x of [1]) {

    await pb('log "4"');
  }
});

test(
  'laid out',
  async () => {
    await pb('log "5"');

    await pb('log "6"');
  }
);
`;
  /** Every layout a file may have: its indent (none of its own is two spaces) and its line ends. */
  const layouts: [string, (text: string) => string][] = [
    ['two spaces', (x) => x],
    ['four spaces', (x) => x.replace(/^ +/gm, (w) => w + w)],
    ['tabs', (x) => x.replace(/^ +/gm, (w) => '\t'.repeat(w.length / 2))],
    ['Windows line ends', (x) => x.replaceAll('\n', '\r\n')],
  ];
  type Any = Block & { sentence?: string; title?: string; head_?: string; body?: Any[] };
  const every = (blocks: Any[]): Any[] => blocks.flatMap((b) => [b, ...every(b.body ?? [])]);
  for (const [layout, laid] of layouts) {
    const text = laid(src);
    assert.equal(emitSpec(parseSpec(text)), text, layout);
    const edit = (change: (all: Any[]) => void) => {
      const model = parseSpec(text);
      change(every(model.blocks as Any[]));
      return emitSpec(model);
    };
    // Each step, and what holds steps, changed alone.
    for (const k of ['1', '2', '3', '4', '5', '6'])
      assert.equal(
        edit((all) => {
          const step = all.find((b) => b.sentence === `log "${k}"`) as Any;
          step.sentence = 'log "x"';
        }),
        text.replace(`log "${k}"`, 'log "x"'),
        `${layout}: ${k}`,
      );
    assert.equal(
      edit((all) => {
        const step = all.find((b) => /^click/.test(b.sentence ?? '')) as Any;
        step.sentence = 'click the "B" Button';
      }),
      text.replace('"A" Button', '"B" Button'),
      layout,
    );
    assert.equal(
      edit((all) => {
        (all.find((b) => b.title === 'a') as Any).title = 'b';
        (all.find((b) => b.kind === 'loop') as Any).head_ = 'const y of [2]';
      }),
      text.replace("'a'", "'b'").replace('const x of [1]', 'const y of [2]'),
      layout,
    );
    // A new step stands as the others do, and one taken away takes what is said of it along.
    assert.equal(
      edit((all) => {
        const at = all.find((b) => /^click/.test(b.sentence ?? '')) as Any;
        at.body = [at.body![0], { kind: 'step', sentence: 'log "new"' } as Any, at.body![1]];
        const test = all.find((b) => b.title === 'a') as Any;
        test.body = test.body!.slice(1);
      }),
      laid(
        src
          .replace(`  // about one\n  await pb('log "1"'); // beside one\n\n`, '\n')
          .replace(`await pb('log "2"');\n`, `await pb('log "2"');\n    await pb('log "new"');\n`),
      ),
      layout,
    );
  }
  // A comment to the end of its line takes in no step put behind it, and no brace; a new step stands on a line of its own.
  const tight = `test('t', async () => {
    await pb('log "1"'); // one
    await step('g', async () => { await pb('log "2"'); await pb('log "3"'); });
});
`;
  const moved = (change: (all: Any[], group: Any) => void) => {
    const model = parseSpec(tight);
    const all = model.blocks as Any[];
    change(all[0].body!, all[0].body![1]);
    return emitSpec(model).replace(/^import .*\n/, '');
  };
  const [one, three] = [`await pb('log "1"'); // one`, `await pb('log "3"');`];
  assert.equal(
    moved((all, group) => group.body!.splice(1, 0, ...all.splice(0, 1))),
    tight.replace(`    ${one}\n`, '').replace(` ${three}`, `\n        ${one}\n        ${three}`),
  );
  assert.equal(
    moved((all, group) => group.body!.push(...all.splice(0, 1))),
    tight.replace(`    ${one}\n`, '').replace(`${three} }`, `${three}\n        ${one}\n    }`),
  );
  assert.equal(
    moved((_, group) => group.body!.push({ kind: 'step', sentence: 'log "new"' } as Any)),
    tight.replace(`${three} }`, `${three}\n        await pb('log "new"');\n    }`),
  );
  const rows = [['a'], [1]];
  assert.ok(
    moved((all) => all.push({ kind: 'table', saveAs: 't', rows } as Any)).endsWith(`
    await pb('save "{{table}}" as "t"', {
        with: {
            table: table([
                ["a"],
                [1],
            ]),
        },
    });
});
`),
    moved((all) => all.push({ kind: 'table', saveAs: 't', rows } as Any)),
  );
  // A name of the package in a text of the file's own is no use of it.
  const own = src.replace('// The first.', 'const PAGE = `<script>log(1)</script>`;');
  const model = parseSpec(own);
  (every(model.blocks as Any[]).find((b) => b.sentence === 'log "1"') as Any).sentence = 'log "x"';
  assert.equal(emitSpec(model), own.replace('log "1"', 'log "x"'));
});

type Any = Block & Record<string, any>;
/** Every block of a file, those that others hold in every place among them. */
const everyOf = (blocks: Block[]): Any[] =>
  blocks.flatMap((b) => [b as Any, ...stepLists(b).flatMap(everyOf)]);
/** A file with a change made to its blocks. */
const changed = (src: string, change: (all: Any[], blocks: Any[]) => void) => {
  const model = parseSpec(src);
  change(everyOf(model.blocks), model.blocks as Any[]);
  return emitSpec(model);
};
const said = (all: Any[], text: string) => all.find((b) => b.sentence === text) as Any;
const HEAD = `import { attempt, lock, log, pb, repeat, step, test, yaml } from 'playblocks';\n\n`;

test('comments behind a statement are its own, one or several, and no step is written twice for them', () => {
  const src = `${HEAD}test('t', async () => {
  await pb('log "1"'); /* one */ await pb('log "2"'); await pb('log "3"'); /* two */
  await pb('log "4"'); /* a */ /* b */ // c
});
`;
  const { blocks } = parseSpec(src);
  const all = everyOf(blocks);
  assert.deepEqual(
    all.filter((b) => b.kind === 'step').map((b) => b.sentence),
    ['log "1"', 'log "2"', 'log "3"', 'log "4"'],
  );
  assert.equal(emitSpec(parseSpec(src)), src);
  // Each goes with what it is said of.
  assert.equal(
    changed(src, (_, [, t]) => t.body.splice(2, 1)),
    src.replace(` await pb('log "3"'); /* two */`, ''),
  );
  assert.equal(
    changed(src, (_, [, t]) => t.body.splice(3, 1)),
    src.replace(`\n  await pb('log "4"'); /* a */ /* b */ // c`, ''),
  );
});

test('a text in backticks keeps its lines where the code around it is edited or moved', () => {
  for (const unit of ['  ', '\t']) {
    const laid = (x: string) => x.replace(/^(?: {2})+/gm, (w) => unit.repeat(w.length / 2));
    const text = '`{\n  "a": 1\n      b\n}`';
    const src = laid(`${HEAD}test('t', async () => {
  const body = TEXT,
    n = 1;
  await log('l', async () => {
    await pb('log "1"');
  }, { done: async () => {
    await pb('log "2"', { with: { t: TEXT } });
  } });
  if (await attempt('q', async () => {
    await pb('log "3"', { with: { t: TEXT } });
  })) {
    await pb('log "4"');
  }
  await pb('log "5"', { with: { t: TEXT } }, async () => {
    await pb('log "6"');
  });
  await step('g', async () => {
    await pb('log "7"');
  });
});
`).replaceAll('TEXT', text);
    assert.equal(emitSpec(parseSpec(src)), src);
    // Edited in place, in the text's own statement.
    assert.equal(
      changed(src, (all) => {
        const code = all.find((b) => b.kind === 'code' && /body/.test(b.code)) as Any;
        code.code = code.code.replace('n = 1', 'n = 2');
      }),
      src.replace('n = 1', 'n = 2'),
    );
    // Put one deeper with a step in it changed or taken out: its code moves, the texts do not.
    for (const [holds, step] of [
      ['log', '1'],
      ['if', '4'],
      ['step', '6'],
    ]) {
      const now = changed(src, (all, [, t]) => {
        const at = t.body.findIndex((b: Any) => b.kind === holds && b.body?.length);
        const [moved] = t.body.splice(at, 1);
        (all.find((b) => b.title === 'g') as Any).body.push(moved);
        said(all, `log "${step}"`).sentence = 'log "x"';
      });
      assert.equal(now.split(text).length, src.split(text).length, `${holds}: each text as it was`);
      assert.ok(now.includes(`\n${unit.repeat(3)}await pb('log "x"');`), `${holds}: its step one deeper`);
    }
    // New code is put at its place by the line that stands least far in, its texts left alone.
    const fresh = changed(src, (all) => {
      (all.find((b) => b.title === 'g') as Any).body.push({
        kind: 'code',
        code: `const o = {\n      a: ${text},\n    };`,
      });
    });
    assert.ok(
      fresh.includes(`\n${unit.repeat(2)}const o = {\n${unit.repeat(2)}  a: ${text},\n${unit.repeat(2)}};`),
    );
  }
});

test('what is said around the steps of a place stays there, whatever its block says now', () => {
  const src = `${HEAD}test('t', async () => { // eslint-disable-line
  await pb('log "1"');

  // await pb('log "later"');
});

test('u', async () => {
  await step('g', async () => {
    await pb('log "2"');
    /* at the end
     * of the group */
  });
  if (x) {
    // nothing yet
  } else { // or
    await pb('log "3"');
    // of the else
  }
  if (await attempt('q', async () => { // asked
    await pb('log "4"');
    // of the question
  })) {
    await pb('log "5"');

  }
  await log('l', async () => {
    await pb('log "6"');
    // of the log
  }, { done: async () => {
    await pb('log "7"');
    // of its end
  }, failed: async () => {
    // of its failure
  } });
  await repeat(3, async () => {
    // of the repeat
  });
  await lock({ key: 'k' }, async () => { await pb('log "8"'); });
  for (const x of [1]) {
    await pb('log "9"');
    // of the loop
  }
});
`;
  assert.equal(emitSpec(parseSpec(src)), src);
  const edits: [string, (all: Any[]) => void, [string, string]][] = [
    ['a test', (all) => (all.find((b) => b.title === 't')!.title = 'v'), [`test('t'`, `test('v'`]],
    ['a group', (all) => (all.find((b) => b.title === 'g')!.title = 'h'), [`step('g'`, `step('h'`]],
    ['an if', (all) => (all.find((b) => b.cond === 'x')!.cond = 'y'), ['if (x)', 'if (y)']],
    ['a question', (all) => (all.find((b) => b.title === 'q')!.title = 'r'), [`attempt('q'`, `attempt('r'`]],
    ['a log block', (all) => (all.find((b) => b.kind === 'log')!.message = 'm'), [`log('l'`, `log('m'`]],
    ['a repeat', (all) => (all.find((b) => b.kind === 'repeat')!.value = '4'), ['repeat(3', 'repeat(4']],
    ['a lock', (all) => (all.find((b) => b.kind === 'lock')!.key = 'j'), [`key: 'k'`, `key: 'j'`]],
    ['a loop', (all) => (all.find((b) => b.kind === 'loop')!.head_ = 'const x of [2]'), ['[1]', '[2]']],
  ];
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9'])
    edits.push([
      `step ${k}`,
      (all) => (said(all, `log "${k}"`).sentence = 'log "x"'),
      [`log "${k}"`, 'log "x"'],
    ]);
  for (const [name, edit, [was, now]] of edits) assert.equal(changed(src, edit), src.replace(was, now), name);
  // The comment behind the brace is no step's: it stays where the first one is taken out.
  assert.equal(
    changed(src, (_, [, t]) => t.body.splice(0, 1)),
    src.replace(`\n  await pb('log "1"');`, ''),
  );
  // In a call laid out over several lines the title is written anew with its steps one step in.
  const laid = `${HEAD}test(
  'a title',
  async () => {
    await pb('log "1"');
    // the end
  },
);
`;
  assert.equal(emitSpec(parseSpec(laid)), laid);
  assert.equal(parseSpec(laid).blocks[1].kind, 'test', 'with a comma behind its last argument');
  assert.equal(
    changed(laid, (all) => (all.find((b) => b.kind === 'test')!.title = 'b')),
    `${HEAD}test('b', async () => {\n  await pb('log "1"');\n  // the end\n});\n`,
  );
});

test('a file without semicolons keeps so: a sign a line begins with is of that line', () => {
  const src = `import { log, pb, test } from 'playblocks'

test('t', async () => {
  await pb('log "1"')
  await pb('log "2"') // two
  ;[1, 2].forEach((x) => console.log(x))
  await pb('log "3"')
})
`;
  assert.equal(emitSpec(parseSpec(src)), src);
  assert.equal(parseSpec(src).blocks.length, 2);
  // The one in front of it taken out, and moved: the line keeps its sign.
  assert.equal(
    changed(src, (_, [, t]) => t.body.splice(1, 1)),
    src.replace(`\n  await pb('log "2"') // two`, ''),
  );
  assert.equal(
    changed(src, (_, [, t]) => t.body.push(...t.body.splice(1, 1))),
    src.replace(`\n  await pb('log "2"') // two`, '').replace(`"3"')`, `"3"')\n  await pb('log "2"') // two`),
  );
  // What is new, or says something else, ends as the lines beside it do.
  assert.equal(
    changed(src, (all, [, t]) => {
      said(all, 'log "3"').sentence = 'log "x"';
      t.body.splice(2, 0, { kind: 'step', sentence: 'log "new"' });
      t.body.push({ kind: 'log', message: 'l', body: [{ kind: 'step', sentence: 'log "4"' }] });
    }),
    src
      .replace(' // two', ` // two\n  await pb('log "new"')`)
      .replace('"3"\')', `"x"')\n  await log('l', async () => {\n    await pb('log "4"')\n  })`),
  );
  // One that begins with such a sign and had nothing in front of it is given its own where it needs one.
  const first = `import { pb, test } from 'playblocks'

test('t', async () => {
  (go)()
  await pb('log "1"')
})
`;
  assert.equal(
    changed(first, (_, [, t]) => t.body.push(...t.body.splice(0, 1))),
    first.replace('  (go)()\n', '').replace(`"1"')`, `"1"')\n  ;(go)()`),
  );
});

test('an edited file gains the names it needs in its import, and nothing else of the import changes', () => {
  const body = (more = '') => `\n\ntest('t', async () => {${more}\n  await pb('log "1"');\n});\n`;
  const added = (src: string) =>
    changed(src, (_, blocks) => {
      const t = blocks.find((b) => b.kind === 'test')!;
      t.body.push(
        { kind: 'group', title: 'g', body: [] },
        { kind: 'data', format: 'yaml', name: 'y', text: 'a: 1' },
        { kind: 'if', cond: 'hasValue(x)', body: [] },
        { kind: 'log', message: 'l', body: [] },
      );
    }).split('\n\ntest')[0];
  const more = packageNames().filter((n) => ['step', 'yaml', 'hasValue', 'log'].includes(n));
  const names = more.join(', ');
  const lines = more.map((n) => `  ${n}`).join(',\n');
  const other = `// import { log } from 'playblocks';\nimport type { Block } from 'playblocks';\n`;
  for (const [was, now] of [
    [`import { pb, test } from 'playblocks';`, `import { pb, test, ${names} } from 'playblocks';`],
    [`import { pb, test } from "playblocks"`, `import { pb, test, ${names} } from "playblocks"`],
    [
      `import {\n  pb,\n  test, // the runner\n} from 'playblocks';`,
      `import {\n  pb,\n  test, // the runner\n${lines},\n} from 'playblocks';`,
    ],
    [
      `import {\n  pb,\n  test // the runner\n} from 'playblocks';`,
      `import {\n  pb,\n  test, // the runner\n${lines}\n} from 'playblocks';`,
    ],
    [
      `${other}import { pb, test } from 'playblocks';`,
      `${other}import { pb, test, ${names} } from 'playblocks';`,
    ],
    [
      `import * as p from 'playblocks';\nconst { pb, test } = p;`,
      `import { ${names} } from 'playblocks';\nimport * as p from 'playblocks';\nconst { pb, test } = p;`,
    ],
  ] as const)
    assert.equal(added(was + body()), now);
  // A step commented out is no use of a name; a name the file has of its own is left alone.
  const off = `import { pb, test } from 'playblocks';${body(`\n  // await log('x', async () => {});`)}`;
  assert.equal(added(off), `import { pb, test, ${names} } from 'playblocks';`);
  const own = (names: string[]) =>
    `import { ${['pb', 'test', ...names].join(', ')} } from 'playblocks';\nconst log = (x: string) => x;`;
  assert.equal(added(own([]) + body()), own(more.filter((n) => n !== 'log')));
  // Where the file cannot be read whole, its import still is.
  const broken = `import { pb, test } from 'playblocks';\nconst broken = ;`;
  assert.equal(added(broken + body()), broken.replace('test }', `test, ${names} }`));
});

test('the first statement of a file and its parked comments are saved as they stand', () => {
  for (const src of [
    `import { pb,\n  test } from 'playblocks';\n\ntest('t', async () => {\n  await pb('log "1"');\n});\n`,
    `${HEAD}test('t', async () => {\n  await pb('log "1"');\n});\n\n// for later\nparked(async () => {\n  // await pb('log "2"');\n});\n`,
  ]) {
    assert.equal(emitSpec(parseSpec(src)), src);
    assert.equal(
      changed(src, (all) => (said(all, 'log "1"').sentence = 'log "x"')),
      src.replace('log "1"', 'log "x"'),
    );
  }
  const parked = parseSpec(`parked(async () => {\n  // nothing\n});\n`).blocks[0];
  assert.equal(parked.kind, 'code', 'one that holds no step is the code it is');
});

test('two things of one name in one place are told; one in a place of its own is not', () => {
  assert.equal(twiceNamed(`const a = await pb('x');\nconst b = 1;\nconst a = await pb('x');`), 'a');
  assert.equal(twiceNamed(`const a = 1;\nif (x) {\n  const a = 2;\n}`), undefined);
  assert.equal(twiceNamed(`const = `), undefined);
});

test('the profile at each block of a file, whichever way the file switches it on', () => {
  const at = (body: string) => {
    const model = parseSpec(`import { flow, pb, profile, test } from 'playblocks';\n\n${body}\n`);
    const said = profilesAt(model);
    const out: string[] = [];
    const go = (all: Block[], depth: string): void => {
      for (const b of all) {
        const { own = '-', behind = '-' } = said.get(b)!;
        out.push(`${depth}${'sentence' in b ? b.sentence : b.kind}: ${own} ${behind}`);
        if ('body' in b && Array.isArray(b.body)) go(b.body, `${depth}  `);
      }
    };
    go(model.blocks, '');
    return out;
  };
  assert.deepEqual(
    at(`profile('Site');

test('t', async () => {
  await pb('one');
  profile('Shop');
  await pb('two', { profile: 'Pega' });
  await pb('three:', { profile: 'Pega' }, async () => {
    await pb('four');
    profile('Bank');
  });
});`),
    [
      'code: - -',
      'code: - Site',
      // What holds steps is under the one at the end of them.
      'test: Shop Site',
      '  one: Site Site',
      '  code: Site Shop',
      '  two: Pega Shop',
      '  three:: Pega Shop',
      '    four: Pega Pega',
      '    code: Pega Bank',
    ],
  );
  // Nothing of the asking is left in the blocks.
  const shop = parseSpec(fixture);
  profilesAt(shop);
  assert.equal(emitSpec(shop), fixture);
});
