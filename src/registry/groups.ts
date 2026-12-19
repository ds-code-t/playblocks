// The groups operations are listed in: the short index an agent reads first (`ops`), each group with
// what it covers. An operation names its group where it is defined (`defineOp`), so the index, a
// group's list and the agent's first instructions are read from the operations themselves.

/** Every group, in the order the index shows them, each with what it covers. */
export const OP_GROUPS = {
  page: 'Look at and act on the open page or app: its outline, finding, acting, waiting, revealing, a dialog, views',
  snapshots: 'Stored composite snapshots: query, select, evidence, descriptions, frozen copies',
  pictures: 'Screenshots and screen pictures, clips, window size and device views',
  events: 'What happened on the page: the watch stream, network, vitals, events, attention rules',
  sessions: 'Browser and desktop sessions, the local host, shared control and recording',
  window: 'The Workbench window: its state and what the person sees, open, select, mark, layout, palette',
  collab:
    'With the person: chat, questions, guides, tutorials, the examples gallery, scratch area, pause and the run trail',
  sentences:
    'The step language: parse and check sentences, a line cut into its blocks, run one step, specs, blocks, categories, templates',
  running: 'Run tests and suites, sandboxes, demos, coverage, reports and the launch settings',
  setup: 'Set-up and health: init, config, settings, Playwright config, upgrade, doctor, MCP, agents guide',
  profiles: 'Profiles: includes, locale, clashes',
  definitions: "A profile's definitions, by kind",
  records: 'What runs left behind: records, logs, failures and their diagnosis, triage, the project library',
  look: 'Look for anything: search and narrow, the log ladder, pictures, signals, analysis',
  dashboard: 'The dashboard: search runs, build or serve it, publish pages',
  data: 'Data files and keys, flows, values made from requests, reserved values, the project tree, value types',
  calls: 'Service calls and the services list',
  machines:
    'Remote machines: the list, pausing, benching, picking one for a need, the installer, the desktop scan',
  audit: 'Lighthouse audits of pages and blocks',
  devtools:
    'Chrome DevTools on the live page: commands, subscriptions, network rules, logpoints and a heap summary',
  trials: 'Agent field trials: start, stop, report, compare',
  grammar: 'The grammar: prove it, look a word up, read a line, list the templates and words',
  tools: 'This index, running any operation by name, and running several in one call',
} as const;

/** A group's name. */
export type OpGroup = keyof typeof OP_GROUPS;
