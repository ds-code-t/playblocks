/**
 * The page's collaboration tools inside the Workbench window (GUI plan W12, 9.5). guide.place,
 * guide.clear, guide.list, ask and point keep their names and behaviour; a target that starts with
 * `wb:` names something in the Workbench window instead of on a page:
 *   wb:block:<text or #n>  a block, as wb.select names it      wb:selection  the selected block
 *   wb:defs:… wb:data:… wb:file:…  an Explorer or Definitions row   wb:control:<command id>
 * The window draws them (site/wbguide.js), tagged for wb.snap. They never change the test and are
 * never saved. The window answers through Collab.gui, like every wb.* action.
 */
import { PbError } from '../registry/index.ts';
import { CATALOG, type Collab } from './collab.ts';

export interface WbPlaceInput {
  kind: string;
  target?: string;
  text?: string;
  n?: number;
  items?: string[];
}

const WB = /^wb:(block:.+|selection|defs:.+|data:.+|file:.+|control:.+|dashboard:.+)$/;

/** Whether a target names something in the Workbench window. */
export const isWbTarget = (t: unknown): t is string => typeof t === 'string' && t.startsWith('wb:');

/** Check a `wb:` target's shape (the window resolves what it names). */
export function checkWbTarget(t: string): void {
  if (!WB.test(t))
    throw new PbError('E_INPUT', `"${t}" is not a Workbench target`, {
      candidates: [
        'wb:block:<text or #n>',
        'wb:selection',
        'wb:defs:…',
        'wb:data:…',
        'wb:file:…',
        'wb:control:<command id>',
        'wb:dashboard:<words on the dashboard or ledger page>',
      ],
    });
}

/**
 * Split a batch into the Workbench window's items and the page's. A placement with no target (a
 * checklist) goes with the page when the batch has page targets, else to the window.
 */
export function splitPlacements<T extends WbPlaceInput>(list: T[]): { wb: T[]; page: T[] } {
  const anyPage = list.some((it) => it.target !== undefined && !isWbTarget(it.target));
  const wb: T[] = [];
  const page: T[] = [];
  for (const it of list) {
    if (isWbTarget(it.target)) {
      checkWbTarget(it.target);
      wb.push(it);
    } else if (it.target === undefined && !anyPage) wb.push(it);
    else page.push(it);
  }
  return { wb, page };
}

// How many placements the window holds, so guide.clear and guide.list ask it only when it has some.
const held = new WeakMap<Collab, number>();

export interface WbPlaced {
  id: string;
  kind: string;
  target?: string;
  visible?: boolean;
  why?: string;
  in: 'workbench';
}

/** Draw placements in the Workbench window; misses come back as page misses do. */
export async function placeInWindow(
  c: Collab,
  items: WbPlaceInput[],
  replace: boolean,
): Promise<{ placed: WbPlaced[]; miss?: { i: number; target: string; code: string; msg: string }[] }> {
  for (const it of items)
    if (!CATALOG.some((k) => k.kind === it.kind))
      throw new PbError('E_INPUT', `unknown placement "${it.kind}"`, {
        candidates: CATALOG.map((k) => k.kind),
      });
  const r = (await c.gui({ action: 'guide', place: items, replace })) as {
    placed: Omit<WbPlaced, 'in'>[];
    miss?: { i: number; target: string; code: string; msg: string }[];
  };
  held.set(c, (replace ? 0 : (held.get(c) ?? 0)) + r.placed.length);
  const placed = r.placed.map((p) => ({ ...p, in: 'workbench' as const }));
  return r.miss?.length ? { placed, miss: r.miss } : { placed };
}

/** Clear the window's placements (nothing to do when it holds none). */
export async function clearWindow(c: Collab): Promise<boolean> {
  if (!held.get(c)) return false;
  held.set(c, 0);
  await c.gui({ action: 'guide', clear: true }, 5_000).catch(() => {});
  return true;
}

/** The window's placements, with visibility; none when it holds none or no window answers. */
export async function listWindow(c: Collab): Promise<WbPlaced[]> {
  if (!held.get(c)) return [];
  try {
    return (await c.gui({ action: 'guide', list: true }, 5_000)) as WbPlaced[];
  } catch {
    return [];
  }
}

/** A question card next to a Workbench target (the question is also in Chat, as every question is). */
export async function cardInWindow(c: Collab, qid: string, near: string, text: string, choices?: string[]) {
  checkWbTarget(near);
  return c.gui({ action: 'guide', card: { qid, near, text, choices } });
}

/** The person points at a block, an Explorer row or a control; its `wb:` target comes back. */
export async function pointInWindow(c: Collab, prompt: string | undefined, timeout: number) {
  return c.gui({ action: 'guide', point: prompt ?? '' }, timeout);
}

/** For tests: forget what the window holds. */
export const resetHeld = (c: Collab) => held.delete(c);
