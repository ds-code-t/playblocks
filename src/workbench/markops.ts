// Marks on the Workbench's own components: the agent names a
// component as wb.snap names it (block:<id>, palette:<type>, row:<path>, tab:<file>, view:<id>,
// button:<command>, menuitem:<command>, panel:<id>, …; or a wb: target) and gives a style; the window
// puts a class and a word on that real element, with the note inside it, so the mark moves, hides and
// closes with it. No x/y, no layout knowledge: a component not showing is an error that says how to
// show it, or is shown first with --reveal. The styles are classes in one stylesheet (site/shell.css).
import { defineOp, type OpTags, PbError } from '../registry/index.ts';
import { collabOf } from './ops.ts';

const TAGS: OpTags = {
  input: ['human', 'control'],
  view: ['human'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'write',
};
const MARK_STYLES = ['highlight', 'point', 'warn', 'done'] as const;

const wbMark = defineOp({
  name: 'wb.mark',
  group: 'window',
  guide: { layer: 'control', rank: 5, next: '`wb_unmark <id>`, or `wb_unmark --all`' },
  summary:
    'Mark a Workbench component by its name (block:<id>, palette:<type>, row:<path>, tab:<file>, button:<command>, … as wb.state --markable and wb.snap list them) with a style and a word, and an optional note shown in it; never changes the test',
  tags: TAGS,
  host: 'session',
  params: {
    target: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'a component name, or a wb: target as guide.place takes',
    },
    style: {
      type: 'string',
      enum: [...MARK_STYLES],
      default: 'highlight',
      desc: 'highlight, point, warn or done: a class and a word on the real element',
    },
    note: { type: 'string', desc: 'an instruction shown inside the component (moves and hides with it)' },
    id: { type: 'string', desc: 'name the mark (the same id replaces it); default m1, m2, …' },
    reveal: {
      type: 'boolean',
      desc: 'show the component first if it is not showing (open its panel, scroll it in); without it, a component not showing fails with how to show it',
    },
  },
  run(i: { target: string; style: string; note?: string; id?: string; reveal?: boolean }, ctx) {
    return collabOf(ctx).gui({
      action: 'guide',
      mark: {
        target: i.target,
        style: i.style,
        ...(i.note ? { note: i.note } : {}),
        ...(i.id ? { id: i.id } : {}),
        ...(i.reveal ? { reveal: true } : {}),
      },
    });
  },
});

const wbUnmark = defineOp({
  name: 'wb.unmark',
  group: 'window',
  summary: 'Remove a mark by its id, or every mark with --all (the component is left as it was)',
  tags: TAGS,
  host: 'session',
  params: {
    id: { type: 'string', pos: 0 },
    all: { type: 'boolean' },
  },
  run(i: { id?: string; all?: boolean }, ctx) {
    if (!i.id && !i.all) throw new PbError('E_INPUT', 'wb.unmark <id> or wb.unmark --all');
    return collabOf(ctx).gui({ action: 'guide', unmark: i.all ? { all: true } : { id: i.id } });
  },
});

export const markOps = [wbMark, wbUnmark];
