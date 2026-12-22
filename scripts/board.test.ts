// The board's claim (`scripts/board.mjs`), run as the chats run it: two clones of one main, each a
// chat's own checkout, and a main of the test's own in a temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { REPO, tempDir } from './testkit.ts';

const BOARD = join(REPO, 'scripts', 'board.mjs');
/** Paths in a shell script of Git's own sh, on Windows too. */
const sh = (p: string) => `"${p.replaceAll('\\', '/')}"`;

/** One main and two checkouts of it, with nothing of the machine's own Git settings. */
function twoCheckouts(t: TestContext) {
  const root = tempDir(t, 'pb-board-');
  const noConfig = join(root, 'no-git-config');
  writeFileSync(noConfig, '');
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: noConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'A chat',
    GIT_AUTHOR_EMAIL: 'chat@example.com',
    GIT_COMMITTER_NAME: 'A chat',
    GIT_COMMITTER_EMAIL: 'chat@example.com',
  };
  const git = (cwd: string, ...args: string[]): string => {
    const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const main = join(root, 'main.git');
  git(root, 'init', '--quiet', '--bare', '--initial-branch=main', main);
  const clone = (name: string): string => {
    const dir = join(root, name);
    git(root, 'clone', '--quiet', main, dir);
    return dir;
  };
  const one = clone('one');
  git(one, 'checkout', '--quiet', '-B', 'main');
  mkdirSync(join(one, 'docs', 'board'), { recursive: true });
  writeFileSync(join(one, 'docs', 'board', 'README.md'), '# The board\n');
  git(one, 'add', '.');
  git(one, 'commit', '--quiet', '-m', 'The board');
  git(one, 'push', '--quiet', 'origin', 'main');
  const two = clone('two');

  /** What a board command says and whether it went through. */
  const board = (cwd: string, ...args: string[]) => {
    const r = spawnSync(process.execPath, [BOARD, ...args], { cwd, env, encoding: 'utf8' });
    return { ok: r.status === 0, says: `${r.stdout}${r.stderr}` };
  };
  const done = (cwd: string, ...args: string[]): void => {
    const r = board(cwd, ...args);
    assert.ok(r.ok, `${args.join(' ')}: ${r.says}`);
  };
  /** The claim as it stands on main. */
  const claimOf = (item: string): string => git(main, 'show', `main:docs/board/claims/${item}.md`);
  /** Run a board command in `other` in the moment `cwd` pushes: after it looked, before it lands. */
  const between = (cwd: string, other: string, ...args: string[]): void => {
    const hooks = join(cwd, '.git', 'hooks');
    mkdirSync(hooks, { recursive: true });
    const hook = join(hooks, 'pre-push');
    const words = args.map((a) => `'${a}'`).join(' ');
    writeFileSync(
      hook,
      `#!/bin/sh\nrm -f "$0"\nunset $(git rev-parse --local-env-vars)\ncd ${sh(other)} && ${sh(process.execPath)} ${sh(BOARD)} ${words} >&2\n`,
    );
    chmodSync(hook, 0o755);
  };
  return { one, two, git, board, done, claimOf, between };
}

