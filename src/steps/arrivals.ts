// What comes to a page in its own time: a file it downloads, the answer to a request. A wait for one
// counts from the phrase in front of it, which is what brings it, so nothing is missed while that phrase
// runs. Waits in a row count from the same phrase, and each takes one that no wait before it took.
import { existsSync } from 'node:fs';
import { join, parse } from 'node:path';
import type { Download, Page, Response, TestInfo } from '@playwright/test';
import { namePatternOf } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import type { StepAction } from './grammar.ts';
import { writtenText } from './slots.ts';

/** Whether a phrase waits for what comes to the page: a download, the answer to a request. */
export const waitsForArrival = (a: StepAction): boolean => !!a.download || a.net === 'await';

/** What has come to a page since the phrase in front of a wait, and no wait has taken. */
class Arrivals {
  /** The waits that count from here and are not over. */
  waits = 0;
  readonly #page: Page;
  readonly #files: Download[] = [];
  readonly #answers: Response[] = [];
  #wake: () => void = () => {};
  readonly #file = (d: Download) => {
    this.#files.push(d);
    this.#wake();
  };
  readonly #answer = (r: Response) => {
    this.#answers.push(r);
    this.#wake();
  };
  readonly #closed = () => this.#wake();

  constructor(page: Page) {
    this.#page = page;
    page.on('download', this.#file);
    page.on('response', this.#answer);
    page.on('close', this.#closed);
  }

  stop(): void {
    this.#page.off('download', this.#file);
    this.#page.off('response', this.#answer);
    this.#page.off('close', this.#closed);
  }

  file = (what: string, name: (x: string) => boolean, timeout: number): Promise<Download> =>
    this.#take(what, this.#files, (d) => d.suggestedFilename(), name, timeout);

  answer = (what: string, address: (x: string) => boolean, timeout: number): Promise<Response> =>
    this.#take(what, this.#answers, (r) => r.url(), address, timeout);

  /** The first of these whose name is as asked, taken; waited for at most so long. */
  async #take<T>(
    what: string,
    came: T[],
    nameOf: (x: T) => string,
    fits: (name: string) => boolean,
    timeout: number,
  ): Promise<T> {
    const end = Date.now() + timeout;
    for (;;) {
      const i = came.findIndex((x) => fits(nameOf(x)));
      if (i >= 0) return came.splice(i, 1)[0]!;
      const left = end - Date.now();
      if (left <= 0 || this.#page.isClosed()) break;
      await new Promise<void>((ok) => {
        const timer = setTimeout(ok, left);
        this.#wake = () => {
          clearTimeout(timer);
          ok();
        };
      });
    }
    // What an address asks with says nothing of which it is.
    const others = came.map((x) => `"${nameOf(x).replace(/^(\w+:\/\/[^?#]*)[?#].*$/s, '$1')}"`);
    throw new PbError(
      'E_TIMEOUT',
      `${what} did not come: ${this.#page.isClosed() ? 'the page was closed' : `timed out after ${timeout} ms`}`,
      {
        possibleCause: others.length
          ? `this may be because it has another name: ${others.length > 3 ? `${others.length} came, the last ` : ''}${others.slice(-3).join(', ')} came`
          : 'this may be because nothing brought it once the wait began: a wait counts from the phrase in front of it in its line (click …, then wait for …)',
      },
    );
  }
}

/** Each wait of a line that runs, by its piece of the line (`verify` runs a copy of it), with what it counts from. */
const from = new WeakMap<object, Arrivals>();
const piece = (a: StepAction): object => a.reading ?? a;

/**
 * Listen for what a wait waits for, from before the phrase in front of it: from where that phrase
 * counts, when it is such a wait too.
 */
export function listenFor(a: StepAction, page: Page, before?: StepAction): void {
  stopListening(a);
  if (before && waitsForArrival(before) && !from.has(piece(before))) listenFor(before, page);
  const arrivals = (before && from.get(piece(before))) ?? new Arrivals(page);
  arrivals.waits++;
  from.set(piece(a), arrivals);
}

/** The wait is over, or its line is: the last that counts from one phrase stops the listening. */
export function stopListening(a: StepAction): void {
  const arrivals = from.get(piece(a));
  if (!arrivals) return;
  from.delete(piece(a));
  if (--arrivals.waits === 0) arrivals.stop();
}

/** Wait for the file or the answer a phrase names, and give what a line keeps of it. */
export async function arrived(
  a: StepAction,
  page: Page,
  timeout: number,
  ti: TestInfo | undefined,
): Promise<unknown> {
  if (!from.has(piece(a))) listenFor(a, page);
  const arrivals = from.get(piece(a))!;
  const name = a.value === undefined ? undefined : writtenText(a, a.value);
  const what = `${a.download ? 'Download' : 'Request'}${name === undefined ? '' : ` "${name}"`}`;
  try {
    return a.download
      ? await fileOf(await arrivals.file(what, nameFits(name, isNamed), timeout), ti)
      : await answerOf(await arrivals.answer(what, addressFits(name ?? ''), timeout));
  } finally {
    stopListening(a);
  }
}

/** What a name asks for, as it is written: a pattern with `*` is a glob, `re:…` a regular expression, any other text by its own rule. */
function nameFits(
  name: string | undefined,
  plain: (name: string) => (x: string) => boolean,
): (x: string) => boolean {
  if (name === undefined) return () => true;
  if (name.startsWith('re:')) {
    const re = new RegExp(name.slice(3));
    return (x) => re.test(x);
  }
  if (!name.includes('*')) return plain(name);
  const glob = new RegExp(
    `^${name
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '\u0000')
      .replace(/\*/g, '[^/]*')
      .replace(/\u0000/g, '.*')}$`,
  );
  return (x) => glob.test(x);
}

/** A file is called what the line says, whole, as every thing is. */
const isNamed = (name: string) => {
  const re = namePatternOf({ exact: true }, name);
  return (x: string) => re.test(x);
};

/** Whether an address is the one a line names: "/api/orders" is any that holds it. */
export const addressFits = (name: string): ((url: string) => boolean) =>
  nameFits(name, (part) => (url) => url.includes(part));

async function fileOf(d: Download, ti: TestInfo | undefined): Promise<unknown> {
  const name = d.suggestedFilename();
  const file = ti
    ? freeName(ti.outputPath('downloads', name))
    : join(process.cwd(), '.playblocks', 'downloads', name);
  await d.saveAs(file);
  return { name, file, url: d.url() };
}

/** The file's place, or the next free one beside it: a second file of one name in a test leaves the first as it is. */
function freeName(file: string): string {
  const { dir, name, ext } = parse(file);
  let free = file;
  for (let n = 2; existsSync(free); n++) free = join(dir, `${name} (${n})${ext}`);
  return free;
}

async function answerOf(r: Response): Promise<unknown> {
  const text = await r.text().catch(() => '');
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { url: r.url(), status: r.status(), body };
}
