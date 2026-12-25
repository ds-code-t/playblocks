// Session D experiments: template mining, similarity spans, anomaly rules, synthetic screens.
// Rerun from the repo root:
//   node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-all.mjs
// Node 22. No packages. Writes results/summary.json next to this file.
// Seed 20261206. The same seed reprints the same numbers.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  Drain3,
  DrainPaper,
  GuardedMerge,
  LinearMerge,
  SpellMerge,
  adjustedRand,
  causeScores,
  exactIds,
  feed,
  groupingAccuracy,
  maskNarrow,
  maskWide,
  mulberry32,
  round,
  signatureIds,
} from './mine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'results');
const SEED = 20261206;
const N = 40000;

const NAMES = ['Pay', 'Cancel', 'Save', 'Next', 'Search'];
const SELS = ['#pay', '#cancel', '#save', '.primary', '[data-testid=pay]'];
const USERS = ['alice', 'bob', 'carol', 'dave', 'erin'];
const PROPS = ['id', 'name', 'total', 'cart'];
const FILES = ['checkout.js', 'pay.js', 'app.js', 'vendor.js'];
const HOSTS = ['shop.example', 'api.shop.example', 'cdn.shop.example'];

function pick(rng, list) {
  return list[(rng() * list.length) | 0];
}
function digits(rng, lo, hi) {
  return String(lo + ((rng() * (hi - lo + 1)) | 0));
}
function uuid(rng) {
  const h = () => ((rng() * 0xffffffff) >>> 0).toString(16).padStart(8, '0');
  return `${h().slice(0, 8)}-${h().slice(0, 4)}-4${h().slice(0, 3)}-a${h().slice(0, 3)}-${h()}${h().slice(0, 4)}`;
}
function url(rng) {
  return `https://${pick(rng, HOSTS)}/${pick(rng, ['api', 'cart', 'pay'])}/${digits(rng, 10, 9999)}`;
}
function frame(rng) {
  return `at ${pick(rng, FILES)}:${digits(rng, 10, 400)}:${digits(rng, 1, 40)}`;
}

function patterns() {
  return [
    { truth: 'click', cause: null, fn: (rng) => `phrase click the "${pick(rng, NAMES)}" Button ok ${digits(rng, 8, 400)}ms` },
    { truth: 'fill', cause: null, fn: (rng) => `phrase fill the "${pick(rng, NAMES)}" Textbox ok ${digits(rng, 8, 400)}ms` },
    { truth: 'expect', cause: null, fn: (rng) => `phrase expect the "${pick(rng, NAMES)}" Text ok ${digits(rng, 4, 80)}ms` },
    { truth: 'get200', cause: null, fn: (rng) => `GET ${url(rng)} 200 ${digits(rng, 5, 900)}ms` },
    { truth: 'get304', cause: null, fn: (rng) => `GET ${url(rng)} 304 ${digits(rng, 2, 40)}ms` },
    { truth: 'debug', cause: null, fn: (rng) => `console debug: render ${pick(rng, NAMES)} #${digits(rng, 1, 5000)}` },
    { truth: 'nav', cause: null, fn: (rng) => `navigation to ${url(rng)} committed` },
    { truth: 'ws', cause: null, fn: (rng) => `ws connected ${url(rng)}` },
    { truth: 'session', cause: null, fn: (rng) => `session ${uuid(rng)} saved for user ${pick(rng, USERS)}` },
    { truth: 'timeout-locator', cause: 'timeout', fn: (rng) => `Timeout ${pick(rng, ['5000', '30000', '60000'])}ms exceeded while waiting for locator('${pick(rng, SELS)}')` },
    { truth: 'timeout-role', cause: 'timeout', fn: (rng) => `locator timed out after ${digits(rng, 5000, 30000)}ms: getByRole('button', { name: '${pick(rng, NAMES)}' })` },
    { truth: 'timeout-test', cause: 'timeout', fn: (rng) => `Test timeout of ${digits(rng, 10000, 60000)}ms exceeded.` },
    { truth: 'err-refused', cause: 'refused', fn: (rng) => `page.goto: net::ERR_CONNECTION_REFUSED at ${url(rng)}` },
    { truth: 'econn', cause: 'refused', fn: (rng) => `fetch failed: connect ECONNREFUSED 127.0.0.1:${pick(rng, ['443', '8443', '3000'])}` },
    { truth: 'refused-prose', cause: 'refused', fn: (rng) => `the server refused the connection to ${pick(rng, HOSTS)}` },
    { truth: 'snag-wrong', cause: 'snag', fn: () => 'console error: "Something went wrong"' },
    { truth: 'snag-unexpected', cause: 'snag', fn: () => 'console error: "An unexpected error occurred"' },
    { truth: 'snag-hit', cause: 'snag', fn: () => 'console error: "We hit a snag. Please try again."' },
    { truth: 'http401', cause: 'denied', fn: (rng) => `GET ${url(rng)} 401 ${digits(rng, 5, 200)}ms` },
    { truth: 'denied-quote', cause: 'denied', fn: () => 'console error: "access denied"' },
    { truth: 'denied-prose', cause: 'denied', fn: () => 'console error: "You are not authorized to view this page"' },
    { truth: 'detach-playwright', cause: 'detached', fn: (rng) => `locator.click: Element is not attached to the DOM: ${pick(rng, SELS)}` },
    { truth: 'detach-frame', cause: 'detached', fn: (rng) => `Error: element was detached from the DOM\n    ${frame(rng)}` },
    { truth: 'detach-node', cause: 'detached', fn: (rng) => `Node is detached: ${pick(rng, SELS)}` },
    { truth: 'covered-pointer', cause: 'covered', fn: (rng) => `locator.click: ${pick(rng, SELS)} intercepts pointer events` },
    { truth: 'covered-by', cause: 'covered', fn: (rng) => `element is covered by "${pick(rng, NAMES)} banner"` },
    { truth: 'not-visible', cause: 'notvisible', fn: (rng) => `locator.click: Element is not visible: ${pick(rng, SELS)}` },
    { truth: 'hidden-prose', cause: 'notvisible', fn: (rng) => `hidden from the view: ${pick(rng, SELS)}` },
    { truth: 'tobevisible', cause: 'notvisible', fn: (rng) => `expect(locator).toBeVisible() failed for "${pick(rng, NAMES)}"` },
    { truth: 'cert-err', cause: 'cert', fn: (rng) => `net::ERR_CERT_AUTHORITY_INVALID at ${url(rng)}` },
    { truth: 'cert-issuer', cause: 'cert', fn: () => 'unable to get local issuer certificate' },
    {
      truth: 'stack2',
      cause: 'stack',
      fn: (rng) =>
        `TypeError: Cannot read properties of undefined (reading '${pick(rng, PROPS)}')\n    ${frame(rng)}\n    ${frame(rng)}`,
    },
    {
      truth: 'stack4',
      cause: 'stack',
      fn: (rng) =>
        `TypeError: Cannot read properties of undefined (reading '${pick(rng, PROPS)}')\n    ${frame(rng)}\n    ${frame(rng)}\n    ${frame(rng)}\n    ${frame(rng)}`,
    },
    { truth: 'login-fail', cause: 'loginfail', fn: (rng) => `user ${pick(rng, USERS)} failed login at ${digits(rng, 1700000000, 1800000000)}` },
    { truth: 'pay-fail', cause: 'payfail', fn: (rng) => `user ${pick(rng, USERS)} failed payment at ${digits(rng, 1700000000, 1800000000)}` },
  ];
}

