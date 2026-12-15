/* The file header is not on the canvas (Dan, m30, 2026-12-14: "Only Playwright Test steps need to be
   represented in blockly. Not code like imports or any other boiler plate and file headers"). The
   leading code of a file that is only import lines, comments or blank lines is kept aside when the
   file opens and put back in front, unchanged, when it saves; the Code view still shows it. */
(() => {
  /** Code that is only import lines (and blank lines or comments). */
  const isFileHeader = (code) => {
    const lines = String(code || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//'));
    return lines.every(
      (l) =>
        /^import\b/.test(l) ||
        /^[}\w$,\s]*\}?\s*from\s/.test(l) ||
        /^[\w$,{}\s]+$/.test(l) ||
        /^\/?\*/.test(l),
    );
  };
  /** The leading code blocks that are header (imports, comments, blank), and the rest. */
  const split = (blocks) => {
    let n = 0;
    while (n < blocks.length && blocks[n].kind === 'code' && isFileHeader(blocks[n].code)) n++;
    return { header: blocks.slice(0, n), body: blocks.slice(n) };
  };
  const api = { isFileHeader, split };
  if (typeof window !== 'undefined') window.pbHeader = api;
  if (typeof globalThis !== 'undefined') globalThis.pbHeader = api;
})();
