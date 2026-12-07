// One rule for secret fields (round 8, R8-4), used by the capture, the watch stream and the recorder.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { isSecretField } from './secret.ts';

// A field; `label` is the text of its <label>, `by` the text aria-labelledby points at.
const field = (attrs: Record<string, string>, id = '', o: { label?: string; by?: string } = {}) => ({
  nodeType: 1,
  id,
  getAttribute: (n: string) => (n === 'aria-labelledby' && o.by !== undefined ? 'lbl' : (attrs[n] ?? null)),
  labels: o.label !== undefined ? [{ textContent: o.label }] : [],
  ownerDocument: { getElementById: (x: string) => (x === 'lbl' ? { textContent: o.by ?? '' } : null) },
});

// Round 9 (R9-1): whole words, not substrings. Each row is [attributes, id, secret?].
const TABLE: [Record<string, string>, string, boolean][] = [
  [{ type: 'password' }, '', true],
  [{ autocomplete: 'one-time-code' }, '', true],
  [{}, 'otp', true],
  [{ autocomplete: 'cc-number' }, '', true],
  [{ autocomplete: 'cc-exp-month' }, '', true],
  [{ autocomplete: 'new-password' }, '', true],
  [{ name: 'pin' }, '', true],
  [{ 'aria-label': 'Verification code' }, '', true],
  [{ 'aria-label': 'Passcode' }, '', true],
  [{ name: 'api_token' }, '', true],
  [{ name: 'cvc' }, '', true],
  // The R9-1 must-mask list.
  ...[
    'otp_code',
    'pin_code',
    'user_pin',
    'sms_otp',
    'mfa_code',
    'otpCode',
    'pinCode',
    'pwd',
    'passwd',
    'password_confirmation',
    'password2',
    'api_key',
    'apiKey',
    'auth_key',
    'credential',
    'card_expiry',
    'social_security_number',
    'security_answer',
    'client_secret',
    'twoFA',
    '2fa_code',
    'APIKey',
  ].map((name): [Record<string, string>, string, boolean] => [{ name }, '', true]),
  [{}, 'otpCode', true],
  [{ placeholder: 'One time code' }, '', true],
  [{ 'aria-label': 'SMS code' }, '', true],
  [{ 'aria-label': 'Security code' }, '', true],
  [{ 'aria-label': 'Card number' }, '', true],
  // Never secret: words that only contain a secret word, and numeric codes that are not codes.
  [{ name: 'search' }, 'q', false],
  [{ autocomplete: 'email' }, '', false],
  [{ inputmode: 'numeric', name: 'quantity' }, '', false],
  [{ 'aria-label': 'Postal code' }, '', false],
  [{ name: 'spinner' }, '', false],
  [{ name: 'secretary' }, '', false],
  [{ name: 'tokens' }, '', false],
  [{ name: 'boarding_pass' }, '', false],
  [{ inputmode: 'numeric', name: 'zip' }, '', false],
  [{ inputmode: 'numeric', 'aria-label': 'Zip code' }, '', false],
  [{ inputmode: 'numeric', name: 'promo_code' }, '', false],
  [{ name: 'compass' }, '', false],
  [{ name: 'shipping' }, '', false],
  [{ name: 'opinion' }, '', false],
  // The old numeric-and-"code" rule is gone (R9-1): a bare "code" is not enough.
  [{ inputmode: 'numeric', placeholder: 'Enter the code we sent' }, '', false],
];

// Round 10 (R10-1): everything that names the field, and words that only name something about a
// secret. Each row is [attributes, label text, labelledby text, secret?].
const NAMED: [Record<string, string>, string | undefined, string | undefined, boolean][] = [
  [{}, 'Verification code', undefined, true],
  [{}, 'API key', undefined, true],
  [{}, undefined, 'One-time code', true],
  [{ title: 'Password' }, undefined, undefined, true],
  [{}, 'Code from your authenticator app', undefined, true],
  [{ name: 'hotp' }, undefined, undefined, true],
  [{}, 'Email', undefined, false],
  [{}, undefined, 'Shipping address', false],
  [{ title: 'Your nickname' }, undefined, undefined, false],
  // False friends.
  [{ name: 'secret_santa' }, undefined, undefined, false],
  [{ name: 'secret_question' }, undefined, undefined, false],
  [{ name: 'api_key_name' }, undefined, undefined, false],
  [{ name: 'password_hint' }, undefined, undefined, false],
  [{}, 'Card type', undefined, false],
  [{ autocomplete: 'cc-type' }, undefined, undefined, false],
  [{ autocomplete: 'cc-name' }, undefined, undefined, false],
  [{ autocomplete: 'cc-csc' }, undefined, undefined, true],
  [{ autocomplete: 'cc-exp' }, undefined, undefined, true],
  // Left in clear on purpose: "pass" alone is a boarding pass as often as a password.
  [{ name: 'pass' }, undefined, undefined, false],
  // Masked on purpose: an Indian postal "PIN code" reads like a PIN (documented).
  [{ name: 'pin_code' }, undefined, undefined, true],
];

