// Convenience commands for a project that uses PlayBlocks from a local clone (the dependency
// "playblocks": "file:../.."). They are this project's own scripts: npm never publishes them.
//
//   npm run pb:test [-- <playblocks test arguments>] [--pull]
//   npm run pb:workbench [-- <playblocks workbench arguments>] [--pull]
//   npm run pb:release-check
//
// pb:test and pb:workbench rebuild PlayBlocks only when its source changed since the last build
// (a hash of the files the build reads; on Windows the build also makes the Windows helper), then
// run it. --pull first updates the clone from Git (fast-forward only). pb:release-check packs
// PlayBlocks as npm would publish it, checks the Windows helper is inside, and runs one quick test
// against the packed copy in a temporary copy of this project.
//
// Every program runs from a list of arguments: no shell reads them.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const HERE = import.meta.dirname;
const QUICK_TEST = 'tests/playblocks-self-tests/1-references.spec.ts';

/** The PlayBlocks clone this project uses. */
function playblocksRoot() {
  const linked = join(HERE, 'node_modules', 'playblocks');
  if (!existsSync(linked)) fail('PlayBlocks is not installed here: run `npm install` first');
  const root = realpathSync(linked);
  if (!existsSync(join(root, 'src'))) fail(`${root} is not a PlayBlocks clone (it has no src folder)`);
  return root;
}

function fail(why) {
  console.error(`pb: ${why}.`);
  process.exit(1);
}

/** Run a program; stop with its exit code when it fails. */
function run(program, args, cwd, what) {
  const r = spawnSync(program, args, { cwd, stdio: 'inherit' });
  if (r.error) fail(`${what} could not start: ${r.error.message}`);
  if (r.status !== 0) {
    console.error(`pb: ${what} failed (exit code ${r.status}).`);
    process.exit(r.status ?? 1);
  }
}

/** npm, run by this Node (npm run sets npm_execpath to npm's own script). */
function npm(args, cwd, what) {
  const cli = process.env.npm_execpath;
  if (!cli || !/\.c?js$/.test(cli)) fail('run this through npm (npm run pb:...)');
  run(process.execPath, [cli, ...args], cwd, what);
}

/** A hash of everything the build reads. */
function sourceHash(root) {
  const h = createHash('sha256');
  const add = (abs) => {
    const s = statSync(abs);
    if (s.isDirectory()) {
      for (const n of readdirSync(abs).sort()) if (n !== 'node_modules') add(join(abs, n));
    } else {
      h.update(relative(root, abs).replaceAll('\\', '/'));
      h.update(readFileSync(abs));
    }
  };
  for (const p of ['src', 'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.build.json', 'scripts/copy-assets.ts', 'scripts/build-win-helper.ts'])
    if (existsSync(join(root, p))) add(join(root, p));
  return h.digest('hex');
}

/** Rebuild PlayBlocks when its source changed since the last build made here. */
function buildIfChanged(root) {
  const stamp = join(HERE, '.playblocks', 'pb-build.hash');
  const hash = sourceHash(root);
  const built = existsSync(join(root, 'dist', 'cli', 'bin.js'));
  if (built && existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) return;
  console.log('pb: PlayBlocks changed: building it.');
  npm(['run', 'build'], root, 'the PlayBlocks build');
  mkdirSync(join(HERE, '.playblocks'), { recursive: true });
  writeFileSync(stamp, hash);
}

/** The playblocks command of an installed copy. */
function playblocks(root, args, cwd) {
  run(process.execPath, [join(root, 'dist', 'cli', 'bin.js'), ...args], cwd, `playblocks ${args[0]}`);
}

function releaseCheck(root) {
  npm(['run', 'build'], root, 'the PlayBlocks build');
  const tmp = mkdtempSync(join(tmpdir(), 'pb-release-'));
  try {
    const packed = spawnSync(process.execPath, [process.env.npm_execpath, 'pack', '--json', '--pack-destination', tmp], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (packed.status !== 0) fail(`npm pack failed: ${packed.stderr}`);
    const [info] = JSON.parse(packed.stdout);
    const files = info.files.map((f) => f.path);
    if (!files.includes('dist/win-helper/playblocks-win.exe'))
      fail('the packed PlayBlocks has no Windows helper (dist/win-helper/playblocks-win.exe): build the release on Windows');
    console.log(`pb: packed ${info.filename} (${files.length} files, the Windows helper inside).`);
    // A copy of this project, installing the packed PlayBlocks instead of the clone.
    const copy = join(tmp, 'project');
    cpSync(HERE, copy, {
      recursive: true,
      filter: (p) => !/[\\/](node_modules|\.playblocks|playblocks-results|test-results)([\\/]|$)/.test(p.slice(HERE.length)),
    });
    const pkg = JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8'));
    pkg.dependencies.playblocks = `file:${join(tmp, info.filename)}`;
    writeFileSync(join(copy, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
    npm(['install', '--no-audit', '--no-fund'], copy, 'installing the packed PlayBlocks');
    playblocks(join(copy, 'node_modules', 'playblocks'), ['test', QUICK_TEST], copy);
    console.log('pb: release check passed.');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const [command, ...rest] = process.argv.slice(2);
const pull = rest.includes('--pull');
const args = rest.filter((a) => a !== '--pull');
const root = playblocksRoot();
if (pull) run('git', ['-C', root, 'pull', '--ff-only'], HERE, 'git pull');
if (command === 'test' || command === 'workbench') {
  buildIfChanged(root);
  playblocks(root, [command, ...args], HERE);
} else if (command === 'release-check') releaseCheck(resolve(root));
else fail(`unknown command "${command ?? ''}": use test, workbench or release-check`);
