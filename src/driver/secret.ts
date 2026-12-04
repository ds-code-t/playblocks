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
  const hint = [attr('name'), el.id || '', attr('aria-label'), attr('placeholder')].join(' ');
  if (
    /pass(word|code|phrase)?\b|secret|token|card.?(number|no\b)|cc.?num|\bcvv|\bcvc|\bssn\b|security.?code|\botp\b|one.?time|verification.?code|\bpin\b/i.test(
      hint,
    )
  )
    return true;
  return attr('inputmode') === 'numeric' && /code/i.test(hint);
};
