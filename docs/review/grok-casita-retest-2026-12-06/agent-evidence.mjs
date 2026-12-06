// Part 4: one agent session, then evidence on a visible, a hidden, and a reachable element.
// Uses the playblocks CLI (session start / evidence / session stop / host stop). No product edits.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const html = `<!doctype html><title>evidence</title>
<button id="seen">Seen</button>
<button id="hid" style="display:none">Hidden</button>
<details><summary>More</summary><button id="reach">Reachable</button></details>`;

const server = createServer((_q, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const cwd = 'C:\\pb\\gcc\\scratch\\agent';
mkdirSync(cwd, { recursive: true });
const cli = 'C:\\pb\\gcc\\retest\\repo\\dist\\cli\\bin.js';

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('exit', (code) =>
      resolve({
        args,
        code,
        pid: child.pid,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8'),
      }),
    );
  });
}

const results = [];
try {
  results.push(
    await run(['session', 'start', `http://127.0.0.1:${port}/`, '--width', '1280', '--height', '720']),
  );
  results.push(await run(['evidence', 'the "Seen" Button', '--mode', 'full']));
  results.push(await run(['evidence', 'the "Hidden" Button', '--mode', 'full']));
  results.push(await run(['evidence', 'the "Reachable" Button', '--mode', 'full']));
} finally {
  results.push(await run(['session', 'stop', '--all']));
  results.push(await run(['host', 'stop']));
  server.close();
}
const dest = join(import.meta.dirname, 'raw', 'agent-evidence.json');
writeFileSync(dest, JSON.stringify({ port, results }, null, 1));
for (const r of results) {
  const line = (r.stdout || r.stderr).split('\n').find((l) => l.trim().startsWith('{')) ?? r.stderr.slice(0, 300);
  console.log(r.args[0], r.code, line.slice(0, 400));
}
