// Numbers: digits with a sign, a decimal mark and thousands groups as written. The one place a
// number is read from text; every other type that holds an amount (money, sizes, lengths) reads its
// digits here.
import {
  localeNow,
  NO_LOCALE,
  notComparable,
  refused,
  ROUNDING,
  unsettled,
  type ValueTypeDef,
} from '../valuetypes.ts';

/** The digits of a number in a writing, its marks either way round, with no sign. */
export const DIGITS = String.raw`(?:(?:\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+)(?:[.,]\d+)?|[.,]\d+)`;

/** The value of digits: `lost` where they are more than a number holds, so it is not the one written. */
interface Digits {
  n: number;
  lost?: true;
}

/** Whether a number is not the one its digits say: it holds some 16 of them, whole or behind the decimal mark. */
function losesDigits(whole: string, part: string, n: number): boolean {
  const said = `${whole}${part}`.replace(/^0+/, '').replace(/0+$/, '');
  if (said.length <= 15) return false;
  // Written to as many digits as were said (100 is the most a number is written to).
  const held = Math.abs(n).toPrecision(Math.min(said.length, 100));
  return held.replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '') !== said;
}

/** The value of a text by one decimal mark (none: the text holds no decimal), or undefined when it is not written so. */
function byMark(text: string, mark: '.' | ',' | undefined): Digits | undefined {
  const m = /^([+-]?)([\d.,]*\d[\d.,]*)([eE][+-]?\d+)?$/.exec(text);
  if (!m) return undefined;
  const [, sign, body, power = ''] = m;
  const halves = mark ? body.split(mark) : [body];
  if (halves.length > 2) return undefined;
  const [whole, part = ''] = halves;
  if (!/^\d*$/.test(part)) return undefined;
  const group = ['.', ','].filter((g) => g !== mark && whole.includes(g));
  if (group.length > 1) return undefined;
  // A group of thousands is three digits, after one to three in front that begin with no zero.
  if (group.length && !new RegExp(`^[1-9]\\d{0,2}(?:\\${group[0]}\\d{3})+$`).test(whole)) return undefined;
  const digits = whole.replace(/[.,]/g, '') || '0';
  const n = Number(`${sign}${digits}.${part || '0'}${power}`);
  if (!Number.isFinite(n)) return undefined;
  const lost = !power && losesDigits(digits, part, n);
  return { n, ...(lost ? { lost } : {}) };
}

/**
 * Every number a text can be, by one rule: with both marks (1,234.50 or 1.234,50) the last is the
 * decimal mark; one mark written more than once groups thousands (1,234,567); one mark once is the
 * decimal mark (1,5 or 2.25), unless exactly three digits follow it (1,234), which reads either way
 * and so gives two numbers where the locale gives no decimal mark.
 */
function numbersOf(text: string): Digits[] {
  const t = text.trim();
  const marks = t.replace(/[^.,]/g, '');
  if (!marks) return [byMark(t, undefined)].filter((n) => n !== undefined);
  // Only a number with a mark in it asks the locale.
  const mark = localeNow().decimalMark;
  if (mark) return [byMark(t, mark)].filter((n) => n !== undefined);
  const last = marks.at(-1) as '.' | ',';
  const both = marks.includes('.') && marks.includes(',');
  if (both) return [byMark(t, last)].filter((n) => n !== undefined);
  if (marks.length > 1) return [byMark(t, undefined)].filter((n) => n !== undefined);
  // 1,234 or 1.234: a thousands group or a decimal.
  const either = /^[+-]?[1-9]\d{0,2}[.,]\d{3}$/.test(t);
  return [byMark(t, last), ...(either ? [byMark(t, undefined)] : [])].filter((n) => n !== undefined);
}

