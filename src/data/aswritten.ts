// The place of a line of the project's code, as its file is written. Playwright compiles each file it runs,
// and a stack says the lines a person wrote by the map it keeps of the file. A worker keeps none of a file
// it is the first to compile, which every file is that is loaded while a test runs: a flow's, a
// definition's, one a test imports. Its map stands at the end of what was compiled, where Node reads it.
import { findSourceMap, setSourceMapsSupport } from 'node:module';

/** A line of a stack with the place its frame has in the file as it is written, where it says the compiled one. */
function asWritten(said: string, frame: NodeJS.CallSite): string {
  const file = frame.getFileName();
  const m = /:(\d+):(\d+)(\)?)$/.exec(said);
  if (!file || !m || Number(m[1]) !== frame.getLineNumber() || Number(m[2]) !== frame.getColumnNumber())
    return said;
  const at = findSourceMap(file)?.findOrigin(Number(m[1]), Number(m[2]));
  return at && 'lineNumber' in at
    ? `${said.slice(0, m.index)}:${at.lineNumber}:${at.columnNumber}${m[3]}`
    : said;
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
