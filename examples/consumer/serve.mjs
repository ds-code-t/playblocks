// The demo's one test server: the site's pages from site/, and the services the tests call
// (REST under /api, SOAP at /soap). Playwright starts it once for the whole run (webServer in
// playwright.config.ts) and every worker shares it. Each request is answered on its own, with
// no state a test could step on: an order's id comes from the request, so parallel tests never
// see each other's orders.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const port = Number(process.env.PLAYBLOCKS_DEMO_PORT ?? 4791);
const here = import.meta.dirname;

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
const bodyOf = (req) =>
  new Promise((r) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => r(b));
  });

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  // REST: an order echoed back with a total; GET reads one by its id.
  if (url.pathname === '/api/orders' && req.method === 'POST') {
    const b = JSON.parse((await bodyOf(req)) || '{}');
    if (!b.item) return json(res, 400, { error: 'item is required' });
    const qty = Number(b.qty ?? 1);
    return json(res, 201, { id: `O-${b.ref ?? 'x'}`, item: b.item, qty, total: qty * 2.5 });
  }
  const one = /^\/api\/orders\/([\w-]+)$/.exec(url.pathname);
  if (one && req.method === 'GET') return json(res, 200, { id: one[1], status: 'shipped' });
  if (url.pathname === '/api/slow') {
    await new Promise((r) => setTimeout(r, Number(url.searchParams.get('ms') ?? 300)));
    return json(res, 200, { slow: true });
  }
  // SOAP: GetPrice answers the item's price.
  if (url.pathname === '/soap' && req.method === 'POST') {
    const xml = await bodyOf(req);
    const item = /<item>([^<]*)<\/item>/.exec(xml)?.[1] ?? '';
    res.writeHead(200, { 'content-type': 'text/xml' });
    return res.end(
      `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetPriceResponse><item>${item}</item><price>${item.length * 1.5}</price></GetPriceResponse></soap:Body></soap:Envelope>`,
    );
  }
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
