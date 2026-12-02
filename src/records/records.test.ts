import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { classifyError, newLaunchId, recordEvent, slug, zip } from './index.ts';

test('error scopes', () => {
  assert.equal(classifyError('page.goto: net::ERR_CONNECTION_REFUSED at http://x', []), 'environmental');
  assert.equal(classifyError('Request failed with 503', []), 'environmental');
  assert.equal(classifyError('case CASE-77 not found', ['CASE-77']), 'entity');
  assert.equal(classifyError('expected 1 to be 2', ['CASE-77']), 'universal');
});

test('ids and slugs', () => {
  assert.match(newLaunchId(new Date(2026, 11, 1, 9, 5, 7)), /^20261201-090507-[0-9a-f]{4}$/);
  assert.equal(slug('Check out: the "Pay" button!'), 'check-out-the-pay-button');
});

test('events outside a test are a no-op', () => {
  assert.equal(recordEvent({ type: 'log', msg: 'x' }), false);
});

test('zip round trip', () => {
  const files = [
    { name: 'a/record.json', data: Buffer.from('{"ok":true}') },
    { name: 'b.txt', data: Buffer.from('hello '.repeat(100)) },
  ];
  const buf = zip(files);
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  // Read local entries back.
  let off = 0;
  for (const f of files) {
    assert.equal(buf.readUInt32LE(off), 0x04034b50);
    const csize = buf.readUInt32LE(off + 18);
    const nlen = buf.readUInt16LE(off + 26);
    assert.equal(buf.subarray(off + 30, off + 30 + nlen).toString(), f.name);
    const data = inflateRawSync(buf.subarray(off + 30 + nlen, off + 30 + nlen + csize));
    assert.deepEqual(data, f.data);
    off += 30 + nlen + csize;
  }
});
