// Money: an amount with its currency's sign or code ($12.50, 12.50 USD). Each spelling is a variant
// of money, as colour has hex and rgb: a sign's variant says which currency its sign stands for
// (`$` stands for itself until the locale, or a project's or a profile's own `dollar-sign`, says).
// Amounts in two different currencies are never compared (no rates are guessed); dollars and cents
// are its units.
import {
  lineOf,
  localeNow,
  madeOf,
  NO_LOCALE,
  notComparable,
  valueTypeDef,
  type ValueTypeDef,
  valueTypeNames,
} from '../valuetypes.ts';
import { amountText, DIGITS, numberOr } from './number.ts';

interface Money {
  n: number;
  cur?: string;
}

const SIGNS: [name: string, sign: string, currency: string][] = [
  // A sign the locale does not name ($, ¥) stands only for itself.
  ['dollar-sign', '$', '$'],
  ['euro-sign', '€', 'EUR'],
  ['pound-sign', '£', 'GBP'],
  ['yen-sign', '¥', '¥'],
];
const CODE = '(?<code>USD|EUR|GBP|JPY|CAD|AUD|CHF|CNY|INR|MXN)';
// A space may part the thousands, as in French (`1 234,50 €`), where the money says where its amount
// ends: before the sign, code or word; or after it, by its decimals or as the last thing there is.
const SPACED = String.raw`\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?!\d)`;
const BEFORE = `(?<amount>${SPACED}(?:[.,]\\d+)?|${DIGITS})`;
const AFTER = `(?<amount>${SPACED}(?:[.,]\\d+|\\s*$)|${DIGITS})`;

/**
 * The currency a sign stands for now: the sign's variant, or a variant of it in force (a project's
 * `cad-dollar`, of `dollar-sign`, with `currency: CAD`); the most specific one says.
 */
function currencyOf(sign: string): string {
  const [name, , fallback] = SIGNS.find(([, s]) => s === sign)!;
  let best: { d: number; cur: string } | undefined;
  for (const t of valueTypeNames()) {
    const cur = valueTypeDef(t)?.currency;
    const d = cur ? lineOf(t).findIndex((x) => x.name === name) : -1;
    if (cur && d >= 0 && (!best || d > best.d)) best = { d, cur };
  }
  return best?.cur ?? localeNow().currencySigns?.[sign] ?? fallback;
}

/** The currency of an amount that names none: the first the locale says a sign for, else what `$` stands for. */
const ownCurrency = (): string => Object.values(localeNow().currencySigns ?? {})[0] ?? currencyOf('$');

const read = (g: Record<string, string | undefined>, text: string) => {
  const minus = g.minus === '-' || g.lead === '-' || (!!g.bare && /^\s*-/.test(text));
  const n = numberOr(g.bare ? text.replace(/^\s*[+-]/, '') : g.amount?.replace(/\s/g, ''));
  const unit = g.bare ?? g.unit;
  const size = (minus ? -1 : 1) * (unit && /^c/i.test(unit) ? 0.01 : 1);
  // A bare number says no currency: it is an amount of whichever it is compared with.
  const cur = g.sign
    ? currencyOf(g.sign)
    : g.code
      ? g.code.toUpperCase()
      : g.unit
        ? currencyOf('$')
        : undefined;
  return madeOf(n, (x) => ({ n: x * size, ...(cur ? { cur } : {}) }));
};

const amountOf = (x: Money) => amountText(Math.abs(x.n).toFixed(2));
const minusOf = (x: Money) => (x.n < 0 ? '-' : '');
/** The sign a currency is written with, when a sign stands for it. */
const signOf = (cur: string): string | undefined => SIGNS.find(([, sign]) => currencyOf(sign) === cur)?.[1];

/** Money with its currency's sign, else its code; an amount that names no currency is in `own`. */
const written = (own: () => string) => (p: unknown) => {
  const x = p as Money;
  const cur = x.cur ?? own();
  const sign = signOf(cur);
  return sign ? `${minusOf(x)}${sign}${amountOf(x)}` : `${minusOf(x)}${amountOf(x)} ${cur}`;
};

/** Two currencies: a sign that stands only for itself ($ with no locale) is none to tell apart from one. */
function namedBoth(a: string, b: string, done: string): void {
  const bare = [a, b].find((c) => !/^[A-Z]{3}$/.test(c));
  if (bare)
    throw notComparable(
      `${bare} and ${bare === a ? b : a} cannot be ${done}: nothing says which currency ${bare} is`,
      localeNow().decimalMark
        ? `this may be because the project's locale names no currency for ${bare}: the currencySigns setting says it (currencySigns: { '€': 'EUR', '${bare}': '${bare === '$' ? 'USD' : 'JPY'}' })`
        : NO_LOCALE,
    );
}

/** With its sign, in front (`$12.50`) or behind (`12,50 €`); one between two amounts belongs to the one it touches. */
const signed = (sign: string) => [
  new RegExp(`(?<![\\d.,])(?<minus>[+-]?)\\s?(?<sign>${sign})\\s?(?<lead>[+-]?)${AFTER}`),
  new RegExp(`(?<![\\d.,])(?<minus>[+-]?)${BEFORE}\\s?(?<sign>${sign})(?![+-]?\\d)`),
];
const AMOUNT_CODE = new RegExp(`(?<![\\d.,])(?<minus>[+-]?)${BEFORE}\\s?${CODE}\\b`, 'i');
const CODE_AMOUNT = new RegExp(`\\b${CODE}\\s?(?<minus>[+-]?)${AFTER}`, 'i');
const IN_UNITS = new RegExp(`(?<![\\d.,])(?<minus>[+-]?)${BEFORE}\\s*(?<unit>dollars?|cents?)\\b`, 'i');

