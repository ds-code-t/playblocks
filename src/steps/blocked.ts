// The "page blocked" trigger's answers: a dialog that freezes the
// page (alert, confirm, prompt, "leave this page?") is answered the moment it opens by the first
// "page blocked" trigger in force whose step is one dialog phrase. Kept apart from triggers.ts,
// which settings.ts imports, so reading the step does not import the grammar into that cycle.
import type { TestInfo } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { parseSentence } from './grammar.ts';
import { maskLine } from './readas.ts';
import { onPageBlocked } from './session.ts';
import { writtenText } from './slots.ts';
import type { TriggerItem } from '../settings/index.ts';
import { fires, mayFire } from './triggers.ts';

/** The answer a "page blocked" trigger gives: its step read as one dialog phrase. */
export function dialogAnswerOf(
  item: TriggerItem,
): { action: 'accept' | 'dismiss'; text?: string } | undefined {
  const sentence = (item as { step?: string }).step;
  if (typeof sentence !== 'string') return undefined;
  try {
    const plan = parseSentence(sentence);
    const { actions } = plan;
    const a = actions.length === 1 ? actions[0] : undefined;
    if (!a?.dialog) return undefined;
    maskLine(sentence, plan);
    return {
      action: a.dialog,
      ...(a.value !== undefined ? { text: writtenText(a) } : {}),
    };
  } catch {
    return undefined;
  }
}

/** The "page blocked" rows of the whenever blocks running now, innermost last. */
const blockAnswers: { name: string; item: TriggerItem }[][] = [];

/** A whenever block's "page blocked" rows answer while its steps run; the function it gives back ends that. */
export function answerWhileBlock(list: { name: string; item: TriggerItem }[]): () => void {
  const rows = list.filter((x) => x.item.on === 'page blocked');
  blockAnswers.push(rows);
  return () => {
    const at = blockAnswers.lastIndexOf(rows);
    if (at >= 0) blockAnswers.splice(at, 1);
  };
}

/** For one test: the "page blocked" rows in force (the test's and the running blocks', innermost first) answer its page dialogs. */
export function answerBlockedPages(ti: TestInfo, inForce: { name: string; item: TriggerItem }[]): void {
  const base = inForce.filter((x) => x.item.on === 'page blocked');
  onPageBlocked((d) => {
    for (const { name, item } of [...[...blockAnswers].reverse().flat(), ...base]) {
      if (!mayFire(ti, name, item)) continue;
      const a = dialogAnswerOf(item);
      if (!a) {
        recordEvent({
          type: 'log',
          level: 'warn',
          msg: `trigger "${name}": its step is not one dialog phrase (accept the Dialog, dismiss the Dialog, answer "…" to the Dialog)`,
        });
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
