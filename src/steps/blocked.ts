// The "page blocked" trigger's answers: a dialog that freezes the page (alert, confirm, prompt, "leave this
// page?") is answered the moment it opens, by the first "page blocked" trigger in force where the steps are
// whose step is one dialog phrase. Which are in force is asked then, as for every trigger, so a profile
// switched on on the way answers as one the launch switches on. Kept apart from triggers.ts, whose readers
// need no grammar.
import type { Page, TestInfo } from '@playwright/test';
import {
  currentTestInfo,
  defines,
  getTestScope,
  runInScope,
  type Scope,
  stillAround,
} from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { onBlockProfile, type TriggerItem, triggersInForce } from '../settings/index.ts';
import type { Answer } from './answers.ts';
import { parseSentence } from './grammar.ts';
import { maskLine } from './readas.ts';
import { onPageBlocked } from './session.ts';
import { writtenText } from './slots.ts';
import { fires, mayFire, type Placed, triggersHere } from './triggers.ts';

/** The answer a "page blocked" trigger gives: its step read as one dialog phrase; undefined where it is none. */
export function dialogAnswerOf(item: TriggerItem): Answer | undefined {
  const sentence = (item as { step?: string }).step;
  if (typeof sentence !== 'string') return undefined;
  let plan: ReturnType<typeof parseSentence>;
  try {
    plan = parseSentence(sentence);
  } catch {
    return undefined;
  }
  const { actions } = plan;
  const a = actions.length === 1 ? actions[0] : undefined;
  if (!a?.dialog) return undefined;
  maskLine(sentence, plan);
  return {
    action: a.dialog,
    ...(a.value !== undefined ? { text: writtenText(a) } : {}),
  };
}

/** The answer a row gives, its values read where it stands, with what given lines named for it. */
function answerOf({ name, item, at }: Placed, test: Scope): ReturnType<typeof dialogAnswerOf> {
  const stands = at ?? test;
  const here = item.names ? stands.child('step', name) : stands;
  if (item.names) defines(item.names, here);
  return runInScope(here, () => dialogAnswerOf(item));
}

/** Where the steps of a test are, for a dialog that asks: the line that was on a page last, and what began last. */
interface Standing {
  lines: WeakMap<Page, Scope>;
  last?: Scope;
}
const standing = new WeakMap<TestInfo, Standing>();

/** Steps are in a scope from here on, on a page where that is known. */
export function standsIn(ti: TestInfo | undefined, scope: Scope, page?: Page): void {
  if (!ti) return;
  const its = standing.get(ti) ?? { lines: new WeakMap() };
  standing.set(ti, its);
  its.last = scope;
  if (page) its.lines.set(page, scope);
}
onBlockProfile((block, _changes, line) => {
  if (!line) standsIn(currentTestInfo(), block);
});

/** A scope and the blocks around it, itself first. */
function around(scope: Scope | undefined): Scope[] {
  const out: Scope[] = [];
  for (let s = scope; s; s = s.settingsParent ?? s.parent) out.push(s);
  return out;
}

/** The "page blocked" rows in force where a dialog of a page finds the steps of its test, the innermost block's first. */
function answersOn(page: Page | undefined, ti: TestInfo, test: Scope): Placed[] {
  const { lines, last } = standing.get(ti) ?? {};
  const now = stillAround(last ?? test) ?? test;
  // Of lines at once it is the one on that page, with what runs in it.
  const line = page && lines?.get(page);
  const at = line && stillAround(line) === line && !around(now).includes(line) ? line : now;
  const { triggers, definedAt } = triggersInForce(at);
  return triggersHere(triggers, definedAt)
    .filter((x) => x.item.on === 'page blocked')
    .sort((a, b) => around(b.at).length - around(a.at).length);
}

onPageBlocked((page, d) => {
  const ti = currentTestInfo();
  const test = getTestScope(ti);
  if (!ti || !test) return undefined;
  for (const row of answersOn(page, ti, test)) {
    const { name, item } = row;
    if (!mayFire(ti, name, item)) continue;
    let why =
      'its step is not one dialog phrase (accept the Dialog, dismiss the Dialog, answer "…" to the Dialog)';
    let a: ReturnType<typeof answerOf>;
    try {
      a = answerOf(row, test);
    } catch (e) {
      // What it answers with cannot be read while the page stands still (a thing given for its text).
      why = (e as Error).message;
    }
    if (!a) {
      recordEvent({ type: 'log', level: 'warn', msg: `trigger "${name}": ${why}` });
      continue;
    }
    fires(ti, name);
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `trigger: ${name} (page blocked: ${d.type} "${d.message}"): ${a.action}`,
    });
    return a;
  }
  return undefined;
});
