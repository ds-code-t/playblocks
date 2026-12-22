import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OpContext } from '../registry/index.ts';
import { nodeFp, Snapshot } from '../snapshot/index.ts';
import { snap } from './ops.ts';

test('snap cuts the outline: some roles, one part, fingerprints off', async () => {
  const page = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<form data-pb-box="0,0,400,200"><button data-pb-box="10,10,80,30">Save</button><a href="#x" data-pb-box="100,10,80,30">Help</a></form><button data-pb-box="10,300,80,30">Other</button>',
  });
  const s: Record<string, unknown> = { id: 's1', kind: 'browser', lastFile: 'x.json' };
  const m = {
    get: () => s,
    snap: async () => page,
  };
  const ctx = { services: { sessions: m }, cwd: '.', mode: 'human' } as unknown as OpContext;
  // Element lines only (a section heading such as `# form` has no fingerprint).
  const lines = async (input: Record<string, unknown>) =>
    (((await snap.run(input, ctx)) as unknown[]).slice(1) as string[]).filter((l) => /^n\d/.test(l));

  const buttons = await lines({ roles: ['button'] });
  assert.deepEqual(
    buttons.map((l) => /"([^"]+)"/.exec(l)?.[1]),
    ['Save', 'Other'],
  );
  const form = page.nodes.find((n) => n.role === 'form' || n.tag === 'form')!;
  const under = await lines({ under: `fp:${nodeFp(page, form)}` });
  assert.ok(
    under.some((l) => l.includes('"Save"')) && under.some((l) => l.includes('"Help"')),
    under.join('\n'),
  );
  assert.equal(
    under.some((l) => l.includes('"Other"')),
    false,
  );
  await assert.rejects(
    lines({ under: 'fp:000000000000' }),
    (e: { code: string }) => e.code === 'E_NOT_FOUND',
  );

  assert.ok((await lines({})).every((l) => / fp:[0-9a-f]{12}$/.test(l)));
  assert.ok((await lines({ fp: 'none' })).every((l) => !/ fp:/.test(l)));
  // A part is named by its fingerprint, its ref, or as a step names it.
  assert.deepEqual(await lines({ under: form.ref }), under);
  assert.deepEqual(
    (await lines({ under: 'the "Save" Button', fp: 'none' })).map((l) => l.replace(/^n\d+ /, '')),
    ['button "Save"'],
  );
});