export const MONEYS: ValueTypeDef[] = [
  {
    name: 'money',
    tags: ['orderable'],
    about:
      'An amount of money with its currency sign or code, in front or behind ($12.50, 12,50 €, 12.50 EUR); a bare number is in the main unit. Two currencies are never compared.',
    writings: [...signed('[$€£¥]'), AMOUNT_CODE, CODE_AMOUNT, IN_UNITS],
    read,
    members: {
      amount: {
        kind: 'number',
        about: 'how much, in the main unit',
        from: (p) => (p as Money).n,
        example: `ensure "EUR 40" money's amount is 40`,
      },
      currency: {
        kind: 'text',
        about: "its currency's code, or its sign when nothing says which currency that is",
        example: `ensure "EUR 40" money's currency is "EUR"`,
        from: (p) => (p as Money).cur,
      },
    },
    write: written(ownCurrency),
    adds: {
      money: (p, amount, sign) => {
        const [x, y] = [p as Money, amount as Money];
        if (x.cur && y.cur && x.cur !== y.cur) {
          namedBoth(x.cur, y.cur, 'added');
          throw notComparable(
            `${x.cur} and ${y.cur} are not added: no rate between two currencies is guessed`,
          );
        }
        const cur = x.cur ?? y.cur;
        return { n: Number((x.n + sign * y.n).toPrecision(15)), ...(cur ? { cur } : {}) };
      },
      // So many more of the currency it is in.
      number: (p, amount, sign) => {
        const x = p as Money;
        return { ...x, n: Number((x.n + sign * Number(amount)).toPrecision(15)) };
      },
    },
    diff: (a, b) => {
      const [x, y] = [a as Money, b as Money];
      if (x.cur && y.cur && x.cur !== y.cur) {
        namedBoth(x.cur, y.cur, 'compared');
        return undefined;
      }
      return x.n - y.n;
    },
    tolerance: 0,
    near: { fraction: 0.05 },
    units: { dollar: 1, cent: 0.01 },
    unit: 'dollar',
    reads: {
      '$12.50': '$12.50',
      '-$3': '-$3.00',
      '40 EUR': '€40.00',
      '1.234,50 €': '€1234.50',
      '1 234,50 €': '€1234.50',
      '50 cents': '$0.50',
    },
    refuses: { free: 'money', '12 items': 'money' },
    generate: () => `$${amountText((Math.random() * 500).toFixed(2))}`,
  },
  // Each spelling of money is a variant: read by money, written its own way.
  ...SIGNS.map(
    ([name, sign, cur]): ValueTypeDef => ({
      name,
      of: 'money',
      about:
        cur === sign
          ? `Money written with ${sign}, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own ${name} with a currency).`
          : `Money written with ${sign}, which stands for ${cur} unless a project or profile says otherwise (its own ${name} with another currency).`,
      writings: signed(`\\${sign}`),
      read,
      ...(cur === sign ? {} : { currency: cur }),
      // Another currency keeps its own writing: no rate is guessed.
      write: (p) => {
        const x = p as Money;
        if (x.cur && x.cur !== currencyOf(sign)) return `${minusOf(x)}${amountOf(x)} ${x.cur}`;
        return `${minusOf(x)}${sign}${amountOf(x)}`;
      },
      reads: { [`${sign}12.5`]: `${sign}12.50`, [`12.5 ${sign}`]: `${sign}12.50`, '40 CHF': '40.00 CHF' },
      refuses: { free: 'money' },
    }),
  ),
  {
    name: 'amount-code',
    of: 'money',
    about: 'Money written as the amount, then its currency code (12.50 EUR).',
    writings: [AMOUNT_CODE],
    read,
    write: (p) => `${minusOf(p as Money)}${amountOf(p as Money)} ${(p as Money).cur ?? ownCurrency()}`,
    reads: { '40 EUR': '40.00 EUR', 'EUR 40': '40.00 EUR' },
    refuses: { free: 'money' },
  },
  {
    name: 'code-amount',
    of: 'money',
    about: 'Money written as its currency code, then the amount (EUR 12.50).',
    writings: [CODE_AMOUNT],
    read,
    write: (p) => `${(p as Money).cur ?? ownCurrency()} ${minusOf(p as Money)}${amountOf(p as Money)}`,
    reads: { 'EUR 40': 'EUR 40.00', '€40': 'EUR 40.00' },
    refuses: { free: 'money' },
  },
  ...(['dollar', 'cent'] as const).map(
    (u): ValueTypeDef => ({
      name: u,
      of: 'money',
      about: `Money in ${u}s: a bare number is that many.`,
      unit: u,
      write: written(() => currencyOf('$')),
      reads: { '200': u === 'cent' ? '$2.00' : '$200.00' },
      refuses: { free: 'money' },
    }),
  ),
];
