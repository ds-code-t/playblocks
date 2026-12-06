// Log template miners and scores used by run-all.mjs.
// Plain Node 22. No dependencies. Algorithms are written from the papers and
// from the Drain3 control flow (MIT), not copied from that project.

export const PARAM = '<*>';

export function tokenize(line) {
  const parts = String(line).trim().split(/\s+/);
  if (parts.length === 1 && parts[0] === '') return [];
  return parts;
}

function hasDigit(token) {
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    if (c >= 48 && c <= 57) return true;
  }
  return false;
}

/** UUIDs, hex, IPs, URLs, then any number. Quoted text stays. */
export function maskNarrow(line) {
  return String(line)
    .replace(/\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g, PARAM)
    .replace(/\b0x[0-9a-fA-F]+\b/g, PARAM)
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, PARAM)
    .replace(/https?:\/\/\S+/g, PARAM)
    .replace(/\d+(?:\.\d+)?/g, PARAM);
}

/** Quoted strings first, then the narrow mask. */
export function maskWide(line) {
  const quoted = String(line)
    .replace(/"[^"\n]*"/g, '"<*>"')
    .replace(/'[^'\n]*'/g, "'<*>'");
  return maskNarrow(quoted);
}

export function seqDist(template, tokens) {
  let sim = 0;
  let params = 0;
  for (let i = 0; i < template.length; i++) {
    if (template[i] === PARAM) {
      params++;
      continue;
    }
    if (template[i] === tokens[i]) sim++;
  }
  const score = template.length === 0 ? 1 : sim / template.length;
  return [score, params];
}

function makeTemplate(a, b) {
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] === b[i] ? a[i] : PARAM;
  return out;
}

function bestCluster(clusters, ids, tokens, simTh) {
  let best = null;
  let bestSim = -1;
  let bestParams = -1;
  for (let i = 0; i < ids.length; i++) {
    const cluster = clusters[ids[i]];
    const [sim, params] = seqDist(cluster.template, tokens);
    if (sim > bestSim || (sim === bestSim && params > bestParams)) {
      bestSim = sim;
      bestParams = params;
      best = cluster;
    }
  }
  if (best && bestSim >= simTh) return best;
  return null;
}

/**
 * Drain3 tree. depth 4 means: root, token-count, then one token, then the clusters.
 * Numeric tokens are routed through <*>. Default similarity in Drain3 is 0.4.
 * https://github.com/logpai/Drain3/blob/master/drain3/drain.py
 */
export class Drain3 {
  constructor({ depth = 4, sim = 0.4, maxChildren = 100, numeric = true } = {}) {
    if (depth < 3) throw new Error('depth must be at least 3');
    this.maxNodeDepth = depth - 2;
    this.sim = sim;
    this.maxChildren = maxChildren;
    this.numeric = numeric;
    this.root = { kids: new Map(), clusters: [] };
    this.clusters = [];
  }

  add(line) {
    const tokens = tokenize(line);
    const found = this.#search(tokens);
    if (!found) {
      const cluster = { id: this.clusters.length, template: tokens.slice(), size: 1 };
      this.clusters.push(cluster);
      this.#insert(cluster);
      return cluster.id;
    }
    found.template = makeTemplate(found.template, tokens);
    found.size++;
    return found.id;
  }

