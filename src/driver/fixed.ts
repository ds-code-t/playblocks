// What holds a thing that is placed against the window (`position: fixed`). The reader of a snapshot asks it of
// the styles it was given, and the keeper of how a page stood, whose code is handed over by its text, of the
// page's own: so nothing outside its body is used.

/** The styles that say so, by their names in a sheet; '' or undefined for one that was not read. */
export type HoldingStyle = { [name in 'transform' | 'filter' | 'will-change' | 'contain']?: string };

/**
 * Whether an element holds what is placed `fixed` in it, as the window does (a moved, filtered or
 * contained element), and so what is placed `absolute` too.
 */
export const holdsFixed = (st: HoldingStyle | undefined): boolean =>
  /^(?!none$)./.test(st?.transform ?? '') ||
  /^(?!none$)./.test(st?.filter ?? '') ||
  /transform|filter|perspective|contain/.test(st?.['will-change'] ?? '') ||
  /\b(paint|layout|strict|content)\b/.test(st?.contain ?? '');
