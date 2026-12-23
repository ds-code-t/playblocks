// The reference pages, generated from the one registry of definitions (docs/reference/): one page per
// kind PlayBlocks ships, never edited by hand. `npm run backbone` writes them; a test in
// `npm run check` fails when a page is not what the registry says.
import { type DefEntry, kinds, type OpDef } from '../registry/index.ts';
import { definitionsAnywhere } from './defs.ts';

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
const code = (s: string): string => (s ? `\`${s.replace(/`/g, "'")}\`` : '');

/** The page of every kind that names none. */
const GENERAL_PAGE = 'definitions.md';

/**
 * The pages. Which kinds a page holds is each kind's to say (its `page`); a kind that names none is
 * on the general page. The grammar's words, word kinds and templates are on grammar-backbone.md,
 * which the proof writes.
 */
export const REFERENCE_PAGES: { file: string; title: string; intro: string }[] = [
  {
    file: 'element-types.md',
    title: 'Element types',
    intro:
      "Every element type PlayBlocks ships, from the catalog (`src/element-types/catalog.ts`) and the built-in profiles. A project adds or changes one as a definition of a profile (`define('element type', 'Order Card', { … })`).",
  },
  {
    file: 'value-types.md',
    title: 'Value types and states',
    intro:
      "Every value type and every state PlayBlocks ships. A project adds one as a definition of a profile (`define('value type', 'case-id', { … })`, `define('state', 'archived', { … })`).",
  },
  {
    file: 'settings.md',
    title: 'Settings, signals, triggers, services and secret fields',
    intro:
      'Every setting PlayBlocks has, and the signals, triggers, service blocks and secret-field definitions it ships. A block sets any of them, and the blocks below inherit it.',
  },
  {
    file: 'operations.md',
    title: 'Operations',
    intro:
      'Every operation: the same on the CLI (`npx playblocks <name>`), over MCP and in the Workbench. `npx playblocks ops <name>` gives its parameters.',
  },
  {
    file: 'workbench.md',
    title: "The Workbench's own tables",
    intro:
      'The blocks the Workbench canvas offers, the styles of its blocks and values with each colour role (the colours are the variables of `src/workbench/site/roles.css`), and the commands of its window. The Workbench registers them (`src/workbench/tables.ts`) and serves the page the same tables.',
  },
  {
    file: GENERAL_PAGE,
    title: 'Other definitions',
    intro:
      'Every other kind of definition PlayBlocks ships, one section per kind: what a template, a query and a reply are written with, and what a profile may give its own of.',
  },
];

function table(entries: DefEntry[], withWhere: boolean): string[] {
  const out = [
    withWhere ? '| Name | What it is | Example | Defined in |' : '| Name | What it is | Example |',
    withWhere ? '| --- | --- | --- | --- |' : '| --- | --- | --- |',
  ];
  for (const e of entries) {
    const where = e.where
      .map((w) => (w.from === 'PlayBlocks' ? (w.file ?? 'PlayBlocks') : `${w.from}`))
      .join(', ');
    out.push(
      withWhere
        ? `| ${code(e.key)} | ${cell(e.about)} | ${code(cell(e.example))} | ${cell(where)} |`
        : `| ${code(e.key)} | ${cell(e.about)} | ${code(cell(e.example))} |`,
    );
  }
  return out;
}

/** Every reference page, by file name, from what PlayBlocks ships. */
export function referencePages(cwd: string, ops: OpDef[]): Record<string, string> {
  const shipped = definitionsAnywhere(cwd, { ops }).filter((e) =>
    e.where.some((w) => w.from === 'PlayBlocks'),
  );
  const pages: Record<string, string> = {};
  for (const page of REFERENCE_PAGES) {
    const lines = [
      `# ${page.title}`,
      '',
      `Generated from the registry of definitions (\`npm run backbone\`); do not edit by hand. ${page.intro} \`npx playblocks grammar.words --kind <kind>\` lists the same entries with those of the project and its profiles.`,
      '',
    ];
    for (const kind of kinds().filter((k) => (k.page ?? GENERAL_PAGE) === page.file)) {
      const entries = shipped.filter((e) => e.kind === kind.id).sort((a, b) => a.key.localeCompare(b.key));
      // A kind with nothing shipped has no section: its entries are a project's to give.
      if (!entries.length) continue;
      lines.push(`## ${kind.label} (${entries.length})`, '', kind.about, '');
      // Where each is defined is a column only when they are not all defined in one place.
      const places = new Set(entries.flatMap((e) => e.where.map((w) => w.file ?? w.from)));
      lines.push(...table(entries, places.size > 1), '');
    }
    pages[page.file] = `${lines.join('\n').trimEnd()}\n`;
  }
  return pages;
}