test('an item another chat holds is refused, and its claim stays as it was', (t) => {
  const { one, two, board, done, claimOf } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(two, 'start', 'build-b', 'B');
  done(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  const before = claimOf('step-1');
  const again = board(two, 'claim', 'build-b', 'step-1', 'src/b.ts');
  assert.equal(again.ok, false);
  assert.match(again.says, /"step-1" is claimed by chat "build-a"/);
  assert.equal(claimOf('step-1'), before);
});

test('an item the chat holds already is refused, with how to change its files', (t) => {
  const { one, board, done, claimOf } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  const before = claimOf('step-1');
  const again = board(one, 'claim', 'build-a', 'step-1', 'src/b.ts');
  assert.equal(again.ok, false);
  assert.match(again.says, /"step-1" is already claimed by "build-a", since \d{4}-/);
  assert.match(again.says, /touches build-a step-1/);
  assert.equal(claimOf('step-1'), before);
});

test('nothing is written under a name another checkout started, whatever the command', (t) => {
  const { one, two, git, board, done, between } = twoCheckouts(t);
  // Both start under one name in the same moment, in the same words: one of them has it.
  between(one, two, 'start', 'build-a', 'A');
  assert.equal(board(one, 'start', 'build-a', 'A').ok, false);
  done(two, 'claim', 'build-a', 'step-1', 'src/a.ts');
  done(one, 'start', 'build-b', 'B');
  const main = () => git(one, 'ls-remote', 'origin', 'main');
  const before = main();
  for (const [command, ...rest] of [
    ['claim', 'step-2', 'src/b.ts'],
    ['touches', 'step-1', 'src/b.ts'],
    ['release', 'step-1'],
    ['post', 'all', 'hello'],
    ['inbox', '--mark'],
    ['note', 'a line'],
    ['end'],
  ] as const) {
    const r = board(one, command, 'build-a', ...rest);
    assert.equal(r.ok, false, command);
    assert.match(
      r.says,
      /"build-a" was started in another checkout.*start under a name of your own/,
      command,
    );
  }
  assert.equal(main(), before);
  // To look is no chat's own, and the one that has the name goes on under it.
  done(one, 'inbox', 'build-a');
  done(one, 'status', 'build-a');
  done(two, 'inbox', 'build-a', '--mark');
  done(two, 'release', 'build-a', 'step-1');
  done(two, 'end', 'build-a');
  // Once it has ended the name is free, and then another's.
  done(one, 'start', 'build-a', 'A again');
  done(one, 'note', 'build-a', 'a line');
  assert.equal(board(two, 'note', 'build-a', 'a line').ok, false);
  assert.match(board(one, 'note', 'build-c', 'a line').says, /no chat "build-c" on the board/);
});

test('a claim that lands while another is being pushed wins, and the other is told who holds it', (t) => {
  const { one, two, board, done, claimOf, between } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(two, 'start', 'build-b', 'B');
  between(one, two, 'claim', 'build-b', 'step-1', 'src/first.ts');
  const late = board(one, 'claim', 'build-a', 'step-1', 'src/late.ts');
  assert.equal(late.ok, false, late.says);
  assert.match(late.says, /board: "step-1" is claimed by chat "build-b"/);
  assert.match(claimOf('step-1'), /^chat: build-b\n[\s\S]*touches: src\/first\.ts\n$/);
});

test('a claim that loses only to other work on main says to run it again, and then holds', (t) => {
  const { one, two, board, done, claimOf, between } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(two, 'start', 'build-b', 'B');
  between(one, two, 'note', 'build-b', 'a line');
  const late = board(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  assert.equal(late.ok, false);
  assert.match(late.says, /main moved while this was written, so nothing was pushed; run the command again/);
  done(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  assert.match(claimOf('step-1'), /^chat: build-a\n/);
});

test('a name another chat takes while this one starts is refused', (t) => {
  const { one, two, board, between } = twoCheckouts(t);
  between(one, two, 'start', 'build-a', 'the first');
  const late = board(one, 'start', 'build-a', 'the second');
  assert.equal(late.ok, false);
  assert.match(late.says, /chat "build-a" is active on the board; pick another name/);
});

test('touches changes the files of a claim the chat holds, and of no other', (t) => {
  const { one, two, board, done, claimOf } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(two, 'start', 'build-b', 'B');
  done(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  const since = /^since: .*$/m.exec(claimOf('step-1'))?.[0];
  done(one, 'touches', 'build-a', 'step-1', 'src/a.ts, src/more.ts ($& too)');
  assert.equal(claimOf('step-1'), `chat: build-a\n${since}\ntouches: src/a.ts, src/more.ts ($& too)\n`);
  const other = board(two, 'touches', 'build-b', 'step-1', 'src/b.ts');
  assert.equal(other.ok, false);
  assert.match(other.says, /"step-1" is claimed by chat "build-a"/);
  const none = board(two, 'touches', 'build-b', 'step-2', 'src/b.ts');
  assert.equal(none.ok, false);
  assert.match(none.says, /"step-2" is not claimed/);
  assert.equal(board(one, 'touches', 'build-a', 'step-1').ok, false);
  assert.match(claimOf('step-1'), /more\.ts/);
});

test('a released item is free again, and the script without a command names every command', (t) => {
  const { one, two, board, done, claimOf } = twoCheckouts(t);
  done(one, 'start', 'build-a', 'A');
  done(two, 'start', 'build-b', 'B');
  done(one, 'claim', 'build-a', 'step-1', 'src/a.ts');
  done(one, 'release', 'build-a', 'step-1', 'done');
  done(two, 'claim', 'build-b', 'step-1', 'src/b.ts');
  assert.match(claimOf('step-1'), /^chat: build-b\n/);
  // The board works in a copy of its own: the checkout holds none of it.
  assert.equal(existsSync(join(two, 'docs', 'board', 'claims')), false);
  const help = board(one).says;
  for (const [, command] of readFileSync(BOARD, 'utf8').matchAll(/^ {2}case '(\w+)'/gm))
    assert.match(help, new RegExp(`board\\.mjs ${command} `));
});