function generate(n, seed) {
  const rng = mulberry32(seed);
  const specs = patterns();
  const lines = new Array(n);
  const truth = new Array(n);
  const causes = new Array(n);
  for (let i = 0; i < n; i++) {
    const spec = specs[i % specs.length];
    lines[i] = spec.fn(rng);
    truth[i] = spec.truth;
    causes[i] = spec.cause;
  }
  // Shuffle with the same rng so methods cannot cheat on blocks of one template,
  // and so Drain's online tree sees a mixed stream.
  for (let i = n - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [lines[i], lines[j]] = [lines[j], lines[i]];
    [truth[i], truth[j]] = [truth[j], truth[i]];
    [causes[i], causes[j]] = [causes[j], causes[i]];
  }
  return { lines, truth, causes, templates: new Set(truth).size };
}

const SIGNAL_DEFAULTS = [
  ['snag', /something went wrong|an unexpected error|an error occurred|try again later|internal server error|service unavailable/i],
  ['denied', /access denied|forbidden|not authorized|session expired|logged out|please sign in again/i],
  ['missing', /page not found|\b404\b/i],
  ['cert', /ERR_CERT_|unable to get local issuer certificate|self-signed certificate|certificate has expired/i],
  ['proxy', /ERR_PROXY_|Proxy Authentication Required/i],
  ['covered', /covered|intercepts pointer events/i],
];

const SIGNAL_PRACTICAL = [
  ...SIGNAL_DEFAULTS,
  ['timeout', /timeout/i],
  ['refused', /ERR_CONNECTION_REFUSED|ECONNREFUSED|\bERR_/i],
  ['detached', /detached/i],
  ['notvisible', /not visible|toBeVisible/i],
  ['http401', /\b401\b|unauthorized/i],
];

function signalIds(lines, rules) {
  const map = new Map();
  const ids = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    let name = null;
    for (const [rule, re] of rules) {
      if (re.test(lines[i])) {
        name = rule;
        break;
      }
    }
    const key = name ?? `other:${maskNarrow(lines[i])}`;
    let id = map.get(key);
    if (id === undefined) {
      id = map.size;
      map.set(key, id);
    }
    ids[i] = id;
  }
  return { ids, clusters: map.size };
}

function scoreMethod(name, ids, clusters, ms, truth, causes) {
  const causesOnly = causeScores(causes, ids);
  return {
    method: name,
    ms: round(ms, 1),
    linesPerSec: Math.round((truth.length / ms) * 1000),
    clusters,
    truthTemplates: new Set(truth).size,
    groupingAccuracy: round(groupingAccuracy(truth, ids)),
    ariTemplates: round(adjustedRand(truth, ids)),
    causeAri: round(causesOnly.ari),
    causePurity: round(causesOnly.purity),
    causeKeptTogether: round(causesOnly.keptTogether),
    perCause: Object.fromEntries(
      Object.entries(causesOnly.perCause).map(([k, v]) => [
        k,
        { lines: v.lines, keptTogether: round(v.keptTogether), clusters: v.clusters },
      ]),
    ),
  };
}

