// The one rule for which form fields hold secrets (round 8, R8-4): passwords, card numbers and
// security codes, one-time codes, PINs. The capture never shows their values, the watch stream
// writes [redacted], the recorder writes {{secret:value}}. In-page code cannot import, so the
// capture and the overlay carry this same function's text; src/driver/secret.test.ts checks they
// match it exactly.
export interface FieldLike {
  nodeType?: number;
  id?: string;
  getAttribute(name: string): string | null;
}

export const isSecretField = (el: FieldLike | null | undefined): boolean => {
  if (!el || el.nodeType !== 1) return false;
  const attr = (n: string) => (el.getAttribute(n) || '').toLowerCase();
  if (attr('type') === 'password') return true;
  if (/\b(cc-[a-z-]+|one-time-code|current-password|new-password)\b/.test(attr('autocomplete'))) return true;
  // Whole words only (round 9, R9-1): name, id, label and placeholder split at non-letters,
  // camelCase and letter-digit joins, so otpCode, user_pin and password2 match, secretary does not.
  const raw = ['name', 'aria-label', 'placeholder'].map((n) => el.getAttribute(n) || '');
  const split = (s: string) =>
    s
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
      .replace(/([a-zA-Z])(?=\d)|(\d)(?=[a-zA-Z])/g, '$1$2 ');
  const words = ` ${split([...raw, el.id || ''].join(' '))
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .join(' ')} `;
  const list =
    'password|passwd|pwd|passcode|passphrase|otp|totp|mfa|2 fa|two fa|two factor|pin|cvv|cvc|csc|ssn|social security|' +
    'security code|verification code|sms code|auth code|one time|card number|card no|cc num|cc number|' +
    'card expiry|security answer|api key|apikey|auth key|api token|auth token|access token|' +
    'refresh token|bearer|secret|credentials?';
  return new RegExp(` (${list}) `).test(words);
};
