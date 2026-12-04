// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import type { Action } from '../driver/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { query } from '../snapshot/index.ts';
import { formatDescription, type MatchMode, textMatches } from '../describe/index.ts';
import { parseSentence, type StepAction, type Target } from '../steps/index.ts';
import { locate, revealNode, sessionsOf } from './ops.ts';
import type { Session, SessionManager } from './sessions.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Key names a person types (enter, ctrl+a) in the driver's spelling. */
function keyName(k: string): string {
  const names: Record<string, string> = {
    enter: 'Enter',
    return: 'Enter',
    tab: 'Tab',
    escape: 'Escape',
    esc: 'Escape',
    space: 'Space',
    backspace: 'Backspace',
    delete: 'Delete',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    home: 'Home',
    end: 'End',
    ctrl: 'Control',
    control: 'Control',
    shift: 'Shift',
    alt: 'Alt',
    meta: 'Meta',
    cmd: 'Meta',
  };
  return k
    .split('+')
    .map((p) => names[p.toLowerCase()] ?? p)
    .join('+');
}

/** The same match modes as the browser (describe/match.ts): "x" normal, 'x' any case, `x` exact, ~x~ letters. */
function compare(
  op: StepAction['op'],
  left: string,
  right: string,
  numeric: boolean,
  mode: MatchMode = 'normal',
): boolean {
  const [ln, rn] = [Number(left), Number(right)];
  switch (op ?? 'is') {
    case 'is':
    case 'equals':
      return numeric ? ln === rn : textMatches(left, right, mode, 'is');
    case 'contains':
      return textMatches(left, right, mode, 'contains');
    case 'starts':
      return textMatches(left, right, mode, 'starts');
    case 'ends':
      return textMatches(left, right, mode, 'ends');
    case 'matches':
      return new RegExp(`^(?:${right})$`, mode === 'ignore-case' ? 'i' : '').test(left);
    case 'gt':
      return ln > rn;
    case 'gte':
      return ln >= rn;
    case 'lt':
      return ln < rn;
    case 'lte':
      return ln <= rn;
  }
}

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
  // A leading context phrase ("in the X Table, ...") scopes the rest of the sentence.
  let scope: string | undefined;
  const words = (t: Target): string => {
    if ('it' in t) {
      if (!prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
      return prev;
    }
    // The description written back in words, context and all; the snapshot query reads it.
    const d = formatDescription({ ...t, every: false });
    return scope ? `${scope} >> ${d}` : d;
  };
  const desc = (a: StepAction): string => {
    if (!a.target) throw new PbError('E_INPUT', `"${a.verb}" needs an element`);
    prev = words(a.target);
    return prev;
  };
  const target = async (q: string) => {
    const loc = await locate(m, s, q, mode);
    return (await revealNode(m, s, loc.snap, loc.node)).node;
  };
  const act = async (a: StepAction, action: Action) => {
    const q = desc(a);
    if (a.target && !('it' in a.target) && a.target.every) {
      const refs = query(await m.snap(s), q, { mode }).map((h) => h.ref);
      if (!refs.length) throw new PbError('E_NOT_FOUND', `nothing matches ${q}`);
      for (const ref of refs.reverse()) await m.input(s, () => s.driver.act(ref, action));
      return;
    }
    const n = await target(q);
    await m.input(s, () => s.driver.act(n.ref, action));
  };
  const until = async (what: string, ok: () => Promise<boolean>, seen?: () => string | undefined) => {
    const end = Date.now() + timeout;
    for (;;) {
      if (await ok()) return;
      if (Date.now() > end) {
        // Say what was there, not only what was expected.
        const got = seen?.();
        throw new PbError('E_ASSERT', got ? `${what}, but ${got}` : what);
      }
      await sleep(200);
    }
  };
  const browserOnly = (verb: string) => {
    if (!s.page)
      throw new PbError(
        'E_UNSUPPORTED',
        `"${verb}" needs a browser session; this is a ${s.kind ?? 'desktop'} session`,
      );
    return s.page;
  };
  for (const a of plan.actions) {
    switch (a.verb) {
      case 'navigate':
        await browserOnly('navigate').goto(a.value!);
        break;
      case 'back':
        await browserOnly('go back').goBack();
        break;
      case 'forward':
        await browserOnly('go forward').goForward();
        break;
      case 'reload':
        await browserOnly('reload').reload();
        break;
      case 'context':
        scope = words(a.target!);
        prev = undefined;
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
      case 'paste':
        await act(a, { name: 'paste', text: a.value });
        break;
      case 'type':
        await m.input(s, () => s.driver.act('page', { name: 'type', text: a.value }));
        break;
      case 'overwrite':
        await act(a, { name: 'clear' });
        await act(a, { name: mode === 'full' ? 'fill' : 'type', text: a.value });
        break;
      case 'select':
        await act(a, { name: 'select', values: a.values ?? [a.value!] });
        break;
      case 'press':
        for (let k = 0; k < (a.times ?? 1); k++)
          for (const key of a.value!.trim().split(/\s+/).map(keyName)) {
            if (a.target) await act(a, { name: 'press', key });
            else await m.input(s, () => s.driver.act('page', { name: 'press', key }));
          }
        break;
      case 'scroll':
        if (a.target) await target(desc(a));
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
        const d = a.loading ? 'css=[aria-busy="true"], [role="progressbar"], .loading, .spinner' : desc(a);
        const gone = a.loading || a.gone;
        const end = Date.now() + (a.timeout ?? timeout);
        for (;;) {
          const hits = query(await m.snap(s), d, { mode });
          if (gone ? hits.length === 0 : hits.length > 0) break;
          if (Date.now() > end)
            throw new PbError('E_TIMEOUT', `"${d}" did not ${gone ? 'disappear' : 'appear'}`);
          await sleep(200);
        }
        break;
      }
      case 'assert':
        await check(a);
        break;
      case 'save': {
        if (a.expect === 'count') {
          saved[a.saveAs!] = String(query(await m.snap(s), desc(a), { mode }).length);
          break;
        }
        const v = a.target ? (await target(desc(a))).text.trim() : a.value!;
        saved[a.saveAs!] = v;
        break;
      }
      case 'drag':
      case 'switch':
      case 'close':
      case 'dialog':
      case 'open':
      case 'run':
        throw new PbError(
          'E_UNSUPPORTED',
          `"${a.verb}" steps are not supported by the ${s.kind ?? ''} driver yet; they run in tests (pb())`,
        );
      default:
        throw new PbError('E_UNSUPPORTED', `"${a.verb}" steps run only in tests (pb())`);
    }
    done.push(a.verb);
  }
  return { done, saved };

  async function check(a: StepAction): Promise<void> {
    const not = !!a.not;
    const v = a.value ?? '';
    switch (a.expect) {
      case 'title':
      case 'url': {
        const snap = await m.snap(s);
        const have = String((a.expect === 'title' ? snap.file.meta?.title : snap.file.meta?.url) ?? '');
        if (compare(a.op, have, v, false, a.compare) === not)
          throw new PbError('E_ASSERT', `the ${a.expect} is "${have}"`);
        return;
      }
      case 'compare': {
        const numeric = ['gt', 'gte', 'lt', 'lte'].includes(a.op ?? '') || !!a.numbers?.includes('value');
        if (compare(a.op, a.subject ?? '', v, numeric, a.compare) === not)
          throw new PbError('E_ASSERT', `"${a.subject}" ${not ? 'not ' : ''}${a.op} "${v}" is false`);
        return;
      }
      case 'count': {
        const d = desc(a);
        return until(`the number of ${d} is not ${a.op ?? 'is'} ${v}`, async () => {
          const n = query(await m.snap(s), d, { mode }).length;
          return compare(a.op === 'is' || !a.op ? 'equals' : a.op, String(n), v, true) !== not;
        });
      }
      case 'none': {
        const d = desc(a);
        return until(`${d} is still there`, async () =>
          query(await m.snap(s), d, { mode: 'full' }).every((h) => h.level !== 'visible'),
        );
      }
      case 'dialog':
        throw new PbError('E_UNSUPPORTED', 'dialog checks run in tests (pb())');
    }
    const d = desc(a);
    let last: string | undefined;
    return until(
      `expected ${d} ${not ? 'not ' : ''}to be ${a.expect}${a.value !== undefined ? ` "${a.value}"` : ''}`,
      async () => {
        const snap = await m.snap(s);
        const hit = query(snap, d, { mode: 'full' })[0];
        const n = hit ? snap.node(hit.ref) : undefined;
        // A text field's text is what is typed in it.
        const field = !!n && /^(textbox|searchbox|combobox|spinbutton)$/.test(n.role);
        const text = `${n?.text || (field ? (n?.value ?? '') : '')}`.trim();
        last = !n
          ? 'nothing matches it'
          : `it has ${n.value !== undefined && n.value !== '' ? `value "${n.value}"` : `text "${text}"`} and is ${n.level}${n.states.length ? `, ${n.states.join(', ')}` : ''}`;
        let ok: boolean;
        switch (a.expect) {
          case 'exists':
            ok = !!n;
            break;
          case 'hidden':
            ok = n?.level !== 'visible';
            break;
          case 'visible':
            ok = n?.level === 'visible';
            break;
          case 'contains':
            ok = !!n && (text.includes(v) || (n.value ?? '').includes(v));
            break;
          case 'text':
            ok = !!n && compare(a.op ?? 'is', text, v, false, a.compare);
            break;
          case 'value':
            ok = !!n && (n.value ?? '') === v;
            break;
          case 'enabled':
            ok = !!n && !n.states.includes('disabled');
            break;
          case 'editable':
            ok = !!n && !n.states.includes('disabled') && !n.states.includes('readonly');
            break;
          case 'empty':
            ok = !!n && !n.value && !text;
            break;
          default:
            ok = !!n && n.states.includes(a.expect!);
        }
        return ok !== not;
      },
      () => last,
    );
  }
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
