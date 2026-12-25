// Print step times and the first lines of each record's errors[0].msg.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir, out = []) {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, n.name);
    if (n.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const root = process.argv[2];
const needle = 'settings({ reveal: { select: true } })';
for (const f of walk(root).filter((f) => f.endsWith('record.json'))) {
  const r = JSON.parse(readFileSync(f, 'utf8'));
  console.log(`\n=== ${r.test?.title} ok=${r.ok} ms=${r.ms}`);
  console.log(f);
  for (const s of r.steps ?? []) console.log(`${s.ms}\t${s.ok ? 'ok' : 'FAIL'}\t${s.title}`);
  const msg = r.errors?.[0]?.msg ?? '';
  console.log('--- errors[0].msg ---');
  console.log(msg.split(/\r?\n/).slice(0, 12).join('\n'));
  console.log(`--- contains reveal select: ${msg.includes(needle)}`);
}
