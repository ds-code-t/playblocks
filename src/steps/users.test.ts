// Users as definitions: what is known of one, who acts, and what a wrong name or a wrong definition says.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { data, resetTree, runInScope, Scope } from '../data/index.ts';
import { codeText, type PbError } from '../registry/index.ts';
import { currentSettings, setSettings } from '../settings/index.ts';
import { resolve } from '../template/index.ts';
import { definitionProblem, heldOf } from './profilefiles.ts';
import { kindsHere } from './defs.ts';
import { ensureProfile, loadDefinitions, underProfile } from './profiles.ts';
import { parseSentence } from './grammar.ts';
import { whyNothing } from './slots.ts';
import { actAs, needActing, unknownUsers, userActing } from './users.ts';

/** A project with files, in force and the current folder until the test ends. */
function project(t: TestContext, files: Record<string, string> = {}): string {
  const dir = tempDir(t, 'pb-users-');
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const was = process.cwd();
  process.chdir(dir);
  resetTree();
  t.after(() => {
    process.chdir(was);
    resetTree();
    ensureProfile('');
  });
  return dir;
}
/** In a group of its own, as steps nested under a step are. */
const group = <T>(fn: () => T, around: Scope = data.scope): T =>
  runInScope(new Scope('step', 'a group', around), fn);

const BOB = 'name: Robert\nrole: viewer\nhome: { town: Oslo, street: "{{street}}" }\n';

test('what is known of a user is written in its file or points at data, and is read as it is used', (t) => {
  const dir = project(t, { 'data/users/bob.yaml': BOB });
  defineIn(dir, 'user', 'Alice', {
    about: 'An admin.',
    values: {
      role: 'admin',
      greeting: 'Hi {{$USER.name}}',
      login: { user: 'alice', password: '{{secret: noSuchSecret}}' },
    },
  });
  defineIn(dir, 'user', 'Bob', { values: '{{users.bob}}' });
  defineIn(dir, 'user', 'QA 1', {});
  ensureProfile('');
  group(() => {
    // With nobody acting there is nobody to read, and the project's own `user` is the project's.
    assert.equal(userActing(), 'I');
    assert.equal(resolve('{{$USER}}'), null);
    assert.equal(resolve('{{$USER.email}}'), null);
    data.step.set('user', { name: 'Zoe' });
    actAs('Alice', data.scope);
    assert.equal(resolve('{{user.name}}'), 'Zoe');
    assert.equal(resolve('{{$USER.name}} is an {{$USER.role}}'), 'Alice is an admin');
    assert.equal(resolve('{{$USER.greeting}}'), 'Hi Alice');
    // What nobody reads is not worked out: the secret there is not is no trouble to the name beside it.
    assert.equal(resolve('{{$USER.login.user}}'), 'alice');
    assert.equal(resolve('{{$USERS.Bob.home.town}}'), 'Oslo');
    data.step.set('street', 'Main');
    assert.equal(resolve('{{$USERS.Bob.home.street}}'), 'Main');
    // A value called `name` is the user's own name for itself.
    assert.equal(resolve('{{$USERS.Bob.name}}'), 'Robert');
    assert.equal(resolve('{{$USERS.`QA 1`.name}}'), 'QA 1');
    assert.deepEqual(resolve('{{$keys($USERS)}}'), ['Alice', 'Bob', 'QA 1']);
    assert.equal(resolve('{{$USERS.*[role="admin"].name}}'), 'Alice');
    actAs('Bob', data.scope);
    assert.deepEqual(resolve('{{$USER}}'), {
      name: 'Robert',
      role: 'viewer',
      home: { town: 'Oslo', street: 'Main' },
    });
    actAs('I', data.scope);
    assert.equal(resolve('{{$USER.name}}'), null);
  });
});

test('who acts is a setting: a line sets it for its group, a block for what is in it', (t) => {
  const dir = project(t);
  for (const name of ['Alice', 'Bob']) defineIn(dir, 'user', name, {});
  ensureProfile('');
  group(() => {
    const outer = data.scope;
    actAs('Alice', outer);
    group(() => {
      assert.equal(userActing(), 'Alice');
      actAs('Bob', data.scope);
      assert.equal(userActing(), 'Bob');
      group(() => assert.equal(userActing(), 'Bob'));
    });
    assert.equal(userActing(), 'Alice');
    // A flow is in its caller's blocks for its settings, wherever its names are looked up.
    const flow = new Scope('step', 'a flow');
    flow.settingsParent = outer;
    runInScope(flow, () => assert.equal(resolve('{{$USER.name}}'), 'Alice'));
    // A line whose own block says one user and whose words name another acts as the one it names.
    group(() => {
      setSettings(data.scope, { user: 'Alice' });
      actAs('Bob', outer);
      assert.equal(userActing(), 'Bob');
    });
    assert.equal(userActing(), 'Bob');
    // A pin holds against a line, as against every block.
    group(() => {
      setSettings(data.scope, { user: 'Alice', pin: ['user'] });
      actAs('Bob', data.scope);
      assert.equal(userActing(), 'Alice');
    });
    group(() => {
      data.step.set('who', 'Bob');
      setSettings(data.scope, { user: '{{who}}' });
      assert.equal(currentSettings().user, 'Bob');
    });
  });
});