  #search(tokens) {
    const n = tokens.length;
    let node = this.root.kids.get(String(n));
    if (!node) return null;
    if (n === 0) return this.clusters[node.clusters[0]] ?? null;
    let depth = 1;
    for (const token of tokens) {
      if (depth >= this.maxNodeDepth || depth === n) break;
      const next = node.kids.get(token) || node.kids.get(PARAM);
      if (!next) return null;
      node = next;
      depth++;
    }
    return bestCluster(this.clusters, node.clusters, tokens, this.sim);
  }

  #insert(cluster) {
    const tokens = cluster.template;
    const n = tokens.length;
    const key = String(n);
    let node = this.root.kids.get(key);
    if (!node) {
      node = { kids: new Map(), clusters: [] };
      this.root.kids.set(key, node);
    }
    if (n === 0) {
      node.clusters = [cluster.id];
      return;
    }
    let depth = 1;
    for (const token of tokens) {
      if (depth >= this.maxNodeDepth || depth >= n) {
        node.clusters.push(cluster.id);
        return;
      }
      if (!node.kids.has(token)) {
        if (this.numeric && hasDigit(token)) {
          let wild = node.kids.get(PARAM);
          if (!wild) {
            wild = { kids: new Map(), clusters: [] };
            node.kids.set(PARAM, wild);
          }
          node = wild;
        } else if (node.kids.has(PARAM)) {
          if (node.kids.size < this.maxChildren) {
            const created = { kids: new Map(), clusters: [] };
            node.kids.set(token, created);
            node = created;
          } else {
            node = node.kids.get(PARAM);
          }
        } else if (node.kids.size + 1 < this.maxChildren) {
          const created = { kids: new Map(), clusters: [] };
          node.kids.set(token, created);
          node = created;
        } else if (node.kids.size + 1 === this.maxChildren) {
          const wild = { kids: new Map(), clusters: [] };
          node.kids.set(PARAM, wild);
          node = wild;
        } else {
          node = node.kids.get(PARAM);
        }
      } else {
        node = node.kids.get(token);
      }
      depth++;
    }
  }
}

/**
 * The ICWS 2017 / logparser tree: depth 4 walks three prefix tokens.
 * A word that changes inside that prefix (a user name) splits the tree.
 */
export class DrainPaper {
  constructor({ depth = 4, sim = 0.5, maxChildren = 100 } = {}) {
    this.depth = depth;
    this.sim = sim;
    this.maxChildren = maxChildren;
    this.root = { kids: new Map(), clusters: null };
    this.clusters = [];
  }

  add(line) {
    const tokens = tokenize(line);
    const found = this.#search(tokens);
    if (!found) {
      const cluster = { id: this.clusters.length, template: tokens.slice(), size: 1 };
      this.clusters.push(cluster);
      this.#insert(cluster);
      return cluster.id;
    }
    found.template = makeTemplate(found.template, tokens);
    found.size++;
    return found.id;
  }

  #search(tokens) {
    const n = tokens.length;
    let node = this.root.kids.get(String(n));
    if (!node) return null;
    let depth = 1;
    for (const token of tokens) {
      if (depth >= this.depth || depth > n) break;
      if (node.clusters) return bestCluster(this.clusters, node.clusters, tokens, this.sim);
      const next = node.kids.get(token) || node.kids.get(PARAM);
      if (!next) return null;
      node = next;
      depth++;
    }
    if (!node.clusters) return null;
    return bestCluster(this.clusters, node.clusters, tokens, this.sim);
  }

  #insert(cluster) {
    const tokens = cluster.template;
    const n = tokens.length;
    const key = String(n);
    let node = this.root.kids.get(key);
    if (!node) {
      node = { kids: new Map(), clusters: null };
      this.root.kids.set(key, node);
    }
    let depth = 1;
    for (const token of tokens) {
      if (depth >= this.depth || depth > n) break;
      const routed = hasDigit(token) ? PARAM : token;
      if (!node.kids.has(routed)) {
        if (node.kids.has(PARAM) && node.kids.size >= this.maxChildren && routed !== PARAM) {
          node = node.kids.get(PARAM);
        } else if (!node.kids.has(PARAM) && node.kids.size + 1 >= this.maxChildren && routed !== PARAM) {
          const wild = { kids: new Map(), clusters: null };
          node.kids.set(PARAM, wild);
          node = wild;
        } else {
          const created = { kids: new Map(), clusters: null };
          node.kids.set(routed, created);
          node = created;
        }
      } else {
        node = node.kids.get(routed);
      }
      depth++;
    }
    if (!node.clusters) node.clusters = [];
    node.clusters.push(cluster.id);
  }
}

const KEEP_WORD = new Set([
  'login', 'payment', 'timeout', 'visible', 'detached', 'denied', 'error', 'failed',
  'click', 'fill', 'expect', 'covered', 'refused', 'authorized', 'exceeded', 'hidden',
  'intercepts', 'reading', 'certificate', 'issuer',
]);

/**
 * Linear merge that will not turn a failure word into <*>.
 * A digit token may vary. Any other single token may vary.
 * Two differing failure words refuse the merge (login vs payment).
 */
