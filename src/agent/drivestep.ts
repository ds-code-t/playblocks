// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import type { Action } from '../driver/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { query } from '../snapshot/index.ts';
import { parseSentence, type StepAction } from '../steps/index.ts';
import { locate, revealNode, sessionsOf } from './ops.ts';
import type { Session, SessionManager } from './sessions.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run one sentence on a session through its driver. Returns saved values. */
export async function runOnDriver(
  m: SessionManager,
  s: Session,
  sentence: string,
  opts: { mode?: 'human' | 'full'; timeout?: number } = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  const mode = opts.mode ?? 'human';
  const timeout = opts.timeout ?? 5000;
  const plan = parseSentence(sentence);
  const done: string[] = [];
  const saved: Record<string, string> = {};
  let prev: string | undefined;
  const desc = (a: StepAction): string => {
    if (!a.target) throw new PbError('E_INPUT', `"${a.verb}" needs an element`);
    if ('it' in a.target) {
      if (!prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      return prev;
    }
    // Back to words for the snapshot query (the grammar keeps the structure).
    const d = a.target;
    prev = [
      'the',
      d.ordinal === -1 ? 'last' : d.ordinal ? `${d.ordinal}th` : '',
      ...d.states,
      d.text !== undefined && d.exact ? JSON.stringify(d.text) : '',
      d.category ?? '',
      d.text !== undefined && !d.exact ? `containing ${JSON.stringify(d.text)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return prev;
  };
  const target = async (a: StepAction) => {
    const loc = await locate(m, s, desc(a), mode);
    return (await revealNode(m, s, loc.snap, loc.node)).node;
  };
  const act = async (a: StepAction, action: Action) => {
    const n = await target(a);
    await m.input(s, () => s.driver.act(n.ref, action));
  };
  for (const a of plan.actions) {
    switch (a.verb) {
      case 'navigate':
        if (!s.page) throw new PbError('E_UNSUPPORTED', 'navigate needs a browser session');
        await s.page.goto(a.value!);
        break;
      case 'click':
      case 'dblclick':
      case 'rightclick':
      case 'hover':
      case 'check':
      case 'uncheck':
      case 'clear':
        await act(a, { name: a.verb });
        break;
      case 'enter':
        await act(a, { name: mode === 'full' ? 'fill' : 'type', text: a.value });
        break;
      case 'overwrite':
        await act(a, { name: 'clear' });
        await act(a, { name: mode === 'full' ? 'fill' : 'type', text: a.value });
        break;
      case 'select':
        await act(a, { name: 'select', values: [a.value!] });
        break;
      case 'press':
        if (a.target) await act(a, { name: 'press', key: a.value });
        else await m.input(s, () => s.driver.act('page', { name: 'press', key: a.value }));
        break;
      case 'scroll':
        if (a.target) await target(a);
        else
          await m.input(s, () =>
            s.driver.act('page', { name: 'scroll', dy: (a.direction === 'up' ? -1 : 1) * (a.amount ?? 600) }),
          );
        break;
      case 'attach':
        await act(a, { name: 'upload', files: [a.value!] });
        break;
      case 'wait': {
        if (a.ms !== undefined) {
          await sleep(a.ms);
          break;
        }
        const d = desc(a);
        const end = Date.now() + timeout;
        for (;;) {
          const hits = query(await m.snap(s), d, { mode });
          if (a.gone ? hits.length === 0 : hits.length > 0) break;
          if (Date.now() > end)
            throw new PbError('E_TIMEOUT', `"${d}" did not ${a.gone ? 'disappear' : 'appear'}`);
          await sleep(200);
        }
        break;
      }
      case 'assert': {
        if (a.expect === 'title' || a.expect === 'url') {
          const snap = await m.snap(s);
          const v = String((a.expect === 'title' ? snap.file.meta?.title : snap.file.meta?.url) ?? '');
          if (a.op === 'is' ? v !== a.value : !v.includes(a.value!))
            throw new PbError('E_ASSERT', `the ${a.expect} is "${v}"`);
          break;
        }
        const d = desc(a);
        const end = Date.now() + timeout;
        for (;;) {
          const snap = await m.snap(s);
          const hit = query(snap, d, { mode: 'full' })[0];
          const n = hit ? snap.node(hit.ref) : undefined;
          const text = `${n?.text ?? ''}`;
          const ok =
            a.expect === 'hidden'
              ? n?.level !== 'visible'
              : !!n &&
                (a.expect === 'visible'
                  ? n.level === 'visible'
                  : a.expect === 'contains'
                    ? text.includes(a.value!) || (n.value ?? '').includes(a.value!)
                    : a.expect === 'text'
                      ? text.trim() === a.value
                      : a.expect === 'value'
                        ? (n.value ?? '') === a.value
                        : n.states.includes(a.expect!));
          if (ok) break;
          if (Date.now() > end)
            throw new PbError(
              'E_ASSERT',
              `${d} is not ${a.expect}${a.value !== undefined ? ` "${a.value}"` : ''}`,
            );
          await sleep(200);
        }
        break;
      }
      case 'save': {
        const v = a.target ? (await target(a)).text.trim() : a.value!;
        saved[a.saveAs!] = v;
        break;
      }
      default:
        throw new PbError('E_UNSUPPORTED', `"${a.verb}" steps run only in tests (pb())`);
    }
    done.push(a.verb);
  }
  return { done, saved };
}

export const stepOp = defineOp({
  name: 'step',
  summary:
    'Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    timeout: { type: 'number', default: 5000, desc: 'ms for waits and checks' },
    session: { type: 'string', desc: 'session id (default: current)' },
  },
  async run(i: { sentence: string; timeout: number; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    return runOnDriver(m, s, i.sentence, { mode: ctx.mode ?? 'human', timeout: i.timeout });
  },
});
