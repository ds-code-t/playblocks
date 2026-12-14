// One DevTools session for the page: a subscription, a cursor, and a second command that does not
// open another session. cdp.subscribe, cdp.unsubscribe, cdp.describe, cdp.methods and cdp.sessions.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><title>CDP</title><button id="go">Go</button>
<script>document.getElementById('go').addEventListener('click', function () { fetch('/x').catch(function () {}); });</script>`;

test('a DevTools subscription is one session and the watch cursor stops it', {
  timeout: 90_000,
}, async (t) => {
  const server = createServer((q, r) => {
    r.writeHead(q.url === '/x' ? 204 : 200, { 'content-type': 'text/html' });
    r.end(q.url === '/x' ? '' : PAGE);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-cdp-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  try {
    assert.ok((await cli('session', 'start', url)).ok);
    const sub = await cli('cdp', 'subscribe', 'Network.requestWillBeSent');
    assert.ok(sub.ok, JSON.stringify(sub.err));
    assert.ok((await cli('act', 'click', 'the "Go" Button')).ok);
    const seen = await cli('watch', '--kinds', 'cdp', '--wait', '4000');
    assert.ok(seen.ok, JSON.stringify(seen.err));
    const rows = (seen.items![0] as { rows: { kind?: string; sub?: string; seq?: number; url?: string }[] })
      .rows;
    const row = rows.find((r) => r.kind === 'cdp' && r.sub === 'Network.requestWillBeSent');
    assert.ok(row, JSON.stringify(rows.slice(0, 6)));
    assert.match(row.url ?? '', /\/x/);
    const after = await cli('watch', '--kinds', 'cdp', '--since', String(row.seq));
    assert.ok(after.ok, JSON.stringify(after.err));
    assert.equal((after.items![0] as { rows: unknown[] }).rows.length, 0, JSON.stringify(after.items));
    const described = await cli('cdp', 'describe', 'Network.getResponseBody');
    assert.ok(described.ok, JSON.stringify(described.err));
    assert.match(JSON.stringify(described.items), /requestId/);
    const methods = await cli('cdp', 'methods', 'Network');
    assert.ok(methods.ok && JSON.stringify(methods.items).includes('Network.getResponseBody'));
    const miss = await cli('cdp', 'Network.getResponseBdy');
    assert.equal(miss.err?.code, 'E_INPUT');
    assert.match(miss.err?.cause ?? '', /may/);
    assert.ok((miss.err?.candidates ?? []).includes('Network.getResponseBody'));
    const absent = await cli('cdp', 'WebMCP.listTools');
    assert.ok(absent.err);
    assert.match(
      `${absent.err?.code} ${absent.err?.msg} ${absent.err?.cause}`,
      /E_UNSUPPORTED|E_INPUT|not in this Chrome|may/,
    );
    assert.ok((await cli('cdp', 'Runtime.evaluate', '--params', '{"expression":"1+1"}')).ok);
    assert.ok((await cli('cdp', 'Runtime.evaluate', '--params', '{"expression":"2+2"}')).ok);
    const opens = await cli('cdp', 'sessions');
    assert.equal((opens.items![0] as { opens: number }).opens, 1);
    assert.ok((await cli('cdp', 'unsubscribe')).ok);
    const latest = (await cli('watch', '--limit', '1')).items![0] as { rows: { seq?: number }[] };
    const cursor = latest.rows.at(-1)?.seq ?? row.seq ?? 0;
    await cli('act', 'click', 'the "Go" Button');
    await new Promise((r) => setTimeout(r, 400));
    const quiet = await cli('watch', '--kinds', 'cdp', '--since', String(cursor));
    assert.equal((quiet.items![0] as { rows: unknown[] }).rows.length, 0, JSON.stringify(quiet.items));
  } finally {
    await cli('host', 'stop');
  }
});