export class GuardedMerge {
  constructor() {
    this.byLen = new Map();
    this.clusters = [];
  }

  add(line) {
    const tokens = tokenize(line);
    const list = this.byLen.get(tokens.length) ?? [];
    let found = null;
    let bestSim = -1;
    for (const id of list) {
      const cluster = this.clusters[id];
      if (!guardAllows(cluster.template, tokens)) continue;
      const [sim] = seqDist(cluster.template, tokens);
      if (sim > bestSim) {
        bestSim = sim;
        found = cluster;
      }
    }
    if (!found) {
      const cluster = { id: this.clusters.length, template: tokens.slice(), size: 1 };
      this.clusters.push(cluster);
      list.push(cluster.id);
      this.byLen.set(tokens.length, list);
      return cluster.id;
    }
    found.template = makeTemplate(found.template, tokens);
    found.size++;
    return found.id;
  }
}

function guardAllows(template, tokens) {
  if (template.length !== tokens.length) return false;
  let free = 0;
  for (let i = 0; i < template.length; i++) {
    if (template[i] === tokens[i] || template[i] === PARAM) continue;
    const left = template[i];
    const right = tokens[i];
    if (KEEP_WORD.has(left) || KEEP_WORD.has(right)) return false;
    if (!hasDigit(left) && !hasDigit(right)) free++;
    if (free > 1) return false;
  }
  return true;
}

/** Same similarity rule as Drain, but every same-length cluster is a candidate. */
export class LinearMerge {
  constructor({ sim = 0.5 } = {}) {
    this.sim = sim;
    this.byLen = new Map();
    this.clusters = [];
  }

  add(line) {
    const tokens = tokenize(line);
    const list = this.byLen.get(tokens.length) ?? [];
    const found = bestCluster(this.clusters, list, tokens, this.sim);
    if (!found) {
      const cluster = { id: this.clusters.length, template: tokens.slice(), size: 1 };
      this.clusters.push(cluster);
      list.push(cluster.id);
      this.byLen.set(tokens.length, list);
      return cluster.id;
    }
    found.template = makeTemplate(found.template, tokens);
    found.size++;
    return found.id;
  }
}

/**
 * Online LCS merge, Spell's idea (Du and Li). Different lengths can join.
 * The stored template shrinks to the shared token sequence.
 */
export class SpellMerge {
  constructor({ sim = 0.5, maxScan = 80 } = {}) {
    this.sim = sim;
    this.maxScan = maxScan;
    this.clusters = [];
  }

  add(line) {
    const tokens = tokenize(line);
    let best = null;
    let bestScore = -1;
    const start = Math.max(0, this.clusters.length - this.maxScan);
    for (let i = start; i < this.clusters.length; i++) {
      const cluster = this.clusters[i];
      const shared = lcsLen(cluster.template, tokens);
      const score = shared / Math.max(cluster.template.length, tokens.length, 1);
      if (score > bestScore) {
        bestScore = score;
        best = cluster;
      }
    }
    if (best && bestScore >= this.sim) {
      best.template = lcsTokens(best.template, tokens);
      best.size++;
      return best.id;
    }
    const cluster = { id: this.clusters.length, template: tokens.slice(), size: 1 };
    this.clusters.push(cluster);
    return cluster.id;
  }
}

function lcsLen(a, b) {
  let prev = new Uint16Array(b.length + 1);
  let cur = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    const swap = prev;
    prev = cur;
    cur = swap;
    cur.fill(0);
  }
  return prev[b.length];
}

function lcsTokens(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const out = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      out.push(a[i - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  out.reverse();
  return out.length ? out : [PARAM];
}

export function exactIds(lines, mask) {
  const map = new Map();
  const ids = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const key = mask ? mask(lines[i]) : lines[i];
    let id = map.get(key);
    if (id === undefined) {
      id = map.size;
      map.set(key, id);
    }
    ids[i] = id;
  }
  return { ids, clusters: map.size };
}

/** First line only, narrow mask. The crash-signature idea (message head, not the stack). */
export function signatureIds(lines) {
  const map = new Map();
  const ids = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const head = maskNarrow(String(lines[i]).split('\n')[0]);
    let id = map.get(head);
    if (id === undefined) {
      id = map.size;
      map.set(head, id);
    }
    ids[i] = id;
  }
  return { ids, clusters: map.size };
}

