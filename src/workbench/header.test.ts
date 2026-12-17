import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { emitSpec, parseSpec } from './spec.ts';

// Dan, m30: the canvas shows only test steps; imports, boilerplate and file headers are
// not blocks. site/header.js keeps the leading header aside on open and puts it back on save.
type Split = { header: { kind: string }[]; body: { kind: string }[] };
const ctx = { window: {} as { pbHeader?: { split(b: unknown[]): Split; isFileHeader(c: string): boolean } } };
runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'header.js'), 'utf8'), {
  ...ctx,
  globalThis: ctx.window,
});
const pb = ctx.window.pbHeader!;
const examples = join(import.meta.dirname, '..', '..', 'examples', 'consumer', 'tests');

test('the leading imports and comments are the header; the first test starts the body', () => {
  const src = readFileSync(join(examples, 'playblocks-self-tests', 'S9-tables-and-rows.spec.ts'), 'utf8');
  const { header, body } = pb.split(parseSpec(src).blocks);
  assert.deepEqual(
    [...header].map((b) => b.kind),
    ['code', 'code'],
  );
  assert.equal(body[0].kind, 'test');
  assert.equal(pb.isFileHeader("import { pb } from 'playblocks';\n// note"), true);
  assert.equal(pb.isFileHeader('const x = 1;'), false, 'plain code stays a block (principle 14)');
});

test('every example file saves byte for byte with its header kept aside and put back', () => {
  for (const f of readdirSync(examples).filter((n) => n.endsWith('.spec.ts'))) {
    const src = readFileSync(join(examples, f), 'utf8');
    const model = parseSpec(src);
    const { header, body } = pb.split(model.blocks);
    const back = emitSpec({ ...model, blocks: [...header, ...body] as typeof model.blocks });
    assert.equal(back, src, f);
    assert.ok(
      [...body].every(
        (b, k) => k > 0 || b.kind !== 'code' || !pb.isFileHeader((b as { code?: string }).code ?? ''),
      ),
      `${f}: no header block is left on the canvas`,
    );
  }
});
