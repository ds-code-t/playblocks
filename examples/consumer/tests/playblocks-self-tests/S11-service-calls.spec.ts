// Service calls through the same test server: REST and SOAP stored as data (data/calls/), a call
// written inline, a SQLite query, and calls as steps with their records.
import { expect } from '@playwright/test';
import { call, data, pb, resolve, test } from 'playblocks';

test('REST: a call stored as data, with its input from the step', async ({}, testInfo) => {
  // Each test sends its own ref, so tests in other workers never see each other's orders.
  const ref = `t${testInfo.workerIndex}-${Date.now()}`;
  await pb(`call the "createOrder" Service passing "{{({ 'item': 'Pens', 'qty': 4, 'ref': '${ref}' })}}"`, {
    name: 'order',
  });
  expect(resolve('{{order.$RETURN.status}}')).toBe(201);
  expect(resolve('{{order.$RETURN.body.id}}')).toBe(`O-${ref}`);
  expect(resolve('{{order.$RETURN.body.total}}')).toBe(10);
  // A failing status the call expects to be 201 fails the step.
  await expect(pb('call the "createOrder" Service passing "{{({ \'qty\': 1 })}}"')).rejects.toThrow(/400/);
});

test('REST from code, and a GET', async () => {
  const r = await call({ endpoint: `http://127.0.0.1:${process.env.PLAYBLOCKS_DEMO_PORT}/api/orders/O-7` });
  expect(r.status).toBe(200);
  expect((r.body as { status: string }).status).toBe('shipped');
});

test('SOAP: a call stored as data; the answer is the body, read like any data', async () => {
  data.set('item', 'Pens');
  await pb('call the "getPrice" Service', { name: 'price' });
  expect(String(resolve('{{price.$RETURN.body.GetPriceResponse.price}}'))).toBe('6');
});

test('SQLite: a query whose values become bound parameters', async () => {
  data.set('qty', 5);
  await pb('call the "stock" Service', { name: 'stockQuery' });
  expect(resolve('{{stockQuery.$RETURN.rows[0].doubled}}')).toBe(10);
});

test('a slow service: the call waits for it', async () => {
  const r = await call({ endpoint: `http://127.0.0.1:${process.env.PLAYBLOCKS_DEMO_PORT}/api/slow?ms=200` });
  expect(r.status).toBe(200);
  expect(r.ms).toBeGreaterThanOrEqual(150);
});
