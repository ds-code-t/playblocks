/* The colour of a role. The program names the roles and says which role each block of the catalog
   is drawn in (src/workbench/tables.ts, served in tables.js); the role sheet (roles.css) holds the
   colour of each role as a variable, `--role-<id>`. A page script asks here for a colour and never
   holds one. */
window.pbRole = (() => {
  // Read off the sheet once in each theme: every read has the browser work out the style of all that
  // changed on the page since the last, and a long test asks some thousand times as it is drawn.
  const read = {};
  const colour = (id) => {
    const root = document.documentElement;
    const known = (read[root.dataset.theme] ??= {});
    known[id] ??= getComputedStyle(root).getPropertyValue(`--role-${id}`).trim();
    return known[id];
  };
  const blocks = () => window.pbBlockCatalog.blocks;
  /** The colour of the role a block of the catalog is drawn in. */
  colour.ofBlock = (type) => colour(blocks().find((b) => b.type === type).role);
  /** The block of the catalog drawn in a role (the first of them): the one the words of that role make. */
  colour.blockOf = (id) => blocks().find((b) => b.role === id)?.type;
  return colour;
})();
