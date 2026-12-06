// Read each failed test's snapshot and print evidence for the element the failure names.
// Also opens the iframe copy.html from disk with scripts disabled.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { evidence, Snapshot } from '../../../src/snapshot/index.ts';

const root = 'C:\\pb\\gcc\\scratch\\fail\\test-results';
const cases = [
  ['cover', 'explain-element-under-a-cover', 'Covered'],
  ['tab', 'explain-element-in-a-closed-tab', 'Inside tab'],
  ['faint', 'explain-element-with-opacity-0-01', 'Faint'],
  ['typo', 'explain-typo-in-a-name', 'Savee'],
  ['iframe', 'explain-cross-origin-ifram-1d4ac--typed-value-and-a-password', 'Not there'],
];
const cli = 'C:\\pb\\gcc\\retest\\repo\\dist\\cli\\bin.js';

function cliEvidence(file, ref) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, 'snapshot', 'evidence', file, ref, '--mode', 'full'], {
      cwd: 'C:\\pb\\gcc\\scratch\\fail',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('exit', (code) =>
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
    );
  });
}

const report = [];
for (const [id, dir, name] of cases) {
  const file = join(root, dir, 'diagnosis', 'snapshot.json');
  let snap;
  try {
    snap = new Snapshot(JSON.parse(readFileSync(file, 'utf8')));
  } catch (e) {
    report.push({ id, error: e.message.split('\n')[0] });
    continue;
  }
  const nodes = snap.nodes
    .filter((n) => /button|option|tab|textbox/i.test(n.role) || (n.name || n.text || '').includes(name))
    .map((n) => ({ ref: n.ref, role: n.role, name: n.name, text: (n.text || '').slice(0, 60), level: n.level, why: n.why }));
  const hit = snap.nodes.find((n) => (n.name || n.text || '') === name || (n.name || '').startsWith(name));
  let cliOut;
  if (hit) cliOut = await cliEvidence(file, hit.ref);
  report.push({
    id,
    named: name,
    hit: hit ? evidence(snap, hit.ref) : null,
    cli: cliOut ?? null,
    nodes,
  });
}

const copy = join(
  root,
  'explain-cross-origin-ifram-1d4ac--typed-value-and-a-password',
  'diagnosis',
  'copy.html',
);
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const offline = { browser: browser.version ? 'launched' : '' };
try {
  const page = await browser.newPage();
  await page.goto(`file:///${copy.replace(/\\/g, '/')}`, { waitUntil: 'load' });
  offline.scripts = await page.locator('script').count();
  offline.bodyText = await page.locator('body').innerText();
  offline.nameValue = await page.locator('#name').inputValue();
  offline.parentPassword = await page.locator('#secret').inputValue();
  const frame = page.frameLocator('iframe');
  offline.frameNote = await frame.locator('#note').inputValue().catch((e) => e.message.split('\n')[0]);
  offline.framePassword = await frame.locator('#pw').inputValue().catch((e) => e.message.split('\n')[0]);
  offline.hunter = (await page.content()).includes('hunter22');
  offline.parentSecret = (await page.content()).includes('parent-secret');
} finally {
  await browser.close();
}
report.push({ offline });
const dest = join(import.meta.dirname, 'raw', 'evidence-cli.json');
writeFileSync(dest, JSON.stringify(report, null, 1));
console.log(dest);
for (const r of report) {
  if (r.offline) console.log('offline', JSON.stringify(r.offline));
  else console.log(r.id, r.hit ? `${r.hit.ref} ${r.hit.level} ${r.hit.why ?? ''}` : 'no node', 'cli', r.cli?.code);
}
