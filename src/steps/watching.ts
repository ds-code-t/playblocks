// Every test's pages are watched (Phase 51): the rows go into the test's run record as
// watch.ndjson, and a failed test also gets diagnosis.md, a short summary for an agent.
// PLAYBLOCKS_WATCH=0 turns it off.
import { writeFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { maskText } from '../template/index.ts';
import { diagnose, setWatchMasker, Watch } from '../watch/index.ts';
import { failureCopyLines } from './failurecopy.ts';
import { recordingLines, recordPage } from './recording.ts';

setWatchMasker(maskText);

const watches = new WeakMap<TestInfo, Watch>();
const off = () => process.env.PLAYBLOCKS_WATCH === '0';

/** The test's watch (made on first use). */
export function testWatch(ti: TestInfo | undefined): Watch | undefined {
  if (!ti || off()) return undefined;
  let w = watches.get(ti);
  if (!w) {
    w = new Watch({ file: ti.outputPath('watch.ndjson') });
    watches.set(ti, w);
  }
  return w;
}

/** Watch a page the test uses (its own, or one a step opened). Safe to call again. */
export async function watchPage(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!page || typeof page.on !== 'function') return;
  await testWatch(ti)?.attach(page);
  // The failure recording, when the setting asks for it (Phase 57).
  await recordPage(ti, page).catch(() => undefined);
}

/** Mark the step that is running, so every row carries it. */
export function watchStep(ti: TestInfo | undefined, title: string): void {
  if (ti && watches.has(ti)) watches.get(ti)!.step(title);
}

/** At the end of a test: attach the rows, and a diagnosis when it failed. */
export async function finishWatch(ti: TestInfo): Promise<void> {
  const w = watches.get(ti);
  const extra = [...recordingLines(ti), ...failureCopyLines(ti)];
  if (!w || !w.seq) {
    if (w) watches.delete(ti);
    // No watch rows (watching off), but a failure recording: its own short diagnosis.
    if (extra.length && ti.status !== ti.expectedStatus) {
      const file = ti.outputPath('diagnosis.md');
      writeFileSync(file, `# ${ti.title}\n${extra.join('\n')}\n`);
      await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
    }
    return;
  }
  watches.delete(ti);
  await ti.attach('watch.ndjson', {
    path: ti.outputPath('watch.ndjson'),
    contentType: 'application/x-ndjson',
  });
  if (ti.status !== ti.expectedStatus) {
    const file = ti.outputPath('diagnosis.md');
    const err = ti.errors[0];
    writeFileSync(
      file,
      diagnose(w.rows, {
        title: ti.title,
        message: err?.message?.replace(/\u001b\[[0-9;]*m/g, ''),
        step: undefined,
      }) + (extra.length ? `${extra.join('\n')}\n` : ''),
    );
    await ti.attach('diagnosis.md', { path: file, contentType: 'text/markdown' });
  }
}
