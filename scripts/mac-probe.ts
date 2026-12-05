// Mac probe (Dan, 2026-12-05): what GitHub's macOS runner lets PlayBlocks do, without a person to
// grant permissions. Each check runs on its own and reports ok, fail or skip with what it saw;
// the table goes to the job summary and mac-probe.json. Run: node scripts/mac-probe.ts
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

interface Row {
  check: string;
  result: 'ok' | 'fail' | 'skip';
  detail: string;
  ms: number;
}
const rows: Row[] = [];
const dir = mkdtempSync(join(tmpdir(), 'pb-mac-'));

async function check(name: string, fn: () => Promise<string> | string): Promise<void> {
  const t = performance.now();
  try {
    const detail = await fn();
    rows.push({ check: name, result: 'ok', detail, ms: Math.round(performance.now() - t) });
  } catch (e) {
    rows.push({
      check: name,
      result: 'fail',
      detail: String((e as Error).message).slice(0, 300),
      ms: Math.round(performance.now() - t),
    });
  }
}

const sh = (cmd: string, args: string[], timeout = 30_000) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || `exit ${r.status}`).trim());
  return r.stdout.trim();
};

await check('macOS version', () => sh('sw_vers', []).replace(/\n/g, '; '));
await check('Accessibility trusted (AXIsProcessTrusted, via osascript)', () =>
  sh('osascript', ['-l', 'JavaScript', '-e', "ObjC.import('ApplicationServices'); $.AXIsProcessTrusted()"]),
);
await check('Screen recording: screencapture gives a picture', () => {
  const f = join(dir, 'screen.png');
  sh('screencapture', ['-x', f]);
  const b = readFileSync(f);
  return `${b.length} bytes, ${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
});

// The desktop driver end to end: attach, read the tree, act, read back.
const { jxaBackend } = await import('../src/driver-mac/index.ts');
for (const app of ['TextEdit', 'Calculator']) {
  const b = jxaBackend();
  let root = '';
  await check(`${app}: open and attach`, async () => {
    const r = await b.attach({ app });
    root = r.root;
    return `pid ${r.pid}`;
  });
  if (!root) {
    rows.push({ check: `${app}: read the tree`, result: 'skip', detail: 'not attached', ms: 0 });
    continue;
  }
  let nodes = 0;
  await check(`${app}: read the accessibility tree`, async () => {
    const t = await b.tree(root);
    const count = (n: { children?: unknown[] }): number =>
      1 + (n.children ?? []).reduce((a: number, c) => a + count(c as { children?: unknown[] }), 0);
    nodes = count(t as never);
    writeFileSync(
      join(dir, `${app}.tree.json`),
      JSON.stringify({ meta: { real: true, os: 'darwin', app }, states: [t] }, null, 1),
    );
    return `${nodes} nodes, root "${(t as { name?: string }).name ?? ''}"`;
  });
  if (app === 'TextEdit')
    await check('TextEdit: type text and read it back', async () => {
      await b.type('hello from PlayBlocks');
      await new Promise((r) => setTimeout(r, 500));
      const t0 = (await b.tree(root)) as { rect?: [number, number, number, number] };
      writeFileSync(join(dir, 'TextEdit-after-typing.png'), await b.screenshot(t0.rect ?? [0, 0, 600, 500]));
      const t = JSON.stringify(await b.tree(root));
      if (!t.includes('hello from PlayBlocks')) {
        const front = sh('osascript', [
          '-e',
          'tell application "System Events" to name of first process whose frontmost is true',
        ]);
        throw new Error(`typed text not in the tree (front app: ${front})`);
      }
      return 'typed text is in the tree';
    });
  if (app === 'Calculator')
    await check('Calculator: click a button', async () => {
      const t = (await b.tree(root)) as { children?: unknown[] };
      const find = (n: any): any =>
        /^(7|seven)$/i.test(n.name ?? '') || n.automationId === 'Seven'
          ? n
          : (n.children ?? []).map(find).find(Boolean);
      const seven = find(t);
      if (!seven?.rect) throw new Error('no "7" button with a box');
      const [x, y, w, h] = seven.rect;
      await b.click(x + w / 2, y + h / 2);
      return `clicked "7" (named "${seven.name ?? ''}")`;
    });
  await check(`${app}: window screenshot`, async () => {
    const t = (await b.tree(root)) as { rect?: [number, number, number, number] };
    const png = await b.screenshot(t.rect ?? [0, 0, 400, 300]);
    return `${png.length} bytes`;
  });
  await b.close(root, { launched: true }).catch(() => {});
}

await check('Browsers: Chromium and WebKit open a page', async () => {
  const { chromium, webkit } = await import('@playwright/test');
  const out: string[] = [];
  for (const [name, bt] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ] as const) {
    const br = await bt.launch();
    const p = await br.newPage();
    await p.setContent('<button>Go</button>');
    out.push(`${name} ${await p.getByRole('button').textContent()}`);
    await br.close();
  }
  return out.join(', ');
});

const table = [
  '| Check | Result | Detail | ms |',
  '|---|---|---|---|',
  ...rows.map(
    (r) => `| ${r.check} | ${r.result} | ${r.detail.replace(/\|/g, '/').replace(/\n/g, ' ')} | ${r.ms} |`,
  ),
].join('\n');
console.log(table);
writeFileSync('mac-probe.json', `${JSON.stringify({ rows, files: dir }, null, 1)}\n`);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Mac probe\n\n${table}\n`);
spawnSync('cp', ['-R', `${dir}/.`, 'mac-probe-files']);
