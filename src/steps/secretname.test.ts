import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setProfileSecretFields } from '../driver/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { parseSentence } from './grammar.ts';
import { secretName, textsForSecrets, wasForSecret } from './secretname.ts';

const textsOf = (line: string) => textsForSecrets(parseSentence(line).actions);

test('a field is called by a secret where the one rule for fields says so, or one letter of it is wrong', () => {
  for (const name of [
    'Password',
    'New password',
    'PIN',
    'Card number',
    'API key',
    'Passwort',
    'Pasword',
    'password2',
  ])
    assert.ok(secretName(name), name);
  for (const name of ['Name', 'Password hint', 'Passport number', 'Pastures', 'Secretary', 'Pinned', ''])
    assert.ok(!secretName(name), name);
});

test('the texts a line gives to such a field, or says it holds, are known from the line', () => {
  const says: Record<string, string[]> = {
    'enter "hunter2" into the "Password" Textbox': ['hunter2'],
    'paste "hunter2" into the 2nd "Password" Textbox': ['hunter2'],
    'set the "Password" Textbox to "hunter2"': ['hunter2'],
    'set the "Password" Textbox value to "hunter2"': ['hunter2'],
    'in the "Login" Form, enter "Ada" into the "Name" Textbox, then enter "hunter2" into the "Password" Textbox':
      ['hunter2'],
    'in the "PIN" Textbox, enter "4711"': ['4711'],
    'click the "PIN" Textbox, then enter "4711", then press "Enter"': ['4711'],
    'if the "PIN" Textbox is visible, enter "4711" into it': ['4711'],
    'enter "hunter2" into the Textbox after the "Password" Label': ['hunter2'],
    'ensure the "Password" Textbox is "hunter2"': ['hunter2'],
    'ensure the "Password" Textbox value is "hunter2"': ['hunter2'],
    'under the hood, enter "hunter2" into the "Password" Textbox': ['hunter2'],
    'enter "Ada" into the "Name" Textbox': [],
    'click the "PIN" Textbox, then click the "Name" Textbox, then enter "Ada"': [],
    'click the "Forgot password" Button': [],
    'ensure the "Password" Text is "Choose a password"': [],
    'ensure the "Password" Textbox is visible': [],
  };
  for (const [line, texts] of Object.entries(says)) assert.deepEqual(textsOf(line), texts, line);
});

test('a definition a profile switches off is asked no more', () => {
  setProfileSecretFields([['named secret', undefined]]);
  assert.deepEqual(textsOf('enter "4711" into the "PIN" Textbox'), []);
  setProfileSecretFields([]);
});

test('a text whose field is not there was for a secret where a field it may have meant holds one', () => {
  const page = (...fields: string[]) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: fields.join(''),
    });
  const field = (name: string, secret = false) =>
    `<input data-pb-id="n${name.length}" data-pb-box="0,0,90,20" aria-label="${name}"${secret ? ' type="password" data-pb-secret="1"' : ''}>`;
  const target = (name: string) => parseSentence(`enter "x1y" into the "${name}" Textbox`).actions[0]!.target;
  const login = page(field('User name'), field('Kennwort', true));
  assert.ok(wasForSecret(target('Kenwort'), login), 'nearly called so');
  assert.ok(!wasForSecret(target('User nmae'), login), 'nearly called as another');
  assert.ok(wasForSecret(target('Pw'), login), 'called as none, and one is there');
  assert.ok(!wasForSecret(target('Pw'), page(field('User name'))), 'none is there');
  assert.ok(wasForSecret(target('Password'), undefined), 'by its name alone');
});
