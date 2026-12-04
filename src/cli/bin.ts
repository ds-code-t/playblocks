#!/usr/bin/env node
// The command. It loads the CLI on demand so that a project without @playwright/test gets an
// E_CONFIG envelope with the install line, not a Node stack trace (round 9, R9-9).
import { missingPlaywright } from '../registry/index.ts';

try {
  const { main } = await import('./main.ts');
  const env = await main(process.argv.slice(2));
  process.exitCode = env.ok ? 0 : 1;
} catch (e) {
  const pb = missingPlaywright(e);
  if (!pb) throw e;
  const words = process.argv.slice(2).filter((w) => !w.startsWith('-'));
  process.stdout.write(
    `${JSON.stringify({ ok: false, op: words.join('.') || 'ops', ms: 0, err: pb.toInfo() })}\n`,
  );
  process.exitCode = 1;
}
