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

test('passwords, card fields, one-time codes and PINs are secret; ordinary fields are not', () => {
  for (const [attrs, id] of [
    [{ type: 'password' }, ''],
    [{ autocomplete: 'one-time-code' }, ''],
    [{}, 'otp'],
    [{ autocomplete: 'cc-number' }, ''],
    [{ autocomplete: 'cc-exp-month' }, ''],
    [{ autocomplete: 'new-password' }, ''],
    [{ name: 'pin' }, ''],
    [{ 'aria-label': 'Verification code' }, ''],
    [{ 'aria-label': 'Passcode' }, ''],
    [{ inputmode: 'numeric', placeholder: 'Enter the code we sent' }, ''],
    [{ name: 'api_token' }, ''],
    [{ name: 'cvc' }, ''],
  ] as [Record<string, string>, string][])
    assert.equal(isSecretField(field(attrs, id)), true, JSON.stringify({ attrs, id }));
  for (const [attrs, id] of [
    [{ name: 'search' }, 'q'],
    [{ autocomplete: 'email' }, ''],
    [{ inputmode: 'numeric', name: 'quantity' }, ''],
    [{ 'aria-label': 'Postal code' }, ''],
    [{ name: 'spinner' }, ''],
  ] as [Record<string, string>, string][])
    assert.equal(isSecretField(field(attrs, id)), false, JSON.stringify({ attrs, id }));
  assert.equal(isSecretField(null), false);
});

test('the capture and the overlay carry the same rule, word for word', () => {
  const squash = (s: string) => s.replace(/\s+/g, '').replace(/\(el:[^)]*\):boolean=>/, '(el):boolean=>');
  const canon = readFileSync(join(import.meta.dirname, 'secret.ts'), 'utf8');
  const body = (s: string) => {
    const m = /const isSecretField = [\s\S]*?\/code\/i\.test\(hint\);/.exec(s);
    assert.ok(m, 'isSecretField not found');
    return squash(m[0]);
  };
  for (const f of [
    join(import.meta.dirname, 'capture.ts'),
    join(import.meta.dirname, '..', 'workbench', 'overlay.ts'),
  ])
    assert.equal(body(readFileSync(f, 'utf8')), body(canon), f);
});