function timeFeed(factory, lines) {
  const t0 = performance.now();
  const mined = feed(factory(), lines);
  return { ...mined, ms: performance.now() - t0 };
}

function timeExact(lines, mask) {
  const t0 = performance.now();
  const mined = exactIds(lines, mask);
  return { ...mined, ms: performance.now() - t0 };
}

function sanity() {
  const cases = [
    ['Timeout 10ms exceeded while waiting', 'Timeout 20ms exceeded while waiting'],
    ['user alice logged in', 'user bob logged in'],
    ['user alice failed login at 100', 'user bob failed payment at 200'],
  ];
  const out = [];
  for (const pair of cases) {
    const a = new Drain3({ sim: 0.4 });
    const b = new DrainPaper({ sim: 0.5 });
    const c = new LinearMerge({ sim: 0.5 });
    out.push({
      lines: pair,
      drain3clusters: new Set(pair.map((line) => a.add(line))).size,
      drain3template: a.clusters.map((cl) => cl.template.join(' ')),
      paperClusters: new Set(pair.map((line) => b.add(line))).size,
      paperTemplate: b.clusters.map((cl) => cl.template.join(' ')),
      linearClusters: new Set(pair.map((line) => c.add(line))).size,
      linearTemplate: c.clusters.map((cl) => cl.template.join(' ')),
    });
  }
  const timeouts = out[0];
  if (timeouts.drain3clusters !== 1 || timeouts.linearClusters !== 1) {
    throw new Error(`sanity failed: timeout lines did not group ${JSON.stringify(timeouts)}`);
  }
  return out;
}

function stability() {
  const rng = mulberry32(SEED + 7);
  const specs = [
    { truth: 'click', fn: (r) => `phrase click the "${pick(r, NAMES)}" Button ok ${digits(r, 8, 400)}ms` },
    { truth: 'get', fn: (r) => `GET ${url(r)} 200 ${digits(r, 5, 900)}ms` },
    { truth: 'timeout', fn: (r) => `Timeout ${digits(r, 5000, 30000)}ms exceeded while waiting for locator('${pick(r, SELS)}')` },
    { truth: 'login', fn: (r) => `user ${pick(r, USERS)} failed login at ${digits(r, 1700000000, 1800000000)}` },
    { truth: 'session', fn: (r) => `session ${uuid(r)} saved for user ${pick(r, USERS)}` },
    { truth: 'cert', fn: (r) => `net::ERR_CERT_AUTHORITY_INVALID at ${url(r)}` },
    { truth: 'stack', fn: (r) => `TypeError: Cannot read properties of undefined (reading '${pick(r, PROPS)}')\n    ${frame(r)}\n    ${frame(r)}` },
    { truth: 'refused', fn: () => 'the server refused the connection to shop.example' },
  ];
  const runs = 40;
  const perRun = 40;
  const lines = [];
  const runOf = [];
  for (let run = 0; run < runs; run++) {
    for (let i = 0; i < perRun; i++) {
      const spec = specs[i % specs.length];
      lines.push(spec.fn(rng));
      runOf.push(run);
    }
  }
  const methods = {
    exact: () => exactIds(lines).ids,
    'mask-narrow': () => exactIds(lines, maskNarrow).ids,
    'mask-wide': () => exactIds(lines, maskWide).ids,
    'drain3-0.4': () => feed(new Drain3({ sim: 0.4 }), lines).ids,
    'drain3-mask-0.5': () => feed(new Drain3({ sim: 0.5 }), lines.map(maskNarrow)).ids,
    'paper-0.5': () => feed(new DrainPaper({ sim: 0.5 }), lines).ids,
    'linear-0.5': () => feed(new LinearMerge({ sim: 0.5 }), lines).ids,
    'linear-mask-0.6': () => feed(new LinearMerge({ sim: 0.6 }), lines.map(maskNarrow)).ids,
    guarded: () => feed(new GuardedMerge(), lines).ids,
    signature: () => signatureIds(lines).ids,
  };
  const rows = [];
  for (const [name, run] of Object.entries(methods)) {
    const ids = run();
    const firstSeen = new Map();
    for (let i = 0; i < ids.length; i++) if (!firstSeen.has(ids[i])) firstSeen.set(ids[i], runOf[i]);
    let bornLast = 0;
    const last = runs - 1;
    for (let i = 0; i < ids.length; i++) if (runOf[i] === last && firstSeen.get(ids[i]) === last) bornLast++;
    const lastLines = perRun;
    rows.push({
      method: name,
      clusters: firstSeen.size,
      truth: specs.length,
      newIdsOnLastRun: bornLast,
      lastRunLines: lastLines,
    });
  }
  return { runs, perRun, truthTemplates: specs.length, rows };
}

function lcsEdit(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const ops = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      ops.push('eq');
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      ops.push('ins');
      j--;
    } else {
      ops.push('del');
      i--;
    }
  }
  ops.reverse();
  const spans = [];
  let s = 0;
  for (let k = 1; k <= ops.length; k++) {
    if (k === ops.length || ops[k] !== ops[s]) {
      spans.push({ kind: ops[s], count: k - s });
      s = k;
    }
  }
  return {
    equal: ops.filter((op) => op === 'eq').length,
    deleted: ops.filter((op) => op === 'del').length,
    inserted: ops.filter((op) => op === 'ins').length,
    spans,
  };
}

