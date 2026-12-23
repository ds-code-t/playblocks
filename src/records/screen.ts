// What a person read on the pages a run kept (`screen.jsonl` in a run's folder): a row for each page,
// with its step, its log entry and its time. The words come with the page from whoever read it
// (`pageWords`), so nothing of a closed dialog or of what only a screen reader says is in them. Whoever
// asks what was on screen reads it here.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keptShort } from '../registry/index.ts';
import type { PageWords } from '../snapshot/index.ts';
import type { Entry } from './entries.ts';

/** The words of one kept page. */
export interface ScreenWords extends PageWords {
  /** The step the page was kept in. */
  st?: number;
  /** Its step was on no page: this is another one the test had open. */
  aside?: true;
  /** Its entry in the run's log (`e12`). */
  at?: string;
  t?: number;
}

const FILE = 'screen.jsonl';
/** At most this many characters of a page are kept, in the window and out of it. */
const MOST = 50_000;

/** The words of each page a run kept, all of them, in the log's order, from what was recorded with the pages. */
export function screenWords(entries: Entry[], events: Record<string, unknown>[]): ScreenWords[] {
  const words = new Map(
    events.flatMap((e) => (e.type === 'frame' && e.words ? [[e.frame, e.words as PageWords] as const] : [])),
  );
  return entries.flatMap((e) => {
    const said = e.k === 'frame' && words.get(e.ref?.[0]?.slice('frame:'.length));
    if (!said) return [];
    return [
      {
        ...(e.st ? { st: e.st } : {}),
        ...((e.d as { aside?: string } | undefined)?.aside ? { aside: true as const } : {}),
        at: `e${e.id}`,
        t: e.t,
        text: said.text,
        ...(said.beyond ? { beyond: said.beyond } : {}),
      },
    ];
  });
}

export function writeScreen(dir: string, rows: ScreenWords[]): void {
  const lines = rows.map(({ text, beyond, ...row }) =>
    JSON.stringify({
      ...row,
      text: keptShort(text, MOST),
      ...(beyond ? { beyond: keptShort(beyond, MOST) } : {}),
    }),
  );
  if (lines.length) writeFileSync(join(dir, FILE), `${lines.join('\n')}\n`);
}

/** The words of the pages a run kept, by its folder. */
export function readScreen(dir: string): ScreenWords[] {
  const file = join(dir, FILE);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as ScreenWords);
}

/** Where a page said something. */
export interface Said {
  /** The words that match. */
  m: string;
  /** The text they stand in. */
  text: string;
  /** Out of the window: a person had to scroll to them. */
  beyond?: true;
}

/** What of a page's words a matcher takes, those in the window first. */
export function saidOn(page: PageWords, match: (s: string) => string | undefined): Said | undefined {
  const m = match(page.text);
  if (m) return { m, text: page.text };
  const more = page.beyond && match(page.beyond);
  return more ? { m: more, text: page.beyond!, beyond: true } : undefined;
}
