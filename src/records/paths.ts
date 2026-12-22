// Path convention of run records: relative paths are stored with `/` on every OS (the shared path
// utility's toPosix), so records made on Windows and POSIX read the same. Absolute paths (`rootDir`,
// `cwd`, `git.root`) stay as the OS gives them, because tools open them as real paths.
export { toPosix } from '../paths/index.ts';

/** Index of the spec file's entry in `test.titlePath` (the project name comes first when there is one). */
export function titlePathFileIndex(project: string): number {
  return project ? 1 : 0;
}

/**
 * The part of a Playwright test id that is the test's own. The id is `<the file>-<the test>`, two
 * hashes: its start is the same for every test of a file, and its end is made of the project, the
 * file and every title above the test, so two tests of one title have two keys.
 */
export function testKey(testId: string): string {
  return testId.slice(testId.lastIndexOf('-') + 1);
}

/**
 * A run's short pointer: `r` and the first 4 characters of its test's key, with `.1` for its first
 * retry. It leads to the newest run under it: a run that is kept is named by `ptrOf` (`store.ts`).
 */
export function runPointer(testId: string, retry: number): string {
  return `r${testKey(testId).slice(0, 4)}${retry ? `.${retry}` : ''}`;
}
