import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeCall, makeFlow, makeTest, nameFrom, stepValues } from './makeinto.ts';
import { tempDir } from '../../scripts/testkit.ts';

const STEPS = [
  'navigate to the "Kitchen" Page',
  'enter "Ada" into the "Full name" Textbox, then select "Medium" from the "Size" Dropdown',
  'enter "{{already}}" into the "Note" Textbox',
  'click the "Submit" Button',
];

test('values typed become inputs with names from what they go into', () => {
  assert.equal(nameFrom('Full name'), 'fullName');
  const v = stepValues(STEPS);
  assert.deepEqual(
    v.map((x) => [x.step, x.phrase, x.value, x.name]),
    [
      [1, 0, 'Ada', 'fullName'],
      [1, 1, 'Medium', 'size'],
    ],
  );
});

test('a flow: inputs with defaults; a test: the values as a table; a call: query and body as inputs', (ctx) => {
  const dir = tempDir(ctx, 'pb-make-');
  const v = stepValues(STEPS);
  const f = makeFlow(dir, 'Order a shirt', STEPS, v);
  assert.equal(f.file, 'flows/order-a-shirt.ts');
  assert.equal(f.run, 'run "Order a shirt"');
  const flow = readFileSync(join(dir, f.file), 'utf8');
  assert.match(flow, /\n {2}async \(\) => \{/);
  assert.match(
    flow,
    /await pb\('enter "\{\{fullName\}\}" into the "Full name" Textbox, then select "\{\{size\}\}" from the "Size" Dropdown'\);/,
  );
  assert.match(
    flow,
    /flow\(\n {2}'Order a shirt',\n {2}\{\n {4}inputs: \{\n {6}fullName: \{ kind: 'text', default: 'Ada' \},\n {6}size: \{ kind: 'text', default: 'Medium' \},\n {4}\},\n {2}\},/,
  );
  const t = makeTest(dir, 'Order a shirt', STEPS, v.slice(0, 1));
  const spec = readFileSync(join(dir, t.file), 'utf8');
  assert.match(
    spec,
    /eachRow\(table\(\[\["fullName"\], \["Ada"\]\]\), 'Order a shirt \(\{\{fullName\}\}\)', async \(\) => \{/,
  );
  const c = makeCall(dir, 'Get price', {
    method: 'post',
    url: 'http://x.test/api/price?item=pen',
    headers: { 'content-type': 'application/json', cookie: 'a=b' },
    body: '{"qty":2,"meta":{"a":1}}',
  });
  assert.equal(c.call, 'call the "get-price" Service');
  const def = JSON.parse(readFileSync(join(dir, c.file), 'utf8'));
  assert.deepEqual(def, {
    protocol: 'http',
    method: 'POST',
    endpoint: 'http://x.test/api/price',
    query: { item: '{{item}}' },
    headers: { 'content-type': 'application/json' },
    body: { qty: '{{qty}}', meta: { a: 1 } },
    defaults: { item: 'pen', qty: 2 },
  });
});
