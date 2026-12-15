// Attention rules as definitions, on a live Chrome session. One test per behaviour, so one failure
// cannot hide another (G-5): a certificate failure is the `cert` rule (narrower than
// failed-request) with a project's reason from attention.json; a step that opens a confirm replies
// with the blocking state and `dialog` answers it; a dialog already open is answered by a separate
// `accept the Dialog` step; a crash is flagged; and a history navigation
// that misses the back-forward cache is flagged. Chrome only. Mixed content has no local e2e:
// Chrome treats 127.0.0.1 and localhost as trustworthy, so no local page loads mixed content (the
// rule is covered by attention.test.ts).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTls } from 'node:https';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { selfSignedCert } from '../remote/index.ts';

type Flag = { ptr: string; reason: string };

/** A local page server and a session on it. No-store keeps the page out of any back-forward cache. */
async function live(t: TestContext, prefix: string, attention?: object) {
  const server = createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
    r.end(
      `<!doctype html><title>${q.url}</title><a href="/b">next</a><button onclick="confirm('Sure?')">Ask</button><button onclick="document.title='after'">Undo</button>`,
    );
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const port = (server.address() as { port: number }).port;
  const cwd = tempDir(t, prefix);
  if (attention) writeFileSync(join(cwd, 'attention.json'), JSON.stringify(attention));
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const started = await cli('session', 'start', `http://127.0.0.1:${port}/a`);
  assert.ok(started.ok, JSON.stringify(started.err));
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const seen: Flag[] = [...(started.attention ?? [])];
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
  return { cli, seen, until };
}

test('a certificate failure is the cert rule, with the reason from attention.json', {
  timeout: 90_000,
}, async (t) => {
  const tlsCert = selfSignedCert(['127.0.0.1']);
  const tls = createTls({ key: tlsCert.key, cert: tlsCert.cert }, (_q, r) => r.end('ok'));
  await new Promise<void>((res) => tls.listen(0, '127.0.0.1', res));
  t.after(() => tls.close());
  const tlsPort = (tls.address() as { port: number }).port;
  const { cli, seen, until } = await live(t, 'pb-attn-cert-', {
    rules: [{ id: 'cert', reason: 'the test cert' }],
  });
  const rules = await cli('attention.rules');
  assert.ok(rules.ok, JSON.stringify(rules.err));
  assert.deepEqual((rules.items?.[0] as { problems?: string[] } | undefined)?.problems, []);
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
});

test('a step that opens a confirm replies at once with the blocking state; dialog answers it', {
  timeout: 90_000,
}, async (t) => {
  const { cli } = await live(t, 'pb-attn-dialog-');
  const t0 = Date.now();
  const asked = await cli(
    'step',
    'click the "Ask" Button, then click the "Undo" Button',
    '--timeout',
    '8000',
  );
  assert.ok(Date.now() - t0 < 8000, `the step took ${Date.now() - t0} ms`);
  assert.ok(asked.ok, JSON.stringify(asked.err));
  assert.match(JSON.stringify(asked.items), /dialog confirm \\"Sure\?\\" \[blocking\]/);
  const blockedSnap = await cli('snap');
  assert.equal((blockedSnap.items?.[0] as { blocked?: string } | undefined)?.blocked, 'dialog');
  const refused = await cli('find', 'the "Ask" Button');
  assert.equal(refused.err?.code, 'E_STATE');
  assert.ok((await cli('dialog', 'dismiss')).ok);
  assert.ok((await cli('snap')).ok);
  // The rest of the sentence did not run after the answer.
  const title = await cli('eval', '() => document.title', '--mode', 'full');
  assert.equal((title.items?.[0] as { value?: string } | undefined)?.value, '/a');
});

test('a dialog already open is answered by a separate step', { timeout: 90_000 }, async (t) => {
  const { cli } = await live(t, 'pb-attn-opendialog-');
  const asked = await cli('step', 'click the "Ask" Button', '--timeout', '8000');
  assert.ok(asked.ok, JSON.stringify(asked.err));
  const blocked = await cli('snap');
  assert.equal((blocked.items?.[0] as { blocked?: string } | undefined)?.blocked, 'dialog');
  const t0 = Date.now();
  const answered = await cli('step', 'accept the Dialog', '--timeout', '5000');
  assert.ok(answered.ok, JSON.stringify(answered.err));
  // Answered at once, not after waiting for a dialog that opens later.
  assert.ok(Date.now() - t0 < 4000, `the answer took ${Date.now() - t0} ms`);
  assert.match(JSON.stringify(answered.items), /accepted confirm/);
  const free = await cli('snap');
  assert.ok(free.ok, JSON.stringify(free.err));
  assert.equal((free.items?.[0] as { blocked?: string } | undefined)?.blocked, undefined);
  assert.ok((await cli('step', 'click the "Undo" Button')).ok);
  const title = await cli('eval', '() => document.title', '--mode', 'full');
  assert.equal((title.items?.[0] as { value?: string } | undefined)?.value, 'after');
});

test('a crash is flagged', { timeout: 90_000 }, async (t) => {
  const { cli, seen, until } = await live(t, 'pb-attn-crash-');
  const crashed = await cli('cdp', 'Page.crash', '--mode', 'full');
  // Chrome sends no answer to Page.crash: the call returns because the page crashed (B-2).
  assert.ok(crashed.ok, JSON.stringify(crashed.err));
  assert.equal((crashed.items?.[0] as { page?: string } | undefined)?.page, 'crashed');
  seen.push(...(crashed.attention ?? []));
  await until(/crashed/);
  // The crashed page's session still stops (its CDP session answers nothing until the browser closes).
  const stopped = await cli('session', 'stop');
  assert.ok(stopped.ok, JSON.stringify(stopped.err));
});

// A live session runs Chrome with its back-forward cache on (Playwright's default switch is left
// out), so Chrome sends Page.backForwardCacheNotUsed with the no-store page's own reason.
test('a history navigation that misses the back-forward cache is flagged', { timeout: 90_000 }, async (t) => {
  const { cli, until } = await live(t, 'pb-attn-bfcache-');
  assert.ok((await cli('eval', `() => { location.href = '/b'; }`, '--mode', 'full')).ok);
  await new Promise((r) => setTimeout(r, 500));
  assert.ok((await cli('eval', '() => { history.back(); }', '--mode', 'full')).ok);
  await until(/back-forward cache/);
});
