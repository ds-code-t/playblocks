// Synthetic run records for dashboard tests.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeLaunch(
  results: string,
  id: string,
  startMs: number,
  runs: {
    title: string;
    status: string;
    entity?: [string, string];
    error?: [string, string];
    tag?: string;
    ms?: number;
  }[],
  commit = 'abc1234def',
) {
  const dir = join(results, id);
  mkdirSync(dir, { recursive: true });
  let t = startMs;
  runs.forEach((r, i) => {
    const ms = r.ms ?? 1000;
    const rid = `${id}/${r.title.replace(/\W+/g, '-').toLowerCase()}-${i}-r0`;
    mkdirSync(join(results, rid), { recursive: true });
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
          { path: 'open', title: 'open', cat: 'test.step', start: t + 10, ms: 100, ok: true },
          {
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
        entities: r.entity ? [{ kind: r.entity[0], id: r.entity[1], step: 'open', at: t + 50 }] : [],
        logs: [{ at: t + 20, msg: 'hello', step: 'open' }],
        events: [
          {
            type: 'call',
            name: 'getUser',
            protocol: 'http',
            effect: 'read',
            response: { status: 200 },
            ms: 12,
            at: t + 30,
            step: 'open',
          },
        ],
        attachments: [],
        tags: r.tag ? [r.tag] : [],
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
      versions: { node: '22' },
      config: {},
      counts: {
        passed: runs.filter((r) => r.status === 'passed').length,
        failed: runs.filter((r) => r.status !== 'passed').length,
      },
    }),
  );
}
