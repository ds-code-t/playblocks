// Colours, and the ways of writing one: each reads into the colour itself, so any is compared with
// any other and converted to it without going through text.
import {
  COLOR_NAMES,
  COLOR_WRITTEN,
  colorDistance,
  colorHex,
  colorHsl,
  colorName,
  colorRgb,
  parseColor,
  type Rgba,
} from '../colors.ts';
import { refused, type ValueTypeDef } from '../valuetypes.ts';

const HEX = String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b`;
const RGB = /rgba?\([^)]*\)/i;
const HSL = /hsla?\([^)]*\)/i;
/** Any of a browser's functions that write a colour, `rgb()` and `hsl()` among them. */
const WRITTEN = new RegExp(`\\b${COLOR_WRITTEN.source}`, 'i');
const NAME = new RegExp(
  `\\b(?:${[...COLOR_NAMES.keys()].sort((a, b) => b.length - a.length).join('|')})\\b`,
  'i',
);

const read = (_g: unknown, t: string) => parseColor(t) ?? refused('no colour is written so');
const channel = (k: 'r' | 'g' | 'b', what: string) => ({
  kind: 'integer',
  about: `how much ${what} is in it, from 0 to 255`,
  example: `ensure "white" color's ${what} is 255`,
  from: (p: unknown) => Math.round((p as Rgba)[k]),
});

export const COLORS: ValueTypeDef[] = [
  {
    name: 'color',
    about:
      'A colour: red, green and blue with transparency, written as hex, a function of CSS (rgb(), hsl(), oklch(), oklab(), lch(), lab(), color()) or a CSS colour name, and compared by how different it looks (a difference a person can just notice counts as the same).',
    writings: [HEX, WRITTEN, NAME],
    read,
    write: (p) => colorRgb(p as Rgba),
    members: {
      red: channel('r', 'red'),
      green: channel('g', 'green'),
      blue: channel('b', 'blue'),
      alpha: {
        kind: 'number',
        about: 'how opaque it is, from 0 (clear) to 1',
        example: `ensure "white" color's alpha is 1`,
        from: (p) => (p as Rgba).a,
      },
      hex: {
        kind: 'hex',
        about: 'it written as hex',
        example: `ensure "white" color's hex is "#ffffff"`,
        from: (p) => colorHex(p as Rgba),
      },
      name: {
        kind: 'color-name',
        about: 'the CSS colour name that looks closest',
        example: `ensure "#ff0000" color's name is "red"`,
        from: (p) => colorName(p as Rgba),
      },
    },
    distance: (a, b) => colorDistance(a as Rgba, b as Rgba),
    tolerance: 2.3,
    near: { by: 10 },
    reads: {
      '#d32f2f': 'rgb(211, 47, 47)',
      'rgb(0, 128, 0)': 'rgb(0, 128, 0)',
      rebeccapurple: 'rgb(102, 51, 153)',
      'oklch(1 0 0)': 'rgb(255, 255, 255)',
      'color(srgb 0 0 0 / 0.4)': 'rgba(0, 0, 0, 0.4)',
    },
    refuses: { reddish: 'color', 'rgb(1, 2)': 'color', 'lab(room 3)': 'color' },
    generate: () =>
      `#${Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0')}`,
  },
  {
    name: 'hex',
    of: 'color',
    about: 'A colour written as hex (#rrggbb, with two more digits when it is see-through).',
    writings: [HEX],
    read,
    write: (p) => colorHex(p as Rgba),
    reads: { '#ff0000': '#ff0000', 'rgba(0, 128, 0, 0.5)': '#00800080' },
    refuses: { reddish: 'color' },
  },
  {
    name: 'rgb',
    of: 'color',
    about: 'A colour written as rgb(), or rgba() when it is see-through: the form a browser reports.',
    writings: [RGB],
    read,
    write: (p) => colorRgb(p as Rgba),
    reads: { 'rgb(255, 0, 0)': 'rgb(255, 0, 0)', red: 'rgb(255, 0, 0)' },
    refuses: { reddish: 'color' },
  },
  {
    name: 'hsl',
    of: 'color',
    about: 'A colour written as hsl() (hue, saturation, lightness), or hsla() when it is see-through.',
    writings: [HSL],
    read,
    write: (p) => colorHsl(p as Rgba),
    reads: { 'hsl(0, 100%, 50%)': 'hsl(0, 100%, 50%)', red: 'hsl(0, 100%, 50%)' },
    refuses: { reddish: 'color' },
  },
  {
    name: 'color-name',
    of: 'color',
    about: 'A colour written as a CSS colour name; converting to it gives the name that looks closest.',
    writings: [NAME],
    read,
    write: (p) => colorName(p as Rgba),
    reads: { red: 'red', 'rgb(250, 2, 2)': 'red' },
    refuses: { reddish: 'color' },
  },
];