test('secret fields are named by their label, labelledby and title too, not by false friends (R10-1)', () => {
  for (const [attrs, label, by, want] of NAMED)
    assert.equal(
      isSecretField(field(attrs, '', { label, by })),
      want,
      JSON.stringify({ attrs, label, by, want }),
    );
});

test('secret fields are found by whole words, table-driven', () => {
  for (const [attrs, id, want] of TABLE)
    assert.equal(isSecretField(field(attrs, id)), want, JSON.stringify({ attrs, id, want }));
  assert.equal(isSecretField(null), false);
});

test('the capture and the overlay carry the same rule, word for word', () => {
  const squash = (s: string) => s.replace(/\s+/g, '').replace(/\(el:[^)]*\):boolean=>/, '(el):boolean=>');
  const canon = readFileSync(join(import.meta.dirname, 'secret.ts'), 'utf8');
  const body = (s: string) => {
    const m = /const isSecretField = [\s\S]*?re\.test\(wordsOf\(t\)\)\);/.exec(s);
    assert.ok(m, 'isSecretField not found');
    return squash(m[0]);
  };
  for (const f of [
    join(import.meta.dirname, 'capture.ts'),
    join(import.meta.dirname, '..', 'workbench', 'overlay.ts'),
  ])
    assert.equal(body(readFileSync(f, 'utf8')), body(canon), f);
});

test('R11: words of one source never run into the next; aria-labelledby inside a shadow root', () => {
  const f = (
    a: Record<string, string>,
    root?: { getElementById(id: string): { textContent: string } | null },
  ) => ({
    nodeType: 1,
    getAttribute: (n: string) => a[n] ?? null,
    ...(root ? { getRootNode: () => root } : {}),
  });
  // "otp" then "Type the code": a one-time code field, not "otp type".
  assert.equal(isSecretField(f({ name: 'otp', placeholder: 'Type the code' })), true);
  assert.equal(isSecretField(f({ name: 'pin', title: 'Name on the card' })), true);
  // Within one source the exclusions still hold.
  assert.equal(isSecretField(f({ name: 'card_type' })), false);
  // A label in the same shadow root.
  const root = { getElementById: (id: string) => (id === 'l1' ? { textContent: 'Security code' } : null) };
  assert.equal(isSecretField(f({ 'aria-labelledby': 'l1' }, root)), true);
});

test('secret-looking fields by definitions (G120): the built-ins referenced, removed, replaced or added to', async () => {
  const { isSecretFieldBy, SECRET_FIELD_DEFAULTS } = await import('./secret.ts');
  const f = (a: Record<string, string>) => ({
    nodeType: 1,
    id: a.id,
    getAttribute: (k: string) => a[k] ?? null,
  });
  const pw = f({ type: 'password' });
  const card = f({ autocomplete: 'cc-number' });
  const pin = f({ name: 'user_pin' });
  const plain = f({ name: 'city' });
  // The defaults are today's rule.
  for (const x of [pw, card, pin]) assert.equal(isSecretFieldBy(x, SECRET_FIELD_DEFAULTS), true);
  assert.equal(isSecretFieldBy(plain, SECRET_FIELD_DEFAULTS), false);
  // Removed: only passwords.
  assert.equal(isSecretFieldBy(card, [{ usual: 'password' }]), false);
  // Added: a project's own words and attributes.
  assert.equal(isSecretFieldBy(f({ name: 'policyRef' }), [{ words: ['policy ref'] }]), true);
  assert.equal(
    isSecretFieldBy(f({ 'data-sensitive': 'yes' }), [{ attribute: { 'data-sensitive': '^yes$' } }]),
    true,
  );
  assert.equal(isSecretFieldBy(plain, []), false);
});
