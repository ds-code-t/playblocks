// A tiny site for the demo tests: files from site/, nothing else.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const port = Number(process.env.PLAYBLOCKS_DEMO_PORT ?? 4791);
const here = import.meta.dirname;
createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1).replace(/\.\./g, '');
  try {
    const body = readFileSync(join(here, 'site', file));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(port, '127.0.0.1');
