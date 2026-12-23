// A text on its way into a field, on a page and in an app. What goes into a field that holds a secret
// (a password's, a card number's, a one-time code's, one a profile names) is a secret of the test from
// before its first letter, whoever wrote it there: Playwright titles its own calls with what they type,
// and a page may say it anywhere. The test uses it as it is.
//
// And what an app's window makes of a secret typed into it (in capitals, in groups of four) is that
// secret, as it is on a page: there the change feed tells what its fields hold, here each read of the
// window does.
import type { Page } from '@playwright/test';
import { getTestScope } from '../data/index.ts';
import type { Snapshot, SNode } from '../snapshot/index.ts';
import { addSecret, fieldsHold, typed } from '../template/index.ts';
import { feedOf } from '../watch/index.ts';
import { takesTyping } from './seen.ts';

/** Where a text goes: a page, or an app's window by what stands for it, read anew. */
interface Into {
  page?: Page;
  app?: { key: object; read: () => Promise<Snapshot> };
  /** The element it is given to; none: what has the focus. */
  to?: SNode;
}

/** The element each page and each app's window was last looked at for, or given a gesture at: no more of it than is asked. */
const entered = new WeakMap<object, Pick<SNode, 'ref' | 'secret'>>();
/** An element was looked at or given a gesture: a text goes there where nothing says what has the focus. */
export function wentTo(where: object, node: SNode | undefined): void {
  if (node) entered.set(where, { ref: node.ref, secret: node.secret });
}

/** Give a text to a field; `give` is told whether it holds a secret, which no title may tell. Whether it did. */
export async function giveText(
  text: string,
  { page, app, to }: Into,
  give: (secret: boolean) => Promise<void>,
): Promise<boolean> {
  const last = to ?? entered.get(page ?? app!.key);
  const field =
    last ?? (app && (await app.read()).nodes.findLast((n) => n.el.hasAttribute('data-pb-focused')));
  // A page says what has the focus now; a press may have led it elsewhere.
  const focus = page && !to && text.trim() ? await feedOf(page).secretFocus() : undefined;
  if (text.trim() && (focus ?? field?.secret)) addSecret(text, { owner: getTestScope() });
  let held = false;
  const giving = (secret: boolean) => {
    held = secret;
    return give(secret);
  };
  if (page) await feedOf(page).whileTyping(text, giving);
  else
    await typed(text, async (typing) => {
      await giving(!!typing);
      if (!app) return;
      const fields = given.get(app.key) ?? new Map<string, Given>();
      given.set(app.key, fields);
      const had = field && fields.get(field.ref);
      if (typing && field) fields.set(field.ref, { holds: typing.holds, all: true });
      else if (had && text) had.all = false;
      // Its window is read once the text is in, and says what the field made of it (`windowHolds`).
      if (typing) await app.read();
    });
  return held;
}

/** An app's field a secret was typed into. */
interface Given {
  /** Say what it holds. */
  holds: (text: string, all: boolean) => void;
  /** Nothing else was typed there. */
  all: boolean;
  /** What it held when that was last said. */
  told?: string;
}
/** By the app's window (its host, or the live session), then by the field's ref, its own while it lives. */
const given = new WeakMap<object, Map<string, Given>>();

/**
 * An app's window as it was read just now: what stands in a field a secret was typed into is that
 * secret however the app writes it, until no letter or digit is left there, and so is what another field holds
 * that says all of its letters, or a group of any secret beside those that hold the others.
 */
export function windowHolds(key: object, snap: Snapshot): void {
  const fields = given.get(key);
  for (const [ref, g] of fields ?? []) {
    const node = snap.byRef.get(ref);
    if (!node) continue;
    const text = snap.heldValue(node) ?? '';
    if (!/[\p{L}\p{N}]/u.test(text)) fields!.delete(ref);
    else if (text !== g.told) g.holds(text, g.all);
    g.told = text;
  }
  fieldsHold(() => snap.nodes.filter(takesTyping).map((n) => snap.heldValue(n) ?? ''));
}
