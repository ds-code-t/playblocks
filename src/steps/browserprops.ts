// The browser as an entity with properties.
// Emulation is the ordinary set phrase on the browser: set the browser's "Screen size" to
// "375x812". What Playwright can only set when a browser opens (device, time zone, language, user
// agent, ...) is given on the step that opens it (open a new Browser as "Alice" with "Device"
// "iPhone 13" and "Time zone" "Asia/Tokyo") and is read-only afterwards. Storage is properties
// too: cookies (of the current site unless another is named), local and session storage (of the
// site in the current tab).
import { type BrowserContextOptions, devices, type Page } from '@playwright/test';
import { textOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import type { Session } from './session.ts';

/** A browser, and the tab of it the steps are in. */
export interface InTab {
  s: Session;
  tab: Page;
}

type Prop = {
  /** How it is written in a sentence (the first) and other spellings. */
  names: string[];
  /** Only when the browser opens. */
  openOnly?: boolean;
  /** As a context option at open. */
  open?: (v: string) => BrowserContextOptions;
  /** Changed on an open browser. */
  set?: (at: InTab, v: string) => Promise<void>;
  help: string;
};

/** "375x812" (or "375 x 812", "375,812"): a screen size with two parts. */
function screenSize(v: string): { width: number; height: number } {
  const m = /^\s*(\d+)\s*[x×,]\s*(\d+)\s*$/i.exec(v);
  if (!m) throw new PbError('E_INPUT', `a screen size is width x height, like "375x812"; got "${v}"`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

function location(v: string): { latitude: number; longitude: number } {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v);
  if (!m)
    throw new PbError('E_INPUT', `a location is "latitude, longitude", like "33.45, -112.07"; got "${v}"`);
  return { latitude: Number(m[1]), longitude: Number(m[2]) };
}

const scheme = (v: string) => {
  const x = v.toLowerCase().replace(/\s+/g, '-');
  if (!['dark', 'light', 'no-preference'].includes(x))
    throw new PbError('E_INPUT', `a colour scheme is dark, light or no preference; got "${v}"`);
  return x as 'dark' | 'light' | 'no-preference';
};
const yes = (v: string) => /^(true|yes|on|1)$/i.test(v.trim());

function device(v: string): BrowserContextOptions {
  const name = Object.keys(devices).find((d) => d.toLowerCase() === v.trim().toLowerCase());
  if (!name)
    throw new PbError('E_NOT_FOUND', `no device named "${v}"`, {
      candidates: Object.keys(devices)
        .filter((d) => d.toLowerCase().includes(v.trim().toLowerCase().split(' ')[0]))
        .slice(0, 12),
    });
  const { defaultBrowserType: _b, ...opts } = devices[name];
  return opts;
}

export const BROWSER_PROPS: Prop[] = [
  {
    names: ['Screen size', 'Viewport', 'Window size'],
    open: (v) => ({ viewport: screenSize(v) }),
    set: ({ tab }, v) => tab.setViewportSize(screenSize(v)),
    help: 'width x height in pixels, like "375x812"',
  },
  {
    names: ['Colour scheme', 'Color scheme', 'Theme'],
    open: (v) => ({ colorScheme: scheme(v) }),
    set: ({ tab }, v) => tab.emulateMedia({ colorScheme: scheme(v) }),
    help: 'dark, light or no preference',
  },
  {
    names: ['Reduced motion'],
    open: (v) => ({ reducedMotion: yes(v) ? 'reduce' : 'no-preference' }),
    set: ({ tab }, v) => tab.emulateMedia({ reducedMotion: yes(v) ? 'reduce' : 'no-preference' }),
    help: 'true or false',
  },
  {
    names: ['Media'],
    set: ({ tab }, v) => tab.emulateMedia({ media: /print/i.test(v) ? 'print' : 'screen' }),
    help: 'screen or print',
  },
  {
    names: ['Location', 'Geolocation'],
    open: (v) => ({ geolocation: location(v), permissions: ['geolocation'] }),
    set: async ({ s }, v) => {
      await s.context.grantPermissions(['geolocation']);
      await s.context.setGeolocation(location(v));
    },
    help: '"latitude, longitude"',
  },
  {
    names: ['Offline'],
    open: (v) => ({ offline: yes(v) }),
    set: ({ s }, v) => s.context.setOffline(yes(v)),
    help: 'true or false',
  },
  { names: ['Device'], openOnly: true, open: device, help: 'a Playwright device name, like "iPhone 13"' },
  {
    names: ['Time zone', 'Timezone'],
    openOnly: true,
    open: (v) => ({ timezoneId: v }),
    help: 'like "Asia/Tokyo"',
  },
  { names: ['Language', 'Locale'], openOnly: true, open: (v) => ({ locale: v }), help: 'like "fr-FR"' },
  { names: ['User agent'], openOnly: true, open: (v) => ({ userAgent: v }), help: 'the user agent text' },
  {
    names: ['Scale', 'Device scale'],
    openOnly: true,
    open: (v) => ({ deviceScaleFactor: Number(v) }),
    help: 'like 2',
  },
  { names: ['Mobile'], openOnly: true, open: (v) => ({ isMobile: yes(v) }), help: 'true or false' },
  { names: ['Touch'], openOnly: true, open: (v) => ({ hasTouch: yes(v) }), help: 'true or false' },
];

function propNamed(name: string): Prop {
  const p = BROWSER_PROPS.find((x) => x.names.some((n) => n.toLowerCase() === name.trim().toLowerCase()));
  if (!p)
    throw new PbError('E_NOT_FOUND', `the browser has no property "${name}"`, {
      candidates: BROWSER_PROPS.map((x) => x.names[0]),
    });
  return p;
}

/** Context options for a browser being opened, from its properties (in the order given). */
export function openOptions(props: [string, string][]): BrowserContextOptions {
  let out: BrowserContextOptions = {};
  for (const [k, v] of props) {
    const p = propNamed(k);
    if (!p.open)
      throw new PbError('E_INPUT', `"${p.names[0]}" can't be given when a browser opens; set it after`);
    out = { ...out, ...p.open(v) };
  }
  return out;
}

/** Set a property of an open browser; one fixed at open is a clear error. */
export async function setBrowserProp(at: InTab, name: string, value: string): Promise<void> {
  const p = propNamed(name);
  if (p.openOnly || !p.set)
    throw new PbError('E_STATE', `"${p.names[0]}" is fixed when a browser opens and can't change now`, {
      possibleCause: `this may be because the browser is already open, and "${p.names[0]}" is set when one opens (open a new Browser with "${p.names[0]}" "${value}")`,
    });
  await p.set(at, value);
  at.s.props = { ...(at.s.props ?? {}), [p.names[0]]: value };
}

/** A property of an open browser as it stands: the size of its page, or what it was set to; undefined when nothing set it. */
export function getBrowserProp({ s, tab }: InTab, name: string): string | undefined {
  const own = propNamed(name).names[0];
  const size = own === 'Screen size' ? tab.viewportSize() : null;
  return size ? `${size.width}x${size.height}` : s.props?.[own];
}

// ---------- storage ----------

type Store = 'cookie' | 'local' | 'session';

async function site(page: Page, url?: string): Promise<string> {
  const u = url ?? page.url();
  if (!/^https?:/.test(u))
    throw new PbError('E_STATE', `cookies need a website; the current tab is at "${u}"`, {
      possibleCause:
        'this may be because the tab is on no website yet, and the step names none (set the Browser\'s "token" cookie for "https://example.com" to "abc")',
    });
  return u;
}

export async function setStored(
  { s, tab }: InTab,
  store: Store,
  key: string,
  value: unknown,
  url?: string,
): Promise<void> {
  const text = textOf(value);
  if (store === 'cookie') {
    await s.context.addCookies([{ name: key, value: text, url: await site(tab, url) }]);
    return;
  }
  await tab.evaluate(([st, k, v]) => (st === 'local' ? localStorage : sessionStorage).setItem(k, v), [
    store,
    key,
    text,
  ] as const);
}

export async function getStored(
  { s, tab }: InTab,
  store: Store,
  key: string,
  url?: string,
): Promise<string | undefined> {
  if (store === 'cookie') {
    const all = await s.context.cookies(await site(tab, url));
    return all.find((c) => c.name === key)?.value;
  }
  const v = await tab.evaluate(([st, k]) => (st === 'local' ? localStorage : sessionStorage).getItem(k), [
    store,
    key,
  ] as const);
  return v ?? undefined;
}

/** Clears one stored value, or with no name everything the store holds. */
export async function clearStored({ s, tab }: InTab, store: Store, key?: string): Promise<void> {
  if (store === 'cookie') {
    await s.context.clearCookies(key === undefined ? undefined : { name: key });
    return;
  }
  await tab.evaluate(
    ([st, k]) => {
      const kept = st === 'local' ? localStorage : sessionStorage;
      if (k === undefined) kept.clear();
      else kept.removeItem(k);
    },
    [store, key] as const,
  );
}

/** Everything stored, for {{$BROWSER.cookies.x}} and friends: the current site's cookies, the tab's storages. */
export async function storedFacts({ s, tab }: InTab): Promise<{
  cookies: Record<string, string>;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
}> {
  const url = tab.url();
  const cookies: Record<string, string> = {};
  if (/^https?:/.test(url))
    for (const c of await s.context.cookies(url).catch(() => [])) cookies[c.name] = c.value;
  const st = await tab
    .evaluate(() => {
      const dump = (x: Storage) => {
        const o: Record<string, string> = {};
        for (let i = 0; i < x.length; i++) {
          const k = x.key(i)!;
          o[k] = x.getItem(k) ?? '';
        }
        return o;
      };
      try {
        return { localStorage: dump(localStorage), sessionStorage: dump(sessionStorage) };
      } catch {
        return { localStorage: {}, sessionStorage: {} };
      }
    })
    .catch(() => ({ localStorage: {}, sessionStorage: {} }));
  return { cookies, ...st };
}
