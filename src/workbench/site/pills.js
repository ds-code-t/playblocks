/* The pills: one value slot's text <-> the parts the pill editor shows. The reading and writing
   of a reference are the template module's (src/template/reference.ts, served to the page as
   /lib/template/reference.js and loaded as window.pbRef before the blocks draw); this file adds
   only how a pill looks (its value style). The unit tests load the same module in Node. */
(() => {
  /** The template module's reader (principle 25: one reading of `{{…}}`). */
  const R = () => globalThis.pbRef;
  const parse = (t) => R().parse(t);

  /**
   * The value-style dictionary: how a pill shows where its value comes
   * from and whether it can change, on top of its colour (its type). One place, so every surface
   * draws them the same way; the legend in the Workbench lists them.
   */
  const STYLES = globalThis.pbStyleDictionary.pills;

  /** Facts the Workbench knows about names: reserved kinds, keys saved as constants or secrets. */
  const known = { reserved: {}, constants: new Set(), secrets: new Set(), dataKeys: new Set() };

  /** The style of a pill's value (see STYLES). */
  function styleOf(text) {
    if (maskOf(text)?.on) return 'secret';
    const p = parse(text);
    if (p.kind === 'reserved') {
      const k =
        known.reserved[p.name] ??
        (p.name === 'INITIATOR' ? 'constant' : /^BROWSERS?$/.test(p.name) ? 'live' : '');
      return k === 'live' ? 'live' : k === 'constant' ? 'run-constant' : 'normal';
    }
    if (p.kind === 'file' || p.kind === 'key') return 'external';
    // A change just here on a reference keeps the reference's own style.
    const delta = p.kind === 'expr' && /"\$delta"\s*:\s*"([^"]+)"/.exec(String(p.base ?? ''));
    if (delta) return styleOf(`{{${delta[1]}}}`);
    if (p.kind === 'ref') {
      const head = /^`?([^`.[\s]+)/.exec(String(p.base ?? '').trim())?.[1];
      if (head && known.secrets.has(head)) return 'secret';
      if (head && known.constants.has(head)) return 'constant';
      // A name that is a key in a data file points into that file.
      if (head && known.dataKeys.has(head) && !p.layers) return 'external';
    }
    return 'normal';
  }

  /**
   * A true-or-false value (`{{true}}`, `{{false}}`) is drawn as a switch: whether it is on, and the
   * other one as the reader writes it. Undefined for any other text.
   */
  function switchOf(text) {
    const p = parse(text);
    if (p.kind !== 'value' || p.type !== 'bool') return undefined;
    const on = p.value === 'true';
    return { on, flipped: R().write({ ...p, value: !on }) };
  }

  /**
   * A value masked where it is used: the template function `$mask` around it, so the step uses it as
   * it is and logs, records and pictures show stars. For a value's words (without its quotes, and
   * whether it stood in them): whether it is masked now, and the words and quotes that turn it the
   * other way. Undefined for what there is nothing to mask in: no words, or true, false and null,
   * whose word stands everywhere in a log.
   */
  function maskOf(text, quoted = false) {
    const ref = R().onlyReference(text);
    const MASK = '$mask(';
    if (ref?.startsWith(MASK) && R().closing(ref, MASK.length - 1) === ref.length - 1) {
      const inner = ref.slice(MASK.length, -1).trim();
      const type = R().literalType(inner);
      if (type === 'text') return { on: true, text: R().unq(inner), quoted: true };
      return { on: true, text: type === 'number' ? inner : `{{${inner}}}`, quoted };
    }
    const type = R().literalType(ref ?? (quoted ? '' : text));
    if (!text.trim() || type === 'bool' || type === 'null') return undefined;
    // A function takes a query: a reference that names its layers or its source goes in as text.
    const head = ref === undefined ? undefined : R().readHead(ref);
    if (type === 'number' || (head && !head.source && !head.layers))
      return { on: false, text: `{{${MASK}${ref ?? text})}}`, quoted };
    if (ref === undefined && !quoted) return undefined;
    return { on: false, text: `{{${MASK}${R().q(text)})}}`, quoted: false };
  }

  const api = {
    STYLES,
    known,
    styleOf,
    switchOf,
    maskOf,
    get LAYERS() {
      return R().LAYERS;
    },
    get PICKS() {
      return R().ONE_VALUE_PICKS;
    },
    parse,
    write: (p) => R().write(p),
    changes: (p) => R().changes(p),
    look: (t) => R().look(t),
    positionIndex: (x) => R().positionIndex(x),
    positionSpec: (x) => R().positionSpec(x),
    pathName: (x) => R().pathName(x),
    joinPath: (x) => R().joinPath(x),
    listItems: (x) => R().listItems(x),
    splitArgs: (x) => R().splitArgs(x),
    taggedSpans: (x) => R().taggedSpans(x),
    spacedJson: (x) => R().spacedJson(x),
  };
  globalThis.pbPills = api;
})();
