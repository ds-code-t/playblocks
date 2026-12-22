// A profile of the test's own process, for when PlayBlocks is slow or its memory climbs: where the
// time goes and what holds the memory, by function. Chrome's DevTools opens both files. They hold
// function names, files and numbers, nothing a test typed or read; a heap snapshot would hold every
// text in memory, passwords too, so none is ever taken. Its own work takes longer while it runs.
import { Session } from 'node:inspector/promises';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toPosix } from '../paths/index.ts';

let under: Promise<Session> | undefined;

/** Profile this process from now on, until `profileEnds`; asked again, it goes on. */
export async function profileStarts(): Promise<void> {
  under ??= (async () => {
    const s = new Session();
    s.connect();
    await s.post('Profiler.enable');
    await s.post('Profiler.start');
    await s.post('HeapProfiler.enable');
    await s.post('HeapProfiler.startSampling');
    return s;
  })();
  await under;
}

/** PlayBlocks' own folder: its files are named from it wherever it is installed or linked from. */
const HERE = join(import.meta.dirname, '../..');

/** A file as a profile names it: from the project's root, never where the project stands on the machine. */
export function fromRoot(url: string, root: string): string {
  if (!/^(file:|[\\/]|[A-Za-z]:[\\/])/.test(url)) return /^node:/.test(url) ? url : url.replace(/:.*$/s, ':');
  let file: string;
  try {
    file = url.startsWith('file:') ? fileURLToPath(url) : url;
  } catch {
    return 'file:';
  }
  for (const [base, name] of [
    [root, ''],
    [HERE, 'playblocks/'],
  ]) {
    const rel = relative(base, file);
    if (!rel.startsWith('..') && !isAbsolute(rel)) return `${name}${toPosix(rel)}`;
  }
  const parts = file.split(/[\\/]/);
  const module = parts.lastIndexOf('node_modules');
  return parts.slice(module < 0 ? -1 : module).join('/');
}

/**
 * Stop profiling: the two files by their names, or nothing where no profile ran. A function's name and
 * its file go through `said` (the masking of the module above).
 */
export async function profileEnds(
  root: string,
  said: (name: string) => string,
): Promise<Record<string, string> | undefined> {
  if (!under) return undefined;
  const s = await under;
  under = undefined;
  try {
    const { profile: cpu } = await s.post('Profiler.stop');
    const { profile: heap } = await s.post('HeapProfiler.stopSampling');
    const text = (v: unknown) =>
      JSON.stringify(v, (k, x) =>
        typeof x === 'string' && x ? said(k === 'url' ? fromRoot(x, root) : x) : x,
      );
    return { 'own.cpuprofile': text(cpu), 'own.heapprofile': text(heap) };
  } finally {
    s.disconnect();
  }
}
