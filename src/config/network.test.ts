// Proxy and certificate maps: named entries,
// "system" as each map's default, strict mode, the variables programs get, the root-cause flag and
// the doctor's local checks.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { PbError } from '../registry/index.ts';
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
  assert.equal(playwrightProxy(net(), undefined, env), undefined);
  // On Windows "system" reads the machine's own panels (the next test covers them with fixtures).
  if (process.platform === 'win32') return;
  assert.match(p.source, /system \(.*http:\/\/corp:8080/);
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

test('a certificate or proxy error is named as the likely root cause where the network said so', () => {
  const st = net();
  const says = (e: Error, use = st) => networkRootCause(e, use, {});
  const failed = 'request to https://api.shop.test/orders failed: unable to get local issuer certificate';
  assert.match(
    says(Object.assign(new Error(failed), { code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' }))!,
    /likely root cause \(certificate\).*api\.shop\.test.*certificates: system/,
  );
  // As Node's own fetch tells it: under the cause.
  const under = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
  assert.match(says(new TypeError('fetch failed', { cause: under }))!, /\(certificate\).*has expired/);
  const page = (code: string) => new Error(`page.goto: net::${code} at https://x.test/\nCall log:\n`);
  assert.match(says(page('ERR_PROXY_CONNECTION_FAILED'))!, /\(proxy\).*for x\.test; proxy used: system/);
  assert.match(says(page('ERR_CERT_DATE_INVALID'))!, /\(certificate\).*has expired for x\.test/);
  assert.match(says(page('ERR_CERT_REVOKED'))!, /\(certificate\): the browser does not accept/);
  // Who asked for a login is told only where a proxy stands between.
  const office = net({ proxies: { office: { url: 'http://office:1' } }, proxy: 'office' });
  assert.match(says(page('ERR_INVALID_AUTH_CREDENTIALS'), office)!, /the proxy, or the site itself, asked/);
  assert.equal(says(page('ERR_INVALID_AUTH_CREDENTIALS')), undefined);
  const call = (cause: object) => new PbError('E_ASSERT', 'call x: expected status 200, got 407', { cause });
  assert.match(says(call({ status: 407 }))!, /the proxy asked for a login/);
  assert.match(
    says(call({ status: 0, error: 'apiRequestContext.fetch: self-signed certificate' }))!,
    /self-s/,
  );
  // What a check, or the test's own code, quotes is no word of the network's.
  for (const e of [
    new Error('Timeout 5000ms exceeded'),
    page('ERR_NAME_NOT_RESOLVED'),
    call({ status: 500 }),
    new PbError('E_ASSERT', 'Cell #1 is "Order 407", not "Order 408"'),
    new PbError('E_ASSERT', 'Cell #1 is "certificate has expired, net::ERR_CERT_DATE_INVALID", not "x"'),
    new Error('locator.click: Timeout 300ms exceeded.\n  - <p>page.goto: net::ERR_PROXY_AUTH</p> from it'),
    Object.assign(new Error('certificate has expired !== ok'), { code: 'ERR_ASSERTION' }),
  ])
    assert.equal(says(e), undefined, e.message);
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

test('"system" and "environment": two entries, each chosen by name, no hidden precedence', async () => {
  const { readSystemProxy, runPac, serverList, systemProxyFor } = await import('./sysproxy.ts');
  // What the Windows helper reads from Internet Options and WinHTTP.
  const io = { enabled: true, server: 'http=corp:8080;https=corp:8443', override: '<local>;*.intra.example' };
  assert.deepEqual(serverList('http=corp:8080;https=corp:8443').byScheme, {
    http: 'corp:8080',
    https: 'corp:8443',
  });
  const sp = readSystemProxy({ platform: 'win32', read: () => io });
  assert.match(sp.source, /Windows Internet Options/);
  assert.equal(systemProxyFor('https://shop.example/x', sp).server, 'http://corp:8443');
  assert.equal(systemProxyFor('http://shop.example/x', sp).server, 'http://corp:8080');
  assert.equal(systemProxyFor('https://app.intra.example/', sp).server, undefined);
  assert.equal(systemProxyFor('http://intranet/', sp).server, undefined);
  // WinHTTP when Internet Options sets nothing.
  const wh = readSystemProxy({
    platform: 'win32',
    read: () => ({ enabled: false, winhttpServer: 'wh:3128', winhttpBypass: '*.local;<local>' }),
  });
  assert.match(wh.source, /WinHTTP: wh:3128/);
  assert.deepEqual(wh.bypass, ['*.local', '<local>']);
  // Settings that cannot be read are said to be unknown, never guessed.
  const broken = readSystemProxy({
    platform: 'win32',
    read: () => {
      throw new Error('the Windows helper is missing');
    },
  });
  assert.match(broken.unknown ?? '', /helper is missing/);
  // An automatic proxy script.
  const pac = `function FindProxyForURL(url, host) {
    if (isPlainHostName(host) || shExpMatch(host, "*.intra.example")) return "DIRECT";
    if (isInNet(host, "10.0.0.0", "255.0.0.0")) return "DIRECT";
    return "PROXY pac-proxy:8080; DIRECT"; }`;
  assert.equal(runPac(pac, 'https://shop.example/'), 'PROXY pac-proxy:8080; DIRECT');
  assert.equal(runPac(pac, 'http://10.1.2.3/'), 'DIRECT');
  const withPac = {
    source: 'Windows Internet Options: automatic proxy script x',
    pac: 'http://x/p.pac',
    pacText: pac,
  };
  assert.equal(systemProxyFor('https://shop.example/', withPac).server, 'http://pac-proxy:8080');
  assert.equal(systemProxyFor('https://a.intra.example/', withPac).server, undefined);
  // On Linux, "system" reads the standard variables, and says so; "environment" always does.
  const env = { HTTPS_PROXY: 'http://env:1' };
  assert.match(
    readSystemProxy({ platform: 'linux', env, read: () => ({ enabled: false }) }).source,
    /Linux .*env:1/,
  );
  assert.match(
    chooseProxy(net({ proxy: 'environment' }), undefined, env).source,
    /^environment \(http:\/\/env:1/,
  );
  assert.equal(playwrightProxy(net({ proxy: 'environment' }), undefined, env), undefined);
  assert.throws(
    () => chooseProxy(net({ proxy: 'environment', strict: true }), undefined, env),
    /only named entries/,
  );
});