function stepKeyReport(base, run) {
  const keys = [...new Set([...Object.keys(base), ...Object.keys(run)])].sort();
  const steps = keys.map((key) => {
    const left = base[key] ?? [];
    const right = run[key] ?? [];
    const same = left.length === right.length && left.every((v, i) => v === right[i]);
    return {
      key,
      same,
      missingFromBase: base[key] == null,
      missingFromRun: run[key] == null,
    };
  });
  const spans = [];
  let s = 0;
  for (let i = 1; i <= steps.length; i++) {
    if (i === steps.length || steps[i].same !== steps[s].same) {
      spans.push({
        kind: steps[s].same ? 'agree' : 'diverge',
        from: steps[s].key,
        to: steps[i - 1].key,
        steps: i - s,
      });
      s = i;
    }
  }
  return { steps, spans, diverged: steps.filter((st) => !st.same).map((st) => st.key) };
}

function jaccard(a, b) {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 1 : inter / union;
}

function spansExperiment() {
  const base = {
    s01: ['open'],
    s02: ['fill'],
    s03: ['click'],
    s04: ['get200', 'click'],
    s05: ['expect'],
    s06: ['click'],
    s07: ['get200'],
    s08: ['shot'],
    s09: ['expect'],
    s10: ['click'],
    s11: ['get200'],
    s12: ['shot'],
  };
  const flat = (steps) => Object.keys(steps).sort().flatMap((key) => steps[key]);
  const diverge = structuredClone(base);
  diverge.s05 = ['timeout'];
  diverge.s06 = ['timeout'];
  const inserted = structuredClone(base);
  inserted.s04 = ['get200', 'click', 'retry', 'click'];
  const sameIds = structuredClone(base);
  const badParse = {};
  let n = 0;
  for (const key of Object.keys(base)) badParse[key] = base[key].map(() => `u${n++}`);
  const other = {
    r01: ['open'],
    r02: ['fill'],
    r03: ['timeout'],
    r04: ['shot'],
  };
  const baseFlat = flat(base);
  const cases = {
    identical: base,
    parameterNoiseSameTemplates: sameIds,
    divergeAtS05S06: diverge,
    extraRetryInsideS04: inserted,
    badParserNewIdPerLine: badParse,
  };
  const out = {};
  for (const [name, steps] of Object.entries(cases)) {
    const keyed = stepKeyReport(base, steps);
    const diff = lcsEdit(baseFlat, flat(steps));
    out[name] = {
      stepKeyDiverged: keyed.diverged,
      stepKeySpans: keyed.spans,
      flatEdit: diff,
      jaccard: round(jaccard(baseFlat, flat(steps))),
    };
  }
  const otherFlat = flat(other);
  const baseSet = new Set(baseFlat);
  const otherSet = new Set(otherFlat);
  const cross = {
    sharedTemplates: [...baseSet].filter((id) => otherSet.has(id)),
    onlyInOtherTest: [...otherSet].filter((id) => !baseSet.has(id)),
    jaccardWithCheckout: round(jaccard(baseFlat, otherFlat)),
    stepKeyDivergedIfForcedOntoCheckoutKeys: stepKeyReport(base, {
      ...Object.fromEntries(Object.keys(base).map((key) => [key, other[key] ?? ['absent']])),
    }).diverged.length,
  };
  return { baseSteps: Object.keys(base).length, cases: out, crossTest: cross };
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = (s.length / 2) | 0;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function anomalyExperiment() {
  const rng = mulberry32(SEED + 3);
  const normal = () => {
    const seq = ['click', 'get200', 'fill', 'get200', 'click', 'expect', 'get200', 'shot'];
    if (rng() < 0.15) seq.splice(1, 0, 'click');
    if (rng() < 0.1) seq.push('debug');
    return seq;
  };
  const baseline = Array.from({ length: 80 }, normal);
  const pairSet = new Set();
  const countMax = new Map();
  const countSamples = new Map();
  for (const seq of baseline) {
    for (let i = 0; i < seq.length; i++) {
      countMax.set(seq[i], Math.max(countMax.get(seq[i]) ?? 0, 0));
    }
    const counts = new Map();
    for (const t of seq) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const [t, n] of counts) {
      countMax.set(t, Math.max(countMax.get(t) ?? 0, n));
      if (!countSamples.has(t)) countSamples.set(t, []);
      countSamples.get(t).push(n);
    }
    for (const t of countMax.keys()) if (!counts.has(t)) countSamples.get(t).push(0);
    for (let i = 1; i < seq.length; i++) pairSet.add(`${seq[i - 1]}>${seq[i]}`);
  }
  const vocab = [...countMax.keys()];
  const mean = new Map(vocab.map((t) => [t, countSamples.get(t).reduce((s, n) => s + n, 0) / baseline.length]));

  function vector(seq) {
    const counts = new Map();
    for (const t of seq) counts.set(t, (counts.get(t) ?? 0) + 1);
    return vocab.map((t) => counts.get(t) ?? 0);
  }
  function cosineToMean(seq) {
    const v = vector(seq);
    const m = vocab.map((t) => mean.get(t));
    let dot = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i < v.length; i++) {
      dot += v[i] * m[i];
      a += v[i] * v[i];
      b += m[i] * m[i];
    }
    if (a === 0 || b === 0) return 1;
    return 1 - dot / Math.sqrt(a * b);
  }
  const baseDist = baseline.map(cosineToMean);
  const distCut = Math.max(...baseDist) + 1e-9;

  function ruleFlags(seq, { surgeSlack = 5 } = {}) {
    const counts = new Map();
    for (const t of seq) counts.set(t, (counts.get(t) ?? 0) + 1);
    const reasons = [];
    for (const [t, n] of counts) {
      if (!countMax.has(t)) reasons.push(`new:${t}`);
      else if (n >= (countMax.get(t) ?? 0) + surgeSlack) reasons.push(`surge:${t}`);
    }
    for (let i = 1; i < seq.length; i++) {
      const pair = `${seq[i - 1]}>${seq[i]}`;
      if (!pairSet.has(pair)) reasons.push(`order:${pair}`);
    }
    return reasons;
  }
  function naiveCountFlags(seq) {
    const counts = new Map();
    for (const t of seq) counts.set(t, (counts.get(t) ?? 0) + 1);
    const reasons = [];
    for (const [t, n] of counts) {
      if (!countMax.has(t)) reasons.push(`new:${t}`);
      else if (n > (countMax.get(t) ?? 0)) reasons.push(`aboveMax:${t}`);
    }
    return reasons;
  }

  const evals = [];
  const push = (label, anomaly, seq) => evals.push({ label, anomaly, seq });
  for (let i = 0; i < 40; i++) push('normal', false, normal());
  for (let i = 0; i < 15; i++) {
    const seq = normal();
    seq.push('debug');
    push('borderline-extra-debug', false, seq);
  }
  for (let i = 0; i < 15; i++) {
    const seq = normal();
    seq.push('strict');
    push('new-template', true, seq);
  }
  for (let i = 0; i < 15; i++) {
    const seq = normal();
    for (let k = 0; k < 20; k++) seq.push('debug');
    push('surge-debug', true, seq);
  }
  for (let i = 0; i < 15; i++) {
    const seq = ['click', 'get200', 'expect', 'get200', 'click', 'fill', 'get200', 'shot'];
    push('swapped-steps', true, seq);
  }

  function tally(flagger) {
    const by = {};
    for (const row of evals) {
      const flagged = flagger(row.seq).length > 0;
      if (!by[row.label]) by[row.label] = { n: 0, flagged: 0, anomaly: row.anomaly };
      by[row.label].n++;
      if (flagged) by[row.label].flagged++;
    }
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (const row of Object.values(by)) {
      if (row.anomaly) {
        tp += row.flagged;
        fn += row.n - row.flagged;
      } else {
        fp += row.flagged;
        tn += row.n - row.flagged;
      }
    }
    const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
    return {
      tp,
      fp,
      fn,
      tn,
      precision: round(precision),
      recall: round(recall),
      byLabel: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { flagged: v.flagged, n: v.n }])),
    };
  }

  const visualBase = { s1: 0.0, s2: 0.012, s3: 0.71, s4: 0.041, s5: 0.038, s6: 0.62 };
  const visualRuns = Array.from({ length: 40 }, () => {
    const row = {};
    for (const [k, v] of Object.entries(visualBase)) row[k] = Math.max(0, v + (rng() - 0.5) * 0.016);
    return row;
  });
  const visualMax = {};
  for (const key of Object.keys(visualBase)) {
    visualMax[key] = Math.max(...visualRuns.map((row) => row[key]));
  }
  function visualFlags(row, margin) {
    const reasons = [];
    for (const [key, value] of Object.entries(row)) {
      if (visualMax[key] == null) reasons.push(`new-step:${key}`);
      else if (value > visualMax[key] + margin) reasons.push(`chg:${key}`);
    }
    for (const key of Object.keys(visualMax)) if (row[key] == null) reasons.push(`missing-step:${key}`);
    return reasons;
  }
  const visualCases = [
    { label: 'normal', anomaly: false, row: { ...visualBase } },
    { label: 'clock-jitter', anomaly: false, row: { ...visualBase, s2: visualBase.s2 + 0.008 } },
    { label: 'banner-at-s4', anomaly: true, row: { ...visualBase, s4: 0.22 } },
    { label: 'full-page-at-s4', anomaly: true, row: { ...visualBase, s4: 0.84 } },
  ];
  const shifted = { s1: visualBase.s1, s2: visualBase.s2, s3: visualBase.s3, s3b: 0.02, s4: visualBase.s4, s5: visualBase.s5, s6: visualBase.s6 };
  const margins = [0.02, 0.05, 0.15];
  const visual = { baselineMax: Object.fromEntries(Object.entries(visualMax).map(([k, v]) => [k, round(v, 4)])), margins: {} };
  for (const margin of margins) {
    visual.margins[String(margin)] = visualCases.map((row) => ({
      label: row.label,
      anomaly: row.anomaly,
      flags: visualFlags(row.row, margin),
    }));
    visual.margins[String(margin)].push({
      label: 'inserted-step',
      anomaly: false,
      flags: visualFlags(shifted, margin),
      indexAlignedFalseSteps: indexFalseSteps(visualBase, shifted),
    });
  }

  return {
    baselineRuns: baseline.length,
    evalCounts: evals.reduce((m, row) => {
      m[row.label] = (m[row.label] ?? 0) + 1;
      return m;
    }, {}),
    cosineCutoff: round(distCut, 6),
    baselineMedianDebug: median(countSamples.get('debug') ?? [0]),
    baselineMax: Object.fromEntries(countMax),
    rulesSurgePlus5: tally((seq) => ruleFlags(seq, { surgeSlack: 5 })),
    rulesAboveMaxNoOrder: tally(naiveCountFlags),
    cosineOnly: tally((seq) => (cosineToMean(seq) > distCut ? ['far'] : [])),
    orderOnly: tally((seq) => {
      const reasons = [];
      for (let i = 1; i < seq.length; i++) {
        const pair = `${seq[i - 1]}>${seq[i]}`;
        if (!pairSet.has(pair)) reasons.push(pair);
      }
      return reasons;
    }),
    visual,
  };
}

