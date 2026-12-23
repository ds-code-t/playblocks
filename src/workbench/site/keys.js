/* A key pressed, by the names the program has for it (`windowKey` in tables.ts): the one reader of a press for
   the window's commands and the editors' own keys. */
(() => {
  const SIGN = /^[^\p{L}\p{N}\s]$/u;
  const LATIN = /^\p{Script=Latin}$/u;
  /** On a Mac Alt types the signs a keyboard has no key for, with a digit too (`#`, `€`, `@`). */
  const MAC = /^Mac/.test(window.navigator?.platform ?? '');
  /**
   * The names a press answers to, the nearest first. A digit goes by the place of its key, and the sign typed
   * there is a key as well (`Shift+1` and `!`); a letter goes by what is typed, and by the place of its key
   * where that is no Latin letter: on a keyboard of another script, and with Alt on a Mac, which types a sign
   * (`˙` for Alt+H). `typing`: in a field, such a sign is what the person types, and names no command; so is
   * what a Mac types by Alt and a digit, where that digit's command stays outside the field.
   */
  function names(e, typing = false) {
    const { key = '' } = e;
    // What the third level types (AltGr) is a sign, whatever key it stands on.
    const third = !!e.getModifierState?.('AltGraph');
    const [, digit, letter] = (!third && /^(?:Digit(\d)|Key([A-Z]))$/.exec(e.code || '')) || [];
    const held = (k, shift) =>
      [
        ...(e.ctrlKey || e.metaKey ? ['Ctrl'] : []),
        ...(e.altKey ? ['Alt'] : []),
        ...(shift ? ['Shift'] : []),
        k,
      ].join('+');
    const out = [];
    const typed = MAC && typing && e.altKey && !e.ctrlKey && !e.metaKey;
    if (digit && !typed) out.push(held(digit, e.shiftKey));
    // The Shift that types a sign is no part of it.
    if (!digit || SIGN.test(key))
      out.push(
        held(
          key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key,
          e.shiftKey && !SIGN.test(key),
        ),
      );
    // A script may write a letter's key as a mark (`ั` on a Thai keyboard's Y).
    const other = /^[\p{L}\p{M}]$/u.test(key) && !LATIN.test(key);
    const byAlt = e.altKey && !/^[a-z]$/i.test(key) && !typing;
    if (letter && (other || byAlt)) out.push(held(letter, e.shiftKey));
    return out;
  }
  window.pbKeys = {
    names,
    /** Whether a press types a sign its key has on another level: by AltGr, and on a Mac by Alt (`@`, `#`, `€`). */
    typesSign: (e) =>
      e.key.length === 1 &&
      (!!e.getModifierState?.('AltGraph') || (MAC && e.altKey && !e.ctrlKey && !e.metaKey)),
    /** Whether a press is this key (`Ctrl+S`). */
    is: (e, name) => names(e).includes(name),
  };
})();
