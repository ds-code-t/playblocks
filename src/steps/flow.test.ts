// What a flow is given where nobody writes it out: a default and a set's value that name a reference, filled
// where the flow runs. And the project's flow files, each loaded by itself.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  data,
  defines,
  type Flow,
  type FlowOptions,
  flow,
  flowNamed,
  getWorkerScope,
  resetScopes,
  runInScope,
  Scope,
  step,
} from '../data/index.ts';
import { loadFlows, unfound } from './flows.ts';
import './index.ts';

const inTest = <T>(fn: () => Promise<T>): Promise<T> => {
  resetScopes();
  return runInScope(new Scope('test', 'a test', getWorkerScope()), fn);
};
/** A flow that gives what its function is given, and what its steps read by the same names. */
const taking = (inputs: FlowOptions['inputs'], sets?: FlowOptions['sets']): Flow<unknown> =>
  flow('Pay', { inputs, sets }, async (given) => {
    for (const [name, v] of Object.entries(given)) assert.deepEqual(data.get(name), v, name);
    return given;
  });

test('a default and a value of a set that name a reference are filled as the flow runs, each as its kind', async () => {
  const pay = taking(
    { size: { kind: 'number', default: '{{who}}' }, note: { kind: 'text', default: 'for {{name}}' } },
    { usual: {}, big: { size: '{{most}}' } },
  );
  await inTest(async () => {
    data.set('who', '5');
    data.set('name', 'Ada');
    assert.deepEqual(await pay(), { size: 5, note: 'for Ada' });
    data.set('who', '6');
    assert.deepEqual(await pay(), { size: 6, note: 'for Ada' }, 'as it is at each run');
    data.set('most', '12');
    assert.deepEqual(await pay({}, { set: 'big' }), { size: 12, note: 'for Ada' });
    // What the call gives, and what the context has of the name, come before both.
    assert.deepEqual(await pay({ size: 1 }, { set: 'big' }), { size: 1, note: 'for Ada' });
    await step('a group', async () => {
      data.step.set('size', '7');
      assert.deepEqual(await pay({}, { context: true }), { size: 7, note: 'for Ada' });
    });
    data.set('who', 'many');
    await assert.rejects(pay(), /the size of "Pay" is a number, and this is "many"/);
    data.forget('who');
    await assert.rejects(pay(), /the size of "Pay" is a number, and this is nothing/);
  });
});

test('one reference alone is what it names; in a map or a list each is filled where it stands', async () => {
  const day = new Date(0);
  const of = (usual: unknown) => taking({ order: { kind: 'data', default: usual } });
  await inTest(async () => {
    data.set('order', { id: 7 });
    data.set('who', 'Ada');
    assert.deepEqual(await of('{{order}}')(), { order: { id: 7 } });
    assert.deepEqual(await of({ by: '{{who}}', at: [day, '{{order.id}}'] })(), {
      order: { by: 'Ada', at: [day, '7'] },
    });
    assert.deepEqual(await of([1, 'as it is'])(), { order: [1, 'as it is'] });
  });
});

test('in isolation a default reads what a flow in isolation reads: a name of the test is nothing there', async () => {
  const pay = taking({ size: { kind: 'number', default: '{{who}}' } });
  await inTest(async () => {
    data.set('who', '5');
    await assert.rejects(pay({}, { isolated: true }), /the size of "Pay" is a number, and this is nothing/);
    assert.deepEqual(await pay({ size: 2 }, { isolated: true }), { size: 2 });
  });
});

test('a default may name another input, in any order; its own name is what stands around the flow', async () => {
  const pay = taking({
    total: { kind: 'text', default: '{{each}} each' },
    each: { kind: 'text', default: '{{size}}' },
    size: { kind: 'text', default: 'Small' },
    who: { kind: 'text', default: '{{who}}' },
  });
  await inTest(async () => {
    data.set('who', 'Ada');
    data.set('size', 'of the test');
    assert.deepEqual(await pay(), { total: 'Small each', each: 'Small', size: 'Small', who: 'Ada' });
    assert.deepEqual(await pay({ size: 'L', who: 'Bo' }), {
      total: 'L each',
      each: 'L',
      size: 'L',
      who: 'Bo',
    });
    // Two that name each other are each other where the call gives one, and nobody's where it gives none.
    const either = taking({
      from: { kind: 'text', default: '{{to}}' },
      to: { kind: 'text', default: '{{from}}' },
    });
    assert.deepEqual(await either({ to: 'B' }), { from: 'B', to: 'B' });
    await assert.rejects(either(), /"Pay": its inputs "from", "to" are each filled with another of them/);
  });
});

test('a default that names what is worked out waits for it, also where that is async', async () => {
  let made = 0;
  const pay = taking({ id: { kind: 'text', default: 'no. {{order.id}}' } });
  await inTest(async () => {
    defines({ order: async () => ({ id: String(++made) }) });
    assert.deepEqual(await pay(), { id: 'no. 1' });
  });
});

const flowsOf = (name: string, more = '') =>
  `import { flow } from 'playblocks';\n${more}flow('${name}', async () => '${name}');\n`;

test('a flow file that does not load takes no other along, and whoever finds no flow of a name is told of it', async (t) => {
  const dir = tempDir(t, 'pb-flowfiles-');
  for (const d of ['flows', 'node_modules/playblocks']) mkdirSync(join(dir, d), { recursive: true });
  const write = (file: string, text: string) => writeFileSync(join(dir, file), text);
  write('package.json', '{ "type": "module" }\n');
  // What the flows import is this very library, which no unit test has built.
  write('node_modules/playblocks/package.json', '{ "type": "module", "exports": "./index.js" }');
  write(
    'node_modules/playblocks/index.js',
    `export { flow } from '${import.meta.resolve('../data/index.ts')}';`,
  );
  write('flows/aa.ts', flowsOf('PB loads A', `throw new Error('no key\\nof the shop');\n`));
  write('flows/bb.ts', flowsOf('PB loads B'));
  // Asked for at once, each waits until all is loaded.
  const [first, second] = await Promise.all(
    [1, 2].map(async () => {
      const not = await loadFlows(dir);
      assert.ok(flowNamed('PB loads B'));
      return not;
    }),
  );
  assert.deepEqual(first, [{ file: 'flows/aa.ts', names: ['PB loads A'], why: 'no key' }]);
  assert.equal(second, first, 'and is told of the same');
  assert.equal(
    await unfound('PB loads A', 'usual', dir),
    'this may be because flows/aa.ts, which defines "PB loads A", does not load: no key',
  );
  assert.equal(await unfound('PB loads C', 'usual', dir), 'usual; flows/aa.ts does not load: no key');
});