function indexFalseSteps(base, shifted) {
  const a = Object.keys(base).sort().map((k) => base[k]);
  const bKeys = Object.keys(shifted).sort();
  const b = bKeys.map((k) => shifted[k]);
  let falseSteps = 0;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) falseSteps++;
  return falseSteps;
}

function rect(img, w, x, y, rw, rh, rgb) {
  const x1 = Math.min(w, x + rw);
  const y1 = Math.min(img.length / (w * 3) | 0, y + rh);
  for (let yy = y; yy < y1; yy++) {
    for (let xx = x; xx < x1; xx++) {
      const i = (yy * w + xx) * 3;
      img[i] = rgb[0];
      img[i + 1] = rgb[1];
      img[i + 2] = rgb[2];
    }
  }
}

// 5x7 digits and colon. Each row is 5 bits.
const FONT = {
  0: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  3: [0b01110, 0b10001, 0b00001, 0b00110, 0b00001, 0b10001, 0b01110],
  4: [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  5: [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  6: [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  7: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  8: [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  9: [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
  ':': [0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000],
};

function drawText(img, w, x, y, text, scale, rgb) {
  let cx = x;
  for (const ch of text) {
    const rows = FONT[ch];
    if (!rows) {
      cx += 6 * scale;
      continue;
    }
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < 5; c++) {
        if ((rows[r] & (1 << (4 - c))) === 0) continue;
        rect(img, w, cx + c * scale, y + r * scale, scale, scale, rgb);
      }
    }
    cx += 6 * scale;
  }
}

function paint(state) {
  const w = 1280;
  const h = 720;
  const img = new Uint8Array(w * h * 3);
  img.fill(255);
  rect(img, w, 0, 0, w, 64, [24, 52, 96]);
  rect(img, w, 80, 140, 420, 36, [235, 235, 235]);
  rect(img, w, 80, 200, 420, 36, [235, 235, 235]);
  rect(img, w, 80, 280, 160, 40, [30, 110, 60]);
  if (state.clock) drawText(img, w, 1040, 22, state.clock, state.clockScale ?? 2, [255, 255, 255]);
  if (state.caret) rect(img, w, 96, 148, 2, 18, [0, 0, 0]);
  if (state.typed) drawText(img, w, 96, 150, state.typed, 2, [20, 20, 20]);
  if (state.banner) rect(img, w, 200, 360, 640, 72, [176, 32, 32]);
  if (state.page) {
    rect(img, w, 0, 0, w, h, [245, 240, 230]);
    rect(img, w, 40, 40, 1200, 80, [40, 40, 40]);
    rect(img, w, 40, 160, 360, 400, [255, 255, 255]);
    rect(img, w, 420, 160, 820, 500, [255, 255, 255]);
  }
  if (state.dark) {
    rect(img, w, 0, 0, w, h, [20, 24, 28]);
    rect(img, w, 80, 80, 1120, 560, [32, 36, 42]);
    rect(img, w, 120, 120, 280, 48, [180, 40, 40]);
  }
  if (state.icon) rect(img, w, 600, 300, 48, 48, [180, 24, 24]);
  return { img, w, h };
}

function boxAverage(img, w, h, tw, th) {
  const y = new Float64Array(tw * th);
  const cb = new Float64Array(tw * th);
  const cr = new Float64Array(tw * th);
  for (let ty = 0; ty < th; ty++) {
    const y0 = (ty * h / th) | 0;
    const y1 = Math.max(y0 + 1, ((ty + 1) * h / th) | 0);
    for (let tx = 0; tx < tw; tx++) {
      const x0 = (tx * w / tw) | 0;
      const x1 = Math.max(x0 + 1, ((tx + 1) * w / tw) | 0);
      let sy = 0;
      let sb = 0;
      let sr = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * w + xx) * 3;
          const r = img[i];
          const g = img[i + 1];
          const b = img[i + 2];
          sy += 0.299 * r + 0.587 * g + 0.114 * b;
          sb += 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          sr += 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          n++;
        }
      }
      const o = ty * tw + tx;
      y[o] = sy / n;
      cb[o] = sb / n;
      cr[o] = sr / n;
    }
  }
  return { y, cb, cr, tw, th };
}

