// Icon meanings and the names each library gives them. A button with no words is named by its look
// ("the Hamburger Button"): the drawn glyph when it is text, the icon's own name (an icon font's
// class or ligature, an SVG symbol id or title, a sprite file name), its hidden name or attributes,
// and last the picture match against the reference shapes in `iconrefs.ts`. Names are what a page
// shows anyway, so name maps cover every library, licensed or not (Font Awesome, Salesforce, Pega
// and Remix by name only); pictures ship only from permissive libraries (Material, Lucide, Tabler;
// see `iconrefs.ts` for the notices).
//
// Each meaning lists: glyphs (text characters drawn as the icon), and names, the words an icon's
// name is cleaned to (`more_vert`, `fa-ellipsis-vertical`, `bi-three-dots-vertical`, `pi-more`,
// `utility:threedots_vertical` all clean to words; see `cleanName`). A name matches when its
// cleaned words equal one of these, with the library prefix dropped.

interface IconMeaning {
  /** Characters drawn as the icon. */
  glyphs: string[];
  /** Cleaned names (words joined by single spaces) used by the common libraries. */
  names: string[];
}

export const ICON_MEANINGS: Record<string, IconMeaning> = {
  menu: {
    glyphs: ['☰', '≡', '𝌆'],
    names: [
      'menu',
      'bars',
      'hamburger',
      'list',
      'menu open',
      'nav toggle',
      'navbar toggler',
      'navicon',
      'burger',
    ],
  },
  more: {
    glyphs: ['⋮', '⋯', '…', '︙'],
    names: [
      'more',
      'more vert',
      'more horiz',
      'ellipsis',
      'ellipsis v',
      'ellipsis h',
      'ellipsis vertical',
      'ellipsis horizontal',
      'three dots',
      'three dots vertical',
      'dots vertical',
      'dots horizontal',
      'dots',
      'kebab',
      'overflow',
      'threedots',
      'threedots vertical',
      'more vertical',
      'more horizontal',
      'meatballs',
      'meatball',
    ],
  },
  close: {
    glyphs: ['×', '✕', '✖', '✗', '╳', 'x', 'X'],
    names: [
      'close',
      'x',
      'xmark',
      'times',
      'cancel',
      'dismiss',
      'x lg',
      'clear',
      'remove circle',
      'tool close',
    ],
  },
  dismiss: {
    glyphs: [],
    names: ['dismiss', 'dismiss circle'],
  },
  chevron: {
    glyphs: ['▸', '▾', '▴', '◂', '⌄', '›', '˅', '⌃', '▶', '▼'],
    names: [
      'expand',
      'expand more',
      'expand less',
      'chevron',
      'chevron down',
      'chevron up',
      'chevron right',
      'caret',
      'caret down',
      'caret right',
      'caret up',
      'angle down',
      'angle right',
      'arrow drop down',
      'keyboard arrow down',
      'keyboard arrow right',
      'switch',
    ],
  },
  back: {
    glyphs: ['←', '‹', '⟵', '⬅'],
    names: ['back', 'arrow back', 'arrow left', 'chevron left', 'angle left', 'left arrow', 'arrow back ios'],
  },
  add: {
    glyphs: ['+', '＋', '➕'],
    names: ['add', 'plus', 'new', 'add circle', 'plus circle', 'plus lg', 'create'],
  },
  remove: { glyphs: ['−', '➖', '-'], names: ['remove', 'minus', 'minus circle', 'dash', 'dash lg'] },
  edit: {
    glyphs: ['✎', '✏', '🖉'],
    names: ['edit', 'pencil', 'pen', 'mode edit', 'edit square', 'pencil square', 'square pen', 'pencil alt'],
  },
  delete: {
    glyphs: ['🗑'],
    names: [
      'delete',
      'trash',
      'trash can',
      'trash alt',
      'bin',
      'delete outline',
      'trash 2',
      'delete forever',
      'garbage',
    ],
  },
  search: {
    glyphs: ['🔍', '🔎', '⌕'],
    names: ['search', 'magnifying glass', 'magnifier', 'zoom', 'find', 'loupe'],
  },
  filter: { glyphs: ['⏷', '⧩'], names: ['filter', 'filter list', 'funnel', 'filter alt', 'sliders', 'tune'] },
  sort: {
    glyphs: ['⇅', '↑↓', '↕'],
    names: [
      'sort',
      'sort up',
      'sort down',
      'arrow upward',
      'arrow downward',
      'arrows sort',
      'arrow up down',
      'swap vert',
      'unfold more',
      'sort by alpha',
    ],
  },
  settings: {
    glyphs: ['⚙', '⛭'],
    names: ['settings', 'gear', 'cog', 'cogs', 'gears', 'preferences', 'tune', 'setup'],
  },
  refresh: {
    glyphs: ['⟳', '↻', '🔄', '↺'],
    names: [
      'refresh',
      'reload',
      'sync',
      'rotate',
      'redo',
      'autorenew',
      'arrow clockwise',
      'rotate cw',
      'refresh cw',
    ],
  },
  download: {
    glyphs: ['⤓', '⬇'],
    names: ['download', 'file download', 'cloud download', 'arrow down tray', 'save alt', 'get app'],
  },
  upload: {
    glyphs: ['⤒', '⬆'],
    names: ['upload', 'file upload', 'cloud upload', 'arrow up tray', 'publish'],
  },
  share: { glyphs: ['⤴'], names: ['share', 'share alt', 'ios share', 'share nodes', 'share 2'] },
  print: { glyphs: ['🖶', '⎙'], names: ['print', 'printer', 'local printshop'] },
  copy: { glyphs: ['⧉', '⎘'], names: ['copy', 'content copy', 'clone', 'files', 'clipboard', 'duplicate'] },
  info: {
    glyphs: ['ⓘ', 'ℹ', 'i'],
    names: ['info', 'information', 'info circle', 'circle info', 'info outline', 'information circle'],
  },
  help: {
    glyphs: ['?', '❓', '❔'],
    names: [
      'help',
      'question',
      'question circle',
      'circle question',
      'help outline',
      'question mark',
      'help circle',
      'info question',
    ],
  },
  warning: {
    glyphs: ['⚠', '△'],
    names: [
      'warning',
      'warn',
      'alert',
      'exclamation triangle',
      'triangle exclamation',
      'report problem',
      'alert triangle',
      'caution',
      'warning amber',
    ],
  },
  error: {
    glyphs: ['⛔', '⊗', '❗', '!'],
    names: [
      'error',
      'danger',
      'alert circle',
      'circle exclamation',
      'exclamation circle',
      'report',
      'error outline',
      'circle x',
      'x circle',
      'ban',
      'critical',
    ],
  },
  success: {
    glyphs: ['✓', '✔', '✅', '☑'],
    names: [
      'success',
      'check',
      'check circle',
      'circle check',
      'done',
      'checkmark',
      'ok',
      'task alt',
      'check lg',
    ],
  },
  bell: {
    glyphs: ['🔔'],
    names: ['notifications', 'bell', 'notification', 'alarm', 'notifications none', 'bell ring'],
  },
  user: {
    glyphs: ['👤'],
    names: [
      'user',
      'person',
      'account circle',
      'account',
      'profile',
      'user circle',
      'circle user',
      'avatar',
      'person circle',
    ],
  },
  home: { glyphs: ['⌂', '🏠'], names: ['home', 'house', 'house door', 'dashboard'] },
  calendar: {
    glyphs: ['📅', '📆'],
    names: [
      'calendar',
      'calendar today',
      'event',
      'date range',
      'calendar days',
      'calendar event',
      'calendar alt',
      'date',
    ],
  },
  eye: {
    glyphs: ['👁'],
    names: ['visibility', 'visibility off', 'eye', 'eye slash', 'eye off', 'show', 'hide', 'preview'],
  },
  star: {
    glyphs: ['★', '☆', '⭐'],
    names: ['star', 'star outline', 'star border', 'favorite star', 'bookmark'],
  },
  heart: { glyphs: ['♥', '♡', '❤'], names: ['heart', 'favorite', 'favourite', 'favorite border', 'like'] },
  drag: {
    glyphs: ['⠿', '⋮⋮', '⁞', '≣'],
    names: [
      'drag',
      'drag indicator',
      'drag handle',
      'grip',
      'grip vertical',
      'grip horizontal',
      'grip lines',
      'move',
      'reorder',
      'grabber',
    ],
  },
  play: { glyphs: ['▶', '►', '⏵'], names: ['play', 'play arrow', 'play circle', 'play fill'] },
  pause: { glyphs: ['⏸', '❚❚'], names: ['pause', 'pause circle', 'pause fill'] },
  stop: { glyphs: ['⏹', '■'], names: ['stop', 'stop circle', 'stop fill', 'square'] },
  maximize: {
    glyphs: ['🗖', '⛶', '□'],
    names: [
      'maximize',
      'fullscreen',
      'expand',
      'open in full',
      'arrows maximize',
      'maximize 2',
      'window maximize',
    ],
  },
  minimize: {
    glyphs: ['🗕', '_'],
    names: ['minimize', 'fullscreen exit', 'close fullscreen', 'window minimize', 'minimize 2'],
  },
};

