// The Windows driver on a real Notepad, through the CLI and the session host. Runs only on
// Windows (the Windows CI job, or a person's PC); it opens and closes a Notepad window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const windows = process.platform === 'win32';

test('Notepad: typed text arrives exactly, mixed text included, and act waits for it', {
  skip: !windows,
}, async (t) => {
  const cwd = tempDir(t, 'pb-notepad-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await cli(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return e;
  };
  try {
    await ok('session', 'start', '--app', 'notepad.exe');
    const editor = async (): Promise<{ ref: string; value: string }> => {
      const lines = (await ok('snap')).items as unknown[];
      const file = (lines[0] as { file: string }).file;
      const line = lines.find((l) => typeof l === 'string' && /^n\d+ (textbox|document) /.test(l)) as string;
      if (!line) {
        const { readFileSync } = await import('node:fs');
        const { join } = await import('node:path');
        const raw = readFileSync(join(cwd, file), 'utf8');
        assert.fail(`no editor in: ${JSON.stringify(lines).slice(0, 400)}\nsnapshot: ${raw.slice(0, 3000)}`);
      }
      const ref = line.split(' ')[0];
      const node = (await ok('snapshot', 'node', file, ref)).items?.[0] as { value?: string };
      return { ref, value: node?.value ?? '' };
    };
    let e = await editor();
    await ok('act', 'clear', e.ref);
    // R1: "abc def ghi" came out as "abc iiiiiii" when Notepad was busy after the space.
    const text = 'abc def ghi, Hello World! 123 café 中文 ok';
    await ok('act', 'type', e.ref, '--text', text);
    e = await editor();
    assert.equal(e.value.replace(/\r/g, ''), text);
    // A longer text is all there when act returns (it waits for the app to take it in).
    await ok('act', 'clear', e.ref);
    const long = 'the quick brown fox jumps over the lazy dog. '.repeat(20);
    await ok('act', 'type', e.ref, '--text', long);
    e = await editor();
    assert.equal(e.value.replace(/\r/g, ''), long);
    await ok('act', 'clear', e.ref);
  } finally {
    await cli('session', 'stop', '--all');
    await cli('host', 'stop');
  }
});
