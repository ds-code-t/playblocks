/* The references a spec uses ({{...}} and data blocks), read from the model's own strings.
   No JSON.stringify of the model: a string that is itself serialized JSON would gain one more
   level of escaping per pass and show as a new name (P7). Each reference is unescaped, then
   de-duplicated on its plain text. */
(() => {
  // A reference as the template module reads one: no space just inside a brace, on one line.
  const REF = /\{\{(?!\s)([^{}\r\n]*?[^{}\s])\}\}/g;
  /** Undo JSON string escaping, however many levels deep. */
  function unescapeAll(s) {
    let prev;
    let out = s;
    do {
      prev = out;
      out = out.replace(/\\\\/g, '\\').replace(/\\"/g, '"');
    } while (out !== prev);
    return out;
  }
  /** Every string value inside a value, depth first. */
  function strings(v, out = []) {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) for (const x of v) strings(x, out);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
    return out;
  }
  /** The reference names a spec model uses, each once, in first-seen order. */
  function referencesOf(model) {
    const names = new Map();
    const add = (n) => {
      const plain = unescapeAll(n).trim();
      if (plain && !names.has(plain)) names.set(plain, plain);
    };
    for (const s of strings(model)) for (const m of unescapeAll(s).matchAll(REF)) add(m[1]);
    const walk = (bs) => {
      for (const b of bs || []) {
        if (b && b.kind === 'data' && b.name) add(b.name);
        if (b && b.body) walk(b.body);
        if (b && b.else) walk(b.else);
      }
    };
    walk(model && model.blocks);
    return [...names.keys()];
  }
  /** A file's short name for a list: no folders, no .spec.ts or .ts (the full path is its tooltip). */
  function shortName(file) {
    const base = String(file).split(/[\\/]/).pop() || String(file);
    return base.replace(/\.spec\.(ts|js|mjs)$/, '').replace(/\.(ts|js|mjs|ya?ml|json)$/, '');
  }
  window.pbRefs = { referencesOf, unescapeAll, shortName };
  window.pbShortName = shortName;
})();
