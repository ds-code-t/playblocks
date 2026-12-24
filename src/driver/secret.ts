// The one rule for which form fields hold secrets: passwords, card numbers and security codes, one-time
// codes, PINs, what a page shows as dots, and what a project's profiles add. The capture never shows their values, the watch stream
// writes [redacted], the recorder writes {{secret:value}}, and what a step types into one is a secret
// before its first letter is sent. A script in the page cannot import: it is handed the rule's own text
// and the definitions in force.
import { ofProfiles, type ProfileDefinition } from '../registry/index.ts';

interface FieldLike {
  nodeType?: number;
  id?: string;
  getAttribute(name: string): string | null;
  /** A form field's <label> elements. */
  labels?: ArrayLike<{ textContent: string | null }> | null;
  ownerDocument?: {
    getElementById(id: string): { textContent: string | null } | null;
    /** How the field is drawn, where the reader knows: a page's source says nothing of it. */
    defaultView?: { getComputedStyle?(el: never): { getPropertyValue(name: string): string } | null } | null;
  } | null;
  getRootNode?(): unknown;
}

/**
 * A definition of which fields hold a secret, as blocks like element types: a reference to one of
 * PlayBlocks' built-in definitions ("do the usual"), or a project's own by input type, autocomplete
 * tokens, words in what names the field, or attributes (each a regular expression on the attribute's
 * value).
 */
export interface SecretFieldDef {
  usual?: 'password' | 'card' | 'one-time code' | 'named secret' | 'drawn as dots';
  /** What it counts as secret. */
  about?: string;
  /** A field it counts. */
  example?: string;
  type?: string;
  autocomplete?: string[];
  words?: string[];
  attribute?: Record<string, string>;
}

/** PlayBlocks' built-in definitions, in force unless a profile switches one off. */
export const SECRET_FIELD_DEFAULTS: SecretFieldDef[] = [
  {
    usual: 'password',
    about: 'A password field: an input of type password, or one the page names as a password.',
    example: 'The "Password" box of a sign-in form.',
  },
  {
    usual: 'card',
    about: 'A payment card field: the number, the expiry date or the security code.',
    example: 'The "Card number" box of a checkout.',
  },
  {
    usual: 'one-time code',
    about: 'A one-time code field, such as a code sent by text message.',
    example: 'The "Verification code" box after a sign-in.',
  },
  {
    usual: 'named secret',
    about: 'A field whose name, label or placeholder says it holds a secret: a token, an API key, a PIN.',
    example: 'The "API key" box of a settings page.',
  },
  {
    usual: 'drawn as dots',
    about:
      'A field whose style shows a dot for each letter typed (`-webkit-text-security`), as a password box does.',
    example: 'The "Member number" box of a kiosk that shows `••••`.',
  },
];

/** The definitions in force: PlayBlocks' own but for those a profile switches off, and those the profiles add. */
export const secretFields = ofProfiles(
  'secret field',
  (defs: readonly ProfileDefinition<SecretFieldDef>[]): readonly SecretFieldDef[] => {
    const off = new Set(defs.flatMap((d) => (d.parts ? [] : [d.key])));
    return [
      ...SECRET_FIELD_DEFAULTS.filter((d) => !off.has(d.usual!)),
      ...defs.flatMap((d) => (d.parts ? [d.parts] : [])),
    ];
  },
);

/**
 * Whether a field holds a secret by these definitions. Self-contained (no outer names), so a script in
 * the page can carry its text.
 */
export const isSecretField = (el: FieldLike | null | undefined, defs: readonly SecretFieldDef[]): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const attr = (n: string) => (el.getAttribute(n) || '').toLowerCase();
  const ac = attr('autocomplete');
  // Everything that names the field: its name, id, aria-label, placeholder and title, the text of its
  // <label>s and of what aria-labelledby points at.
  const texts = ['name', 'aria-label', 'placeholder', 'title'].map((n) => el.getAttribute(n) || '');
  for (const l of Array.from(el.labels || [])) texts.push(l.textContent || '');
  for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/))
    if (id)
      texts.push(
        (
          el.getRootNode?.() as { getElementById?: (i: string) => { textContent: string | null } | null }
        )?.getElementById?.(id)?.textContent ??
          el.ownerDocument?.getElementById(id)?.textContent ??
          '',
      );
  texts.push(el.id || '');
  // Whole words, split at non-letters, camelCase and letter-digit joins: otpCode, user_pin, password2
  // match, secretary does not. Each source on its own: a word never runs into the next source's first
  // word, so a name "otp" and a placeholder "Type the code" do not read as "otp type".
  const split = (s: string) =>
    s
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
      .replace(/([a-zA-Z])(?=\d)|(\d)(?=[a-zA-Z])/g, '$1$2 ');
  const wordsOf = (t: string) =>
    ` ${split(t)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .join(' ')} `;
  // A word that only names something about the secret is not one: secret santa, the security
  // question, an API key's name, a password hint.
  const hasWords = (list: string) => {
    const re = new RegExp(` (${list})(?! (?:name|label|hint|question|santa|type) ) `);
    return texts.some((t) => re.test(wordsOf(t)));
  };
  const SECRET_WORDS =
    'password|passwd|pwd|passcode|passphrase|otp|totp|hotp|mfa|2 fa|two fa|two factor|authenticator|pin|' +
    'cvv|cvc|csc|ssn|social security|security code|verification code|sms code|auth code|one time|' +
    'card number|card no|cc num|cc number|card expiry|security answer|api key|apikey|auth key|' +
    'api token|auth token|access token|refresh token|bearer|secret|credentials?';
  const esc = (w: string) =>
    w
      .toLowerCase()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, ' ');
  return defs.some((d) => {
    if (d.usual === 'password')
      // Ant Design asks for a new password on its drop-downs to keep the browser from filling them in:
      // what is chosen from a list is none.
      return (
        attr('type') === 'password' ||
        /\bcurrent-password\b/.test(ac) ||
        (/\bnew-password\b/.test(ac) && attr('role') !== 'combobox')
      );
    // The number, the security code and the expiry; not the card's type or the holder's name.
    if (d.usual === 'card') return /\bcc-(number|csc|exp[a-z-]*)\b/.test(ac);
    if (d.usual === 'one-time code') return /\bone-time-code\b/.test(ac);
    if (d.usual === 'named secret') return hasWords(SECRET_WORDS);
    if (d.usual === 'drawn as dots') {
      const css = el.ownerDocument?.defaultView?.getComputedStyle?.(el as never);
      return /^(disc|circle|square)$/.test(css?.getPropertyValue('-webkit-text-security') ?? '');
    }
    if (d.type && attr('type') === d.type.toLowerCase()) return true;
    if (d.autocomplete?.some((t) => ac.split(/\s+/).includes(t.toLowerCase()))) return true;
    if (d.words?.length && hasWords(d.words.map(esc).join('|'))) return true;
    return Object.entries(d.attribute ?? {}).some(([k, v]) =>
      new RegExp(v, 'i').test(el.getAttribute(k) || ''),
    );
  });
};
