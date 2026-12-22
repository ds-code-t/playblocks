// Synthetic run records for dashboard tests.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// A 1x1 PNG, for failure screenshots.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export function writeLaunch(
  results: string,
  id: string,
  startMs: number,
  runs: {
    title: string;
    status: string;
    entity?: [string, string] | [string, string, string];
    /** More entities the run used (for links between entities). */
    also?: [string, string][];
    error?: [string, string];
    tag?: string;
    ms?: number;
    /** The app's own version, as read when the test opened it. */
    appVersion?: [string, string];
    log?: string;
    /** More record events, as the runner writes them. */
    events?: Record<string, unknown>[];
    /** The run's own log, how much it kept, and the machine it ran on. */
    entries?: Record<string, unknown>[];
    timeline?: string;
    machine?: string;
  }[],
  commit = 'abc1234def',
  versions: Record<string, string> = { node: '22' },
) {
  const dir = join(results, id);
  mkdirSync(dir, { recursive: true });
  let t = startMs;
  runs.forEach((r, i) => {
    const ms = r.ms ?? 1000;
    const rid = `${id}/${r.title.replace(/\W+/g, '-').toLowerCase()}-${i}-r0`;
    mkdirSync(join(results, rid, 'attachments'), { recursive: true });
    if (r.status !== 'passed') writeFileSync(join(results, rid, 'attachments', '0-shot.png'), PNG);
    if (r.entries)
      writeFileSync(
        join(results, rid, 'log.jsonl'),
        `${r.entries.map((e) => JSON.stringify(e)).join('\n')}\n`,
      );
    writeFileSync(
      join(results, rid, 'record.json'),
      JSON.stringify({
        v: 1,
        id: rid,
        launch: id,
        test: {
          id: `t${i}`,
          title: r.title,
          titlePath: ['shop.spec.ts', r.title],
          file: 'shop.spec.ts',
          line: 3 + i,
          project: '',
        },
        retry: 0,
        status: r.status,
        expected: 'passed',
        ok: r.status === 'passed',
        startedAt: new Date(t).toISOString(),
        ms,
        steps: [
          {
            id: 'shop.spec.ts:4:0pen0pen0pen',
            file: 'shop.spec.ts',
            line: 4,
            hash: '0pen0pen0pen',
            path: 'open',
            title: 'open',
            cat: 'test.step',
            start: t + 10,
            ms: 100,
            ok: true,
          },
          {
            id: 'shop.spec.ts:5:pay0pay0pay0',
            file: 'shop.spec.ts',
            line: 5,
            hash: 'pay0pay0pay0',
            path: 'pay',
            title: 'pay',
            cat: 'test.step',
            start: t + 200,
            ms: 300,
            ok: r.status === 'passed',
            err: r.status === 'passed' ? undefined : 'boom',
          },
        ],
        errors: r.error ? [{ scope: r.error[0], msg: r.error[1] }] : [],
        entities: [
          ...(r.entity
            ? [
                {
                  kind: r.entity[0],
                  id: r.entity[1],
                  use: r.entity[2] ?? 'mention',
                  step: 'open',
                  st: 1,
                  at: t + 50,
                },
              ]
            : []),
          ...(r.also ?? []).map(([kind, id]) => ({
            kind,
            id,
            use: 'mention',
            step: 'open',
            st: 1,
            at: t + 60,
          })),
        ],
        logs: [{ at: t + 20, msg: r.log ?? 'hello', step: 'open', st: 1 }],
        events: [
          ...(r.events ?? []),
          {
            type: 'call',
            name: 'getUser',
            protocol: 'http',
            effect: 'read',
            response: { status: 200 },
            ms: 12,
            at: t + 30,
            step: 'open',
            st: 1,
          },
          ...(r.appVersion
            ? [
                {
                  type: 'appVersion',
                  app: r.appVersion[0],
                  version: r.appVersion[1],
                  at: t + 40,
                  step: 'open',
                },
              ]
            : []),
        ],
        attachments:
          r.status === 'passed'
            ? []
            : [{ name: 'screenshot', file: 'attachments/0-shot.png', type: 'image/png' }],
        tags: r.tag ? [r.tag] : [],
        ...(r.timeline ? { timeline: r.timeline } : {}),
        ...(r.machine ? { machine: { name: r.machine, remote: false } } : {}),
      }),
    );
    t += ms / 2;
  });
  writeFileSync(
    join(dir, 'launch.json'),
    JSON.stringify({
      v: 1,
      id,
      startedAt: new Date(startMs).toISOString(),
      endedAt: new Date(t + 1000).toISOString(),
      status: 'passed',
      rootDir: results,
      cwd: results,
      argv: [],
      git: { commit, branch: 'main', dirty: false, root: results },
      versions,
      config: {},
      counts: {
        passed: runs.filter((r) => r.status === 'passed').length,
        failed: runs.filter((r) => r.status !== 'passed').length,
      },
    }),
  );
}
