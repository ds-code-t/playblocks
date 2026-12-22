// The order of two elements in the page, worked out from the tree. The stored page's library answers
// `compareDocumentPosition` by how deep two elements stand, not by which comes first, so nothing here
// asks it.

/** An element and what holds it, the root first. */
function pathTo(e: Element): Element[] {
  const path: Element[] = [];
  for (let x: Element | null = e; x; x = x.parentElement) path.unshift(x);
  return path;
}

/**
 * Which of two elements comes first in the page: below zero when `a` does, above when `b` does, zero
 * for the same one or two of different pages. What holds an element comes before it.
 */
export function pageOrder(a: Element, b: Element): number {
  if (a === b) return 0;
  const [p, q] = [pathTo(a), pathTo(b)];
  if (p[0] !== q[0]) return 0;
  let i = 0;
  while (i < p.length && p[i] === q[i]) i++;
  if (i === p.length) return -1;
  if (i === q.length) return 1;
  for (let x = p[i].nextElementSibling; x; x = x.nextElementSibling) if (x === q[i]) return -1;
  return 1;
}
