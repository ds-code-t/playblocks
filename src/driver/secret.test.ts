// One rule for secret fields (round 8, R8-4), used by the capture, the watch stream and the recorder.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { isSecretField } from './secret.ts';

const field = (attrs: Record<string, string>, id = '') => ({
  nodeType: 1,
  id,
  getAttribute: (n: string) => attrs[n] ?? null,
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

test('secret fields are found by whole words, table-driven', () => {
  for (const [attrs, id, want] of TABLE)
    assert.equal(isSecretField(field(attrs, id)), want, JSON.stringify({ attrs, id, want }));
  assert.equal(isSecretField(null), false);
});

test('the capture and the overlay carry the same rule, word for word', () => {
  const squash = (s: string) => s.replace(/\s+/g, '').replace(/\(el:[^)]*\):boolean=>/, '(el):boolean=>');
  const canon = readFileSync(join(import.meta.dirname, 'secret.ts'), 'utf8');
  const body = (s: string) => {
    const m = /const isSecretField = [\s\S]*?\.test\(words\);/.exec(s);
    assert.ok(m, 'isSecretField not found');
    return squash(m[0]);
  };
  for (const f of [
    join(import.meta.dirname, 'capture.ts'),
    join(import.meta.dirname, '..', 'workbench', 'overlay.ts'),
  ])
    assert.equal(body(readFileSync(f, 'utf8')), body(canon), f);
});
