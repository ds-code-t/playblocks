// US ZIP codes and street addresses, checked against the list of codes, their states and their places.
import { pick, refused, type ValueTypeDef } from '../valuetypes.ts';
import { US_CITY_NAMES, US_ZIP_CITIES } from '../uscities.ts';
import { US_ZIP_BITS } from '../uszips.ts';

const STREETS = [
  'Main St',
  'Oak Ave',
  'Maple Dr',
  'Cedar Ln',
  'Washington St',
  'Lake Rd',
  'Hill St',
  'Park Ave',
];
const CITIES: Record<string, string> = {
  AZ: 'Phoenix',
  NY: 'New York',
  CA: 'Sacramento',
  TX: 'Austin',
  WA: 'Seattle',
  IL: 'Chicago',
  FL: 'Miami',
  CO: 'Denver',
  MA: 'Boston',
  GA: 'Atlanta',
  OR: 'Portland',
  OH: 'Columbus',
};
/** A ZIP code that exists, in the state given (the Census list, read by its prefix). */
function zipIn(state: string): string {
  const ranges = ZIP3.filter((r) => r[2] === state);
  for (let tries = 0; tries < 2000; tries++) {
    const [a, b] = pick(ranges);
    const n = (a + Math.floor(Math.random() * (b - a + 1))) * 100 + Math.floor(Math.random() * 100);
    const z = String(n).padStart(5, '0');
    if (zipExists(z)) return z;
  }
  return '85003';
}

let zipBits: Uint8Array | undefined;
/** Does a five-digit US ZIP code exist (the Census ZIP Code Tabulation Areas)? */
export function zipExists(zip: string): boolean {
  const m = /^(\d{5})(?:-\d{4})?$/.exec(zip.trim());
  if (!m) return false;
  zipBits ??= Uint8Array.from(atob(US_ZIP_BITS), (c) => c.charCodeAt(0));
  const n = Number(m[1]);
  return (zipBits[n >> 3] & (1 << (n & 7))) !== 0;
}

/**
 * The state (or territory) a ZIP code's first three digits are given to by the US Postal Service:
 * ranges of prefixes, the few exceptions listed first. Military codes (AA, AE, AP) are included.
 */
const ZIP3: [number, number, string][] = [
  [5, 5, 'NY'],
  [6, 7, 'PR'],
  [8, 8, 'VI'],
  [9, 9, 'PR'],
  [10, 27, 'MA'],
  [28, 29, 'RI'],
  [30, 38, 'NH'],
  [39, 49, 'ME'],
  [50, 54, 'VT'],
  [55, 55, 'MA'],
  [56, 59, 'VT'],
  [60, 69, 'CT'],
  [70, 89, 'NJ'],
  [90, 99, 'AE'],
  [100, 149, 'NY'],
  [150, 196, 'PA'],
  [197, 199, 'DE'],
  [200, 200, 'DC'],
  [201, 201, 'VA'],
  [202, 205, 'DC'],
  [206, 219, 'MD'],
  [220, 246, 'VA'],
  [247, 268, 'WV'],
  [270, 289, 'NC'],
  [290, 299, 'SC'],
  [300, 319, 'GA'],
  [320, 339, 'FL'],
  [340, 340, 'AA'],
  [341, 349, 'FL'],
  [350, 369, 'AL'],
  [370, 385, 'TN'],
  [386, 397, 'MS'],
  [398, 399, 'GA'],
  [400, 427, 'KY'],
  [430, 459, 'OH'],
  [460, 479, 'IN'],
  [480, 499, 'MI'],
  [500, 528, 'IA'],
  [530, 549, 'WI'],
  [550, 567, 'MN'],
  [569, 569, 'DC'],
  [570, 577, 'SD'],
  [580, 588, 'ND'],
  [590, 599, 'MT'],
  [600, 629, 'IL'],
  [630, 658, 'MO'],
  [660, 679, 'KS'],
  [680, 693, 'NE'],
  [700, 714, 'LA'],
  [716, 729, 'AR'],
  [730, 732, 'OK'],
  [733, 733, 'TX'],
  [734, 749, 'OK'],
  [750, 799, 'TX'],
  [800, 816, 'CO'],
  [820, 831, 'WY'],
  [832, 838, 'ID'],
  [840, 847, 'UT'],
  [850, 865, 'AZ'],
  [870, 884, 'NM'],
  [885, 885, 'TX'],
  [889, 898, 'NV'],
  [900, 961, 'CA'],
  [962, 966, 'AP'],
  [967, 968, 'HI'],
  [969, 969, 'GU'],
  [970, 979, 'OR'],
  [980, 994, 'WA'],
  [995, 999, 'AK'],
];
export function zipState(zip: string): string | undefined {
  const n = Number(zip.trim().slice(0, 3));
  return ZIP3.find(([a, b]) => n >= a && n <= b)?.[2];
}

