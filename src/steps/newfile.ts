// A file a step makes on the spot (`attach a new "notes.txt" File containing "{{notes}}" to …`), for a
// page to read. It stands in the test's output folder, or in .playblocks/files outside a test. One
// that holds a masked value is made in a folder of its own outside the project and goes with the
// test: the page is given what the step says, and no file of the run keeps it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestInfo } from '@playwright/test';
import { maskText } from '../template/index.ts';

/** The folders made for files that hold a masked value, by the test they go with. */
const held = new Map<TestInfo | undefined, string[]>();
let atExit = false;

export function newFile(name: string, content: unknown, ti: TestInfo | undefined): string {
  const body =
    typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2);
  const text = body.toString();
  let file = ti?.outputPath('files', name) ?? join(process.cwd(), '.playblocks', 'files', name);
  if (maskText(text) !== text) {
    const dir = mkdtempSync(join(tmpdir(), 'playblocks-file-'));
    held.set(ti, [...(held.get(ti) ?? []), dir]);
    // A session's files, and those of a test that was cut off, go with the process.
    if (!atExit) process.once('exit', () => [...held.keys()].forEach(dropNewFiles));
    atExit = true;
    file = join(dir, name);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
  return file;
}

/** A test is over: the files made for it that hold a masked value are removed. */
export function dropNewFiles(ti: TestInfo | undefined): void {
  for (const dir of held.get(ti) ?? []) rmSync(dir, { recursive: true, force: true });
  held.delete(ti);
}
