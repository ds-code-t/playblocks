// A date, a month, a week or a time typed into a field the browser draws in parts (`<input
// type="date">` and its kin): each part holds a number of its own, and a click lands on one of them.
// Which parts there are and in what order is the browser's language, not the page's, so they are
// read from outside, as Chrome draws them; each is then typed in turn, as a person types it.
import type { CDPSession, ElementHandle, Locator, Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';

/** An element as DevTools knows it: the session of its process, and its id there. */
export interface OutsideNode {
  cdp: CDPSession;
  backendNodeId: number;
}

/** The kinds of input made of parts, each with how it holds its value. */
const HOLDS: Record<string, string> = {
  date: '2026-12-24',
  'datetime-local': '2026-12-24T09:30',
  month: '2026-12',
  week: '2026-W52',
  time: '09:30',
};

/** Whether an input's type is one drawn in parts. */
export const inParts = (type: string | null): type is string => !!type && Object.hasOwn(HOLDS, type);

/** The parts of a value as such a field holds it. */
const VALUE =
  /^(?:(?<year>\d{4,6})-(?:W(?<week>\d\d)|(?<month>\d\d)(?:-(?<day>\d\d))?))?(?:(?:^|T)(?<hour>\d\d):(?<minute>\d\d)(?::(?<second>\d\d)(?:\.(?<millisecond>\d{1,3}))?)?)?$/;

interface Part {
  /** What it holds: `year`, `month`, `ampm` … */
  kind: string;
  id: number;
  max: number;
  /** Its number now; none while it is empty. */
  now?: number;
}

interface CdpNode {
  backendNodeId: number;
  attributes?: string[];
  children?: CdpNode[];
  shadowRoots?: CdpNode[];
}

/** The parts a field shows now, in their order. */
async function partsOf({ cdp, backendNodeId }: OutsideNode): Promise<Part[]> {
  const { node } = (await cdp.send('DOM.describeNode', { backendNodeId, depth: -1, pierce: true })) as {
    node: CdpNode;
  };
  const parts: Part[] = [];
  const walk = (n: CdpNode): void => {
    const at = (name: string): string | undefined => {
      const i = (n.attributes ?? []).findIndex((x, k) => k % 2 === 0 && x === name);
      return i < 0 ? undefined : n.attributes![i + 1];
    };
    const kind = /^-webkit-datetime-edit-(\w+)-field$/.exec(at('pseudo') ?? '')?.[1];
    const now = at('aria-valuenow');
    if (kind)
      parts.push({
        kind,
        id: n.backendNodeId,
        max: Number(at('aria-valuemax')),
        ...(now ? { now: Number(now) } : {}),
      });
    for (const c of [...(n.shadowRoots ?? []), ...(n.children ?? [])]) walk(c);
  };
  walk(node);
  return parts;
}

/** The digits a part takes for the value to be held. */
function digitsFor(part: Part, held: Record<string, string | undefined>, half: boolean): string {
  const v = held[part.kind];
  if (part.kind === 'hour') {
    const h = Number(v);
    const shown = half ? (part.max > 11 ? h % 12 || 12 : h % 12) : part.max > 23 ? h || 24 : h;
    return String(shown).padStart(2, '0');
  }
  if (part.kind === 'millisecond') return (v ?? '').padEnd(3, '0');
  return v ?? '00';
}

/** The half of the day an hour is in, as its part counts them: 1 before noon, 2 after. */
const halfOf = (held: Record<string, string | undefined>): number => (Number(held.hour) >= 12 ? 2 : 1);

/** The number a part holds once the value is typed. */
const numberFor = (part: Part, held: Record<string, string | undefined>, half: boolean): number =>
  part.kind === 'ampm' ? halfOf(held) : Number(digitsFor(part, held, half));

/** How long a page has to write a field its own way after the last key (ms). */
const SETTLES = 200;
/** How often a part the page wrote over is typed again. */
const AGAIN = 3;

/**
 * Type a value into a field made of parts, or empty it (`''`): the field is clicked, then each part
 * is typed where the keys are, moved to with Tab. `value` is written as the field holds it.
 */
export async function typeInParts(
  page: Page,
  at: Locator | ElementHandle,
  type: string,
  value: string,
  node: OutsideNode,
  typeDigits: (digits: string) => Promise<void>,
  timeout?: number,
): Promise<void> {
  const held = VALUE.exec(value)?.groups;
  if (value && (!held || !Object.values(held).some(Boolean)))
    throw new PbError('E_INPUT', `"${value}" is not written as a ${type} field holds it (${HOLDS[type]})`);
  await (at as Locator).click({ timeout });
  if (!(await at.isEditable()))
    throw new PbError('E_STATE', 'the field is read-only: nothing can be typed into it');
  const parts = await partsOf(node);
  const lost = Object.entries(held ?? {}).find(
    ([kind, v]) => Number(v) && !parts.some((p) => p.kind === kind),
  );
  if (lost)
    throw new PbError('E_INPUT', `"${value}" has a ${lost[0]}, and the field shows none`, {
      possibleCause: 'this may be because the field holds a time to the minute only',
    });
  /** Move the keys to a part, from the one that has them now. */
  const goTo = async (i: number) => {
    const { nodes } = (await node.cdp.send('Accessibility.queryAXTree', {
      backendNodeId: node.backendNodeId,
      role: 'spinbutton',
    })) as {
      nodes: { backendDOMNodeId?: number; properties?: { name: string; value: { value?: unknown } }[] }[];
    };
    const has = nodes.find((n) => n.properties?.some((p) => p.name === 'focused' && p.value.value === true));
    const now = parts.findIndex((p) => p.id === has?.backendDOMNodeId);
    if (now < 0)
      throw new PbError('E_STATE', `the field lost the focus while its ${parts[i].kind} was typed`, {
        possibleCause: 'this may be because the page moves the focus as the field is filled in',
      });
    for (let k = now; k !== i; k += now < i ? 1 : -1)
      await page.keyboard.press(now < i ? 'Tab' : 'Shift+Tab');
  };
  const half = parts.some((p) => p.kind === 'ampm');
  const fill = async (i: number) => {
    const part = parts[i]!;
    await goTo(i);
    if (!value) return page.keyboard.press('Backspace');
    if (part.kind !== 'ampm') return typeDigits(digitsFor(part, held!, half));
    // Its words are the language's: a key goes through them until it is the half meant.
    for (let k = 0; k < 3 && (await partsOf(node))[i]?.now !== halfOf(held!); k++)
      await page.keyboard.press('ArrowUp');
  };
  // The half of the day last: the hour is typed whichever half it says.
  const inOrder = [...parts.keys()].sort(
    (a, b) => Number(parts[a]!.kind === 'ampm') - Number(parts[b]!.kind === 'ampm'),
  );
  for (const i of inOrder) await fill(i);
  if (!value) return;
  /** The first part that holds something else than was typed into it, and what it holds. */
  const wrong = async () => {
    const after = await partsOf(node);
    // All of them empty is the page's own doing, once it has taken the value.
    if (after.every((p) => p.now === undefined)) return undefined;
    const i = after.findIndex((p, k) => parts[k]?.kind === p.kind && p.now !== numberFor(p, held!, half));
    return i < 0 ? undefined : { i, ...after[i]! };
  };
  // A page that writes the field back a moment after a key undoes what was typed: that part is emptied
  // and typed again, as a person who sees it does.
  const stillWrong = async () => {
    let now = await wrong();
    for (const end = Date.now() + SETTLES; now && Date.now() < end; now = await wrong())
      await page.waitForTimeout(25);
    return now;
  };
  let left = await stillWrong();
  for (let more = AGAIN; left && more > 0; more--) {
    await goTo(left.i);
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(SETTLES / 2);
    await fill(left.i);
    left = await stillWrong();
  }
  if (left)
    throw new PbError(
      'E_STATE',
      `the field did not take "${value}": its ${left.kind} is ${left.now ?? 'empty'}`,
      { possibleCause: 'this may be because the page changes the field while it is typed' },
    );
}
