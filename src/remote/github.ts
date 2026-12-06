// The GitHub check on connect (Dan, 2026-12-06): the initiator's GitHub token is checked once per
// connection against the allowed organisation or team, through GitHub's REST API, and the answer
// is cached (by a hash of the token, never the token) so a run of many tests asks GitHub once.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface GithubRule {
  /** The organisation whose members may connect. */
  org: string;
  /** A team slug in that organisation; when set, only its members may connect. */
  team?: string;
  /** The API's address (GitHub Enterprise Server: https://ghe.example.com/api/v3). */
  api?: string;
  /** How long an answer is kept, in minutes (default 60). */
  cacheMinutes?: number;
}

export interface GithubAnswer {
  ok: boolean;
  login?: string;
  /** Why not, in a sentence (for the initiator and the server's log). */
  why?: string;
  at: number;
}

const memory = new Map<string, GithubAnswer>();

const keyOf = (token: string, rule: GithubRule) =>
  createHash('sha256')
    .update(`${token}\n${rule.org}\n${rule.team ?? ''}\n${rule.api ?? ''}`)
    .digest('hex');

function readCache(file: string | undefined): Record<string, GithubAnswer> {
  if (!file) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, GithubAnswer>;
  } catch {
    return {};
  }
}

async function ask(api: string, path: string, token: string): Promise<{ status: number; body: any }> {
  const r = await fetch(`${api.replace(/\/$/, '')}${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'playblocks-machine-server',
    },
    signal: AbortSignal.timeout(10_000),
  });
  let body: any = null;
  try {
    body = await r.json();
  } catch {}
  return { status: r.status, body };
}

/**
 * Check a token: who it belongs to (GET /user), then membership of the organisation
 * (GET /user/memberships/orgs/{org}, active) or of the team
 * (GET /orgs/{org}/teams/{team}/memberships/{login}, active).
 */
export async function checkGithubToken(
  token: string | undefined,
  rule: GithubRule,
  cacheFile?: string,
): Promise<GithubAnswer> {
  const now = Date.now();
  if (!token)
    return {
      ok: false,
      why: 'no GitHub token was sent; set GITHUB_TOKEN (or PLAYBLOCKS_GITHUB_TOKEN) on the initiator',
      at: now,
    };
  const key = keyOf(token, rule);
  const ttl = (rule.cacheMinutes ?? 60) * 60_000;
  const have = memory.get(key) ?? readCache(cacheFile)[key];
  if (have && now - have.at < ttl) return have;
  const api = rule.api ?? 'https://api.github.com';
  let answer: GithubAnswer;
  try {
    const me = await ask(api, '/user', token);
    if (me.status !== 200 || !me.body?.login)
      answer = { ok: false, why: `GitHub did not accept the token (HTTP ${me.status})`, at: now };
    else {
      const login = String(me.body.login);
      const m = rule.team
        ? await ask(
            api,
            `/orgs/${encodeURIComponent(rule.org)}/teams/${encodeURIComponent(rule.team)}/memberships/${encodeURIComponent(login)}`,
            token,
          )
        : await ask(api, `/user/memberships/orgs/${encodeURIComponent(rule.org)}`, token);
      answer =
        m.status === 200 && m.body?.state === 'active'
          ? { ok: true, login, at: now }
          : {
              ok: false,
              login,
              why: `${login} is not an active member of ${rule.team ? `the team ${rule.org}/${rule.team}` : `the organisation ${rule.org}`} (HTTP ${m.status}${m.body?.state ? `, ${m.body.state}` : ''}); the token needs the read:org scope`,
              at: now,
            };
    }
  } catch (e) {
    // GitHub not reachable is not cached: the next connection asks again.
    return { ok: false, why: `GitHub could not be asked: ${(e as Error).message}`, at: 0 };
  }
  memory.set(key, answer);
  if (cacheFile) {
    const all = readCache(cacheFile);
    for (const [k, v] of Object.entries(all)) if (now - v.at > ttl) delete all[k];
    all[key] = answer;
    try {
      mkdirSync(dirname(cacheFile), { recursive: true });
      writeFileSync(`${cacheFile}.tmp`, JSON.stringify(all));
      renameSync(`${cacheFile}.tmp`, cacheFile);
    } catch {}
  }
  return answer;
}

/** Forget cached answers (tests). */
export function forgetGithubAnswers(): void {
  memory.clear();
}
