/* The colour of a role. The program names the roles and says which role each block of the catalog
   is drawn in (src/workbench/tables.ts, served in tables.js); the role sheet (roles.css) holds the
   colour of each role as a variable, `--role-<id>`. A page script asks here for a colour and never
   holds one. */
window.pbRole = (() => {
  const colour = (id) => getComputedStyle(document.documentElement).getPropertyValue(`--role-${id}`).trim();
  /** The colour of the role a block of the catalog is drawn in. */
  colour.ofBlock = (type) => colour(window.pbBlockCatalog.blocks.find((b) => b.type === type).role);
  return colour;
})();