/** The number a text is written as, or why it is none, or which one cannot be told. */
export function numberOr(text: string | undefined) {
  const all = numbersOf(text ?? '');
  if (!all.length) return refused('its digits are not a number');
  if (all.length > 1)
    return unsettled(
      `it could be ${all
        .map((x) => x.n)
        .sort((a, b) => b - a)
        .join(' or ')}`,
      NO_LOCALE,
      all.map((x) => x.n),
    );
  const { n, lost } = all[0];
  if (!lost) return n;
  // The one written is a little above or below: far from another number, that is no matter.
  const off = 3 * ROUNDING * Math.max(1, Math.abs(n));
  return unsettled(
    'it has more digits than a number holds, so another one would read as the same',
    'this may be because it is the name of something (an order, an account) written in digits: compare it as text, in quotes and with no type after it',
    [n, n - off, n + off],
  );
}

/**
 * An amount as a value is written with: its decimal mark is the locale's, so what is written reads
 * back as it is. With no locale, three digits after the mark could be thousands, so a zero follows them.
 */
export function amountText(plain: string): string {
  if (!plain.includes('.')) return plain;
  const mark = localeNow().decimalMark;
  if (mark) return plain.replace('.', mark);
  return /^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(plain) ? `${plain}0` : plain;
}

/** A number with no rounding noise from arithmetic (0.1 + 0.2 is 0.3). */
const tidied = (n: number): number => (Number.isInteger(n) ? n : Number(n.toPrecision(15)));

/** A number as text, with no rounding noise from arithmetic. */
export const numberText = (n: number): string => String(Number(n.toPrecision(15)));

/** A number with the point a program writes it with. */
const POINTED = /^\s*[+-]?\d*\.\d+(?:e[+-]?\d+)?\s*$/i;

/**
 * A number as a program writes it (`1.5`, what a browser says its number field holds), as a person of the
 * locale in force writes it (`1,5`), its digits as they are. Any other text, and with no locale, as it is.
 */
export function pointedNumber(text: string): string {
  const mark = localeNow().decimalMark;
  return mark && POINTED.test(text) ? text.replace('.', mark) : text;
}

/** A number as a person types it: with the decimal mark of the locale, where one is in force. */
export const numberTyped = (n: number): string => pointedNumber(String(tidied(n)));

/** Two numbers added: a whole one of more digits than a number holds would be another than the one meant. */
function added(a: number, b: number): number {
  const sum = a + b;
  if (Number.isInteger(sum) && !Number.isSafeInteger(sum))
    throw notComparable(
      `what comes of ${numberTyped(a)} and ${numberTyped(b)} has more digits than a number holds`,
      'this may be because one of them is the name of something (an order, an account) written in digits',
    );
  return tidied(sum);
}

export const NUMBERS: ValueTypeDef[] = [
  {
    name: 'number',
    tags: ['orderable'],
    about:
      'A number: digits, with a sign, a decimal mark and thousands groups as written (1,234.50 or 1.234,50); 1,234 alone reads only where the locale gives the decimal mark. The whole value is the number: "12 items" and "$40" are none.',
    // In a text it stands on its own: no part of a date, a phone number, a code or a version.
    writings: [String.raw`(?<!\w|\w[-.,/:])[+-]?${DIGITS}(?:[eE][+-]?\d+)?(?!\w|[-.,/:]\w)`],
    read: (_g, t) => numberOr(t),
    takes: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined),
    reads: { '42': '42', '-3.5': '-3.5', '1,234.50': '1234.5', '1.234,50': '1234.5' },
    refuses: { '12 items': 'number', $40: 'number', '1,234': 'number' },
    generate: () => amountText(String(Math.round(Math.random() * 100000) / 100)),
    adds: { number: (p, amount, sign) => added(Number(p), sign * Number(amount)) },
    tolerance: 0,
    near: { fraction: 0.05 },
  },
  {
    name: 'integer',
    of: 'number',
    about: 'A whole number.',
    narrows: (p) => (Number.isInteger(p) ? undefined : 'it is not whole'),
    reads: { '7': '7', '-12': '-12', '1,000,000': '1000000' },
    refuses: { '2.5': 'integer', x: 'number' },
    generate: () => String(Math.floor(Math.random() * 2000) - 1000),
  },
];
