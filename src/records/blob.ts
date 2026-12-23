// Playwright's blob report, the zip that a run on several machines leaves on each and its report is
// merged from. It is told of each step as the step ends and keeps what it was told, so a secret that only
// a later line says is one stands in it whole, where every other report reads the test at its end. So its
// rows are masked once more when it is written, in their place: what the run attached stays as it is.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { FullConfig, TestError, TestStep } from '@playwright/test/reporter';
import { changeLast } from './zip.ts';

/** What a test, or a step of it, notes of itself. */
export interface Note {
  type?: string;
  description?: string;
}
interface BlobAttachment {
  name: string;
  contentType: string;
  base64?: string;
}

/**
 * What a row of the report tells, by its method: the parts a test's own words may stand in. Below Playwright
 * 1.52 what a test noted stands with the test, and what it attached with its result.
 */
export interface BlobRow {
  method: string;
  params?: {
    testId?: string;
    step?: TestStep;
    test?: { annotations?: Note[] };
    result?: { errors?: TestError[]; annotations?: Note[]; attachments?: BlobAttachment[] };
    error?: TestError;
    attachments?: BlobAttachment[];
    /** What was printed, and whether as bytes. */
    data?: string;
    isBase64?: boolean;
  };
}

/** The rows a test's words stand in. */
const TELLS = /^\{"method":"(?:onStepBegin|onStepEnd|onTestEnd|onAttach|onStdIO|onError)"/;

/** The folder a report stands in by default: the nearest one with a `package.json`, from the config's up. */
function packageFolder(from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    if (dir === dirname(dir)) return process.cwd();
  }
}

/** The blob reports a run has written `since`, where its config and its environment have Playwright put them. */
export function blobReports(config: FullConfig, since: number): string[] {
  const { PLAYWRIGHT_BLOB_OUTPUT_FILE: envFile, PLAYWRIGHT_BLOB_OUTPUT_DIR: envDir } = process.env;
  const home = config.configFile ? dirname(config.configFile) : process.cwd();
  const reports = config.reporter.flatMap(([name, given]) => {
    if (name !== 'blob') return [];
    const { outputFile, outputDir } = (given ?? {}) as { outputFile?: string; outputDir?: string };
    if (envFile || outputFile) return [envFile ? resolve(envFile) : resolve(home, outputFile!)];
    const dir = envDir
      ? resolve(envDir)
      : outputDir
        ? resolve(home, outputDir)
        : join(packageFolder(home), 'blob-report');
    // Its name goes by the shard and by what the run was asked for.
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith('.zip'))
          .map((f) => join(dir, f))
      : [];
  });
  // A disk may keep a file's time in steps of two seconds.
  return reports.filter((f) => (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0) > since - 2000);
}

/** Mask a report's rows, each changed by `mask` as it stands. False where the report cannot be read. */
export function maskBlob(file: string, mask: (row: BlobRow) => void): boolean {
  return changeLast(file, 'report.jsonl', (data) => {
    // Row by row: the whole of a long run's is more than one text may hold.
    const rows: Buffer[] = [];
    let kept = 0;
    for (let from = 0; from < data.length; ) {
      const end = data.indexOf(10, from) + 1 || data.length;
      if (TELLS.test(data.toString('latin1', from, from + 40))) {
        const written = data.toString('utf8', from, end).trimEnd();
        const row = JSON.parse(written) as BlobRow;
        mask(row);
        const now = JSON.stringify(row);
        if (now !== written) {
          rows.push(data.subarray(kept, from), Buffer.from(`${now}\n`, 'utf8'));
          kept = end;
        }
      }
      from = end;
    }
    return kept ? Buffer.concat([...rows, data.subarray(kept)]) : undefined;
  });
}
