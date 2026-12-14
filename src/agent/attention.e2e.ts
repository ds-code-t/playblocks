// Attention rules as definitions, on a live Chrome session: a certificate failure is the `cert`
// rule (narrower than failed-request), a project's attention.json changes a shipped reason, a
// history navigation that misses the back-forward cache is flagged, and a crash is flagged.
// Chrome only. Mixed content has no local e2e: Chrome treats 127.0.0.1 and localhost as
// trustworthy, so no local page loads mixed content (the rule is covered by attention.test.ts).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTls } from 'node:https';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { selfSignedCert } from '../remote/index.ts';

test('cert, bfcache and crash flags, a project reason from attention.json, and a blocking dialog', {
  timeout: 150_000,
}, async (t) => {
  const tlsCert = selfSignedCert(['127.0.0.1']);
  const tls = createTls({ key: tlsCert.key, cert: tlsCert.cert }, (_q, r) => r.end('ok'));
  await new Promise<void>((res) => tls.listen(0, '127.0.0.1', res));
  t.after(() => tls.close());
  const tlsPort = (tls.address() as { port: number }).port;
  const server = createServer((q, r) => {
    // No-store keeps the first page out of any back-forward cache.
    r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
    r.end(
      `<!doctype html><title>${q.url}</title><a href="/b">next</a><button onclick="confirm('Sure?')">Ask</button>`,
    );
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const port = (server.address() as { port: number }).port;

  const cwd = tempDir(t, 'pb-attn-');
  writeFileSync(
    join(cwd, 'attention.json'),
    JSON.stringify({ rules: [{ id: 'cert', reason: 'the test cert' }] }),
  );
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const rules = await cli('attention.rules');
  assert.ok(rules.ok, JSON.stringify(rules.err));
  assert.deepEqual((rules.items?.[0] as { problems?: string[] } | undefined)?.problems, []);

  const started = await cli('session', 'start', `http://127.0.0.1:${port}/a`);
  assert.ok(started.ok, JSON.stringify(started.err));
  t.after(() => cli('session', 'stop'));
  const seen: { ptr: string; reason: string }[] = [...(started.attention ?? [])];
  const until = async (re: RegExp): Promise<void> => {
    for (let i = 0; i < 20 && !seen.some((f) => re.test(f.reason)); i++) {
      const snap = await cli('snap', '--fields', 'url,attention');
      seen.push(...(snap.attention ?? []));
      if (!seen.some((f) => re.test(f.reason))) await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(
      seen.some((f) => re.test(f.reason)),
      `no ${re} flag: ${JSON.stringify(seen)}`,
    );
  };

  const fetched = await cli(
    'eval',
    `() => fetch('https://127.0.0.1:${tlsPort}/').catch(() => 'failed')`,
    '--mode',
    'full',
  );
  assert.ok(fetched.ok, JSON.stringify(fetched.err));
  seen.push(...(fetched.attention ?? []));
  await until(/the test cert/);
  // The certificate failure is not also flagged as a plain failed request.
  assert.equal(
    seen.some((f) => f.reason === 'a request failed'),
    false,
  );

  assert.ok((await cli('eval', `() => { location.href = '/b'; }`, '--mode', 'full')).ok);
  await new Promise((r) => setTimeout(r, 500));
  assert.ok((await cli('eval', '() => { history.back(); }', '--mode', 'full')).ok);
  await until(/back-forward cache/);

  // A dialog a step opens is the step's result state and blocks the page until it is answered.
  const asked = await cli('step', 'click the "Ask" Button');
  assert.ok(asked.ok, JSON.stringify(asked.err));
  assert.match(JSON.stringify(asked.items), /dialog confirm \\"Sure\?\\" \[blocking\]/);
  const blockedSnap = await cli('snap');
  assert.equal((blockedSnap.items?.[0] as { blocked?: string } | undefined)?.blocked, 'dialog');
  const refused = await cli('step', 'click the "Ask" Button');
  assert.equal(refused.err?.code, 'E_STATE');
  assert.ok((await cli('dialog', 'accept')).ok);
  assert.ok((await cli('snap')).ok);

  const crashed = await cli('cdp', 'Page.crash', '--mode', 'full');
  seen.push(...(crashed.attention ?? []));
  await until(/crashed/);
});
