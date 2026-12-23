// Whether words are drawn in anything a person sees. A page keeps its words and takes their colour away for a
// grey bar while it loads, or a spinner on a button; a heading in a gradient has no colour either, and shows.
// The reader of a page asks it of the styles DevTools gives, and the page's own keeper is handed the text of
// these functions, so neither uses anything outside its body.

/** How strong a colour is, in whatever way the browser writes it (`oklch(0.5 0.1 200 / 0.4)`): 0 is none. */
export const strengthOf = (colour: string): number => {
  const [, n, percent] = /(?:^rgba\(.*,|\/)\s*([\d.]+)(%?)\s*\)$/.exec(colour) ?? [];
  return n === undefined ? 1 : Number(n) / (percent ? 100 : 1);
};

/** What a style draws words with, by the names the browser gives its properties: a computed style is one itself. */
export type WordsStyle = Readonly<
  Record<
    // The colour the letters are filled with, the line round them, and their shadow.
    | '-webkit-text-fill-color'
    | '-webkit-text-stroke-width'
    | '-webkit-text-stroke-color'
    | 'text-shadow'
    // What the ground is cut to, its colour, its picture and how far that is rolled out.
    | 'background-clip'
    | 'background-color'
    | 'background-image'
    | 'background-size'
    // What sets a part of a text apart from the rest of it: placed, moved or turned by itself.
    | 'position'
    | 'transform'
    | 'rotate'
    | 'will-change',
    string
  >
>;

/**
 * The colours words are drawn in: that of the letters, of the line round them, of their shadow, and of a ground
 * cut to their shape; `anything` for a picture, whose colours nothing says, and where nothing is known of them.
 * None where no person sees them. `styles`: the words' own, then those of what they stand in, from the inside
 * out. `faint`: how weak a colour is that no person sees.
 */
export const inksOf = (
  styles: Iterable<WordsStyle>,
  faint: number,
  strength: (colour: string) => number,
): string[] => {
  const COLOUR = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g;
  // A shadow this many pixels from its letters is thrown off the page.
  const FAR = 500;
  const seen = (colour: string) => strength(colour) >= faint;
  const inks: string[] = [];
  let own = true;
  // Chrome leaves out of the shape a part of the text that stands apart from it.
  let inShape = true;
  for (const s of styles) {
    if (own) {
      inks.push(s['-webkit-text-fill-color']);
      if (s['-webkit-text-stroke-width'] !== '0px') inks.push(s['-webkit-text-stroke-color']);
      for (const [, colour, x, y] of s['text-shadow'].matchAll(
        /([\w-]+\([^()]*\)) (-?[\d.]+)px (-?[\d.]+)px/g,
      ))
        if (Math.abs(Number(x)) < FAR && Math.abs(Number(y)) < FAR) inks.push(colour!);
    }
    own = false;
    if (inShape && /\btext\b/.test(s['background-clip'])) {
      const picture = s['background-image'];
      inks.push(s['background-color']);
      const rolledOut = s['background-size']
        .split(',')
        .some((one) => !/(?:^|\s)0(?:px|%)?(?:\s|$)/.test(one.trim()));
      if (picture !== 'none' && rolledOut)
        inks.push(
          ...(/url\(|image-set\(|element\(/.test(picture)
            ? ['anything']
            : (picture.match(COLOUR) ?? ['anything'])),
        );
    }
    inShape &&=
      !/absolute|fixed/.test(s.position) &&
      s.transform === 'none' &&
      s.rotate === 'none' &&
      !s['will-change'].includes('transform');
  }
  return own ? ['anything'] : inks.filter(seen);
};
