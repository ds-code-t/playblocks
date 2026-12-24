// One rule for secret fields, used by the capture, the watch stream and the recorder.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { putDefinitions } from '../registry/index.ts';
import { isSecretField, SECRET_FIELD_DEFAULTS, secretFields } from './secret.ts';

type Field = Parameters<typeof isSecretField>[0];
const isSecret = (el: Field) => isSecretField(el, SECRET_FIELD_DEFAULTS);

// A field; `label` is the text of its <label>, `by` the text aria-labelledby points at.
const field = (attrs: Record<string, string>, id = '', o: { label?: string; by?: string } = {}) => ({
  nodeType: 1,
  id,
  getAttribute: (n: string) => (n === 'aria-labelledby' && o.by !== undefined ? 'lbl' : (attrs[n] ?? null)),
  labels: o.label !== undefined ? [{ textContent: o.label }] : [],
  ownerDocument: { getElementById: (x: string) => (x === 'lbl' ? { textContent: o.by ?? '' } : null) },
});

// Whole words, not substrings. Each row is [attributes, id, secret?].
const TABLE: [Record<string, string>, string, boolean][] = [
  [{ type: 'password' }, '', true],
  [{ autocomplete: 'one-time-code' }, '', true],
  [{}, 'otp', true],
  [{ autocomplete: 'cc-number' }, '', true],
  [{ autocomplete: 'cc-exp-month' }, '', true],
  [{ autocomplete: 'new-password' }, '', true],
  [{ autocomplete: 'new-password', role: 'combobox' }, '', false],
  [{ autocomplete: 'new-password', role: 'combobox', type: 'password' }, '', true],
  [{ name: 'pin' }, '', true],
  [{ 'aria-label': 'Verification code' }, '', true],
  [{ 'aria-label': 'Passcode' }, '', true],
  [{ name: 'api_token' }, '', true],
  [{ name: 'cvc' }, '', true],
  // The must-mask list.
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
  // A bare "code" is not enough, in a numeric field either.
  [{ inputmode: 'numeric', placeholder: 'Enter the code we sent' }, '', false],
];

// Everything that names the field, and words that only name something about a secret. Each row is
// [attributes, label text, labelledby text, secret?].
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

test('secret fields are named by their label, labelledby and title too, not by false friends', () => {
  for (const [attrs, label, by, want] of NAMED)
    assert.equal(isSecret(field(attrs, '', { label, by })), want, JSON.stringify({ attrs, label, by, want }));
});

test('secret fields are found by whole words, table-driven', () => {
  for (const [attrs, id, want] of TABLE)
    assert.equal(isSecret(field(attrs, id)), want, JSON.stringify({ attrs, id, want }));
  assert.equal(isSecret(null), false);
});

test('words of one source never run into the next; aria-labelledby inside a shadow root', () => {
  const f = (
    a: Record<string, string>,
    root?: { getElementById(id: string): { textContent: string } | null },
  ) => ({
    nodeType: 1,
    getAttribute: (n: string) => a[n] ?? null,
    ...(root ? { getRootNode: () => root } : {}),
  });
  // "otp" then "Type the code": a one-time code field, not "otp type".
  assert.equal(isSecret(f({ name: 'otp', placeholder: 'Type the code' })), true);
  assert.equal(isSecret(f({ name: 'pin', title: 'Name on the card' })), true);
  // Within one source the exclusions still hold.
  assert.equal(isSecret(f({ name: 'card_type' })), false);
  // A label in the same shadow root.
  const root = { getElementById: (id: string) => (id === 'l1' ? { textContent: 'Security code' } : null) };
  assert.equal(isSecret(f({ 'aria-labelledby': 'l1' }, root)), true);
});

test('a field that its style draws as dots holds a secret, whatever it is called', () => {
  const drawnAs = (dots: string, defs = SECRET_FIELD_DEFAULTS) => {
    const css = { getPropertyValue: (name: string) => (name === '-webkit-text-security' ? dots : '') };
    const ownerDocument = { getElementById: () => null, defaultView: { getComputedStyle: () => css } };
    return isSecretField({ ...field({ name: 'member' }), ownerDocument }, defs);
  };
  assert.deepEqual(
    ['disc', 'circle', 'square', 'none', ''].map((d) => drawnAs(d)),
    [true, true, true, false, false],
  );
  assert.equal(
    drawnAs(
      'disc',
      SECRET_FIELD_DEFAULTS.filter((d) => d.usual !== 'drawn as dots'),
    ),
    false,
  );
});

test('the definitions in force: the built-ins, less those switched off, and those the profiles add', () => {
  const f = (a: Record<string, string>) => ({
    nodeType: 1,
    id: a.id,
    getAttribute: (k: string) => a[k] ?? null,
  });
  const is = (a: Record<string, string>) => isSecretField(f(a), secretFields());
  const [pw, card, pin, plain] = [
    { type: 'password' },
    { autocomplete: 'cc-number' },
    { name: 'user_pin' },
    { name: 'city' },
  ];
  assert.deepEqual([pw, card, pin, plain].map(is), [true, true, true, false]);
  try {
    // One switched off: its fields are ordinary ones.
    putDefinitions([{ kind: 'secret field', key: 'named secret' }]);
    assert.deepEqual([pw, card, pin, plain].map(is), [true, true, false, false]);
    // Added: a project's own words and attributes.
    putDefinitions([
      { kind: 'secret field', key: 'policy', parts: { words: ['policy ref'] } },
      { kind: 'secret field', key: 'marked', parts: { attribute: { 'data-sensitive': '^yes$' } } },
    ]);
    assert.equal(is({ name: 'policyRef' }), true);
    assert.equal(is({ 'data-sensitive': 'yes' }), true);
    assert.equal(is({ 'data-sensitive': 'no' }), false);
  } finally {
    putDefinitions([]);
  }
  assert.equal(is({ name: 'policyRef' }), false);
});
