// A date, a month, a week or a time typed into a field drawn in parts, by the browser (`<input
// type="date">` and its kin) or by the page (a group of parts, as Material UI and React Aria draw it):
// each part holds a number of its own, and a click lands on one of them. Which parts there are and in
// what order is a language's, so they are read from outside, as they are drawn; each is then typed in
// turn, as a person types it.
import type { CDPSession, ElementHandle, Frame, Locator, Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { type NumberPart, partKinds } from '../snapshot/index.ts';

/** An element as DevTools knows it: the frame its process starts at, the session of that, and its id there. */
export interface OutsideNode {
  frame: Frame;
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

interface Part extends NumberPart {
  /** What it holds: `year`, `month`, `ampm` … */
  kind: string;
  id: number;
  /** One the page draws, which takes no key now. */
  off?: true;
}

interface CdpNode {
  backendNodeId: number;
  attributes?: string[];
  children?: CdpNode[];
  shadowRoots?: CdpNode[];
}

/** The parts a field shows now, in their order; for one the page draws (`drawn`), none where they make no one date. */
async function partsOf({ cdp, backendNodeId }: OutsideNode, drawn: boolean): Promise<Part[]> {
  const { node } = (await cdp.send('DOM.describeNode', { backendNodeId, depth: -1, pierce: true })) as {
    node: CdpNode;
  };
  const parts: Part[] = [];
  const walk = (n: CdpNode): void => {
    const at = (name: string): string | undefined => {
      const i = (n.attributes ?? []).findIndex((x, k) => k % 2 === 0 && x === name);
      return i < 0 ? undefined : n.attributes![i + 1];
    };
    const kind = drawn
      ? at('role') === 'spinbutton' && 'part'
      : /^-webkit-datetime-edit-(\w+)-field$/.exec(at('pseudo') ?? '')?.[1];
    const now = at('aria-valuenow');
    const off =
      [at('aria-disabled'), at('aria-readonly')].includes('true') || at('contenteditable') === 'false';
    if (kind)
      parts.push({
        kind,
        id: n.backendNodeId,
        min: Number(at('aria-valuemin')),
        max: Number(at('aria-valuemax')),
        ...(now ? { now: Number(now) } : {}),
        ...(drawn && off ? { off } : {}),
      });
    for (const c of [...(n.shadowRoots ?? []), ...(n.children ?? [])]) walk(c);
  };
  walk(node);
  if (!drawn) return parts;
  const kinds = partKinds(parts);
  if (!kinds || new Set(kinds).size < kinds.length) return [];
  return parts.map((p, i) => ({ ...p, kind: kinds[i]! }));
}

/** The number a part holds once the value is typed. */
function numberFor(part: Part, held: Record<string, string | undefined>, half: boolean): number {
  // The half of the day is counted from its least: before noon, then after.
  if (part.kind === 'ampm') return Number(held.hour) >= 12 ? part.max : part.min;
  if (part.kind === 'millisecond') return Number((held.millisecond ?? '').padEnd(3, '0'));
  const n = Number(held[part.kind] ?? 0);
  // One that shows two digits of the year.
  if (part.kind === 'year' && part.max === 99) return n % 100;
  if (part.kind !== 'hour') return n;
  if (half) return part.max > 11 ? n % 12 || 12 : n % 12;
  return part.max > 23 ? n || 24 : n;
}

/** How long a page has to write a field its own way after a key (ms). */
const SETTLES = 200;
/** How often the field is looked at meanwhile (ms). */
const LOOKS = 25;
/** How long a field that never holds still is looked at (ms). */
const RESTLESS = 5 * SETTLES;

/** Press a part of a field the page draws, as a person does to type in it. */
async function pressPart(at: Locator | ElementHandle, i: number, timeout?: number): Promise<void> {
  const parts = '[role="spinbutton"]';
  if ('locator' in at) return at.locator(parts).nth(i).click({ timeout });
  await (await (at as ElementHandle).$$(parts))[i]?.click({ timeout });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The field left the page before its value was in it. */
const takenAway = (before: string): PbError =>
  new PbError('E_STATE', `the page took the field away before ${before}`, {
    possibleCause: 'this may be because the page draws the field anew as it is filled in',
  });

/**
 * Follow the numbers of a field's parts, as DevTools tells each change of one in its order, from
 * outside: what a page undoes in the same go is told too. `whole` says whether the last number
 * written made them all `want`, whatever was emptied since; `allBut`, whether each but one holds its own;
 * `there`, whether the field is on the page still, since DevTools tells the parts of one that is gone too.
 */
async function follow({ cdp, backendNodeId }: OutsideNode, parts: Part[], want: (number | undefined)[]) {
  await cdp.send('DOM.enable');
  await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.send('DOM.pushNodesByBackendIdsToFrontend', {
    backendNodeIds: [...parts.map((p) => p.id), backendNodeId],
  });
  const now = parts.map((p) => p.now);
  const isWhole = () => now.every((n, i) => n === want[i]);
  let whole = isWhole();
  const changed = (e: { nodeId: number; name: string; value?: string }) => {
    const i = e.name === 'aria-valuenow' ? nodeIds.indexOf(e.nodeId) : -1;
    if (i < 0) return;
    now[i] = e.value ? Number(e.value) : undefined;
    if (e.value) whole = isWhole();
  };
  cdp.on('DOM.attributeModified', changed);
  cdp.on('DOM.attributeRemoved', changed);
  return {
    whole: () => whole,
    allBut: (i: number) => now.every((n, k) => k === i || n === want[k]),
    async there(): Promise<boolean> {
      // DevTools forgets its number for one that is taken out, also where it is put elsewhere: that one is drawn.
      const { node } = await cdp.send('DOM.describeNode', { backendNodeId });
      if (node.nodeId) return true;
      const at = await cdp.send('DOM.getContentQuads', { backendNodeId }).catch(() => undefined);
      return !!at?.quads.length;
    },
    stop: () => {
      cdp.off('DOM.attributeModified', changed);
      cdp.off('DOM.attributeRemoved', changed);
      void cdp.send('DOM.disable').catch(() => {});
    },
  };
}

/**
 * Type a value into a field made of parts, or empty it (`''`): the field is clicked, then each part
 * is typed where the keys are, moved to with Tab; of one the page draws (no `type`), each part is
 * clicked. `value` is written as the field holds it. What the
 * field holds counts once it has held still, since a page may write it back a moment after each key;
 * where that undid the value it is typed again, each key given the time the page takes. A field that goes
 * with the last key has taken it: a page that draws one anew for the next date. `noted` hears of that, and of
 * a field the page emptied once it had the value: nothing on the page tells it from one never typed into.
 */
export async function typeInParts(
  page: Page,
  at: Locator | ElementHandle,
  type: string | undefined,
  value: string,
  node: OutsideNode,
  typeDigits: (digits: string) => Promise<void>,
  timeout?: number,
  noted?: (said: string) => void,
): Promise<void> {
  const held = VALUE.exec(value)?.groups;
  if (value && (!held || !Object.values(held).some(Boolean)))
    throw new PbError(
      'E_INPUT',
      `"${value}" is not written as a ${type ?? 'date'} field holds it (${HOLDS[type ?? 'date']})`,
    );
  if (type) await (at as Locator).click({ timeout });
  const parts = await partsOf(node, !type);
  if (!parts.length)
    throw new PbError('E_STATE', 'the field holds no one date', {
      possibleCause:
        'this may be because it holds two (from, to): each part is a Textbox of its own there (enter "14" into the "day, Start Date" Textbox)',
    });
  if (type ? !(await at.isEditable()) : parts.some((p) => p.off))
    throw new PbError('E_STATE', 'the field is read-only: nothing can be typed into it');
  const lost = Object.entries(held ?? {}).find(
    ([kind, v]) => Number(v) && !parts.some((p) => p.kind === kind),
  );
  if (lost)
    throw new PbError('E_INPUT', `"${value}" has a ${lost[0]}, and the field shows none`, {
      possibleCause: 'this may be because the field holds a time to the minute only',
    });
  /** Move the keys to a part, from the one that has them now. */
  const goTo = async (i: number) => {
    if (!type) return pressPart(at, i, timeout);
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
  /** What each part holds in the end; nothing where the field is emptied. */
  const want = parts.map((p) => (value ? numberFor(p, held!, half) : undefined));
  // The half of the day last: the hour is typed whichever half it says.
  const inOrder = [...parts.keys()].sort(
    (a, b) => Number(parts[a]!.kind === 'ampm') - Number(parts[b]!.kind === 'ampm'),
  );
  const followed = await follow(node, parts, want);
  const look = async () =>
    (await followed.there()) ? partsOf(node, !type).catch(() => undefined) : undefined;
  /** What the field holds once it has held still; none where the page took the field away. */
  const settled = async (): Promise<Part[] | undefined> => {
    const start = Date.now();
    let now = await look();
    for (let since = start; now && Date.now() - since < SETTLES; ) {
      if (Date.now() - start > RESTLESS)
        throw new PbError('E_STATE', 'the field does not hold still once its value is typed', {
          possibleCause: 'this may be because the page keeps writing it',
        });
      await sleep(LOOKS);
      const next = await look();
      if (next?.some((p, k) => p.now !== now![k]?.now)) since = Date.now();
      now = next;
    }
    return now;
  };
  /** Type a part, or empty it, waiting `pause` after each key. */
  const fill = async (i: number, pause: number) => {
    if (!(await followed.there())) throw takenAway(`its ${parts[i]!.kind} was typed`);
    await goTo(i);
    if (!value) {
      // The browser's own part is emptied at once, a page's may lose a digit at a time.
      for (let k = 0; k < 5; k++) {
        await page.keyboard.press('Backspace');
        await sleep(pause);
        if (type || (await partsOf(node, true))[i]?.now === undefined) return;
      }
      return;
    }
    if (parts[i]!.kind === 'ampm') {
      // Its words are the language's: a key goes through them until it is the half meant.
      for (let k = 0; k < 3 && (await partsOf(node, !type))[i]?.now !== want[i]; k++) {
        await page.keyboard.press('ArrowUp');
        await sleep(pause);
      }
      return;
    }
    // With no zero in front: a day of 0 is none, and the page would be told that the field is empty.
    const digits = String(want[i]);
    // One right after the other: a page that writes the part in between makes the next digit its
    // first, and a 0 there empties it.
    for (const keys of pause ? digits : [digits]) {
      await typeDigits(keys);
      await sleep(pause);
    }
  };
  /** The first part that holds something else than was typed into it, and what it holds. */
  const wrong = async () => {
    const after = await settled();
    const last = inOrder.at(-1)!;
    if (!after) {
      if (!value) return undefined;
      if (!followed.whole() && !followed.allBut(last)) throw takenAway(`it held "${value}"`);
      noted?.(`the page took the field away as "${value}" was typed into it`);
      return undefined;
    }
    // A page that had the value whole and takes the field away, or empties it, has taken it.
    if (value && followed.whole() && after.every((p) => p.now === undefined)) {
      noted?.(`the page emptied the field once it held "${value}"`);
      return undefined;
    }
    return after.find((p, k) => p.now !== want[k]);
  };
  try {
    for (const i of inOrder) await fill(i, 0);
    if (!(await wrong())) return;
    // The page undid it: once more, as a person types who sees that.
    await (at as Locator).click({ timeout });
    for (const i of inOrder) await fill(i, SETTLES);
    const left = await wrong();
    if (left)
      throw new PbError(
        'E_STATE',
        `the field ${value ? `did not take "${value}"` : 'was not emptied'}: its ${left.kind} is ${left.now ?? 'empty'}`,
        { possibleCause: 'this may be because the page changes the field while it is typed' },
      );
  } finally {
    followed.stop();
  }
}