function changeScore(a, b) {
  const W = 64;
  const H = 36;
  const A = boxAverage(a.img, a.w, a.h, W, H);
  const B = boxAverage(b.img, b.w, b.h, W, H);
  const changed = new Uint8Array(W * H);
  for (let i = 0; i < changed.length; i++) {
    const dY = Math.abs(A.y[i] - B.y[i]);
    const dC = Math.hypot(A.cb[i] - B.cb[i], A.cr[i] - B.cr[i]);
    if (dY >= 24 || dC >= 36) changed[i] = 1;
  }
  const seen = new Uint8Array(changed.length);
  const keep = new Uint8Array(changed.length);
  const sizes = [];
  for (let i = 0; i < changed.length; i++) {
    if (!changed[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    const cells = [];
    while (stack.length) {
      const cur = stack.pop();
      cells.push(cur);
      const x = cur % W;
      const y = (cur / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (!changed[j] || seen[j]) continue;
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    sizes.push(cells.length);
    if (cells.length > 2) for (const j of cells) keep[j] = 1;
  }
  let raw = 0;
  let kept = 0;
  for (let i = 0; i < changed.length; i++) {
    raw += changed[i];
    kept += keep[i];
  }
  return {
    cells: W * H,
    rawCells: raw,
    keptCells: kept,
    chgRaw: round(raw / (W * H), 4),
    chg: round(kept / (W * H), 4),
    componentSizes: sizes.sort((p, q) => q - p).slice(0, 8),
    dHashHamming: hamming(dHash(a), dHash(b)),
  };
}

function dHash(pic) {
  const g = boxAverage(pic.img, pic.w, pic.h, 9, 8).y;
  let bits = 0n;
  let bit = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (g[y * 9 + x] > g[y * 9 + x + 1]) bits |= 1n << bit;
      bit++;
    }
  }
  return bits;
}

function hamming(a, b) {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

function visualExperiment() {
  const idle = paint({ clock: '10:41:02', clockScale: 2 });
  const caret = paint({ clock: '10:41:02', clockScale: 2, caret: true });
  const clock = paint({ clock: '10:41:03', clockScale: 2 });
  const clockBig = paint({ clock: '10:41:03', clockScale: 4 });
  const idleBig = paint({ clock: '10:41:02', clockScale: 4 });
  const clockHuge = paint({ clock: '10:41:03', clockScale: 8 });
  const idleHuge = paint({ clock: '10:41:02', clockScale: 8 });
  const typed = paint({ clock: '10:41:02', clockScale: 2, typed: '41' });
  const banner = paint({ clock: '10:41:02', clockScale: 2, banner: true });
  const icon = paint({ clock: '10:41:02', clockScale: 2, icon: true });
  const page = paint({ page: true });
  const dark = paint({ dark: true });
  const pairs = {
    identical: [idle, idle],
    caret: [idle, caret],
    clockScale2: [idle, clock],
    clockScale4: [idleBig, clockBig],
    clockScale8: [idleHuge, clockHuge],
    twoDigitsTyped: [idle, typed],
    redIcon48: [idle, icon],
    errorBanner: [idle, banner],
    otherLightPage: [idle, page],
    darkPage: [idle, dark],
  };
  const measures = {};
  for (const [name, [a, b]] of Object.entries(pairs)) measures[name] = changeScore(a, b);

  // Absolute dHash per state, then cross-run distance by step key.
  const states = {
    s1: idle,
    s2: caret,
    s3: clock,
    s4: typed,
    s5: page,
    s6: page,
  };
  const today = { ...states, s4: banner };
  const hashes = {};
  const todayHashes = {};
  for (const [key, pic] of Object.entries(states)) hashes[key] = dHash(pic);
  for (const [key, pic] of Object.entries(today)) todayHashes[key] = dHash(pic);
  const byStep = {};
  for (const key of Object.keys(states)) {
    byStep[key] = {
      dHashBits: hamming(hashes[key], todayHashes[key]),
      chg: changeScore(states[key], today[key]).chg,
    };
  }
  return {
    grid: '64x36',
    cellRule: 'brightness >= 24 or CbCr euclidean >= 36',
    noise: '8-connected components of 1 or 2 cells dropped',
    bigChangeThreshold: 0.3,
    dHashFlagBits: 10,
    pairs: measures,
    crossRunTodayBannerOnS4: byStep,
  };
}

function kmeansCause(lines, causes) {
  // Bag of narrow-masked tokens, 48 hashed bins. Oracle k = cause count.
  // Optimistic for the clusterer: k is given, not learned.
  const idx = [];
  for (let i = 0; i < causes.length; i++) if (causes[i] != null) idx.push(i);
  const sample = idx.filter((_, n) => n % 5 === 0);
  const dim = 48;
  const data = sample.map((i) => {
    const v = new Float64Array(dim);
    for (const token of tokenizeMasked(lines[i])) {
      v[hash(token) % dim] += 1;
    }
    let norm = 0;
    for (const x of v) norm += x * x;
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < dim; d++) v[d] /= norm;
    return v;
  });
  const labels = [...new Set(sample.map((i) => causes[i]))];
  const k = labels.length;
  const rng = mulberry32(SEED + 11);
  let centers = Array.from({ length: k }, () => data[(rng() * data.length) | 0].slice());
  let assign = new Array(data.length).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    let moved = 0;
    for (let i = 0; i < data.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        let d = 0;
        const center = centers[c];
        const row = data[i];
        for (let j = 0; j < dim; j++) {
          const diff = row[j] - center[j];
          d += diff * diff;
        }
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) moved++;
      assign[i] = best;
    }
    const next = Array.from({ length: k }, () => new Float64Array(dim));
    const counts = new Array(k).fill(0);
    for (let i = 0; i < data.length; i++) {
      counts[assign[i]]++;
      const row = data[i];
      const center = next[assign[i]];
      for (let j = 0; j < dim; j++) center[j] += row[j];
    }
    for (let c = 0; c < k; c++) {
      if (!counts[c]) continue;
      for (let j = 0; j < dim; j++) next[c][j] /= counts[c];
    }
    centers = next;
    if (!moved) break;
  }
  const truth = sample.map((i) => causes[i]);
  return {
    sample: sample.length,
    k,
    note: 'k is the true cause count, so this is an optimistic ceiling for k-means',
    ari: round(adjustedRand(truth, assign)),
  };
}

