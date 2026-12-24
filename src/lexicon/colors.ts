// Colours as values: read from any CSS form (hex, rgb(), hsl(), oklch() and the like, a CSS name), compared by how
// different they look (CIEDE2000 on the CIE Lab of sRGB, with transparency on top), and written
// back as hex, rgb(), hsl() or the nearest CSS colour name. Plain functions and data (principle 21).

/** A colour: red, green and blue from 0 to 255, and how opaque from 0 (clear) to 1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** The CSS colour names (CSS Color Module Level 4), each with its hex value. */
const NAMES_PACKED =
  'aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 ' +
  'blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 ' +
  'chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b ' +
  'darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b ' +
  'darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a ' +
  'darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 ' +
  'darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff ' +
  'firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 ' +
  'goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 ' +
  'indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 ' +
  'lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 ' +
  'lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa ' +
  'lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 ' +
  'linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 ' +
  'mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc ' +
  'mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead ' +
  'navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 ' +
  'palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 ' +
  'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 ' +
  'rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 ' +
  'seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 ' +
  'snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 ' +
  'turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32';

/** Every CSS colour name with its colour; `transparent` is clear black. */
export const COLOR_NAMES: ReadonlyMap<string, Rgba> = (() => {
  const m = new Map<string, Rgba>();
  const t = NAMES_PACKED.split(' ');
  for (let k = 0; k < t.length; k += 2) m.set(t[k], hexRgba(t[k + 1])!);
  m.set('transparent', { r: 0, g: 0, b: 0, a: 0 });
  return m;
})();

