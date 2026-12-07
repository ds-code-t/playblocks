// Screen sharing for troubleshooting (Dan, 2026-12-06 21:00, batch 4, G102): off unless the machine
// itself allows it; view only through every guard; logged; announced; ended by Stop or a time limit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { MachineClient, startMachineServer } from './index.ts';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const fakeBackend = () => ({ screenshot: async () => PNG }) as never;

test("screen sharing is the machine owner's choice, view only, logged, announced and time-limited", async (t) => {
  const state = tempDir(t, 'pb-share-');
  const known = join(state, 'known.json');
  // Off by default: a caller cannot turn it on.
  const off = await startMachineServer({
    port: 0,
    host: '127.0.0.1',
    allow: ['127.0.0.1'],
    github: false,
    stateDir: join(state, 'off'),
    name: 'off',
    backend: fakeBackend,
  });
  t.after(() => off.stop());
  const c0 = new MachineClient(
    { name: 'off', address: '127.0.0.1', port: off.port, fingerprint: off.fingerprint },
    { run: 's', knownFile: known },
  );
  await c0.connect();
  await assert.rejects(c0.call('screen.frame', {}), /screen sharing is off on this machine/);
  await c0.close();
  // On, by the machine's own configuration, with a short limit.
  const shown: string[] = [];
  const on = await startMachineServer({
    port: 0,
    host: '127.0.0.1',
    allow: ['127.0.0.1'],
    github: false,
    stateDir: join(state, 'on'),
    name: 'on',
    backend: fakeBackend,
    screenShare: { maxMs: 300 },
    onShare: (who, now) => shown.push(`${who} ${now ? 'on' : 'off'}`),
  });
  t.after(() => on.stop());
  const c = new MachineClient(
    { name: 'on', address: '127.0.0.1', port: on.port, fingerprint: on.fingerprint },
    { run: 's', knownFile: known },
  );
  await c.connect();
  const f = await c.call<{ png: string; masked: boolean }>('screen.frame', {});
  assert.deepEqual(Buffer.from(f.png, 'base64'), PNG);
  assert.equal(f.masked, false);
  assert.equal(shown.length, 1);
  await new Promise((r) => setTimeout(r, 350));
  await assert.rejects(c.call('screen.frame', {}), /time limit/);
  assert.equal(shown.at(-1)?.endsWith('off'), true);
  await c.close();
  const log = readFileSync(join(state, 'on', 'log.jsonl'), 'utf8');
  assert.match(log, /"type":"screen.share.start"/);
  assert.match(log, /"type":"screen.share.end".*"why":"time limit"/);
});
