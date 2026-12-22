#!/usr/bin/env node
// The board (docs/board/README.md): several chats working on PlayBlocks at once.
// Every command reads and writes the board in a private copy of main of its own (a git worktree
// kept in .git/pb-board), never in your checkout: it never rebases, merges, stashes, resets or
// commits anything of yours. It fetches main, writes there, and pushes the board files at once.
// When main moved in the meantime, nothing is pushed and the command says to run it again (the
// next run starts from the new main). A claim is never overwritten: an item a chat holds is refused,
// and a claim that landed first wins. `touches` changes the files of a claim the chat holds. A chat is
// written as only from the checkout that started it: two chats may name themselves alike.
// No dependencies: Node and git only.
//
//   node scripts/board.mjs start <chat> "<what this chat is for>"
//   node scripts/board.mjs status [<chat>]          who is active, what is claimed, new messages
//   node scripts/board.mjs claim <chat> <item> "<files or areas it touches>"
//   node scripts/board.mjs touches <chat> <item> "<files or areas it touches now>"
//   node scripts/board.mjs release <chat> <item> ["<what was done>"]
//   node scripts/board.mjs post <chat> <to|all> "<message>"
//   node scripts/board.mjs inbox <chat> [--mark]     messages for <chat> or all, since its mark
//   node scripts/board.mjs note <chat> "<line>"      a line in the chat's own file (also a heartbeat)
//   node scripts/board.mjs end <chat> ["<summary>"]
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const HERE = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const COMMON = resolve(
  HERE,
  execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: HERE, encoding: 'utf8' }).trim(),
);
/** The board's own copy of main: a worktree only this script uses. */
const ROOT = join(COMMON, 'pb-board');
const BOARD = join(ROOT, 'docs', 'board');
const CHATS = join(BOARD, 'chats');
const CLAIMS = join(BOARD, 'claims');
const MESSAGES = join(BOARD, 'messages');
const STALE_HOURS = 1;

const git = (...args) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const slug = (s) => {
  const v = String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!v) fail('a name is needed (letters, digits and dashes)');
  return v;
};
function fail(msg) {
  console.error(`board: ${msg}`);
  process.exit(1);
}

