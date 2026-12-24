// The place of a line of the project's code, as its file is written. Playwright compiles each file it runs,
// and a stack says the lines a person wrote by the map it keeps of the file. A worker keeps none of a file
// it is the first to compile, which every file is that is loaded while a test runs: a flow's, a
// definition's, one a test imports. Its map stands at the end of what was compiled, where Node reads it.
import { existsSync } from 'node:fs';
import { findSourceMap, setSourceMapsSupport } from 'node:module';
import { isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const isUrl = (file: string): boolean => file.startsWith('file:');
const pathOf = (file: string): string => (isUrl(file) ? fileURLToPath(file) : file);

/** The files that maps lead to, by the name they give, each with its path where there is such a file. */
const sources = new Map<string, string | undefined>();
function sourceAt(name: string): string | undefined {
  if (!sources.has(name)) {
    const path = isUrl(name) || isAbsolute(name) ? pathOf(name) : undefined;
    sources.set(name, path !== undefined && existsSync(path) ? path : undefined);
  }
  return sources.get(name);
}

/**
 * The file a place is told in, said as its frame says its own: the one the frame is in, or, of a file that was
 * compiled before it came here (a package's `dist`), the one its map leads to. Undefined where that is no file here.
 */
function fileTold(file: string, source: string | undefined): string | undefined {
  if (source === undefined || source === file) return file;
  const path = sourceAt(source);
  if (path === undefined || path === pathOf(file)) return path && file;
  return isUrl(file) ? pathToFileURL(path).href : path;
}

/**
 * A line of a stack with the place its frame has in the file as it is written, by the map of what runs. Playwright
 * reads the map a file came with, which is of the lines before it compiled the file again, so what it says of one
 * that has a map here is told anew.
 */
function asWritten(said: string, frame: NodeJS.CallSite): string {
  const file = frame.getFileName();
  const [line, column] = [frame.getLineNumber(), frame.getColumnNumber()];
  if (!file || line === null || column === null || !/:\d+:\d+\)?$/.test(said)) return said;
  const at = findSourceMap(file)?.findOrigin(line, column);
  if (!at || !('lineNumber' in at)) return said;
  const told = fileTold(file, at.fileName);
  if (told === undefined) return said;
  const place = `${told}:${at.lineNumber}:${at.columnNumber}`;
  const open = said.endsWith(')') ? said.indexOf(' (') : -1;
  return open < 0
    ? `${/^\s*(?:at (?:async )?)?/.exec(said)![0]}${place}`
    : `${said.slice(0, open)} (${place})`;
}

/**
 * Have every stack say the places a person wrote, of the files loaded from here on too. A stack is Playwright's
 * to write: what it has put right already stands. Nothing is done where nothing compiles the files.
 */
export function placesAsWritten(): void {
  const write = Error.prepareStackTrace;
  if (!write) return;
  setSourceMapsSupport(true);
  Error.prepareStackTrace = (error, frames) => {
    const told: unknown = write(error, frames);
    if (typeof told !== 'string') return told;
    // The message may be of several lines; the frames are the last ones.
    const lines = told.split('\n');
    const from = lines.length - frames.length;
    return lines.map((l, i) => (i > 0 && i >= from ? asWritten(l, frames[i - from]) : l)).join('\n');
  };
}
