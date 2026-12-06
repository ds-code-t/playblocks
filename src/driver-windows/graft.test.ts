// The quick look before waiting for an app's web content (Grok's Casita retest, round 3).
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { RecordedUiaBackend } from './backend.ts';
import { graftPageCount, WindowsDriver } from './driver.ts';

function serve(body: unknown): Promise<Server> {
  const s = createServer((_q, r) => {
    r.setHeader('content-type', 'application/json');
    r.end(JSON.stringify(body));
  });
  return new Promise((res) => s.listen(0, '127.0.0.1', () => res(s)));
}
const portOf = (s: Server) => (s.address() as AddressInfo).port;

test('a port with no page targets counts 0; a page counts', async () => {
  const none = await serve([]);
  const one = await serve([{ type: 'page' }, { type: 'service_worker' }]);
  try {
    assert.equal(await graftPageCount(portOf(none)), 0);
    assert.equal(await graftPageCount(portOf(one)), 1);
  } finally {
    none.close();
    one.close();
  }
});

test('a port that does not answer counts 0 within about a second', async () => {
  // A server that never answers.
  const s = createServer(() => {});
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  try {
    const t0 = Date.now();
    assert.equal(await graftPageCount(portOf(s), 300), 0);
    assert.ok(Date.now() - t0 < 1500);
  } finally {
    s.closeAllConnections();
    s.close();
  }
});

test('settleGraft gives up at once when the port has no page (Notepad)', async () => {
  const none = await serve([]);
  try {
    const d = new WindowsDriver(
      new RecordedUiaBackend([{ type: 'Window', name: 'x', runtimeId: '1' } as never]),
      { app: 'notepad.exe' },
    );
    d.graft = { port: portOf(none) };
    const t0 = Date.now();
    assert.equal(await d.settleGraft(5000), false);
    assert.ok(Date.now() - t0 < 1500, 'it did not wait the 5 s');
  } finally {
    none.close();
  }
});