function hexRgba(h: string): Rgba | undefined {
  const s = h.replace(/^#/, '');
  if (!/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return undefined;
  const full = s.length <= 4 ? [...s].map((c) => c + c).join('') : s;
  const n = (k: number) => Number.parseInt(full.slice(k, k + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? round(n(6) / 255, 3) : 1 };
}

const round = (x: number, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** One channel of rgb(): a number from 0 to 255, or a percent. */
function channel(t: string): number | undefined {
  const m = /^([+-]?\d*\.?\d+)(%?)$/.exec(t);
  if (!m) return undefined;
  return clamp(m[2] ? (Number(m[1]) * 255) / 100 : Number(m[1]), 0, 255);
}

/** Opacity: a number from 0 to 1, or a percent. */
function alpha(t: string | undefined): number | undefined {
  if (t === undefined) return 1;
  const m = /^([+-]?\d*\.?\d+)(%?)$/.exec(t);
  return m ? clamp(m[2] ? Number(m[1]) / 100 : Number(m[1]), 0, 1) : undefined;
}

/** The arguments of rgb() or hsl(): commas, or spaces with an optional `/ alpha`. */
function args(inner: string): string[] | undefined {
  const t = inner.trim();
  if (t.includes(',')) return t.split(',').map((x) => x.trim());
  const [main, a] = t.split('/').map((x) => x.trim());
  const parts = main.split(/\s+/).filter(Boolean);
  return a !== undefined ? [...parts, a] : parts;
}

function hslRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** The three numbers of a colour, in whichever space. */
type Three = [number, number, number];
const times = (m: Three[], [x, y, z]: Three): Three => m.map(([p, q, r]) => p * x + q * y + r * z) as Three;
/** Light as sRGB writes it, and back. What sRGB has no colour for is less than none of a part, or more than all. */
const bright = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const lightOf = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromXyz = (c: Three): Three =>
  times(
    [
      [3.2409699, -1.5373832, -0.4986108],
      [-0.9692436, 1.8759675, 0.0415551],
      [0.0556301, -0.203977, 1.0569715],
    ],
    c,
  );
const fromXyz50 = (c: Three): Three =>
  fromXyz(
    times(
      [
        [0.9554735, -0.0230985, 0.0632593],
        [-0.0283697, 1.0099955, 0.0210414],
        [0.012314, -0.0205077, 1.3303659],
      ],
      c,
    ),
  );
const fromOklab = ([l, a, b]: Three): Three =>
  times(
    [
      [4.0767417, -3.3077116, 0.2309699],
      [-1.268438, 2.6097574, -0.3413194],
      [-0.0041961, -0.7034186, 1.7076147],
    ],
    times(
      [
        [1, 0.3963378, 0.2158038],
        [1, -0.1055613, -0.0638542],
        [1, -0.0894842, -1.2914855],
      ],
      [l, a, b],
    ).map((v) => v ** 3) as Three,
  );
const fromLab = ([l, a, b]: Three): Three => {
  const y = (l + 16) / 116;
  const back = (f: number) => (f ** 3 > 216 / 24389 ? f ** 3 : (116 * f - 16) / (24389 / 27));
  return fromXyz50([0.9642956 * back(y + a / 500), back(y), 0.8251046 * back(y - b / 200)]);
};
/** A colour told by how much of it there is and which way it leans, as the two axes it lies on. */
const leaning = ([l, c, h]: Three): Three => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];
/**
 * The colour spaces a browser writes a colour in beside `rgb()`: what a hundred percent is of each of its three
 * numbers, and what makes them the light of sRGB. One that is not here is read as no colour.
 */
const SPACES: Record<string, { whole: Three; light: (c: Three) => Three }> = {
  oklab: { whole: [1, 0.4, 0.4], light: fromOklab },
  oklch: { whole: [1, 0.4, 360], light: (c) => fromOklab(leaning(c)) },
  lab: { whole: [100, 125, 125], light: fromLab },
  lch: { whole: [100, 150, 360], light: (c) => fromLab(leaning(c)) },
  srgb: { whole: [1, 1, 1], light: (c) => c.map(lightOf) as Three },
  'srgb-linear': { whole: [1, 1, 1], light: (c) => c },
  'display-p3': {
    whole: [1, 1, 1],
    light: (c) =>
      times(
        [
          [1.2249402, -0.2249402, 0],
          [-0.042057, 1.042057, 0],
          [-0.0196376, -0.078636, 1.0982736],
        ],
        c.map(lightOf) as Three,
      ),
  },
  'xyz-d65': { whole: [1, 1, 1], light: fromXyz },
  'xyz-d50': { whole: [1, 1, 1], light: fromXyz50 },
};

/** A colour of one of those: `oklch(0.55 0.24 263 / 0.5)`, `color(srgb 0 0 0 / 0.4)`; `none` is nothing of a part. */
function spaceRgb(space: string, a: string[]): Rgba | undefined {
  const of = SPACES[space === 'xyz' ? 'xyz-d65' : space];
  const op = alpha(a[3] === 'none' ? '0' : a[3]);
  if (!of || a.length < 3 || a.length > 4 || op === undefined) return undefined;
  const parts = a.slice(0, 3).map((t, k) => {
    const m = /^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(%|deg)?$/.exec(t === 'none' ? '0' : t);
    return m ? (m[2] === '%' ? (Number(m[1]) * of.whole[k]) / 100 : Number(m[1])) : Number.NaN;
  }) as Three;
  if (parts.some(Number.isNaN)) return undefined;
  const [r, g, b] = of.light(parts).map((v) => clamp(bright(v) * 255, 0, 255));
  return { r, g, b, a: op };
}

/** A colour as a browser writes one that is no name and no hex: its function, with nothing nested in it. */
export const COLOR_WRITTEN = /(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^()]*\)/gi;

/** A colour from any CSS form, or undefined when the text is not one colour. */
export function parseColor(text: unknown): Rgba | undefined {
  if (typeof text !== 'string') return undefined;
  const t = text.trim().toLowerCase();
  if (t.startsWith('#')) return hexRgba(t);
  const named = COLOR_NAMES.get(t);
  if (named) return { ...named };
  const m = /^(rgb|hsl|oklch|oklab|lch|lab|color)a?\((.*)\)$/.exec(t);
  if (!m) return undefined;
  const a = args(m[2]);
  if (m[1] === 'color') return a && spaceRgb(a[0], a.slice(1));
  if (!a || a.length < 3 || a.length > 4) return undefined;
  if (m[1] !== 'rgb' && m[1] !== 'hsl') return spaceRgb(m[1], a);
  // `none` is nothing of a part.
  a.forEach((part, k) => {
    if (part === 'none') a[k] = m[1] === 'hsl' && k ? '0%' : '0';
  });
  const op = alpha(a[3]);
  if (op === undefined) return undefined;
  if (m[1] === 'rgb') {
    const [r, g, b] = a.slice(0, 3).map(channel);
    if (r === undefined || g === undefined || b === undefined) return undefined;
    return { r, g, b, a: op };
  }
  const h = /^([+-]?\d*\.?\d+)(deg)?$/.exec(a[0]);
  const s = /^(\d*\.?\d+)%$/.exec(a[1]);
  const l = /^(\d*\.?\d+)%$/.exec(a[2]);
  if (!h || !s || !l) return undefined;
  const [r, g, b] = hslRgb(
    ((Number(h[1]) % 360) + 360) % 360,
    clamp(Number(s[1]) / 100, 0, 1),
    clamp(Number(l[1]) / 100, 0, 1),
  );
  return { r, g, b, a: op };
}

const hex2 = (n: number) =>
  Math.round(clamp(n, 0, 255))
    .toString(16)
    .padStart(2, '0');

/** `#rrggbb`, or `#rrggbbaa` when it is not fully opaque. */
export function colorHex(c: Rgba): string {
  return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${c.a < 1 ? hex2(c.a * 255) : ''}`;
}

/** `rgb(r, g, b)`, or `rgba(r, g, b, a)` when it is not fully opaque: the form a browser reports. */
export function colorRgb(c: Rgba): string {
  const ch = [c.r, c.g, c.b].map((x) => Math.round(x)).join(', ');
  return c.a < 1 ? `rgba(${ch}, ${round(c.a, 3)})` : `rgb(${ch})`;
}

/** `hsl(h, s%, l%)`, or `hsla(…, a)` when it is not fully opaque. */
export function colorHsl(c: Rgba): string {
  const [r, g, b] = [c.r / 255, c.g / 255, c.b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h =
    d === 0
      ? 0
      : max === r
        ? 60 * (((g - b) / d + 6) % 6)
        : max === g
          ? 60 * ((b - r) / d + 2)
          : 60 * ((r - g) / d + 4);
  const body = `${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
  return c.a < 1 ? `hsla(${body}, ${round(c.a, 3)})` : `hsl(${body})`;
}

/** The CSS colour name that looks closest (fully clear is `transparent`). */
export function colorName(c: Rgba): string {
  if (c.a === 0) return 'transparent';
  let best = 'black';
  let bestD = Number.POSITIVE_INFINITY;
  for (const [name, n] of COLOR_NAMES) {
    if (name === 'transparent') continue;
    const d = deltaE2000(lab(c), lab(n));
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

/** CIE Lab (white `D65`) of an sRGB colour. */
function lab(c: Rgba): [number, number, number] {
  const [r, g, b] = [lightOf(c.r / 255), lightOf(c.g / 255), lightOf(c.b / 255)];
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const Z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** How different two Lab colours look (CIEDE2000): about 2.3 is just noticeable. */
function deltaE2000([L1, a1, b1]: [number, number, number], [L2, a2, b2]: [number, number, number]): number {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1;
  const ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  const hue = (b: number, a: number) => (b === 0 && a === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const hp1 = hue(b1, ap1);
  const hp2 = hue(b2, ap2);
  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) {
    dh = hp2 - hp1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2;
  const Cpm = (Cp1 + Cp2) / 2;
  let hm = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) > 180) hm += hm < 360 ? 360 : -360;
    hm /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cpm;
  const Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/**
 * How different two colours look: CIEDE2000 between them, or the difference in opacity (in
 * hundredths) when that is larger. Two fully clear colours are the same.
 */
export function colorDistance(x: Rgba, y: Rgba): number {
  if (x.a === 0 && y.a === 0) return 0;
  return Math.max(deltaE2000(lab(x), lab(y)), Math.abs(x.a - y.a) * 100);
}
