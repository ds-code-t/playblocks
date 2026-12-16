// The one rule for which form fields hold secrets: passwords, card numbers and
// security codes, one-time codes, PINs. The capture never shows their values, the watch stream
// writes [redacted], the recorder writes {{secret:value}}. In-page code cannot import, so the
// capture and the overlay carry this same function's text; src/driver/secret.test.ts checks they
// match it exactly.
export interface FieldLike {
  nodeType?: number;
  id?: string;
  getAttribute(name: string): string | null;
  /** A form field's <label> elements. */
  labels?: ArrayLike<{ textContent: string | null }> | null;
  ownerDocument?: { getElementById(id: string): { textContent: string | null } | null } | null;
  getRootNode?(): unknown;
}

export const isSecretField = (el: FieldLike | null | undefined): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const attr = (n: string) => (el.getAttribute(n) || '').toLowerCase();
  if (attr('type') === 'password') return true;
  // Card number, security code and expiry; not the card's type or the holder's name.
  const ac = attr('autocomplete');
  if (/\b(cc-(number|csc|exp[a-z-]*)|one-time-code|current-password|new-password)\b/.test(ac)) return true;
  // Whole words of everything that names the field: its name, id,
  // aria-label, placeholder and title, the text of its <label>s and of what aria-labelledby points at.
  // Split at non-letters, camelCase and letter-digit joins: otpCode, user_pin, password2 match,
  // secretary does not.
  const texts = ['name', 'aria-label', 'placeholder', 'title'].map((n) => el.getAttribute(n) || '');
  for (const l of Array.from(el.labels || [])) texts.push((l as any).textContent || '');
  for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/))
    if (id)
      texts.push(
        (el.getRootNode?.() as any)?.getElementById?.(id)?.textContent ??
          el.ownerDocument?.getElementById(id)?.textContent ??
          '',
      );
  const split = (s: string) =>
    s
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
      .replace(/([a-zA-Z])(?=\d)|(\d)(?=[a-zA-Z])/g, '$1$2 ');
  // Each source on its own: a word never runs into the next source's first word, so a
  // name "otp" and a placeholder "Type the code" do not read as "otp type".
  const wordsOf = (t: string) =>
    ` ${split(t)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .join(' ')} `;
  const list =
    'password|passwd|pwd|passcode|passphrase|otp|totp|hotp|mfa|2 fa|two fa|two factor|authenticator|pin|' +
    'cvv|cvc|csc|ssn|social security|security code|verification code|sms code|auth code|one time|' +
    'card number|card no|cc num|cc number|card expiry|security answer|api key|apikey|auth key|' +
    'api token|auth token|access token|refresh token|bearer|secret|credentials?';
  // A word that only names something about the secret is not one: secret santa, the security
  // question, an API key's name, a password hint.
  const re = new RegExp(` (${list})(?! (?:name|label|hint|question|santa|type) ) `);
  return [...texts, el.id || ''].some((t) => re.test(wordsOf(t)));
};

/**
 * A definition of which fields count as secret-looking, as blocks like
 * element types: a reference to one of PlayBlocks' built-in definitions ("do the usual"), or a
 * project's own by input type, autocomplete tokens, words in what names the field, or attributes
 * (each a regular expression on the attribute's value).
 */
export interface SecretFieldDef {
  usual?: 'password' | 'card' | 'one-time code' | 'named secret';
  /** What it counts as secret. */
  about?: string;
  /** A field it counts. */
  example?: string;
  type?: string;
  autocomplete?: string[];
  words?: string[];
  attribute?: Record<string, string>;
  /** With off: the definition of this name (the usual one, or another profile's) is switched off. */
  replaces?: string;
  off?: boolean;
}

/** A secret-field definition's name: the one it switches off, the usual one it names, or what it looks for. */
export function secretFieldKey(d: SecretFieldDef): string {
  if (d.replaces) return d.replaces;
  if (d.usual) return d.usual;
  return (
    [
      d.type && `type ${d.type}`,
      d.words?.length && `words ${d.words.join(', ')}`,
      d.autocomplete?.length && `autocomplete ${d.autocomplete.join(', ')}`,
    ]
      .filter(Boolean)
      .join('; ') || 'a field rule'
  );
}

/** PlayBlocks' built-in definitions, referenced by default (together they are isSecretField's rule). */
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
];

/**
 * Whether a field is secret-looking by these definitions. Self-contained (no outer names), so
 * in-page code can carry its text.
 */
export const isSecretFieldBy = (el: FieldLike | null | undefined, defs: SecretFieldDef[]): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const attr = (n: string) => (el.getAttribute(n) || '').toLowerCase();
  const ac = attr('autocomplete');
  const texts = ['name', 'aria-label', 'placeholder', 'title'].map((n) => el.getAttribute(n) || '');
  for (const l of Array.from(el.labels || []))
    texts.push((l as { textContent: string | null }).textContent || '');
  for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/))
    if (id)
      texts.push(
        ((
          el.getRootNode?.() as { getElementById?: (i: string) => { textContent: string | null } | null }
        )?.getElementById?.(id)?.textContent ??
          el.ownerDocument?.getElementById(id)?.textContent ??
          '') as string,
      );
  texts.push(el.id || '');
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
      return attr('type') === 'password' || /\b(current-password|new-password)\b/.test(ac);
    if (d.usual === 'card') return /\bcc-(number|csc|exp[a-z-]*)\b/.test(ac);
    if (d.usual === 'one-time code') return /\bone-time-code\b/.test(ac);
    if (d.usual === 'named secret') return hasWords(SECRET_WORDS);
    if (d.type && attr('type') === d.type.toLowerCase()) return true;
    if (d.autocomplete?.some((t) => ac.split(/\s+/).includes(t.toLowerCase()))) return true;
    if (d.words?.length && hasWords(d.words.map(esc).join('|'))) return true;
    if (
      d.attribute &&
      Object.entries(d.attribute).some(([k, v]) => new RegExp(v, 'i').test(el.getAttribute(k) || ''))
    )
      return true;
    return false;
  });
};
