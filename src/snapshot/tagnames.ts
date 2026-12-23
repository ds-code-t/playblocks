// The names an element of a page has: those of HTML, the old ones a page may still be written with too, and
// of the drawings in it. A page may make one of its own with a dash in it (`app-card`), as a frame of a
// desktop app does (`pb-pane`).
const NAMES: ReadonlySet<string> = new Set(
  `a abbr acronym address applet area article aside audio b base basefont bdi bdo big blink blockquote body
  br button canvas caption center cite code col colgroup data datalist dd del details dfn dialog dir div dl
  dt em embed fencedframe fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head
  header hgroup hr html i iframe img input ins kbd label legend li link main map mark marquee math menu meta
  meter nav nobr noframes noscript object ol optgroup option output p param picture plaintext pre progress q
  rb rp rt rtc ruby s samp script search section select selectedcontent slot small source span strike strong
  style sub summary sup table tbody td template textarea tfoot th thead time title tr track tt u ul var video
  wbr xmp
  animate animatemotion animatetransform circle clippath defs desc ellipse filter foreignobject g image line
  lineargradient marker mask metadata mpath path pattern polygon polyline radialgradient rect set stop svg
  switch symbol text textpath tspan use view
  annotation maction menclose merror mfenced mfrac mi mmultiscripts mn mo mover mpadded mphantom mroot mrow
  ms mspace msqrt mstyle msub msubsup msup mtable mtd mtext mtr munder munderover semantics`.split(/\s+/),
);

/** What stands in a selector and is no name in it: a text, an attribute, what `:nth-child` and `:lang` are given, and a name with its sign. */
const NO_NAME =
  /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\[[^\]]*\]|:(?:nth-[\w-]+|lang|dir)\([^)]*\)|(?:::?|[.#])(?:\\[\s\S]|[\w-])+/gi;

/**
 * The first name a CSS selector asks for that no element has; undefined where each is one. A name written
 * as a type of thing is (`Dialog`) is a word of a line and none of a page.
 */
export function noElementIn(selector: string): string | undefined {
  const names = selector.replace(NO_NAME, ' ').match(/(?<![\w\\-])[a-z][\w-]*/gi) ?? [];
  return names.find((n) => (!n.includes('-') && !NAMES.has(n.toLowerCase())) || /^[A-Z][a-z]/.test(n));
}
