// Proxy and certificate maps (Dan, voice, 2026-12-06 00:05 to 00:12, locked): named entries,
// "system" as each map's default, strict mode, the variables programs get, the root-cause flag and
// the doctor's local checks.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  chooseCertificate,
  chooseProxy,
  NETWORK_DEFAULTS,
  type NetworkSettings,
  networkDoctor,
  networkEnv,
  networkRootCause,
  playwrightProxy,
} from './network.ts';

// A self-signed certificate valid until 2126, made for this test.
const PEM = `-----BEGIN CERTIFICATE-----
MIIBuzCCAWGgAwIBAgIUBnsgvPDVBpotXfIeE0h5wSZ+b5UwCgYIKoZIzj0EAwIw
MjEbMBkGA1UEAwwSUGxheUJsb2NrcyBUZXN0IENBMRMwEQYDVQQKDApQbGF5Qmxv
Y2tzMCAXDTI2MTIwNjEwMzYzOFoYDzIxMjYxMTEyMTAzNjM4WjAyMRswGQYDVQQD
DBJQbGF5QmxvY2tzIFRlc3QgQ0ExEzARBgNVBAoMClBsYXlCbG9ja3MwWTATBgcq
hkjOPQIBBggqhkjOPQMBBwNCAATyITocGBsh6LFpue+qglP+rDXYsfLoyLsIGRwv
FEu8ytNEQebVkm9q68+vpZXz1m5ldJvzLewsPe5ayxhUiI1Lo1MwUTAdBgNVHQ4E
FgQUxXGiAhLczmeBal4BHdH4Rfj1df0wHwYDVR0jBBgwFoAUxXGiAhLczmeBal4B
HdH4Rfj1df0wDwYDVR0TAQH/BAUwAwEB/zAKBggqhkjOPQQDAgNIADBFAiEA7nR6
GSA6KRzyuKhSsGARB/ni7/7kYX9s93+NWHn1O/wCIBH8Rt/dyvJxbJBtSpx38B3y
2l38wQ8HD0snbZz0aeWO
-----END CERTIFICATE-----
`;

const net = (p: Partial<NetworkSettings> = {}): NetworkSettings => ({
  ...NETWORK_DEFAULTS,
  ...p,
  proxies: { ...NETWORK_DEFAULTS.proxies, ...(p.proxies ?? {}) },
  certificates: { ...NETWORK_DEFAULTS.certificates, ...(p.certificates ?? {}) },
});

test('"system" is the default entry: the machine\'s own proxy, left as it is for browsers', () => {
  const env = { HTTPS_PROXY: 'http://corp:8080', NO_PROXY: 'localhost,.internal' };
  const p = chooseProxy(net(), undefined, env);
  assert.equal(p.name, 'system');
  assert.match(p.source, /system \(http:\/\/corp:8080/);
  assert.equal(playwrightProxy(net(), undefined, env), undefined);
  assert.deepEqual(networkEnv(net(), {}, process.cwd(), env), {
    HTTPS_PROXY: 'http://corp:8080',
    HTTP_PROXY: 'http://corp:8080',
    NO_PROXY: 'localhost,.internal',
  });
});

test('named entries, by name or as the default; strict refuses "system"', () => {
  const st = net({
    proxies: {
      qa: { url: 'http://qa-proxy:3128', noProxy: ['localhost'], username: 'ada', passwordVar: 'QA_PW' },
    },
    proxy: 'qa',
  });
  const env = { QA_PW: 's3cret' };
  assert.deepEqual(playwrightProxy(st, undefined, env), {
    server: 'http://qa-proxy:3128',
    bypass: 'localhost',
    username: 'ada',
    password: 's3cret',
  });
  assert.equal(networkEnv(st, {}, process.cwd(), env).HTTPS_PROXY, 'http://ada:s3cret@qa-proxy:3128/');
  assert.equal(playwrightProxy(st, 'system', {}), undefined);
  assert.throws(() => chooseProxy(st, 'nope'), /no proxy named "nope"/);
  assert.throws(() => chooseProxy(net({ strict: true })), /only named entries/);
});

test('a certificate found by its file, its subject or its fingerprint', (t) => {
  const dir = tempDir(t, 'pb-net-');
  mkdirSync(join(dir, 'certs'));
  writeFileSync(join(dir, 'certs', 'corp.pem'), PEM);
  const st = net({
    certificates: {
      byFile: { file: 'certs/corp.pem' },
      bySubject: { subject: 'PlayBlocks Test CA' },
      byPrint: {
        fingerprint:
          'BE:CB:A4:04:26:2F:7C:62:6C:E6:18:BE:85:43:AC:EB:B7:90:FB:21:84:C9:70:2E:12:05:47:3C:A3:E0:DC:49',
      },
      missing: { subject: 'Nobody' },
    },
  });
  for (const n of ['byFile', 'bySubject', 'byPrint'])
    assert.equal(chooseCertificate(st, n, dir).file, join(dir, 'certs', 'corp.pem'), n);
  assert.throws(() => chooseCertificate(st, 'missing', dir), /no PEM file/);
  assert.equal(
    networkEnv({ ...st, certificate: 'bySubject' }, {}, dir, {}).NODE_EXTRA_CA_CERTS,
    join(dir, 'certs', 'corp.pem'),
  );
});

test('certificate and proxy errors are named as the likely root cause', () => {
  const st = net();
  assert.match(
    networkRootCause(
      'request to https://api.shop.test/orders failed: unable to get local issuer certificate',
      st,
      {},
    )!,
    /likely root cause \(certificate\).*api\.shop\.test.*certificates: system/,
  );
  assert.match(
    networkRootCause('net::ERR_PROXY_CONNECTION_FAILED at https://x.test/', st, {})!,
    /\(proxy\).*proxy used: system/,
  );
  assert.equal(networkRootCause('Timeout 5000ms exceeded', st), undefined);
});

test('the doctor: valid certificates, machine-wide overrides, NODE_TLS_REJECT_UNAUTHORIZED', async (t) => {
  const dir = tempDir(t, 'pb-net-');
  writeFileSync(join(dir, 'corp.pem'), PEM);
  const st = net({
    certificates: { corp: { file: 'corp.pem' } },
    proxies: { qa: { url: 'http://qa:1' } },
    proxy: 'qa',
  });
  const lines = await networkDoctor(st, {
    cwd: dir,
    env: { HTTPS_PROXY: 'http://machine:8080', NODE_TLS_REJECT_UNAUTHORIZED: '0' },
  });
  assert.ok(
    lines.some((l) => l.level === 'ok' && /certificate "corp".*valid for \d+ more days/.test(l.text)),
  );
  assert.ok(lines.some((l) => l.level === 'warn' && /HTTPS_PROXY=http:\/\/machine:8080.*"qa"/.test(l.text)));
  assert.ok(lines.some((l) => l.level === 'error' && /NODE_TLS_REJECT_UNAUTHORIZED=0/.test(l.text)));
});
