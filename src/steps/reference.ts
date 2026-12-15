// The reference pages, generated from the one registry of definitions (docs/reference/): one page per
// kind PlayBlocks ships, never edited by hand. `npm run backbone` writes them; a test in
// `npm run check` fails when a page is not what the registry says.
import { DEF_KINDS, type DefEntry, KIND_NAMES, type OpDef } from '../registry/index.ts';
import { definitionsAnywhere } from './defs.ts';

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
const code = (s: string): string => (s ? `\`${s.replace(/`/g, "'")}\`` : '');

/** The pages and the kinds each holds. The grammar's words and templates are on grammar-backbone.md. */
export const REFERENCE_PAGES: { file: string; title: string; kinds: string[]; intro: string }[] = [
  {
    file: 'element-types.md',
    title: 'Element types',
    kinds: ['type'],
    intro:
      'Every element type PlayBlocks ships, from the catalog (`src/describe/catalog.ts`) and the built-in profiles. A project adds or changes one in a `*.selectors.yaml` file or a profile folder.',
  },
  {
    file: 'value-types.md',
    title: 'Value types and states',
    kinds: ['valuetype', 'state'],
    intro:
      'Every value type and every state PlayBlocks ships. A project adds a value type in `valuetypes.selectors.yaml`, its words in `grammar.json`.',
  },
  {
    file: 'settings.md',
    title: 'Settings, signals, triggers, services and secret fields',
    kinds: ['setting', 'signal', 'trigger', 'service', 'secret field'],
    intro:
      'Every setting PlayBlocks has, and the signals, triggers, service blocks and secret-field definitions it ships. A block sets any of them, and the blocks below inherit it.',
  },
  {
    file: 'operations.md',
    title: 'Operations',
    kinds: ['operation'],
    intro:
      'Every operation: the same on the CLI (`npx playblocks <name>`), over MCP and in the Workbench. `npx playblocks ops <name>` gives its parameters.',
  },
];

const kindTitle = (k: string): string => {
  const n = KIND_NAMES[k] ?? k;
  return n[0].toUpperCase() + n.slice(1);
};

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
    for (const kind of page.kinds) {
      const entries = shipped.filter((e) => e.kind === kind).sort((a, b) => a.key.localeCompare(b.key));
      const about = DEF_KINDS.find((k) => k.id === kind)?.about;
      lines.push(`## ${kindTitle(kind)} (${entries.length})`, '');
      if (about) lines.push(about, '');
      lines.push(...table(entries, kind === 'type' || kind === 'valuetype'), '');
    }
    pages[page.file] = `${lines.join('\n').trimEnd()}\n`;
  }
  return pages;
}