const STATES = new Set(ZIP3.map((r) => r[2]));
const STATE_NAMES: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  'district of columbia': 'DC',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
  'puerto rico': 'PR',
  guam: 'GU',
  'virgin islands': 'VI',
};
const stateCode = (s: string) => {
  const t = s.trim().replace(/\.$/, '');
  return /^[A-Za-z]{2}$/.test(t) ? t.toUpperCase() : STATE_NAMES[t.toLowerCase()];
};

let zipCities: Map<number, string> | undefined;
let prefixCities: Map<number, Set<string>> | undefined;
/** A place name as compared: case, dots and apostrophes aside, St, Ft and Mt spelt out. */
function placeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/-/g, ' ')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bft\b/g, 'fort')
    .replace(/\bmt\b/g, 'mount')
    .replace(/\s+/g, ' ')
    .trim();
}
function cities(): Map<number, string> {
  if (zipCities) return zipCities;
  const names = US_CITY_NAMES.split('|');
  zipCities = new Map();
  prefixCities = new Map();
  let zip = 0;
  for (const e of US_ZIP_CITIES.split(',')) {
    const [gap, i] = e.split('.');
    zip += Number.parseInt(gap, 36);
    const name = names[Number.parseInt(i, 36)];
    zipCities.set(zip, name);
    const p = Math.floor(zip / 100);
    const set = prefixCities.get(p) ?? new Set<string>();
    set.add(placeKey(name));
    prefixCities.set(p, set);
  }
  return zipCities;
}
/** The place a US ZIP code belongs to (GeoNames), or undefined when the list does not have it. */
function zipCity(zip: string): string | undefined {
  const m = /^(\d{5})(?:-\d{4})?$/.exec(zip.trim());
  return m ? cities().get(Number(m[1])) : undefined;
}
/**
 * Does a city name fit a ZIP code? It is the code's place, or the place of another code with the
 * same first three digits (the same mail area: a neighbourhood's own name is often accepted there).
 * A code the list does not have fits any city.
 */
function cityFitsZip(city: string, zip: string): boolean {
  const own = zipCity(zip);
  if (own === undefined) return true;
  const key = placeKey(city);
  if (key === placeKey(own)) return true;
  return prefixCities?.get(Math.floor(Number(zip.trim().slice(0, 5)) / 100))?.has(key) ?? false;
}

/** Why an address holds no real place, or undefined: its ZIP code exists, is in its state, and fits its city. */
function wrongPlace(m: Record<string, string>): string | undefined {
  const st = stateCode(m.state);
  if (!st || !STATES.has(st)) return `${m.state} is no US state`;
  if (!zipExists(m.zip)) return `${m.zip} is no ZIP code`;
  if (zipState(m.zip) !== st) return `${m.zip} is in ${zipState(m.zip)}, not ${st}`;
  if (m.city && !cityFitsZip(m.city, m.zip)) return `${m.zip} is ${zipCity(m.zip)}, not ${m.city}`;
  return undefined;
}

/** An address's parts, read from its end: number, street, city, state, ZIP code. */
function partsOf(text: string): Record<string, string> {
  const m =
    /^\s*(\d{1,6})\s+(.+?),\s*(?:(.+?),\s*)?([A-Za-z][A-Za-z .]*?)\s*,?\s+(\d{5}(?:-\d{4})?)\s*$/.exec(text);
  if (!m) return {};
  return {
    number: m[1],
    street: m[2],
    ...(m[3] ? { city: m[3] } : {}),
    state: stateCode(m[4]) ?? m[4],
    zip: m[5],
  };
}

