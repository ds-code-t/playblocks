// Whether words are drawn in anything a person sees. A page keeps its words and takes their colour away for a
// grey bar while it loads, or a spinner on a button; a heading in a gradient has no colour either, and shows.
// The reader of a page asks it of the styles DevTools gives, and the page's own keeper is handed the text of
// these functions, so neither uses anything outside its body.

/** How strong a colour is, in whatever way the browser writes it (`oklch(0.5 0.1 200 / 0.4)`): 0 is none. */
export const strengthOf = (colour: string): number => {
  const [, n, percent] = /(?:^rgba\(.*,|\/)\s*([\d.]+)(%?)\s*\)$/.exec(colour) ?? [];
  return n === undefined ? 1 : Number(n) / (percent ? 100 : 1);
};

/** What a style draws words with, as the browser gives it. */
export interface WordsStyle {
  /** The colour the letters are filled with. */
  fill: string;
  /** How wide the line round them is. */
  line: string;
  shadow: string;
  /** What the ground is cut to, its colour and its picture. */
  clip: string;
  ground: string;
  picture: string;
}

/**
 * Whether words are in ink: a colour, a line round the letters, their shadow, or a ground cut to their shape.
 * `styles`: the words' own, then those of what they stand in, from the inside out. `faint`: how weak a colour
 * is that no person sees.
 */
export const inInk = (
  styles: Iterable<WordsStyle>,
  faint: number,
  strength: (colour: string) => number,
): boolean => {
  const seen = (colour: string) => strength(colour) >= faint;
  let own = true;
  for (const s of styles) {
    if (own && (seen(s.fill) || s.line !== '0px' || (s.shadow.match(/[\w-]+\([^)]*\)/g) ?? []).some(seen)))
      return true;
    own = false;
    if (/\btext\b/.test(s.clip) && (seen(s.ground) || s.picture !== 'none')) return true;
  }
  return own;
};