/**
 * Grouping accuracy from Zhu et al., ICSE 2019.
 * A predicted group counts only when it is exactly one ground-truth group.
 */
export function groupingAccuracy(truth, pred) {
  const truthSize = new Map();
  for (const t of truth) truthSize.set(t, (truthSize.get(t) ?? 0) + 1);
  const groups = new Map();
  for (let i = 0; i < pred.length; i++) {
    let g = groups.get(pred[i]);
    if (!g) {
      g = [];
      groups.set(pred[i], g);
    }
    g.push(i);
  }
  let correct = 0;
  for (const idxs of groups.values()) {
    const t = truth[idxs[0]];
    let same = true;
    for (let k = 1; k < idxs.length; k++) {
      if (truth[idxs[k]] !== t) {
        same = false;
        break;
      }
    }
    if (same && idxs.length === truthSize.get(t)) correct += idxs.length;
  }
  return correct / truth.length;
}

/** Adjusted Rand index. 1 is the same grouping, 0 is chance. */
export function adjustedRand(a, b) {
  const n = a.length;
  const cont = new Map();
  const row = new Map();
  const col = new Map();
  for (let i = 0; i < n; i++) {
    const ka = a[i];
    const kb = b[i];
    cont.set(`${ka}\0${kb}`, (cont.get(`${ka}\0${kb}`) ?? 0) + 1);
    row.set(ka, (row.get(ka) ?? 0) + 1);
    col.set(kb, (col.get(kb) ?? 0) + 1);
  }
  const c2 = (x) => (x * (x - 1)) / 2;
  let sumij = 0;
  for (const v of cont.values()) sumij += c2(v);
  let sumi = 0;
  for (const v of row.values()) sumi += c2(v);
  let sumj = 0;
  for (const v of col.values()) sumj += c2(v);
  const total = c2(n);
  if (total === 0) return 1;
  const expected = (sumi * sumj) / total;
  const max = 0.5 * (sumi + sumj);
  if (max === expected) return 1;
  return (sumij - expected) / (max - expected);
}

/**
 * On lines whose cause is not null: purity of clusters, and how much of each
 * cause landed in one cluster (1 means the cause was not split).
 */
export function causeScores(causes, pred) {
  const idx = [];
  for (let i = 0; i < causes.length; i++) if (causes[i] != null) idx.push(i);
  const truth = idx.map((i) => causes[i]);
  const labels = idx.map((i) => pred[i]);
  const byPred = new Map();
  const byCause = new Map();
  for (let i = 0; i < labels.length; i++) {
    let p = byPred.get(labels[i]);
    if (!p) {
      p = new Map();
      byPred.set(labels[i], p);
    }
    p.set(truth[i], (p.get(truth[i]) ?? 0) + 1);
    let c = byCause.get(truth[i]);
    if (!c) {
      c = new Map();
      byCause.set(truth[i], c);
    }
    c.set(labels[i], (c.get(labels[i]) ?? 0) + 1);
  }
  let pure = 0;
  let counted = 0;
  for (const hist of byPred.values()) {
    let size = 0;
    let top = 0;
    for (const n of hist.values()) {
      size += n;
      if (n > top) top = n;
    }
    pure += top;
    counted += size;
  }
  const perCause = {};
  let keepSum = 0;
  for (const [cause, hist] of byCause) {
    let size = 0;
    let top = 0;
    for (const n of hist.values()) {
      size += n;
      if (n > top) top = n;
    }
    perCause[cause] = { lines: size, keptTogether: top / size, clusters: hist.size };
    keepSum += top / size;
  }
  return {
    lines: idx.length,
    clusters: byPred.size,
    causes: byCause.size,
    purity: counted ? pure / counted : 1,
    keptTogether: byCause.size ? keepSum / byCause.size : 1,
    ari: adjustedRand(truth, labels),
    perCause,
  };
}

export function feed(miner, lines) {
  const ids = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) ids[i] = miner.add(lines[i]);
  return { ids, clusters: miner.clusters.length };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function round(n, digits = 4) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
