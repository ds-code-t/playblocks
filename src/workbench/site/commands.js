/* The Workbench's one command registry (GUI plan W1, section 8.2). Every menu item, shortcut,
   context-menu entry and palette entry is a command here: an id, a title, its menu, a shortcut,
   the registry operation that backs it (`op`), and how the window carries it out (`click` an
   existing control by id, or a named shell action `do`). The menus, the command palette (`>` in
   the search box) and `wb.command` all read this list. A unit test fails when a command names no
   op or an op the registry does not have (principle 9: the GUI is a thin overlay). Shortcuts are
   one overridable table (principle 22): `localStorage['pb.shortcuts']` may replace any of them. */
(() => {
  const C = (id, title, menu, op, how, shortcut) => ({
    id,
    title,
    menu,
    op,
    ...how,
    ...(shortcut ? { shortcut } : {}),
  });
  window.pbCommands = [
    // File
    C('file.new-test', 'New test', 'File', 'spec.new', { click: '[data-new="test"]' }),
    C('file.new-flow', 'New flow', 'File', 'spec.new', { click: '[data-new="flow"]' }),
    C('file.new-data', 'New data file', 'File', 'project.new', { click: '[data-new="data"]' }),
    C('file.save', 'Save', 'File', 'spec.save', { click: '#save' }, 'Ctrl+S'),
    C('file.new-step', 'New step or function', 'File', 'blocks.write', { click: '#build' }),
    // View
    C('view.text', 'Text', 'View', 'wb.view', { click: '#look-text' }),
    C('view.blocks', 'Blocks', 'View', 'wb.view', { click: '#look-blocks' }),
    C('view.picture', 'Picture', 'View', 'wb.view', { click: '#mode-picture' }),
    C('view.code', 'Code', 'View', 'wb.view', { click: '#code' }),
    C('view.map', 'Map of tests and flows', 'View', 'flows.map', { click: '#map' }),
    C('view.query', 'Query builder', 'View', 'wb.query', { click: '#query' }),
    C('view.runs', 'Runs', 'View', 'records.list', { click: '#runs' }),
    C('view.dashboard', 'Dashboard', 'View', 'wb.dashboard', { do: 'dashboard' }),
    C('view.overview', 'Project overview', 'View', 'settings.show', { click: '#master' }),
    C('view.project', 'Project map', 'View', 'project.files', { click: '#project' }),
    C(
      'view.explorer',
      'Show or hide the Explorer',
      'View',
      'wb.layout',
      { do: 'toggle:explorer' },
      'Alt+Shift+1',
    ),
    C(
      'view.inspector',
      'Show or hide the Profile panel',
      'View',
      'wb.layout',
      { do: 'toggle:inspector' },
      'Alt+Shift+3',
    ),
    C('view.page', 'Page and Record', 'View', 'wb.layout', { do: 'page' }),
    C('view.chat', 'Show or hide the Chat', 'View', 'wb.layout', { do: 'toggle:chat' }, 'Alt+Shift+4'),
    C('view.chat-dock', 'Dock the Chat', 'View', 'wb.layout', { click: '#chat-dock' }),
    C('view.theme.light', 'Theme: light', 'View', 'wb.layout', { do: 'theme:light' }),
    C('view.theme.dark', 'Theme: dark', 'View', 'wb.layout', { do: 'theme:dark' }),
    C('view.theme.system', 'Theme: system', 'View', 'wb.layout', { do: 'theme:system' }),
    C('view.density', 'Density: comfortable or compact', 'View', 'wb.layout', { do: 'density' }),
    C('view.reset', 'Reset layout', 'View', 'wb.layout', { do: 'reset' }),
    // Run
    C('run.test', 'Run test', 'Run', 'test', { click: '#run' }, 'Ctrl+Enter'),
    C('run.configurations', 'Run configurations', 'Run', 'launch.show', {
      click: '#profiles',
    }),
    C('run.machines', 'Machines', 'Run', 'machines.list', { click: '#machines' }),
    // Settings
    C('settings.settings', 'Project settings', 'Settings', 'settings.show', { click: '#settings' }),
    C('settings.definitions', 'Profiles and definitions', 'Settings', 'wb.layout', { do: 'profile' }),
    C('settings.preferences', 'Workbench preferences', 'Settings', 'wb.layout', { do: 'prefs' }),
    C('settings.shortcuts', 'Keyboard shortcuts', 'Settings', 'wb.command', { do: 'shortcuts' }, '?'),
    // Help: the tutorials and the scratch area
    C('help.tutorial', 'Tutorial: build your first test', 'Help', 'tutorial.start', {
      click: '#help-tutorial',
    }),
    C('help.tutorials', 'All tutorials', 'Help', 'tutorial.list', { click: '#help-tutorials' }),
    C('help.styles', 'Value styles', 'Help', 'wb.command', { click: '#help-styles' }),
    C('help.scratch', 'Scratch area (not saved)', 'Help', 'scratch.open', { click: '#help-scratch' }),
    // Explorer modes and focus
    C('explorer.tests', 'Explorer: tests', 'Explorer', 'wb.explorer', { do: 'explorer:tests' }),
    C('explorer.flows', 'Explorer: flows', 'Explorer', 'wb.explorer', { do: 'explorer:flows' }),
    C('explorer.data', 'Explorer: data', 'Explorer', 'wb.explorer', { do: 'explorer:data' }),
    C('explorer.files', 'Explorer: files', 'Explorer', 'wb.explorer', { do: 'explorer:files' }),
    C('focus.explorer', 'Focus the Explorer', 'Focus', 'wb.layout', { do: 'focus:explorer' }, 'Alt+1'),
    C('focus.canvas', 'Focus the canvas', 'Focus', 'wb.layout', { do: 'focus:canvas' }, 'Alt+2'),
    C('focus.inspector', 'Focus the Profile panel', 'Focus', 'wb.layout', { do: 'focus:inspector' }, 'Alt+3'),
    C('focus.chat', 'Focus the Chat', 'Focus', 'wb.layout', { do: 'focus:chat' }, 'Alt+4'),
    C('focus.next', 'Next panel', 'Focus', 'wb.layout', { do: 'focus:next' }, 'F6'),
    C('focus.previous', 'Previous panel', 'Focus', 'wb.layout', { do: 'focus:previous' }, 'Shift+F6'),
    C('search.focus', 'Search', 'Search', 'project.search', { do: 'search' }, 'Ctrl+K'),
  ];
})();
