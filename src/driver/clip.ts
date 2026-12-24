// What a style cuts away. The reader of a snapshot asks it of the styles it was given, and the keeper of how
// a page stood, whose code is handed over by its text, of the page's own: so nothing outside its body is used.

/** The element's own clip or clip-path leaves nothing to paint (screen-reader-only text). */
export const clipsAll = (clip: string | undefined, cp: string | undefined): boolean => {
  if (clip && clip !== 'auto') {
    const v = (clip.match(/-?[\d.]+/g) ?? []).map(Number);
    if (v.length === 4 && (v[2] - v[0] <= 0 || v[1] - v[3] <= 0)) return true;
  }
  // How much of the box each side cuts off: one said in pixels leaves a box that is larger than that.
  const inset = cp?.match(/^inset\(([^)]*)\)/)?.[1].split(' round ')[0];
  if (inset) {
    const cut = inset.split(/\s+/).map((x) => (/^[\d.]+%$/.test(x) ? Number.parseFloat(x) : 0));
    const [t = 0, r = t, b = t, l = r] = cut;
    if (t + b >= 100 || r + l >= 100) return true;
  }
  if (cp && /^(circle|ellipse)\(0(px|%)?[\s)]/.test(cp)) return true;
  // Corners that all stand in one place, or on one line.
  const polygon = cp?.match(/^polygon\((?:\w+,)?([^()]*)\)/)?.[1];
  const corners = polygon?.split(',').map((corner) => corner.trim().split(/\s+/));
  return !!corners && [0, 1].some((axis) => corners.every((at) => at[axis] === corners[0]![axis]));
};
