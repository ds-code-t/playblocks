// Which elements stand with their back to the viewer, and which of those are not drawn for it
// (`backface-visibility: hidden`): the other side of a card that flips.
//
// Each element's own turn is in its style. Where its parent shares its space (`transform-style:
// preserve-3d`), it is turned with the parent; else the parent is drawn flat, and what stands on it
// goes as it goes. A back that is not drawn is no part of the page for a person: neither seen nor
// pressed, with all that is drawn on it.

/** The styles a turn is read from. */
type Turned = Partial<
  Record<
    | 'transform'
    | 'rotate'
    | 'transform-style'
    | 'backface-visibility'
    | 'overflow-x'
    | 'overflow-y'
    | 'opacity'
    | 'filter'
    | 'clip-path'
    | 'mix-blend-mode'
    | 'contain',
    string
  >
>;

interface Standing<N> {
  type: number;
  kids: N[];
  style?: Turned;
}

/** A 4 by 4 matrix, a column after the other, as `matrix3d()` writes it. */
type Matrix = readonly number[];
const FLAT: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const times = (a: Matrix, b: Matrix): Matrix =>
  FLAT.map((_, i) => {
    const [col, row] = [i >> 2, i % 4];
    return [0, 1, 2, 3].reduce((sum, k) => sum + a[k * 4 + row] * b[col * 4 + k], 0);
  });

/** The determinant of a matrix without one row and one column. */
function minor(m: Matrix, skipCol: number, skipRow: number): number {
  const [a, b, c] = [0, 1, 2, 3]
    .filter((col) => col !== skipCol)
    .map((col) => [0, 1, 2, 3].filter((row) => row !== skipRow).map((row) => m[col * 4 + row]));
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    b[0] * (a[1] * c[2] - a[2] * c[1]) +
    c[0] * (a[1] * b[2] - a[2] * b[1])
  );
}

/** Whether what is drawn by a matrix shows its back: its front's direction, turned, points away. */
function showsBack(m: Matrix): boolean {
  const whole = [0, 1, 2, 3].reduce(
    (sum, col) => sum + (col % 2 ? -1 : 1) * m[col * 4] * minor(m, col, 0),
    0,
  );
  return minor(m, 2, 2) * whole < 0;
}

/** The turn of the `rotate` property: `180deg` about the way out of the screen, `y 180deg`, `1 1 0 45deg`. */
function rotated(v: string): Matrix {
  const deg = /(-?[\d.]+)deg\s*$/.exec(v);
  if (!deg) return FLAT;
  const about = v.slice(0, deg.index).trim();
  const named = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], '': [0, 0, 1] }[about];
  const axis = named ?? about.split(/\s+/).map(Number);
  const long = Math.hypot(...axis);
  if (axis.length !== 3 || !long) return FLAT;
  const [x, y, z] = axis.map((n) => n / long);
  const [sin, cos] = [Math.sin((Number(deg[1]) * Math.PI) / 180), Math.cos((Number(deg[1]) * Math.PI) / 180)];
  const rest = 1 - cos;
  return [
    ...[cos + x * x * rest, y * x * rest + z * sin, z * x * rest - y * sin, 0],
    ...[x * y * rest - z * sin, cos + y * y * rest, z * y * rest + x * sin, 0],
    ...[x * z * rest + y * sin, y * z * rest - x * sin, cos + z * z * rest, 0],
    ...[0, 0, 0, 1],
  ];
}

/** An element's own turn; one in the plane of the screen (`matrix()`) turns nothing round. */
function turnOf(st: Turned): Matrix {
  const by = /^matrix3d\(([^)]*)\)/.exec(st.transform ?? '');
  const own = by ? by[1].split(',').map(Number) : FLAT;
  return st.rotate && st.rotate !== 'none' ? times(rotated(st.rotate), own) : own;
}

/** Whether an element's own turn stands its box aslant: the box round it holds places it is not drawn at. */
export function isAslant(st: Turned): boolean {
  const flat = /^matrix\(([^)]*)\)/
    .exec(st.transform ?? '')?.[1]
    .split(',')
    .map(Number);
  const own = flat && [flat[0], flat[1], 0, 0, flat[2], flat[3], 0, 0, ...FLAT.slice(8)];
  const turn = plain(st.rotate, 'none')
    ? (own ?? turnOf(st))
    : times(rotated(st.rotate!), own ?? turnOf({ transform: st.transform }));
  const none = (...at: number[]) => at.every((k) => Math.abs(turn[k]) < 1e-4);
  return !none(3, 7) || !(none(1, 4) || none(0, 5));
}

const plain = (v: string | undefined, none: string): boolean => !v || v === none;

/** Whether what stands in an element shares its space: said by its style, and not undone by one that draws it flat. */
const shares = (st: Turned): boolean =>
  st['transform-style'] === 'preserve-3d' &&
  plain(st['overflow-x'], 'visible') &&
  plain(st['overflow-y'], 'visible') &&
  plain(st.opacity, '1') &&
  plain(st.filter, 'none') &&
  plain(st['clip-path'], 'none') &&
  plain(st['mix-blend-mode'], 'normal') &&
  !/\b(paint|strict|content)\b/.test(st.contain ?? '');

/** What stands with its back to the viewer in a document: all of it, and what of it is not drawn. */
interface Backs<N> {
  back: ReadonlySet<N>;
  gone: ReadonlySet<N>;
}

/** The elements of a document that show their back, and those not drawn for it, with all that is on them. */
export function backsOf<N extends Standing<N>>(list: N[]): Backs<N> {
  const back = new Set<N>();
  const gone = new Set<N>();
  // Hardly a page has one: nothing is worked out where no style asks for it.
  if (!list[0] || !list.some((n) => n.style?.['backface-visibility'] === 'hidden')) return { back, gone };
  const visit = (n: N, around: Matrix, on: boolean): void => {
    const st = n.type === 1 ? n.style : undefined;
    if (!st) {
      if (on) gone.add(n);
      for (const k of n.kids) visit(k, around, on);
      return;
    }
    const turn = times(around, turnOf(st));
    const away = showsBack(turn);
    if (away) back.add(n);
    const lost = on || (away && st['backface-visibility'] === 'hidden');
    if (lost) gone.add(n);
    const shared = shares(st);
    for (const k of n.kids) visit(k, shared ? turn : FLAT, shared ? on : lost);
  };
  visit(list[0], FLAT, false);
  return { back, gone };
}
