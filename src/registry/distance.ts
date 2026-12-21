/**
 * How many letters must be added, removed or changed to turn one text into the other (the
 * Levenshtein distance): the one measure of "spelt nearly like" behind every "did you mean". With a
 * cap, two texts whose lengths differ by more than the cap give cap + 1 at once, since they are at
 * least that far apart; otherwise the distance is exact.
 */
export function editDistance(a: string, b: string, cap = Number.POSITIVE_INFINITY): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}
