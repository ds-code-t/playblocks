#!/usr/bin/env node
// The command. It loads the CLI on demand so that a project without @playwright/test gets an
// E_CONFIG envelope with the install line, not a Node stack trace (round 9, R9-9).
import { missingPlaywright } from '../registry/index.ts';

// Node's notice that SQLite is experimental went to stderr on every dashboard call (field trial
// 2026-12-04); the CLI's replies are its envelopes, so that one notice is left out. Others pass.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
  if (/SQLite is an experimental feature/.test(String(typeof w === 'string' ? w : w?.message))) return;
  (emitWarning as (...a: unknown[]) => void)(w, ...rest);
}) as typeof process.emitWarning;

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
