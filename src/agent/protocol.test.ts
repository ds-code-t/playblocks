import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PbError } from '../registry/index.ts';
import { cdpDescribe, cdpMethods } from './ops.ts';
import { cdpFailure, describeProtocol, protocolCandidates } from './protocol.ts';

test('cdp.describe lists Network.getResponseBody parameters and result', () => {
  const d = describeProtocol('Network.getResponseBody');
  assert.equal('parameters' in d, true);
  if (!('parameters' in d)) return;
  assert.ok(d.parameters.some((p) => p.name === 'requestId'));
  assert.ok(d.returns.some((p) => p.name === 'body'));
  assert.ok(d.returns.some((p) => p.name === 'base64Encoded'));
});

test('cdp.describe and cdp.methods are the same list the operations return', () => {
  const described = cdpDescribe.run({ name: 'Network' }, {} as never) as { methods: string[] };
  assert.ok(described.methods.includes('Network.getResponseBody'));
  const listed = cdpMethods.run({ domain: 'Network' }, {} as never) as { methods: string[] };
  assert.ok(listed.methods.includes('Network.getResponseBody'));
  const domains = cdpMethods.run({}, {} as never) as { domains: string[] };
  assert.ok(domains.domains.includes('Network'));
  assert.ok(domains.domains.includes('Runtime'));
});

test('a misspelled method returns candidates', () => {
  const candidates = protocolCandidates('Network.getResponseBdy');
  assert.ok(candidates.includes('Network.getResponseBody'), candidates.join(','));
  assert.throws(
    () => describeProtocol('Network.getResponseBdy'),
    (e: unknown) => {
      assert.ok(e instanceof PbError);
      assert.equal(e.code, 'E_INPUT');
      assert.ok(e.candidates?.includes('Network.getResponseBody'));
      assert.match(e.possibleCause ?? '', /may|might|could/);
      return true;
    },
  );
});

test('an experimental method Chrome does not have is a clear reply', () => {
  const e = cdpFailure('WebMCP.listTools', new Error("WebMCP.listTools wasn't found"));
  assert.equal(e.code, 'E_UNSUPPORTED');
  assert.match(e.message, /not in this Chrome/);
  assert.match(e.possibleCause ?? '', /may|might|could/);
});