/** Prefixes that name an icon library or set, dropped before comparing (`fa-`, `bi-`, `mdi-`, `pi-`). */
const ICON_PREFIXES = [
  'fa',
  'fas',
  'far',
  'fal',
  'fab',
  'fad',
  'bi',
  'mdi',
  'pi',
  'ti',
  'tabler',
  'lucide',
  'ph',
  'heroicon',
  'heroicons',
  'material',
  'icons',
  'symbols',
  'outlined',
  'rounded',
  'sharp',
  'glyphicon',
  'icon',
  'icn',
  'ico',
  'utility',
  'action',
  'standard',
  'custom',
  'slds',
  'ms',
  'ri',
  'la',
  'las',
  'bx',
  'bxs',
  'carbon',
  'fluent',
  'regular',
  'filled',
  'fill',
  'line',
  'solid',
  'svg',
  'sprite',
  'k',
  'dx',
  'ag',
  'mat',
];

/** Icon names from the profiles in force: more names per meaning. */
const profileIconNames: Record<string, string[]> = {};

/** Icon meanings the profiles switch off ("off"): no name stands for them. */
const offMeanings = new Set<string>();

/** Put the profiles' icon name maps in force ({ close: [dismiss x] }), replacing the set before. */
export function setProfileIconNames(map: Record<string, string[] | 'off'>): void {
  for (const k of Object.keys(profileIconNames)) delete profileIconNames[k];
  offMeanings.clear();
  for (const [m, names] of Object.entries(map))
    if (names === 'off') offMeanings.add(m);
    else
      profileIconNames[m] = names.map((n) =>
        n
          .toLowerCase()
          .replace(/[-_./:]+/g, ' ')
          .trim(),
      );
}

/** A meaning's names with the profiles' own added. */
export function iconNamesOf(meaning: string): string[] {
  if (offMeanings.has(meaning)) return [];
  return [...(ICON_MEANINGS[meaning]?.names ?? []), ...(profileIconNames[meaning] ?? [])];
}

/** A cleaned name without the words that name an icon library (`fa trash alt` is `trash alt`). */
export const withoutLibrary = (cleaned: string): string =>
  cleaned
    .split(' ')
    .filter((w) => w && !ICON_PREFIXES.includes(w) && !/^\d+$/.test(w))
    .join(' ');

/** The meanings a cleaned name stands for (one name may stand for none). */
export function meaningsOfName(cleaned: string): string[] {
  const name = withoutLibrary(cleaned);
  if (!name) return [];
  const out: string[] = [];
  for (const m of new Set([...Object.keys(ICON_MEANINGS), ...Object.keys(profileIconNames)]))
    if (iconNamesOf(m).includes(name)) out.push(m);
  return out;
}
