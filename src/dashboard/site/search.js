/* The one search (Dan, voice, 2026-12-04 14:23, agreed): the dashboard's search lives here, in one
 * file that runs in the browser and in Node alike (no file access, no browser-only features). The
 * page uses it on its own (also on GitHub Pages, where nothing runs behind it); `dashboard query`
 * loads the same file. It only builds SQL: the page runs it on sql.js, Node on node:sqlite.
 *
 * One line: key:value pairs (quotes allowed: error:"card declined"), -key:value for not, and any
 * other words search the test's title, file and title path.
 *
 *   status   passed, failed (also timed out and interrupted), skipped, ...
 *   test     the title contains (also: title, text)
 *   tag      a tag on the test (@smoke)
 *   entity   kind=id, or an id
 *   kind     a step of this kind (service, ...)
 *   steptag  a step carrying this tag
 *   error    error text contains;  scope: where the error was (test, step, ...)
 *   log      a log message contains
 *   launch   the launch id, or its start;  commit: the Git commit, or its start
 *   name     the launch name contains;  initiator: the computer or user that started the run
 *   machine  the machine the test ran on
 *   run      the run id contains
 *   version  a tool or app version: 1.56, playwright=1.56, node=24, playblocks=0.0.0, Portal=2.4
 *   since    30m, 6h, 2d, 1w;  from, to: dates
 */
