// The possible-cause registry (batch 10, G135) and the conditions it reads (batch 14, G158, G160).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_CAUSES, causeLine, entryMatches, possibleCauses } from './causes.ts';

const flag = (condition: string, detail: string) => ({ condition, detail });

test('G135: entries match by pattern, text, code and condition', () => {
  const f = { message: 'Timeout: the VPN gateway refused', code: 'E_TIMEOUT' };
  assert.equal(entryMatches({ when: '/vpn/i', cause: 'c' }, f, []), true);
  assert.equal(entryMatches({ when: 'vpn gateway', cause: 'c' }, f, []), true);
  assert.equal(entryMatches({ when: 'code:E_TIMEOUT', cause: 'c' }, f, []), true);
  assert.equal(entryMatches({ when: 'code:E_INPUT', cause: 'c' }, f, []), false);
  assert.equal(entryMatches({ when: 'condition:unfilled', cause: 'c' }, f, []), false);
  const hits = entryMatches({ when: 'condition:unfilled', cause: 'c' }, f, [flag('unfilled', 'x')]);
  assert.ok(Array.isArray(hits) && hits.length === 1);
});

test("G135: the project's lines come first and are marked; built-in ones are still listed", () => {
  const lines = possibleCauses(
    { message: 'element is covered by another element' },
    [],
    [{ when: '/covered/', cause: 'the cookie banner may still be open', from: 'profile default' }],
  );
  assert.equal(lines[0].project, true);
  assert.equal(
    causeLine(lines[0]),
    'Possible cause (project, profile default): the cookie banner may still be open',
  );
  assert.ok(lines.some((l) => !l.project && /covering/.test(l.cause)));
});

test('G135: a project entry replaces a built-in one by its id, or drops it with off', () => {
  const msg = { message: 'element is covered' };
  const replaced = possibleCauses(
    msg,
    [],
    [{ when: '/covered/', cause: 'the overlay', replaces: 'covered' }],
  );
  assert.deepEqual(
    replaced.map((l) => l.cause),
    ['the overlay'],
  );
  const dropped = possibleCauses(msg, [], [{ when: '/covered/', cause: 'off', replaces: 'covered' }]);
  assert.equal(dropped.length, 0);
});

test('G135: pattern entries stay out when the error has its own cause; conditions never do', () => {
  const lines = possibleCauses({ message: 'the "Pay" Button is covered', own: 'a dialog may be open' }, [
    flag('unfilled', 'the value typed at step "type {{id}}" still held {{id}}'),
  ]);
  assert.deepEqual(
    lines.map((l) => l.cause),
    ['the value typed at step "type {{id}}" still held {{id}}'],
  );
});

test('G160: a pinned built-in profile of another version is a possible cause of a later failure', () => {
  const lines = possibleCauses({ message: 'not found' }, [
    flag('profile-version', 'the built-in profile "pega" is pinned to 0.9.0; PlayBlocks 1.0.0 is installed'),
  ]);
  assert.match(causeLine(lines[0]), /^Possible cause: the built-in profile "pega" is pinned to 0\.9\.0/);
});

test('G134: every built-in cause reads as a tentative cause, never an order', () => {
  for (const c of BUILTIN_CAUSES) {
    if (c.cause === '{detail}') continue;
    assert.match(c.cause, /\bmay\b|\bmight\b|\bcould\b/, c.cause);
    assert.doesNotMatch(c.cause, /^(run|set|use|add|check|install|start|open|try)\b/i, c.cause);
  }
});

test("G134: every PlayBlocks error's possible cause in the source is worded tentatively", async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = join(import.meta.dirname, '..');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name));
      else if (/\.ts$/.test(e.name) && !/\.(test|e2e)\.ts$/.test(e.name)) files.push(join(d, e.name));
    }
  };
  walk(root);
  const lit = /possibleCause:\s*('(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*")/g;
  const absolute: string[] = [];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(lit))
      if (!/^\s+in\b/.test(s.slice((m.index ?? 0) + m[0].length)) && !/\b(may|might|could)\b/.test(m[1]))
        absolute.push(`${f.slice(root.length + 1)}: ${m[1].slice(0, 80)}`);
  }
  assert.deepEqual(absolute, []);
});
