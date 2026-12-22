// Text and what is written in one: an email address, a web address, a path, a phone number, a UUID,
// and a pattern and a key, which are written as text too.
import { pathKind, pathProblem } from '../../paths/kinds.ts';
import { pick, refused, type ValueTypeDef } from '../valuetypes.ts';

const digitsOf = (phone: string) => phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');

export const TEXTS: ValueTypeDef[] = [
  {
    name: 'text',
    tags: ['sized'],
    plainText: true,
    about: 'Text, as it is written: any value read as its text.',
    writings: [/[\s\S]*/],
    read: (_g, t) => t,
    reads: { 'Ada Lovelace': 'Ada Lovelace', '02134': '02134' },
    refuses: {},
  },
  {
    name: 'lowercase',
    of: 'text',
    plainText: true,
    about: 'Text in lowercase: any text read as it is written in small letters.',
    writings: [/[^\p{Lu}]*/u],
    write: (p) => String(p).toLowerCase(),
    compared: (p) => String(p).toLowerCase(),
    reads: { 'A-1': 'a-1', ada: 'ada' },
    refuses: {},
  },
  {
    name: 'uppercase',
    of: 'text',
    plainText: true,
    about: 'Text in uppercase: any text read as it is written in capitals.',
    writings: [/[^\p{Ll}]*/u],
    write: (p) => String(p).toUpperCase(),
    compared: (p) => String(p).toUpperCase(),
    reads: { 'a-1': 'A-1', ADA: 'ADA' },
    refuses: {},
  },
  {
    name: 'content',
    of: 'text',
    plainText: true,
    about: 'Everything a thing holds as text: the words on it, else what is typed or chosen in it.',
    writings: [/[\s\S]*/],
    read: (_g, t) => t,
    reads: { 'Ada Lovelace': 'Ada Lovelace' },
    refuses: {},
  },
  {
    name: 'email',
    of: 'text',
    about: 'An email address; two are the same when only the case of the domain differs.',
    writings: [
      String.raw`(?<user>[A-Za-z0-9._%+-]+)@(?<domain>[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})`,
    ],
    members: {
      user: {
        kind: 'text',
        about: 'what stands before the @',
        example: `ensure "ada@example.com" email's user is "ada"`,
      },
      domain: {
        kind: 'text',
        about: 'what stands after the @',
        example: `ensure "ada@example.com" email's domain is "example.com"`,
      },
    },
    compared: (p) => String(p).replace(/@.*$/, (d) => d.toLowerCase()),
    reads: { 'ada@example.com': 'ada@example.com' },
    refuses: { 'ada at example.com': 'email', 'ada@example': 'email' },
    generate: () => `user${Math.floor(Math.random() * 1e6)}@example.com`,
  },
  {
    name: 'url',
    of: 'text',
    about: 'A web address.',
    writings: [
      String.raw`(?<scheme>https?)://(?<host>[^\s"'<>/?#]+)(?<path>/[^\s"'<>?#]*)?(?:\?(?<query>[^\s"'<>#]*))?(?:#[^\s"'<>]*)?(?<![.,;:!?)])`,
    ],
    members: {
      scheme: {
        kind: 'text',
        about: 'http or https',
        example: `ensure "https://example.com/help" url's scheme is "https"`,
      },
      host: {
        kind: 'text',
        about: 'the site, with its port when one is written',
        example: `ensure "https://example.com/help" url's host is "example.com"`,
      },
      path: {
        kind: 'text',
        about: 'what stands after the site',
        example: `ensure "https://example.com/help" url's path is "/help"`,
      },
      query: {
        kind: 'text',
        about: 'what stands after the question mark',
        example: `ensure "https://example.com/?page=2" url's query is "page=2"`,
      },
    },
    reads: { 'https://example.com/help': 'https://example.com/help' },
    refuses: { 'example.com/help': 'url' },
    generate: () => `https://example.com/${pick(['help', 'orders', 'account', 'cart'])}`,
  },
  {
    name: 'path',
    of: 'text',
    about:
      'A file or folder path: relative with "/" (uploads/report.pdf, the same on every OS, from the project folder), or absolute on one OS (C:\\Users\\dan\\report.pdf on Windows, /home/dan/report.pdf on Linux and Mac). Steps check it for the machine they run on.',
    writings: [
      String.raw`(?<![\w:/\\.])(?:(?:[A-Za-z]:[\\/]|\\\\|~/|\.{1,2}/|/)(?:[\w.()&%+@-]+[\\/])*[\w.()&%+@-]*[\w%+@-][\\/]?|(?:[\w.()&%+@-]+[\\/])+[\w()&%+@-]+\.[A-Za-z][A-Za-z0-9]{0,7})(?![\w/\\])`,
    ],
    read: (_g, t) => {
      const kind = pathKind(t);
      const why = pathProblem(t, kind === 'windows' || kind === 'unc' ? 'windows' : 'linux');
      return why ? refused(why) : t;
    },
    members: {
      kind: {
        kind: 'text',
        about: 'whose path it is: windows, unc, posix, home or relative',
        example: `ensure "uploads/report.pdf" path's kind is "relative"`,
        from: (p) => pathKind(String(p)),
      },
      folder: {
        kind: 'text',
        about: 'the folder it is in',
        example: `ensure "uploads/report.pdf" path's folder is "uploads"`,
        from: (p) => /^(.*?)[\\/]+[^\\/]*[\\/]*$/.exec(String(p))?.[1] || undefined,
      },
      name: {
        kind: 'text',
        about: 'the file or folder itself',
        example: `ensure "uploads/report.pdf" path's name is "report.pdf"`,
        from: (p) => /([^\\/]*)[\\/]*$/.exec(String(p))?.[1],
      },
      extension: {
        kind: 'text',
        about: 'what stands after the last dot of the name',
        example: `ensure "uploads/report.pdf" path's extension is "pdf"`,
        from: (p) => /[^\\/]\.([^\\/.]+)$/.exec(String(p))?.[1],
      },
    },
    reads: {
      'uploads/report.pdf': 'uploads/report.pdf',
      'C:\\Users\\dan\\report.pdf': 'C:\\Users\\dan\\report.pdf',
      '/home/dan/report.pdf': '/home/dan/report.pdf',
      '~/Downloads/r&d.csv': '~/Downloads/r&d.csv',
    },
    refuses: { 'C:\\x\\CON.txt': 'path', report: 'path' },
    generate: () =>
      `uploads/${pick(['report', 'invoice', 'photo', 'notes'])}.${pick(['pdf', 'png', 'csv', 'txt'])}`,
  },
  {
    name: 'phone',
    of: 'text',
    about:
      'A US phone number (ten digits; area code and exchange do not start with 0 or 1), compared by its digits.',
    writings: [String.raw`(?<![\d(])(?:\+1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)`],
    read: (_g, t) =>
      /^[2-9]\d{2}[2-9]/.test(digitsOf(t)) ? t : refused('no area code or exchange starts with 0 or 1'),
    members: {
      'area-code': {
        kind: 'text',
        about: 'its first three digits',
        example: `ensure "(602) 555-0143" phone's area-code is "602"`,
        from: (p) => digitsOf(String(p)).slice(0, 3),
      },
      exchange: {
        kind: 'text',
        about: 'the three digits after them',
        example: `ensure "(602) 555-0143" phone's exchange is "555"`,
        from: (p) => digitsOf(String(p)).slice(3, 6),
      },
      line: {
        kind: 'text',
        about: 'its last four digits',
        from: (p) => digitsOf(String(p)).slice(6),
        example: `ensure "(602) 555-0143" phone's line is "0143"`,
      },
    },
    compared: (p) => digitsOf(String(p)),
    reads: { '(602) 555-0143': '(602) 555-0143', '+1 602 555 0143': '+1 602 555 0143' },
    refuses: { '(102) 555-0143': 'phone', '555-0143': 'phone' },
    generate: () =>
      `(${pick(['602', '480', '212', '415', '312'])}) 555-${String(Math.floor(Math.random() * 9000) + 1000)}`,
  },
  {
    name: 'uuid',
    of: 'text',
    about: 'A UUID: 32 hex digits in five groups; their case does not count.',
    writings: [String.raw`\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b`],
    compared: (p) => String(p).toLowerCase(),
    reads: { '123e4567-e89b-12d3-a456-426614174000': '123e4567-e89b-12d3-a456-426614174000' },
    refuses: { '123e4567': 'uuid' },
    generate: () => crypto.randomUUID(),
  },
];

/** What is written as text and means something else: a pattern, and the name a value is kept under. */
export const PATTERNS: ValueTypeDef[] = [
  {
    name: 'regex',
    about: 'A pattern: a regular expression.',
    writings: [/[\s\S]+/],
    read: (_g, t) => {
      try {
        return new RegExp(t);
      } catch (e) {
        return refused((e as Error).message);
      }
    },
    takes: (v) => (v instanceof RegExp ? v : undefined),
    compared: (p) => String(p),
    reads: { 'R-\\d+': 'R-\\d+' },
    refuses: { '(': 'regex' },
  },
  {
    name: 'key',
    about: 'The key a value is saved under: a plain name, with no dot, bracket or brace.',
    writings: [String.raw`[^.[\]{}]+`],
    read: (_g, t) => t.trim(),
    // Kept as a name and no text, so `it` and `them` pass over it (the template module's).
    hands: true,
    tags: ['view', 'metadata'],
    reads: { 'order total': 'order total' },
    refuses: { 'order.total': 'key' },
  },
];
