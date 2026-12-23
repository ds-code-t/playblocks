// What comes to a page in its own time: a file it downloads, the answer to a request. A wait for one counts
// from the last phrase that worked the page, which is what brings it, whatever stands between them; so nothing
// is missed while that phrase, or what follows it, runs. Each wait takes one that no wait before it took.
import { existsSync } from 'node:fs';
import { join, parse } from 'node:path';
import type { BrowserContext, Download, Page, Response, TestInfo } from '@playwright/test';
import { namePatternOf } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import type { StepAction } from './grammar.ts';
import { writtenText } from './slots.ts';

/** One that came: what it is called, and where it stands among all that did. */
interface Came<T> {
  it: T;
  name: string;
  n: number;
}

/** What came to a page since a line that waits for some of it worked it, and no wait has taken. */
class Arrivals {
  readonly #page: Page;
  readonly #files: Came<Download>[] = [];
  readonly #answers: Came<Response>[] = [];
  #n = 0;
  /** Where a wait counts from: how many had come as the last phrase that worked the page began, and that phrase. */
  #from = 0;
  #by = '';
  #wake: () => void = () => {};
  readonly #file = (d: Download) => this.#comes(this.#files, d, d.suggestedFilename());
  readonly #answer = (r: Response) => this.#comes(this.#answers, r, r.url());
  readonly #closed = () => this.#wake();

  constructor(page: Page) {
    this.#page = page;
    page.on('download', this.#file);
    page.on('response', this.#answer);
    page.on('close', this.#closed);
  }

  #comes<T>(came: Came<T>[], it: T, name: string): void {
    came.push({ it, name, n: this.#n++ });
    this.#wake();
  }

  /** A phrase that works the page begins: waits count from it. */
  begins(words: string): void {
    this.#from = this.#n;
    this.#by = words;
  }

  stop(): void {
    this.#page.off('download', this.#file);
    this.#page.off('response', this.#answer);
    this.#page.off('close', this.#closed);
  }

  file = (what: string, name: (x: string) => boolean, timeout: number): Promise<Download> =>
    this.#take(what, this.#files, name, timeout);

  answer = (what: string, address: (x: string) => boolean, timeout: number): Promise<Response> =>
    this.#take(what, this.#answers, address, timeout);

  /** The first of these whose name is as asked, taken; waited for at most so long. */
  async #take<T>(
    what: string,
    came: Came<T>[],
    fits: (name: string) => boolean,
    timeout: number,
  ): Promise<T> {
    const end = Date.now() + timeout;
    for (;;) {
      const i = came.findIndex((x) => x.n >= this.#from && fits(x.name));
      if (i >= 0) return came.splice(i, 1)[0]!.it;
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
    throw new PbError(
      'E_TIMEOUT',
      `${what} did not come: ${this.#page.isClosed() ? 'the page was closed' : `timed out after ${timeout} ms`}`,
      { possibleCause: this.#why(came, fits) },
    );
  }

  /** What came instead: one before the last phrase that worked the page, or others since. */
  #why<T>(came: Came<T>[], fits: (name: string) => boolean): string {
    const counts = 'a wait counts from the last phrase of its line that worked the page';
    if (came.some((x) => fits(x.name))) return `this may be because it came before ${this.#by}: ${counts}`;
    // What an address asks with says nothing of which it is.
    const others = came
      .filter((x) => x.n >= this.#from)
      .map((x) => `"${x.name.replace(/^(\w+:\/\/[^?#]*)[?#].*$/s, '$1')}"`);
    return others.length
      ? `this may be because it has another name: ${others.length > 3 ? `${others.length} came, the last ` : ''}${others.slice(-3).join(', ')} came`
      : `this may be because nothing brought it once the wait began: ${counts} (click …, then wait for …)`;
  }
}

/** What comes to the pages a line works, for its waits: listened for from the first phrase that works each on. */
export class LineArrivals {
  readonly #on = new Map<Page, Arrivals>();
  readonly #contexts = new Set<BrowserContext>();
  /** The page a phrase worked by a place of its own, for the waits of the page the line stood on. */
  readonly #led = new WeakMap<Page, Page>();
  // A page that opens meanwhile is listened to from its start.
  readonly #opened = (page: Page) => void this.#of(page);

  #of(page: Page): Arrivals {
    let its = this.#on.get(page);
    if (!its) this.#on.set(page, (its = new Arrivals(page)));
    return its;
  }

  /**
   * A phrase that works this page begins: what comes from now on is what the waits after it wait for, those
   * that stand where the line does (`from`) while the phrase says a place of its own too.
   */
  begins(page: Page, words: string, from = page): void {
    this.listen(page);
    this.#of(page).begins(words);
    this.#led.set(from, page);
  }

  /** Hear what comes to this page from now on, and to those that open beside it. */
  listen(page: Page): void {
    this.#of(page);
    const context = page.context();
    if (this.#contexts.has(context)) return;
    this.#contexts.add(context);
    context.on('page', this.#opened);
  }

  /** The line is over: nothing is listened for. */
  stop(): void {
    for (const its of this.#on.values()) its.stop();
    for (const context of this.#contexts) context.off('page', this.#opened);
    this.#on.clear();
    this.#contexts.clear();
  }

  /** Wait for the file or the answer a phrase names, and give what a line keeps of it. */
  async wait(a: StepAction, page: Page, timeout: number, ti: TestInfo | undefined): Promise<unknown> {
    const its = this.#of(this.#led.get(page) ?? page);
    const name = a.value === undefined ? undefined : writtenText(a, a.value);
    const what = `${a.download ? 'Download' : 'Request'}${name === undefined ? '' : ` "${name}"`}`;
    return a.download
      ? await fileOf(await its.file(what, nameFits(name, isNamed), timeout), ti)
      : await answerOf(await its.answer(what, addressFits(name ?? ''), timeout));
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
