// Certificate tools: the chain a site serves, the settings Node sees, and trust as the person's own act.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:tls';
import { join } from 'node:path';
import { test } from 'node:test';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { tempDir } from '../../scripts/testkit.ts';
import { certOps, fetchChain, proxyFor } from './certs.ts';

// A self-signed certificate made for this test only (CN pb-test.local, 127.0.0.1).
const KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgUHG5/ZNpg12Xizuj
FmNMB7NIgA+1OaisvHa0L5TT7D6hRANCAAR1JyZI5t0iIuN9ms1Q9kt0m9vHWiV3
4bOy7o7FSPI5FD8mlGu0j+LDWsnKICl1t6WE8teHgBtR/gluYd2DZ+cC
-----END PRIVATE KEY-----`;
const CERT = `-----BEGIN CERTIFICATE-----
MIIBpjCCAU2gAwIBAgIUWMxS8xMSk/fZBCyRZt+4/XZYd94wCgYIKoZIzj0EAwIw
GDEWMBQGA1UEAwwNcGItdGVzdC5sb2NhbDAgFw0yNjEyMTYyMjU1MTJaGA8yMTI2
MTEyMjIyNTUxMlowGDEWMBQGA1UEAwwNcGItdGVzdC5sb2NhbDBZMBMGByqGSM49
AgEGCCqGSM49AwEHA0IABHUnJkjm3SIi432azVD2S3Sb28daJXfhs7LujsVI8jkU
PyaUa7SP4sNaycogKXW3pYTy14eAG1H+CW5h3YNn5wKjczBxMB0GA1UdDgQWBBSv
lk8ES+oqC+HrNgbtCYHQTOTZczAfBgNVHSMEGDAWgBSvlk8ES+oqC+HrNgbtCYHQ
TOTZczAPBgNVHRMBAf8EBTADAQH/MB4GA1UdEQQXMBWCDXBiLXRlc3QubG9jYWyH
BH8AAAEwCgYIKoZIzj0EAwIDRwAwRAIgHL8yVapKNnT7Ojz0X+mZOoX8R/mESk0C
tGVN5pJqCoACIFSR5OfvgswJewkG9y+qyLfehri4wGhru9g3i10eBo+a
-----END CERTIFICATE-----`;

async function site(t: import('node:test').TestContext): Promise<number> {
  const srv = createServer({ key: KEY, cert: CERT }, (s) => s.end());
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  return (srv.address() as import('node:net').AddressInfo).port;
}

test('cert.chain: the chain a site serves and why this machine does not trust it; nothing changes', async (t) => {
  const port = await site(t);
  const got = await fetchChain(`127.0.0.1:${port}`, { proxy: false });
  assert.equal(got.trusted, false);
  assert.match(got.why ?? '', /SELF_SIGNED/);
  assert.equal(got.chain.length, 1);
  assert.equal(got.chain[0].subject, 'CN=pb-test.local');
  assert.equal(got.chain[0].selfSigned, true);
  assert.ok(got.chain[0].altNames?.includes('IP Address:127.0.0.1'));
  // The operation gives the same, and reads only.
  const op = await invoke(
    new Registry().add(...certOps),
    'cert.chain',
    { address: `127.0.0.1:${port}`, proxy: false, pem: true },
    { surface: SURFACES.mcp },
  );
  const first = op.items?.[0] as { chain: { pem?: string }[] } | undefined;
  assert.equal(first?.chain[0].pem?.trim(), CERT.trim());
  // With the certificate as an authority it is trusted.
  assert.equal((await fetchChain(`https://127.0.0.1:${port}/x`, { proxy: false, ca: [CERT] })).trusted, true);
});

test('the proxy for an address: the environment, NO_PROXY respected', (t) => {
  const was = { ...process.env };
  t.after(() => {
    for (const k of [
      'HTTPS_PROXY',
      'HTTP_PROXY',
      'NO_PROXY',
      'https_proxy',
      'http_proxy',
      'no_proxy',
      'ALL_PROXY',
      'all_proxy',
    ])
      if (was[k] === undefined) delete process.env[k];
      else process.env[k] = was[k];
  });
  for (const k of ['https_proxy', 'http_proxy', 'no_proxy', 'all_proxy', 'ALL_PROXY']) delete process.env[k];
  process.env.HTTPS_PROXY = 'http://proxy.example:3128';
  process.env.NO_PROXY = 'localhost,.internal.example';
  assert.equal(proxyFor('github.com'), 'http://proxy.example:3128');
  assert.equal(proxyFor('localhost'), undefined);
  assert.equal(proxyFor('build.internal.example'), undefined);
});

test("cert.trust is the person's, in the Workbench: an agent is refused; the trust is recorded", async (t) => {
  const port = await site(t);
  const dir = tempDir(t, 'pb-cert-');
  const reg = new Registry().add(...certOps);
  const fp = (await fetchChain(`127.0.0.1:${port}`, { proxy: false })).chain[0].fingerprint;
  const input = { address: `127.0.0.1:${port}`, fingerprint: fp };
  const agent = await invoke(reg, 'cert.trust', input, { surface: SURFACES.agent, cwd: dir });
  assert.equal(agent.ok, false);
  assert.equal(agent.err?.code, 'E_TIER');
  const unasked = await invoke(reg, 'cert.trust', input, { surface: SURFACES.gui, cwd: dir });
  assert.equal(unasked.ok, false, 'a call from the Workbench page that is not the person');
  const person = await invoke(reg, 'cert.trust', input, {
    surface: SURFACES.guiHuman,
    cwd: dir,
    actor: 'person',
  });
  assert.equal(person.ok, true, JSON.stringify(person));
  const kept = JSON.parse(readFileSync(join(dir, '.playblocks', 'certs', 'trusted.json'), 'utf8'));
  assert.equal(kept[0].fingerprint, fp);
  assert.equal(kept[0].by, 'the person');
  assert.ok(existsSync(join(dir, '.playblocks', 'certs', 'bundle.pem')));
  const settings = await invoke(reg, 'cert.settings', {}, { surface: SURFACES.agent, cwd: dir });
  const s = settings.items?.[0] as { trusted: { fingerprint: string }[]; use: string };
  assert.equal(s.trusted[0].fingerprint, fp);
  assert.match(s.use, /NODE_EXTRA_CA_CERTS=/);
});
