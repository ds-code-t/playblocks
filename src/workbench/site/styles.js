// The style dictionary: every visual style in the blocks has
// one entry with its meaning. The Workbench's block info shows it, and agents read the same entry
// (wb.styles, and the styles of the selected and picked blocks in wb.state), so both always explain
// a style the same way. The server runs this same file in a sandbox to read it.
globalThis.pbStyleDictionary = {
  pills: {
    normal: {
      label: 'Normal',
      glyph: '',
      dash: '',
      width: 1,
      help: 'A value used here, as written or looked up when the step runs.',
    },
    external: {
      label: 'External reference',
      glyph: '↗',
      dash: '6 3',
      width: 2,
      help: 'Points into another file (a data file, a key): it is edited there, and every step using it sees the change.',
    },
    'run-constant': {
      label: 'Run constant',
      glyph: '◆',
      dash: '',
      width: 3,
      help: 'Set once when the run starts and the same in every test and worker ($INITIATOR, defineConstant).',
    },
    constant: {
      label: 'Constant',
      glyph: '◇',
      dash: '',
      width: 3,
      help: 'Saved as a constant: set once, and an error if anything tries to change it.',
    },
    fixed: {
      label: 'Fixed at opening',
      glyph: '🔒',
      dash: '1 3',
      width: 2,
      help: 'Set only when its browser opens (Device, Time zone, Language, ...): read-only afterwards. Give it on the step that opens the browser.',
    },
    live: {
      label: 'Live',
      glyph: '∿',
      dash: '10 3',
      width: 2,
      help: 'Worked out again each time it is read ($BROWSER, $BROWSERS, defineLive).',
    },
    secret: {
      label: 'Secret',
      glyph: '•••',
      dash: '',
      width: 2,
      help: 'Saved as a secret: it works in steps, and shows as stars in logs, records and pages.',
    },
  },
  blocks: {
    'full-mode': {
      label: 'Full mode',
      look: 'an amber outline',
      help: 'This block runs in full mode: it can find and act on elements a person cannot see or reach (hidden, covered). Set by the humanMode setting here or on a block around it; the block info says where.',
    },
    'full-mode-source': {
      label: 'Full mode starts here',
      look: 'a thicker amber outline',
      help: 'This block sets full mode itself (its humanMode setting); the blocks inside inherit it.',
    },
    'switches whenever rows': {
      label: 'Whenever rows switched here',
      look: 'a dashed amber edge',
      help: "This block switches named whenever rows on or off for itself and what is inside it (PlayBlocks' screenshot after each page interaction, for one); open its settings to see which.",
    },
    selected: {
      label: 'Selected',
      look: 'a strong blue outline, the same on every selected block, and a "selected by you" or "selected by agent" label',
      help: 'This block is in the shared selection (click one, Shift+click a range, Ctrl+click to add or take one out). It stays selected when you click elsewhere in the Workbench; agents see the same selection, so "these blocks" means them.',
    },
    anchor: {
      label: 'Selection anchor',
      look: 'a thicker outline and the label "anchor"',
      help: 'The block a Shift+click range starts from: the last block clicked without Shift.',
    },
    'selected-agent': {
      label: 'Selected by the agent',
      look: 'the selected outline with a double line and the label "selected by agent"',
      help: 'The agent put this block in the shared selection (wb.select).',
    },
    highlighted: {
      label: 'Highlighted by the agent',
      look: 'a dashed purple outline labelled "highlighted by agent"',
      help: 'The agent is pointing at this block (wb.highlight); the selection is unchanged.',
    },
    inherited: {
      label: 'Inherited',
      look: 'faint text with "from …"',
      help: 'A setting or hook this block does not set itself: it comes from the block named, the master block, or the launch block. Pin here copies it onto the block.',
    },
    parked: {
      label: 'Parked',
      look: 'greyed, lying loose beside the root block',
      help: 'Left loose beside the root block: kept in the file inside parked(...), it never runs and is never a test. Drag it into the root block to use it again.',
    },
    disabled: {
      label: 'Switched off',
      look: 'faded',
      help: 'This block is skipped when the test runs, with everything inside it (skip: true).',
    },
  },
};