test('a user is found by the exact name; one there is not is refused with the names near it', (t) => {
  const dir = project(t);
  const none = (e: PbError) =>
    e.message === 'there is no user "Ada"' && /has no users yet/.test(e.possibleCause!);
  assert.throws(() => group(() => actAs('Ada', data.scope)), none);
  for (const name of ['Alice', 'Bob', 'Save', 'qa-1']) defineIn(dir, 'user', name, {});
  loadDefinitions(dir);
  group(() => {
    for (const name of ['Save', 'qa-1']) actAs(name, data.scope);
    assert.throws(() => actAs('alice', data.scope), /there is no user "alice"; did you mean "Alice"\?/);
    assert.equal(userActing(), 'qa-1');
    // A block that names nobody there is stops its steps, whether they read the user or not.
    setSettings(data.scope, { user: 'Boob' });
    assert.throws(needActing, /there is no user "Boob"; did you mean "Bob"\?/);
    assert.throws(() => resolve('{{$USER.email}}'), /there is no user "Boob"/);
  });
  // What a line writes is known before it runs; what a reference gives is not.
  const wrong = (line: string) => unknownUsers(parseSentence(line));
  assert.deepEqual(wrong('User "Alicia" clicks the "Save" Button, then User "Bob" clicks it'), [
    'there is no user "Alicia"; did you mean "Alice"?',
  ]);
  assert.deepEqual(wrong('set the "user" setting to "Alicia", then set the "user" setting to "I"'), [
    'there is no user "Alicia"; did you mean "Alice"?',
  ]);
  assert.deepEqual(wrong('User "{{who}}" clicks the "Save" Button, then I click it'), []);
  // One that is read is as much of a slip as one who acts.
  assert.deepEqual(wrong('log "{{$USERS.Boob.role}} {{$uppercase($USERS.`Alicia`.role)}}"'), [
    'there is no user "Boob"; did you mean "Bob"?',
    'there is no user "Alicia"; did you mean "Alice"?',
  ]);
  assert.deepEqual(wrong('log "{{$USERS.Bob.role}} {{$USERS.{{who}}.role}} {{$keys($USERS)}}"'), []);
});

test('one user over another in a profile inside: its values are added to the ones above, or it stands alone', (t) => {
  const dir = project(t, {
    'data/people.yaml': 'alice: { role: admin, town: Oslo, login: { user: alice } }\n',
  });
  defineIn(dir, 'user', 'Alice', { values: '{{people.alice}}' });
  defineIn(dir, 'user', 'Bob', { values: { role: 'viewer' } });
  defineIn(dir, 'user', 'Alice', { above: true, values: { login: { user: 'alice.pega' } } }, 'Pega');
  defineIn(dir, 'user', 'Bob', 'off', 'Pega');
  defineIn(dir, 'user', 'Alice', { values: { town: 'Bergen' } }, 'Pega/Claims');
  const all = (profile: string) => underProfile(dir, profile, () => resolve('{{$USERS}}'));
  assert.deepEqual(all(''), {
    Alice: { name: 'Alice', role: 'admin', town: 'Oslo', login: { user: 'alice' } },
    Bob: { name: 'Bob', role: 'viewer' },
  });
  assert.deepEqual(all('Pega'), {
    Alice: { name: 'Alice', role: 'admin', town: 'Oslo', login: { user: 'alice.pega' } },
  });
  assert.deepEqual(all('Pega/Claims'), { Alice: { name: 'Alice', town: 'Bergen' } });
  // A map over a reference is no map of its letters: each file is read by itself, and shown so.
  const [alice] = heldOf(dir, ['default', 'Pega'], 'user');
  assert.deepEqual(alice.parts, { values: { login: { user: 'alice.pega' } } });
});

