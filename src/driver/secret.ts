// The one rule for which form fields hold secrets (round 8, R8-4): passwords, card numbers and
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
  // Card number, security code and expiry; not the card's type or the holder's name (round 10).
  const ac = attr('autocomplete');
  if (/\b(cc-(number|csc|exp[a-z-]*)|one-time-code|current-password|new-password)\b/.test(ac)) return true;
  // Whole words (round 9, R9-1) of everything that names the field (round 10, R10-1): its name, id,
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
  // Each source on its own (R11-1): a word never runs into the next source's first word, so a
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
  // question, an API key's name, a password hint (round 10).
  const re = new RegExp(` (${list})(?! (?:name|label|hint|question|santa|type) ) `);
  return [...texts, el.id || ''].some((t) => re.test(wordsOf(t)));
};