function tokenizeMasked(line) {
  return maskNarrow(line).trim().split(/\s+/);
}
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function main() {
  const checked = sanity();
  const { lines, truth, causes, templates } = generate(N, SEED);
  const methods = [];
  const add = (name, result) => methods.push(scoreMethod(name, result.ids, result.clusters, result.ms, truth, causes));

  add('exact', timeExact(lines));
  add('mask-narrow', timeExact(lines, maskNarrow));
  add('mask-wide', timeExact(lines, maskWide));
  add('signature-first-line', (() => {
    const t0 = performance.now();
    const mined = signatureIds(lines);
    return { ...mined, ms: performance.now() - t0 };
  })());
  add('drain3-sim0.4', timeFeed(() => new Drain3({ sim: 0.4 }), lines));
  add('drain3-sim0.5', timeFeed(() => new Drain3({ sim: 0.5 }), lines));
  add('drain3-mask-sim0.5', timeFeed(() => new Drain3({ sim: 0.5 }), lines.map(maskNarrow)));
  add('drain3-mask-sim0.6', timeFeed(() => new Drain3({ sim: 0.6 }), lines.map(maskNarrow)));
  add('paper-sim0.5', timeFeed(() => new DrainPaper({ sim: 0.5 }), lines));
  add('paper-mask-sim0.5', timeFeed(() => new DrainPaper({ sim: 0.5 }), lines.map(maskNarrow)));
  add('linear-sim0.5', timeFeed(() => new LinearMerge({ sim: 0.5 }), lines));
  add('linear-mask-sim0.5', timeFeed(() => new LinearMerge({ sim: 0.5 }), lines.map(maskNarrow)));
  add('linear-mask-sim0.6', timeFeed(() => new LinearMerge({ sim: 0.6 }), lines.map(maskNarrow)));
  add('drain3-sim0.65', timeFeed(() => new Drain3({ sim: 0.65 }), lines));
  add('guarded', timeFeed(() => new GuardedMerge(), lines));
  add('signals-defaults', (() => {
    const t0 = performance.now();
    const mined = signalIds(lines, SIGNAL_DEFAULTS);
    return { ...mined, ms: performance.now() - t0 };
  })());
  add('signals-practical', (() => {
    const t0 = performance.now();
    const mined = signalIds(lines, SIGNAL_PRACTICAL);
    return { ...mined, ms: performance.now() - t0 };
  })());

  const spellLines = lines.slice(0, 8000);
  const spellTruth = truth.slice(0, 8000);
  const spellCauses = causes.slice(0, 8000);
  const spell = timeFeed(() => new SpellMerge({ sim: 0.5 }), spellLines);
  const spellScore = scoreMethod('spell-lcs-first8k', spell.ids, spell.clusters, spell.ms, spellTruth, spellCauses);

  const tK = performance.now();
  const km = kmeansCause(lines, causes);
  km.ms = round(performance.now() - tK, 1);

  const summary = {
    seed: SEED,
    lines: N,
    truthTemplates: templates,
    node: process.version,
    sanity: checked,
    methods,
    spell: spellScore,
    kmeans: km,
    stability: stability(),
    spans: spansExperiment(),
    anomaly: anomalyExperiment(),
    visual: visualExperiment(),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
  const brief = methods.map((m) => ({
    method: m.method,
    ms: m.ms,
    linesPerSec: m.linesPerSec,
    clusters: m.clusters,
    groupingAccuracy: m.groupingAccuracy,
    causeAri: m.causeAri,
    causeKeptTogether: m.causeKeptTogether,
  }));
  console.log(JSON.stringify({ brief, spell: { ms: spellScore.ms, clusters: spellScore.clusters, groupingAccuracy: spellScore.groupingAccuracy, causeAri: spellScore.causeAri }, kmeans: km, stability: summary.stability.rows, visual: summary.visual.pairs }, null, 2));
}

main();