test('a definition that is no user is refused, and one that leads nowhere says so when it is read', (t) => {
  const kind = kindsHere(process.cwd()).find((k) => k.id === 'user')!;
  const wrong = (key: string, parts: Record<string, unknown>) => definitionProblem(kind, key, parts);
  assert.match(wrong('I', {})!, /no user is called "I"/);
  assert.match(wrong('{{who}}', {})!, /is no name of a user/);
  for (const values of [['Ada'], 7, 'Ada', 'to {{users.bob}}'])
    assert.match(wrong('Ada', { values })!, /"values" is a map, one reference to a map/);
  assert.match(wrong('Ada', { mode: 'full' })!, /"mode" is no part of a user/);
  assert.equal(wrong('Ada', { values: codeText('() => ({})') }), undefined);
  const dir = project(t, { 'data/users.yaml': 'bob: Bob\n' });
  defineIn(dir, 'user', 'Lost', { values: '{{users.nobody}}' });
  defineIn(dir, 'user', 'Bob', { values: '{{users.bob}}' });
  defineIn(dir, 'user', 'Round', { values: '{{$USERS.Round}}' });
  ensureProfile('');
  assert.throws(
    () => resolve('{{$USERS.Lost.email}}'),
    /what is known of the user "Lost" is a map of values, and \{\{users\.nobody\}\} gives nothing \(profiles\/default\/users\/lost\.ts\)/,
  );
  assert.throws(() => resolve('{{$USERS.Bob.email}}'), /\{\{users\.bob\}\} gives "Bob"/);
  assert.throws(() => resolve('{{$USERS.Round.email}}'), /reference loop/);
});

test('a tool reads the code of a user and never runs it; the rest of the user is there', (t) => {
  const dir = project(t);
  defineIn(dir, 'user', 'New buyer', { values: codeText('() => ({ email: "x" })') });
  defineIn(dir, 'user', 'Half', { values: { role: 'admin', token: codeText('() => "t"') } });
  ensureProfile('');
  assert.throws(() => resolve('{{$USERS.`New buyer`.email}}'), /runs only in a test/);
  assert.equal(resolve('{{$USERS.Half.role}}'), 'admin');
  assert.throws(() => resolve('{{$USERS.Half.token}}'), /runs only in a test/);
});

test('a value of a user that is there and leads nowhere is told apart from one there is not', (t) => {
  const dir = project(t, { 'data/people.yaml': 'pat: { town: "", home: { street: "{{nowhere}}" } }\n' });
  defineIn(dir, 'user', 'Pat', {
    values: { pw: '{{secret: noSuch}}', login: { password: '{{nowhere.pw}}' }, token: codeText('() => 1') },
  });
  defineIn(dir, 'user', 'Data', { values: '{{people.pat}}' });
  ensureProfile('');
  const file = '(profiles/default/users/pat.ts)';
  const why = (ref: string) => whyNothing(ref)?.replace('this may be because ', '');
  group(() => {
    actAs('Pat', data.scope);
    assert.equal(
      why('$USER.pw'),
      `"pw" of the user "Pat" ${file} is there as {{secret: noSuch}}, and that finds nothing`,
    );
    assert.equal(
      why('$USER.login.password'),
      `"login.password" of the user "Pat" ${file} is there as {{nowhere.pw}}, and that finds nothing`,
    );
    assert.equal(why('$USER.login.name'), `"login" of the user "Pat" ${file} has no "name"`);
    assert.equal(why('$USER.paw'), `nothing of that name is known of the user "Pat" ${file}`);
    assert.equal(why('$USER.token'), `the code of "token" of the user "Pat" ${file} gives nothing there`);
    assert.match(why('$USERS.Data.home.street')!, /^"home\.street" of .* is there and holds nothing$/);
    assert.match(why('$USERS.`Data`.town')!, /is there and holds nothing$/);
    assert.equal(why('$USERS.Pet.pw'), 'no user of the project goes by that name');
  });
});

test('`check` tells of a user a settings block names and there is none of, and a command knows the users', async (t) => {
  const dir = project(t, {
    'profiles/default/profile.ts':
      "import { profile } from 'playblocks';\n\nexport default profile({ user: 'Bobb' });\n",
    'profiles/Shop/profile.ts':
      "import { profile } from 'playblocks';\n\nexport default profile({ user: 'Sam' });\n",
    'tests/a.spec.ts':
      "import { pb, test } from 'playblocks';\ntest('a', () => pb('log \"{{$USERS.Bobb.role}}\"'));\n",
  });
  defineIn(dir, 'user', 'Bob', { values: { role: 'viewer' } });
  defineIn(dir, 'user', 'Sam', {}, 'Shop');
  const cli = async (...argv: string[]) => main(argv, { out: () => {}, cwd: dir, env: {} });
  // The first command there is, with nothing of the project in force before it.
  assert.match(JSON.stringify(await cli('resolve', '{{$USERS.Bob.role}}')), /"viewer"/);
  const { items } = (await cli('check')) as { items: { file: string; problem: string }[] };
  const none = 'there is no user "Bobb"; did you mean "Bob"?';
  assert.deepEqual(
    items.map((x) => [x.file, x.problem]),
    [
      ['tests/a.spec.ts', none],
      ['profiles/default/profile.ts', none],
    ],
  );
});
