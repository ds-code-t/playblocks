// A standing view is a step sentence. It is checked when it is set and resolved when it is used.
import { defineOp, type OpContext, PbError } from '../registry/index.ts';
import { descriptionOf, elementOf } from '../record-tools/index.ts';
import type { Session, SessionManager } from './sessions.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

export function viewSentence(s: Session, name: string): string {
  const line = s.views?.get(name);
  if (!line)
    throw new PbError('E_INPUT', `no view "${name}"`, {
      possibleCause: 'the view may not have been set (view.set <name> "<sentence>")',
    });
  return line;
}

/** True when a row names the element the sentence's reading names. */
export function matchesView(sentence: string, row: Record<string, unknown>): boolean {
  const thing = elementOf(sentence);
  if (!thing) return false;
  const name = thing.name;
  if (name && (row.target === name || row.name === name)) return true;
  const ref = typeof row.ref === 'string' ? row.ref : undefined;
  if (ref && name && ref === name) return true;
  return false;
}

export const viewSet = defineOp({
  name: 'view.set',
  group: 'page',
  guide: {
    layer: 'control',
    rank: 2,
    next: '`snap --view <name>` or `watch --view <name>` (a view is opt-in: the full outline stays the default)',
  },
  summary: 'Remember a filter: a step sentence the grammar reads. It is resolved when a call uses it',
  tags: { ...tags, effect: 'write' },
  host: 'session',
  params: {
    name: { type: 'string', required: true, pos: 0 },
    query: {
      type: 'string',
      required: true,
      pos: 1,
      desc: 'a step sentence, such as click the "Save" Button',
    },
    session: { type: 'string' },
  },
  run(i: { name: string; query: string; session?: string }, ctx) {
    descriptionOf(i.query);
    const s = sessionsOf(ctx).get(i.session);
    const views = (s.views ??= new Map());
    views.set(i.name, i.query);
    return { name: i.name, views: views.size };
  },
});

export const viewList = defineOp({
  name: 'view.list',
  group: 'page',
  summary: 'The filters set on this session',
  tags,
  host: 'session',
  params: { session: { type: 'string' } },
  run(i: { session?: string }, ctx) {
    const views = sessionsOf(ctx).get(i.session).views;
    return [...(views ?? new Map()).keys()];
  },
});

export const viewDrop = defineOp({
  name: 'view.drop',
  group: 'page',
  summary: 'Forget one filter, or all of them when no name is given',
  tags: { ...tags, effect: 'write' },
  host: 'session',
  params: {
    name: { type: 'string', pos: 0 },
    session: { type: 'string' },
  },
  run(i: { name?: string; session?: string }, ctx) {
    const views = sessionsOf(ctx).get(i.session).views;
    if (!views) return { dropped: 0 };
    if (!i.name) {
      const n = views.size;
      views.clear();
      return { dropped: n };
    }
    const had = views.delete(i.name);
    return { dropped: had ? 1 : 0 };
  },
});
