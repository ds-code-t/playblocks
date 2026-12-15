// Path convention of run records: relative paths are stored with `/` on every OS (the shared path
// utility's toPosix), so records made on Windows and POSIX read the same. Absolute paths (`rootDir`,
// `cwd`, `git.root`) stay as the OS gives them, because tools open them as real paths.
export { toPosix } from '../paths/index.ts';

/** Index of the spec file's entry in `test.titlePath` (the project name comes first when there is one). */
export function titlePathFileIndex(project: string): number {
  return project ? 1 : 0;
}