const STATE_WORD = `(?:[A-Z]{2}|${Object.keys(STATE_NAMES)
  .map((n) => n.replace(/(^|\s)\w/g, (c) => c.toUpperCase()).replace(/ /g, '\\s'))
  .join('|')})`;

const ADDRESS_MEMBERS: ValueTypeDef['members'] = Object.fromEntries(
  [
    ['number', 'its house number', '200'],
    ['street', 'its street', 'W Washington St'],
    ['city', 'its city', 'Phoenix'],
    ['state', "its state's two letters", 'AZ'],
    ['zip', 'its ZIP code', '85003'],
  ].map(([k, about, is]) => [
    k,
    {
      kind: 'text',
      about,
      example: `ensure "200 W Washington St, Phoenix, AZ 85003" address's ${k} is "${is}"`,
      from: (p: unknown) => partsOf(String(p))[k],
    },
  ]),
);

export const ADDRESSES: ValueTypeDef[] = [
  {
    name: 'zip-code',
    of: 'text',
    about: 'A US ZIP code that exists (the US Census ZIP Code Tabulation Areas)',
    writings: [String.raw`\b(?<zip>\d{5})(?:-(?<plusFour>\d{4}))?\b`],
    read: (_g, t) => (zipExists(t) ? t : refused('no place has that ZIP code')),
    members: {
      zip: {
        kind: 'text',
        about: 'its first five digits',
        example: `ensure "10001-1234" zip-code's zip is "10001"`,
      },
      'plus-four': {
        kind: 'text',
        about: 'the four digits after the dash, when it has them',
        example: `ensure "10001-1234" zip-code's plus-four is "1234"`,
      },
      state: {
        kind: 'text',
        about: 'the state it is in, by its two letters',
        example: `ensure "10001" zip-code's state is "NY"`,
        from: (p) => zipState(String(p)),
      },
    },
    reads: { '85004': '85004', '10001-1234': '10001-1234' },
    refuses: { '00000': 'zip-code', '8500': 'zip-code' },
    generate: () => zipIn(pick(Object.keys(CITIES))),
  },
  {
    name: 'loose-address',
    of: 'text',
    about: 'Anything that looks like a US street address with a five-digit code; nothing is checked',
    writings: [/\b\d{1,6}\s+[^\n,]+(?:,\s*[^\n,]+){1,3}?,?\s+\d{5}(?:-\d{4})?\b/i],
    members: ADDRESS_MEMBERS,
    reads: { '12 Nowhere Rd, Springfield 99999': '12 Nowhere Rd, Springfield 99999' },
    refuses: { 'Main St': 'loose-address' },
  },
  {
    name: 'address',
    of: 'loose-address',
    about:
      "A US street address whose ZIP code exists (the US Census list), belongs to the state it names, and fits the city it names (GeoNames: the code's place or another in its mail area)",
    writings: [
      String.raw`\b\d{1,6}\s+[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*(?:[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*)?[A-Za-z][A-Za-z .'-]*,\s*${STATE_WORD}\s+\d{5}(?:-\d{4})?\b`,
    ],
    narrows: (p) => {
      const m = partsOf(String(p));
      return m.zip ? wrongPlace(m) : 'it does not name a street, a state and a ZIP code';
    },
    reads: {
      '200 W Washington St, Phoenix, AZ 85003': '200 W Washington St, Phoenix, AZ 85003',
    },
    refuses: {
      '1 Main St, Albany, AZ 12207': 'address',
      '12 Nowhere Rd, Springfield 99999': 'address',
      'Main St': 'loose-address',
    },
    generate: () => {
      const st = pick(Object.keys(CITIES));
      const zip = zipIn(st);
      return `${1 + Math.floor(Math.random() * 9000)} ${pick(STREETS)}, ${zipCity(zip) ?? CITIES[st]}, ${st} ${zip}`;
    },
  },
];
