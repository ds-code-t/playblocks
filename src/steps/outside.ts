// The members of what a line names outside the page: what the Browser keeps, how long a Step has taken.
// No frame holds these, so the evaluator asks here before it looks for an element (`Adapter.outside`);
// which members each has, the grammar's words say (`OUTSIDE_MEMBERS`). The Page's title and address are
// asked here too: the tab has them now, and a frame as they were when it was taken.
import { runNames, runOf } from '../data/index.ts';
import type { Adapter, Thing } from '../lexicon/index.ts';
import { PbError, withArticle } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { getBrowserProp, getStored, type InTab } from './browserprops.ts';

/** Where a line runs, as far as what is outside the page goes. */
interface Place {
  /** The page's address and title now (an app's window title). */
  where(): Promise<{ url: string; title: string }>;
  /** The browser in focus, and its tab; undefined in an app. */
  browser?(): InTab | undefined;
}

const STORES = { cookie: 'cookie', 'local-storage': 'local', 'session-storage': 'session' } as const;

const cannot = (what: string, cause: string): PbError =>
  new PbError('E_UNSUPPORTED', what, { possibleCause: `this may be because ${cause}` });

/** The step a line means: the one named, or with no name the innermost one with a name still running. */
function stepMeant(name: string | undefined): Record<string, unknown> {
  if (name !== undefined) {
    const rec = runOf(name);
    if (rec) return rec;
    throw new PbError('E_NOT_FOUND', `nothing named "${name}" has run`, {
      possibleCause: 'this may be because the step has another name, or has not started yet',
    });
  }
  const running = runNames()
    .map((n) => runOf(n) ?? {})
    .filter((r) => r.$status === 'running')
    .sort((a, b) => Number(b.$startedAt) - Number(a.$startedAt));
  if (running[0]) return running[0];
  throw cannot(
    'no step with a name is running here, so nothing says which step is meant',
    'a step is named to be asked about later (step("Upload", …), or a flow, which has its own name)',
  );
}

/** What each type outside the page gives for its members. */
const READ: Record<
  string,
  (p: Place, member: string, name: string | undefined, of?: string) => Promise<unknown>
> = {
  async Page(p, member) {
    const at = await p.where();
    return at[member as keyof typeof at];
  },
  async Browser(p, member, name = '') {
    const at = p.browser?.();
    if (!at)
      throw cannot(
        `no browser is open here to read its ${member} from`,
        'the step runs in an app, or before a page is opened',
      );
    const store = STORES[member as keyof typeof STORES];
    return store ? getStored(at, store, name) : getBrowserProp(at, name);
  },
  async Step(_p, member, _name, of) {
    const rec = stepMeant(of);
    return member === 'duration' ? rec.$took : rec.$runs;
  },
};

/** The adapter's hook: a member of a thing outside the page, or undefined when its type is an element's. */
export function outsideOf(p: Place): NonNullable<Adapter<never>['outside']> {
  return async (thing: Thing, member, name) => {
    const read = thing.type ? READ[thing.type] : undefined;
    // The Page is found on the page too, and gives the rest of its members as any element does.
    if (!read || (thing.type === 'Page' && !['title', 'url'].includes(member))) {
      if (thing.type && UNREAD[thing.type]?.[member])
        throw cannot(
          `the ${member} of ${withArticle(thing.type)} is not read in a step`,
          UNREAD[thing.type][member],
        );
      return undefined;
    }
    const filled = (text: string | undefined) =>
      text === undefined ? undefined : String(resolve(text) ?? '');
    const of = thing.name && (thing.name.quote === 'template' ? `{{${thing.name.text}}}` : thing.name.text);
    if (
      thing.type !== 'Step' &&
      (of !== undefined || thing.filters.length || thing.states.length || thing.position)
    )
      throw cannot(
        `the ${member} is read of the ${thing.type} the step is on`,
        `it is another one that is meant (switch to it first)`,
      );
    return { value: await read(p, member, filled(name), filled(of)) };
  };
}

/** The members a step names and does not read, each with how it is used. */
const UNREAD: Record<string, Record<string, string>> = {
  Request: {
    status: 'a status is what a step answers a Request with (answer "/api/orders" with a "500" status)',
  },
  Clip: { likeness: 'a likeness is checked with `is at least` and a percent' },
  'Frozen Page': { likeness: 'a likeness is checked with `is at least` and a percent' },
};
