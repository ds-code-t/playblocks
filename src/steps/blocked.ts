// The "page blocked" trigger's answers: a dialog that freezes the
// page (alert, confirm, prompt, "leave this page?") is answered the moment it opens by the first
// "page blocked" trigger in force whose step is one dialog phrase. Kept apart from triggers.ts,
// which settings.ts imports, so reading the step does not import the grammar into that cycle.
import type { TestInfo } from '@playwright/test';
import { defines, runInScope, type Scope } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { parseSentence } from './grammar.ts';
import { maskLine } from './readas.ts';
import { onPageBlocked } from './session.ts';
import { writtenText } from './slots.ts';
import type { TriggerItem } from '../settings/index.ts';
import { fires, mayFire } from './triggers.ts';

/** The answer a "page blocked" trigger gives: its step read as one dialog phrase; undefined where it is none. */
export function dialogAnswerOf(
  item: TriggerItem,
): { action: 'accept' | 'dismiss'; text?: string } | undefined {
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

/** A row that answers, and where it stands: what its step reads is read there. */
interface Answers {
  name: string;
  item: TriggerItem;
  at?: Scope;
}

/** The answer a row gives, its values read where it stands, with what given lines named for it. */
function answerOf({ name, item, at }: Answers): ReturnType<typeof dialogAnswerOf> {
  if (!at) return dialogAnswerOf(item);
  const here = item.names ? at.child('step', name) : at;
  if (item.names) defines(item.names, here);
  return runInScope(here, () => dialogAnswerOf(item));
}

/** The "page blocked" rows of the whenever blocks running now, innermost last. */
const blockAnswers: Answers[][] = [];

/** A whenever block's "page blocked" rows answer while its steps run; the function it gives back ends that. */
export function answerWhileBlock(list: { name: string; item: TriggerItem }[], at: Scope): () => void {
  const rows = list.filter((x) => x.item.on === 'page blocked').map((x) => ({ ...x, at }));
  blockAnswers.push(rows);
  return () => {
    const at = blockAnswers.lastIndexOf(rows);
    if (at >= 0) blockAnswers.splice(at, 1);
  };
}

/** For one test: the "page blocked" rows in force (the test's and the running blocks', innermost first) answer its page dialogs. */
export function answerBlockedPages(ti: TestInfo, inForce: Answers[]): void {
  const base = inForce.filter((x) => x.item.on === 'page blocked');
  onPageBlocked((d) => {
    for (const row of [...[...blockAnswers].reverse().flat(), ...base]) {
      const { name, item } = row;
      if (!mayFire(ti, name, item)) continue;
      let why =
        'its step is not one dialog phrase (accept the Dialog, dismiss the Dialog, answer "…" to the Dialog)';
      let a: ReturnType<typeof answerOf>;
      try {
        a = answerOf(row);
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
}
