// The dashboard as a page of the local hub (the session host or the Workbench): served
// under /dashboard/ with the hub's token, rebuilt as records arrive, and announced on the
// hub's event stream (topic "records"), so open dashboards reload without polling.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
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
}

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
