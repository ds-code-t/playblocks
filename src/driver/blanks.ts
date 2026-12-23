/** A place in a field's text: from behind its last letter or digit there to the blank the next one goes to. */
interface Blanks {
  from: number;
  to: number;
  /** No person wrote these: they stand behind a sign of the mask, or no letter is in the field yet. */
  sure: boolean;
}

/**
 * Where the text of a field goes on when its mask shows its blanks (`+1 (___) ___-____`, `NR 2026-____/A`);
 * undefined where it shows none. One `_` may end a name, so with letters there are two of them. `to` is before
 * `from` where the field holds signs alone and none is a `_` (`  /  /  `): blanks nobody can tell.
 * It runs in the page too, so it is written out whole.
 */
export function blanksIn(value: string): Blanks | undefined {
  const end = value.search(/[^\p{L}\p{N}]*$/u);
  const rest = value.slice(end);
  if (!end) return value ? { from: 0, to: value.indexOf('_'), sure: true } : undefined;
  if (/_.*_/s.test(rest)) return { from: end, to: end + rest.indexOf('_'), sure: rest[0] !== '_' };
  const to = value.indexOf('__');
  if (to < 0) return undefined;
  return { from: value.slice(0, to).search(/[^\p{L}\p{N}]*$/u), to, sure: false };
}
