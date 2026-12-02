// Local REST + SOAP service used by the calls tests.
import { createServer, type Server } from 'node:http';

export async function startServer(): Promise<{ url: string; server: Server }> {
  const customers = new Map<string, { id: string; name: string }>([['1', { id: '1', name: 'Ava' }]]);
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => {
      body += d;
    });
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x');
      const json = (status: number, v: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json', 'set-cookie': 'sid=server-session-123' });
        res.end(JSON.stringify(v));
      };
      const m = /^\/customers\/(\w+)$/.exec(url.pathname);
      if (req.method === 'GET' && m) {
        const c = customers.get(m[1]);
        return c
          ? json(200, { ...c, q: url.searchParams.get('q'), cookie: req.headers.cookie })
          : json(404, { error: 'no such customer' });
      }
      if (req.method === 'POST' && url.pathname === '/customers') {
        if (req.headers.authorization !== 'Bearer tok-secret-777')
          return json(401, { error: 'unauthorized' });
        const c = { id: String(customers.size + 1), ...JSON.parse(body) };
        customers.set(c.id, c);
        return json(201, c);
      }
      if (url.pathname === '/big') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        return res.end('x'.repeat(20_000));
      }
      if (url.pathname === '/soap') {
        res.setHeader('content-type', 'text/xml');
        const action = String(req.headers.soapaction ?? '');
        if (action.endsWith('GetCustomer')) {
          const id = /<id>(\w+)<\/id>/.exec(body)?.[1] ?? '';
          const c = customers.get(id);
          res.writeHead(200);
          return res.end(
            `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetCustomerResponse xmlns="urn:shop"><customer id="${id}"><name>${c?.name ?? ''}</name><tag>a</tag><tag>b</tag></customer></GetCustomerResponse></soap:Body></soap:Envelope>`,
          );
        }
        res.writeHead(500);
        return res.end(
          '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Client</faultcode><faultstring>Unknown action</faultstring></soap:Fault></soap:Body></soap:Envelope>',
        );
      }
      json(404, { error: 'not found' });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address() as { port: number };
  return { url: `http://127.0.0.1:${addr.port}`, server };
}