((root) => {
  const KEYS = {
    status: 'status',
    test: 'text',
    title: 'text',
    text: 'text',
    tag: 'tag',
    entity: 'entity',
    kind: 'kind',
    steptag: 'steptag',
    error: 'error',
    scope: 'scope',
    log: 'log',
    launch: 'launch',
    name: 'name',
    initiator: 'initiator',
    machine: 'machine',
    commit: 'commit',
    run: 'run',
    version: 'version',
    since: 'since',
    from: 'from',
    to: 'to',
  };
  const FAILED = "('failed','timedOut','interrupted')";
  const like = (s) => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`;
  const prefix = (s) => `${String(s).replace(/[\\%_]/g, '\\$&')}%`;
  const E = " ESCAPE '\\'";

  /** A time span ("2d", "6h", "30m", "1w") as ms, or undefined. */
  function spanMs(s) {
    const m = /^(\d+(?:\.\d+)?)\s*([mhdw])$/i.exec(String(s).trim());
    return m ? Number(m[1]) * { m: 60e3, h: 3600e3, d: 86400e3, w: 604800e3 }[m[2].toLowerCase()] : undefined;
  }

  /** Read a one-line search: { set, not, text }. Words that look like key:value with an unknown key are words. */
  function parseSearch(q) {
    const set = {};
    const not = {};
    const words = [];
    for (const m of String(q || '').matchAll(/(-?)([a-z]+):("([^"]*)"|\S+)|"([^"]*)"|(\S+)/gi)) {
      const k = m[2] && KEYS[m[2].toLowerCase()];
      if (k) (m[1] ? not : set)[k] = m[4] ?? m[3];
      else words.push(m[5] ?? m[0]);
    }
    const text = [set.text, words.join(' ')].filter(Boolean).join(' ');
    if (text) set.text = text;
    return { set, not, text };
  }

  // Each key: the condition on a run (r) and its arguments. `neg` builds the "not" form.
  function cond(k, v, now) {
    switch (k) {
      case 'text':
        return [
          '(r.title LIKE ?' + E + ' OR r.file LIKE ?' + E + ' OR r.title_path LIKE ?' + E + ')',
          [like(v), like(v), like(v)],
        ];
      case 'status':
        return v === 'failed' ? [`r.status IN ${FAILED}`, []] : ['r.status = ?', [v]];
      case 'tag':
        return ['r.id IN (SELECT run FROM tags WHERE tag = ?)', [v]];
      case 'entity': {
        const i = v.indexOf('=');
        return i > 0
          ? [
              'r.id IN (SELECT run FROM entities WHERE kind = ? AND entity_id = ?)',
              [v.slice(0, i).trim(), v.slice(i + 1).trim()],
            ]
          : ['r.id IN (SELECT run FROM entities WHERE entity_id = ?)', [v.trim()]];
      }
      case 'kind':
        return ['r.id IN (SELECT run FROM stepmeta WHERE kind = ?)', [v]];
      case 'steptag':
        return ['r.id IN (SELECT run FROM stepmeta WHERE tags LIKE ?' + E + ')', [like(`"${v}"`)]];
      case 'error':
        return ['r.id IN (SELECT run FROM errors WHERE msg LIKE ?' + E + ')', [like(v)]];
      case 'scope':
        return ['r.id IN (SELECT run FROM errors WHERE scope = ?)', [v]];
      case 'log':
        return ['r.id IN (SELECT run FROM logs WHERE msg LIKE ?' + E + ')', [like(v)]];
      case 'launch':
        return ['r.launch LIKE ?' + E, [prefix(v)]];
      case 'name':
        return ['r.launch IN (SELECT id FROM launches WHERE name LIKE ?' + E + ')', [like(v)]];
      case 'initiator':
        return ['r.launch IN (SELECT id FROM launches WHERE initiator = ? OR user = ?)', [v, v]];
      case 'machine':
        return ['r.machine = ?', [v]];
      case 'commit':
        return ['r.launch IN (SELECT id FROM launches WHERE commit_sha LIKE ?' + E + ')', [prefix(v)]];
      case 'run':
        return ['r.id LIKE ?' + E, [like(v)]];
      case 'version': {
        const i = v.indexOf('=');
        const who = i > 0 ? v.slice(0, i).trim().toLowerCase() : '';
        const ver = prefix(i > 0 ? v.slice(i + 1).trim() : v.trim());
        const tool = { node: 'node_v', playwright: 'playwright_v', playblocks: 'playblocks_v' }[who];
        if (tool) return [`r.launch IN (SELECT id FROM launches WHERE ${tool} LIKE ?${E})`, [ver]];
        if (who)
          return [
            'r.id IN (SELECT run FROM appversions WHERE lower(app) = ? AND version LIKE ?' + E + ')',
            [who, ver],
          ];
        return [
          `(r.launch IN (SELECT id FROM launches WHERE node_v LIKE ?${E} OR playwright_v LIKE ?${E} OR playblocks_v LIKE ?${E})` +
            ` OR r.id IN (SELECT run FROM appversions WHERE version LIKE ?${E}))`,
          [ver, ver, ver, ver],
        ];
      }
      case 'since': {
        const ms = spanMs(v);
        return ms === undefined ? undefined : ['r.start_ms >= ?', [now - ms]];
      }
      case 'from': {
        const t = Date.parse(v);
        return Number.isNaN(t) ? undefined : ['r.start_ms >= ?', [t]];
      }
      case 'to': {
        const t = Date.parse(v);
        return Number.isNaN(t) ? undefined : ['r.start_ms <= ?', [t]];
      }
      default:
        return undefined;
    }
  }

  /**
   * The WHERE clause for a search: a one-line text, or { set, not } from parseSearch, or plain
   * filters ({ status: 'failed', tag: '@smoke' }). Returns { sql, args, problems }.
   */
  function where(search, now) {
    const at = typeof now === 'number' ? now : Date.now();
    const s =
      typeof search === 'string'
        ? parseSearch(search)
        : search && (search.set || search.not)
          ? search
          : { set: search || {}, not: {} };
    const w = [];
    const args = [];
    const problems = [];
    for (const [k, v] of Object.entries(s.set || {})) {
      if (v === '' || v === undefined || v === null) continue;
      const c = cond(k, String(v), at);
      if (!c) {
        problems.push(`${k}:${v}`);
        continue;
      }
      w.push(c[0]);
      args.push(...c[1]);
    }
    for (const [k, v] of Object.entries(s.not || {})) {
      if (v === '' || v === undefined) continue;
      const c = cond(k, String(v), at);
      if (!c) {
        problems.push(`-${k}:${v}`);
        continue;
      }
      w.push(`NOT (${c[0]})`);
      args.push(...c[1]);
    }
    return { sql: w.length ? `WHERE ${w.join(' AND ')}` : '', args, problems };
  }

  root.PbSearch = { KEYS, parseSearch, where, spanMs };
})(globalThis);
