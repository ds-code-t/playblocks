// The dashboard as a page of the local hub (the session host or the Workbench): served
// under /dashboard/ with the hub's token, rebuilt as records arrive, and announced on the
// hub's event stream (topic "records"), so open dashboards reload without polling.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { updateIndex } from './indexer.ts';
import { writeServicesJson } from './services.ts';
import { writeTrialsJson } from './trials.ts';
import { buildSite, recordsSignature, sendFile } from './site.ts';

export interface DashboardMountOptions {
  resultsDir: string;
  /** Where the site and index.db are written (default: .playblocks/dashboard under cwd). */
  outDir: string;
  /** Announce a change on the hub's event stream. */
  publish: (type: string, data: Record<string, unknown>) => void;
  /** How often to look for new records once the dashboard has been opened (ms). */
  every?: number;
  /** Open a trace file in Playwright's trace viewer (tests replace it). */
  openTrace?: (file: string) => void;
}

/** Playwright's own trace viewer, on this machine, without waiting for it. */
export function showTrace(file: string): void {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
  spawn(process.execPath, [cli, 'show-trace', file], { detached: true, stdio: 'ignore' }).unref();
}

const readBody = (req: IncomingMessage) =>
  new Promise<string>((ok, bad) => {
    let b = '';
    req.on('data', (c) => {
      b += c;
      if (b.length > 10_000) bad(new Error('too big'));
    });
    req.on('end', () => ok(b));
    req.on('error', bad);
  });

/** A hub mount (the shape of agent's Mount) serving the dashboard under /dashboard/. */
export function dashboardMount(o: DashboardMountOptions) {
  let ready: Promise<unknown> | undefined;
  let timer: NodeJS.Timeout | undefined;
  let sig = '';
  let building = false;
  const start = () =>
    (ready ??= buildSite(o.resultsDir, o.outDir).then((stats) => {
      sig = recordsSignature(o.resultsDir);
      timer = setInterval(async () => {
        const now = recordsSignature(o.resultsDir);
        if (now === sig || building) return;
        building = true;
        try {
          const st = await updateIndex(o.resultsDir, join(o.outDir, 'index.db'));
          writeServicesJson(o.resultsDir, o.outDir);
          writeTrialsJson(o.resultsDir, o.outDir);
          sig = now;
          o.publish('records.changed', { launches: st.launches, runs: st.runs });
        } catch {
          // A record being written can fail to parse; the next check rebuilds.
        } finally {
          building = false;
        }
      }, o.every ?? 1000);
      timer.unref();
      return stats;
    }));
  return {
    prefix: '/dashboard/',
    async handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
      // A run's trace opens directly when the hub serves the dashboard (Dan, 2026-12-04 14:24).
      // A record keeps its trace's path from the record's folder; only a .zip inside the project
      // (the results folder's parent) is opened.
      if (req.method === 'POST' && url.pathname === '/dashboard/open-trace') {
        try {
          const { trace, run } = JSON.parse(await readBody(req)) as { trace?: string; run?: string };
          const file = resolve(o.resultsDir, String(run ?? ''), String(trace ?? ''));
          const rel = relative(dirname(resolve(o.resultsDir)), file);
          if (
            !trace ||
            !/\.zip$/i.test(file) ||
            rel.startsWith('..') ||
            isAbsolute(rel) ||
            !existsSync(file)
          ) {
            res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"no such trace"}');
            return true;
          }
          (o.openTrace ?? showTrace)(file);
          res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
        } catch {
          res.writeHead(400).end();
        }
        return true;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return false;
      // The Trials page reads the trials as they are now (a trial stops without any new record).
      if (url.pathname === '/dashboard/trials.json') {
        await start();
        writeTrialsJson(o.resultsDir, o.outDir);
      }
      if (url.pathname === '/dashboard') {
        res.writeHead(302, { location: `/dashboard/${url.search}` }).end();
        return true;
      }
      await start();
      const rel = decodeURIComponent(url.pathname.slice('/dashboard/'.length));
      // Screenshots and other attachments come straight from the records.
      if (rel.startsWith('records/')) sendFile(o.resultsDir, rel.slice('records/'.length), req, res);
      else sendFile(o.outDir, rel, req, res);
      return true;
    },
    close(): void {
      if (timer) clearInterval(timer);
    },
  };
}
