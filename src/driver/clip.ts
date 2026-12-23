// What a style cuts away. The reader of a snapshot asks it of the styles it was given, and the keeper of how
// a page stood, whose code is handed over by its text, of the page's own: so nothing outside its body is used.

/** The element's own clip or clip-path leaves nothing to paint (screen-reader-only text). */
export const clipsAll = (clip: string | undefined, cp: string | undefined): boolean => {
  if (clip && clip !== 'auto') {
    const v = (clip.match(/-?[\d.]+/g) ?? []).map(Number);
    if (v.length === 4 && (v[2] - v[0] <= 0 || v[1] - v[3] <= 0)) return true;
  }
  const inset = cp?.match(/^inset\(([^)]*)\)/);
  if (inset) {
    const pct = inset[1]
      .split(/\s+/)
      .filter((x) => x.endsWith('%'))
      .map((x) => Number.parseFloat(x));
    const [t, r = t, b = t, l = r] = pct;
    if (pct.length && (t + b >= 100 || r + l >= 100)) return true;
  }
  if (cp && /^(circle|ellipse)\(0(px|%)?[\s)]/.test(cp)) return true;
  return false;
};
