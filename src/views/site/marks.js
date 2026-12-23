/* Marks: what is drawn over a picture or a copy of a page, never into it. Each is a box or a point
 * with what it is of, worked out from the moment (`momentAt`) and the kept page. Their colours are the
 * role sheet's (`views.css`), by the mark's kind. */

/**
 * What a picture shows was changed, given and pointed at, on the picture's own scale. Once the page was
 * scrolled, what was pressed stands elsewhere than the picture shows it: the kept page numbers it.
 */
export function pictureMarks(moment) {
  const p = moment.picture;
  if (!p) return [];
  const standing = (t) => moment.scrolled === undefined || t <= moment.scrolled;
  return [
    ...(p.boxes ?? []).map((box) => ({
      kind: 'pixels',
      box,
      label: 'changed on the screen since the picture before (pixels)',
    })),
    ...moment.marks
      .filter((m) => m.k === 'input' && m.x !== undefined && standing(m.t))
      .slice(0, 20)
      .map((m) => ({ kind: 'press', at: [m.x, m.y], label: m.msg })),
    ...(moment.pointer && standing(moment.pointer[0])
      ? [{ kind: 'pointer', at: [moment.pointer[1], moment.pointer[2]], label: 'the pointer' }]
      : []),
  ];
}

/**
 * The steps that acted on the page of the moment while it stayed at one address: the run of pages kept
 * around it in its tab, each with its step and the element it acted on.
 */
export function stepsOnPage(moments, page) {
  const all = moments.pages.filter((p) => p.tab === page.tab);
  const i = all.indexOf(page);
  if (i < 0 || page.st === undefined) return [];
  let a = i;
  let b = i;
  while (a > 0 && all[a - 1].url === page.url) a--;
  while (b < all.length - 1 && all[b + 1].url === page.url) b++;
  return all.slice(a, b + 1).filter((p) => p.st !== undefined && p.sentence);
}

/** More marks than a person can tell apart, and more than a page draws quickly. */
const MOST = 3000;

/** The elements to mark, each: of too many, those in the window first. */
function marked({ elements, w, h }) {
  if (elements.length <= MOST) return elements;
  const inWindow = ({ box: [x, y, bw, bh] }) => x < w && y < h && x + bw > 0 && y + bh > 0;
  const first = elements.filter(inWindow);
  const seen = new Set(first);
  return [...first, ...elements.filter((e) => !seen.has(e))].slice(0, MOST);
}

/** The marks of a kept page: the step's element, the other steps' on it, what changed, every element. */
export function pageMarks(moments, page, seen, show) {
  const byRef = new Map(seen.elements.map((e) => [e.ref, e]));
  const steps = stepsOnPage(moments, page).flatMap((p) => {
    const e = p.acted && byRef.get(p.acted);
    if (!e) return [];
    const now = p === page;
    return [{ kind: now ? 'step' : 'other', box: e.box, n: p.st, ref: e.ref, label: p.name }];
  });
  return [
    ...(show.boxes
      ? marked(seen).map((e) => ({
          kind: e.act ? 'act' : 'element',
          box: e.box,
          ref: e.ref,
          off: e.off,
          reach: e.level === 'reachable',
          label: `${e.role} "${e.name}"`,
        }))
      : []),
    ...(show.changes
      ? (seen.changes ?? [])
          .filter((c) => c.box)
          .map((c) => ({
            kind: c.kind === 'gone' ? 'gone' : 'changed',
            box: c.box,
            label: `${c.kind}: ${c.name}`,
          }))
      : []),
    ...steps,
  ];
}

/** An element's details, a line each. */
export function detailsOf(e) {
  return [
    `${e.ref}  ${e.role} "${e.name}"`,
    `level: ${e.level}${e.why ? ` (${e.why})` : ''}`,
    `states: ${e.states.join(', ') || 'none'}`,
    ...(e.value ? [`value: ${e.value}`] : []),
    ...(e.off ? ['past the edge of the screen: nobody saw it'] : []),
    ...(e.shut ? ['its content was not captured: another tab was shown'] : []),
  ];
}

/** The smallest element at a point: the one a person would say is there. */
export const elementAt = (seen, x, y) =>
  seen.elements
    .filter(({ box: [bx, by, w, h] }) => x >= bx && y >= by && x < bx + w && y < by + h)
    .sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0];