/** The board's copy set to the latest main (made on first use). Your checkout is not touched. */
function pull() {
  execFileSync('git', ['fetch', '--quiet', 'origin', 'main'], {
    cwd: HERE,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!existsSync(join(ROOT, '.git')))
    execFileSync('git', ['worktree', 'add', '--quiet', '--detach', ROOT, 'origin/main'], {
      cwd: HERE,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  // The copy holds only what this script wrote: it follows main exactly.
  git('checkout', '--quiet', '--detach', '--force', 'origin/main');
  git('clean', '--quiet', '-fd', '--', 'docs/board');
  for (const d of [CHATS, CLAIMS, MESSAGES]) mkdirSync(d, { recursive: true });
}

/**
 * Commit only the given board paths and push once. When main moved, push nothing and say so; `check`
 * is asked first, on the new main, so what landed meanwhile is refused by its own reason.
 */
function push(paths, message, check) {
  git('add', '--', ...paths);
  const staged = git('diff', '--cached', '--name-only', '--', ...paths).trim();
  if (!staged) return;
  // The number makes it a commit of its own: two chats that write the same words in the same second make two.
  const own = `${message}\n\nBoard update (scripts/board.mjs) ${randomUUID().slice(0, 8)}.`;
  git('commit', '--quiet', '-m', own, '--', ...paths);
  try {
    git('push', '--quiet', 'origin', 'HEAD:main');
  } catch {
    if (check) {
      pull();
      check();
    }
    fail('main moved while this was written, so nothing was pushed; run the command again');
  }
}

const field = (text, name) => (new RegExp(`^${name}: (.*)$`, 'm').exec(text) ?? [])[1];
const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
const list = (d) =>
  existsSync(d)
    ? readdirSync(d)
        .filter((f) => f.endsWith('.md'))
        .sort()
    : [];
const hoursSince = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 3_600_000 : Number.POSITIVE_INFINITY);

function chatFile(chat) {
  return join(CHATS, `${chat}.md`);
}
/**
 * The board now, to write there as this chat: refused where the chat was started in another checkout,
 * since that is another chat, whatever its name. The commit that started it says which made it.
 */
function pullAs(chat) {
  pull();
  if (!read(chatFile(chat))) fail(`no chat "${chat}" on the board: run \`start ${chat} "<purpose>"\` first`);
  const started = git('log', '-1', '--format=%H', `--grep=^Board: chat ${chat} starts$`).trim();
  const made = git('reflog', '--format=%H %gs').split('\n');
  if (!started || !made.some((l) => l.startsWith(`${started} commit`)))
    fail(
      `chat "${chat}" was started in another checkout, so it is another chat and nothing is written in its name here: start under a name of your own`,
    );
}
function touch(chat, line) {
  const p = chatFile(chat);
  let text = read(p);
  text = text.replace(/^last seen: .*$/m, `last seen: ${now()}`);
  if (line) text = `${text.trimEnd()}\n- ${now()} ${line}\n`;
  writeFileSync(p, text);
  return p;
}

const [cmd, ...args] = process.argv.slice(2);

switch (cmd) {
  case 'start': {
    const chat = slug(args[0]);
    const p = chatFile(chat);
    const free = () => {
      const t = read(p);
      if (field(t, 'status') === 'active' && hoursSince(field(t, 'last seen')) < STALE_HOURS)
        fail(`chat "${chat}" is active on the board; pick another name`);
    };
    pull();
    free();
    const old = read(p).replace(/^[\s\S]*?\n## Log\n/, '');
    writeFileSync(
      p,
      `# Chat "${chat}"\n\nstatus: active\npurpose: ${args[1] ?? ''}\nstarted: ${now()}\nlast seen: ${now()}\ninbox mark: ${now()}\n\n## Log\n${old.trim() ? `${old.trim()}\n` : ''}- ${now()} started: ${args[1] ?? ''}\n`,
    );
    push([p], `Board: chat ${chat} starts`, free);
    report(chat);
    break;
  }
  case 'status': {
    pull();
    report(args[0] ? slug(args[0]) : undefined);
    break;
  }
  case 'claim': {
    const chat = slug(args[0]);
    const item = slug(args[1]);
    const p = join(CLAIMS, `${item}.md`);
    const free = () => {
      const t = read(p);
      const by = field(t, 'chat');
      if (by === chat)
        fail(
          `"${item}" is already claimed by "${chat}", since ${field(t, 'since')}. To change the files the claim names: touches ${chat} ${item} "<files>"`,
        );
      if (by) fail(heldBy(item, t));
    };
    pullAs(chat);
    free();
    writeFileSync(p, claimText(chat, now(), args[2] ?? ''));
    const c = touch(chat, `claimed ${item}`);
    push([p, c], `Board: ${chat} claims ${item}`, free);
    console.log(`claimed ${item}`);
    break;
  }
  case 'touches': {
    const chat = slug(args[0]);
    const item = slug(args[1]);
    if (!args[2]) fail('the files or areas are missing');
    pullAs(chat);
    const p = join(CLAIMS, `${item}.md`);
    const t = read(p);
    const by = field(t, 'chat');
    if (!by) fail(`"${item}" is not claimed`);
    if (by !== chat) fail(heldBy(item, t));
    writeFileSync(p, claimText(chat, field(t, 'since'), args[2]));
    const c = touch(chat, `changed what ${item} touches`);
    push([p, c], `Board: ${chat} changes what ${item} touches`);
    console.log(`changed what ${item} touches`);
    break;
  }
  case 'release': {
    const chat = slug(args[0]);
    const item = slug(args[1]);
    pullAs(chat);
    const p = join(CLAIMS, `${item}.md`);
    const by = field(read(p), 'chat');
    if (!by) fail(`"${item}" is not claimed`);
    if (by !== chat) console.log(`note: "${item}" was claimed by "${by}"; releasing it as "${chat}"`);
    unlinkSync(p);
    const c = touch(chat, `released ${item}${args[2] ? `: ${args[2]}` : ''}`);
    push([p, c], `Board: ${chat} releases ${item}`);
    console.log(`released ${item}`);
    break;
  }
  case 'post': {
    const chat = slug(args[0]);
    const to = args[1] === 'all' ? 'all' : slug(args[1]);
    if (!args[2]) fail('the message text is missing');
    pullAs(chat);
    const t = now();
    const p = join(MESSAGES, `${t.replace(/[-:]/g, '')}-${chat}-to-${to}.md`);
    writeFileSync(p, `from: ${chat}\nto: ${to}\nat: ${t}\n\n${args[2]}\n`);
    const c = touch(chat);
    push([p, c], `Board: message from ${chat} to ${to}`);
    console.log(`posted ${p.slice(ROOT.length + 1)}`);
    break;
  }
  case 'inbox': {
    const chat = slug(args[0]);
    if (args.includes('--mark')) pullAs(chat);
    else pull();
    const mark = field(read(chatFile(chat)), 'inbox mark') ?? '';
    const mine = messagesFor(chat, mark);
    if (!mine.length) console.log('no new messages');
    for (const m of mine) console.log(`--- ${m.at} from ${m.from} to ${m.to}\n${m.body}\n`);
    if (args.includes('--mark') && mine.length) {
      const p = chatFile(chat);
      writeFileSync(p, read(p).replace(/^inbox mark: .*$/m, `inbox mark: ${mine.at(-1).at}`));
      push([p], `Board: ${chat} read its messages`);
    }
    break;
  }
  case 'note': {
    const chat = slug(args[0]);
    pullAs(chat);
    const c = touch(chat, args[1] ?? '');
    push([c], `Board: note from ${chat}`);
    break;
  }
  case 'end': {
    const chat = slug(args[0]);
    pullAs(chat);
    const held = list(CLAIMS).filter((f) => field(read(join(CLAIMS, f)), 'chat') === chat);
    if (held.length)
      fail(`chat "${chat}" still holds ${held.map((f) => f.slice(0, -3)).join(', ')}: release first`);
    const p = touch(chat, `ended${args[1] ? `: ${args[1]}` : ''}`);
    writeFileSync(p, read(p).replace(/^status: .*$/m, 'status: ended'));
    push([p], `Board: chat ${chat} ends`);
    break;
  }
  default:
    // The comment this file opens with says every command.
    console.log(
      readFileSync(new URL(import.meta.url), 'utf8')
        .split('\nimport ')[0]
        .replace(/^#!.*\n/, '')
        .replace(/^\/\/ ?/gm, ''),
    );
}

function messagesFor(chat, after) {
  return list(MESSAGES)
    .map((f) => {
      const text = read(join(MESSAGES, f));
      return {
        from: field(text, 'from'),
        to: field(text, 'to'),
        at: field(text, 'at') ?? '',
        body: text.split('\n\n').slice(1).join('\n\n').trim(),
      };
    })
    .filter((m) => (m.to === chat || m.to === 'all') && m.from !== chat && m.at > after)
    .sort((a, b) => a.at.localeCompare(b.at));
}

function claimText(chat, since, touches) {
  return `chat: ${chat}\nsince: ${since}\ntouches: ${touches}\n`;
}

/** Why an item another chat holds is refused, from its claim's text. */
function heldBy(item, t) {
  const age = claimAge(t);
  return `"${item}" is claimed by chat "${field(t, 'chat')}"${age > STALE_HOURS ? ` (stale: ${Math.round(age * 10) / 10} h; say so in your chat file, then release it for them)` : ''}`;
}

// A claim is as fresh as the chat that holds it: its age is the time since that chat was last seen.
function claimAge(t) {
  const by = field(t, 'chat');
  const c = by ? chatFile(by) : '';
  const seen = c && existsSync(c) ? field(read(c), 'last seen') : undefined;
  return hoursSince(seen ?? field(t, 'since'));
}

function report(chat) {
  console.log('Active chats:');
  for (const f of list(CHATS)) {
    const t = read(join(CHATS, f));
    if (field(t, 'status') !== 'active') continue;
    const h = hoursSince(field(t, 'last seen'));
    console.log(
      `  ${f.slice(0, -3)}: ${field(t, 'purpose') ?? ''} (last seen ${Math.round(h * 10) / 10} h ago${h > STALE_HOURS ? ', stale' : ''})`,
    );
  }
  console.log('Claims:');
  const claims = list(CLAIMS);
  if (!claims.length) console.log('  none');
  for (const f of claims) {
    const t = read(join(CLAIMS, f));
    const h = claimAge(t);
    console.log(
      `  ${f.slice(0, -3)}: ${field(t, 'chat')} since ${field(t, 'since')}${h > STALE_HOURS ? ' (stale)' : ''}; touches ${field(t, 'touches') ?? ''}`,
    );
  }
  if (chat) {
    const mark = field(read(chatFile(chat)), 'inbox mark') ?? '';
    const n = messagesFor(chat, mark).length;
    console.log(`Messages for ${chat} since its mark: ${n}${n ? ` (run: inbox ${chat} --mark)` : ''}`);
  }
}
