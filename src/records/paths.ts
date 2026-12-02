// Path convention of run records: relative paths are stored with `/` on every OS, so records made on
// Windows and POSIX read the same. Absolute paths (`rootDir`, `cwd`, `git.root`) stay as the OS gives
// them, because tools open them as real paths. Readers pass records through `posixRecord` and
// `posixLaunch`, which also convert the `\` separators that older Windows records hold.
import type { LaunchRecord, RunRecord } from './model.ts';

/** A path with `/` separators. */
export function toPosix(p: string): string {
  return p.replaceAll('\\', '/');
}

/** Index of the spec file's entry in `test.titlePath` (the project name comes first when there is one). */
export function titlePathFileIndex(project: string): number {
  return project ? 1 : 0;
}

/**
 * A run record with its relative paths in `/` form: test file, its `titlePath` entry, error locations,
 * trace, and attachments. Missing fields stay missing.
 */
export function posixRecord(r: RunRecord): RunRecord {
  const out: RunRecord = { ...r };
  if (r.test) {
    const fi = titlePathFileIndex(r.test.project);
    out.test = {
      ...r.test,
      file: typeof r.test.file === 'string' ? toPosix(r.test.file) : r.test.file,
      titlePath: r.test.titlePath?.map((t, i) => (i === fi && typeof t === 'string' ? toPosix(t) : t)),
    };
  }
  if (r.errors) out.errors = r.errors.map((e) => (e.loc ? { ...e, loc: toPosix(e.loc) } : e));
  if (r.trace) out.trace = toPosix(r.trace);
  if (r.attachments)
    out.attachments = r.attachments.map((a) => (a.file ? { ...a, file: toPosix(a.file) } : a));
  return out;
}

/** A launch record with the projects' relative `testDir` in `/` form. Absolute paths are kept. */
export function posixLaunch(l: LaunchRecord): LaunchRecord {
  const projects = l.config?.projects;
  if (!Array.isArray(projects)) return l;
  return {
    ...l,
    config: {
      ...l.config,
      projects: projects.map((p: { testDir?: unknown }) =>
        typeof p?.testDir === 'string' ? { ...p, testDir: toPosix(p.testDir) } : p,
      ),
    },
  };
}
