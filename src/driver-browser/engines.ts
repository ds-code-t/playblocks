// PlayBlocks' own selector engines, which Playwright runs in its isolated world of each document. An
// engine is registered once, before any browser context is made, and Playwright gives it to the
// contexts it makes. A browser it reaches over DevTools (`connectOverCDP`: a desktop app's pages, a
// Chrome that was already open) gets none of them: there the engine is registered once more under a
// name of that context's own, which reaches the contexts open now.
import { type BrowserContext, type Frame, selectors } from '@playwright/test';

export interface WorldEngine {
  readonly name: string;
  readonly source: string;
  /** The registering of the name every context starts with. */
  readonly made: Promise<void>;
  /** The contexts that know the engine by another name. */
  readonly names: WeakMap<BrowserContext, string>;
}

const engines = new Map<string, WorldEngine>();
let more = 0;

const register = (name: string, source: string): Promise<void> =>
  selectors.register(name, source, { contentScript: true }).catch((e: Error) => {
    if (!/already registered/i.test(e.message)) throw e;
  });

/** Make an engine, registered at once. Its source runs in every world Playwright uses, so it does nothing until it is asked. */
export function worldEngine(name: string, source: string): WorldEngine {
  const had = engines.get(name);
  if (had) return had;
  const made = register(name, source);
  made.catch(() => {});
  const engine: WorldEngine = { name, source, made, names: new WeakMap() };
  engines.set(name, engine);
  return engine;
}

/** What an engine is called in a frame's context, for a selector of it. */
export const engineIn = (e: WorldEngine, frame: Frame): string =>
  e.names.get(frame.page().context()) ?? e.name;

/**
 * Ask a frame by selectors of these engines. A context that does not know one is given every engine
 * there is, all at once: a document keeps the engines its context knew when it was first asked.
 */
export async function withEngines<T>(frame: Frame, list: WorldEngine[], ask: () => Promise<T>): Promise<T> {
  await Promise.all(list.map((e) => e.made));
  try {
    return await ask();
  } catch (e) {
    const unknown = /Unknown engine "([^"]+)"/.exec((e as Error).message)?.[1];
    if (!list.some((x) => engineIn(x, frame) === unknown)) throw e;
    const context = frame.page().context();
    more++;
    for (const x of engines.values()) {
      const name = `${x.name}-${more}`;
      await register(name, x.source);
      x.names.set(context, name);
    }
    return ask();
  }
}
