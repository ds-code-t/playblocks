import assert from 'node:assert/strict';
import { test } from 'node:test';
import { harOf, otelOf, redactHeaders } from './export.ts';

test('a HAR redacts secret headers and keeps the url', () => {
  const har = harOf([
    {
      method: 'POST',
      url: 'https://shop.example/pay',
      status: 200,
      headers: { Authorization: 'Bearer secret', Accept: 'application/json' },
    },
  ]) as {
    log: {
      version: string;
      entries: { request: { url: string; headers: { name: string; value: string }[] } }[];
    };
  };
  assert.equal(har.log.version, '1.2');
  assert.equal(har.log.entries[0].request.url, 'https://shop.example/pay');
  const headers = Object.fromEntries(har.log.entries[0].request.headers.map((h) => [h.name, h.value]));
  assert.equal(headers.Authorization, '[redacted]');
  assert.equal(headers.Accept, 'application/json');
  assert.equal(redactHeaders({ Cookie: 'a=b' }).Cookie, '[redacted]');
});

test('an OTLP trace has one root and a child, and the times agree', () => {
  const out = otelOf(
    { id: 'L/pay', title: 'pay', ms: 40, startedAt: '2026-12-14T00:00:00.000Z' },
    [{ title: 'click', ms: 10, ok: true, tool: 'act' }],
    [{ ms: 5, msg: 'ready', step: 1 }],
  );
  const traces = out.traces as {
    resourceSpans: {
      scopeSpans: {
        spans: {
          spanId: string;
          parentSpanId?: string;
          startTimeUnixNano: string;
          endTimeUnixNano: string;
          attributes: { key: string }[];
        }[];
      }[];
    }[];
  };
  const spans = traces.resourceSpans[0].scopeSpans[0].spans;
  assert.equal(spans.length, 2);
  assert.equal(spans[1].parentSpanId, spans[0].spanId);
  assert.ok(BigInt(spans[0].endTimeUnixNano) >= BigInt(spans[0].startTimeUnixNano));
  assert.ok(spans[1].attributes.some((a) => a.key === 'gen_ai.tool.name'));
  const logs = out.logs as {
    resourceLogs: { scopeLogs: { logRecords: { spanId: string; body: { stringValue: string } }[] }[] }[];
  };
  assert.equal(logs.resourceLogs[0].scopeLogs[0].logRecords[0].spanId, spans[1].spanId);
  assert.equal(logs.resourceLogs[0].scopeLogs[0].logRecords[0].body.stringValue, 'ready');
  JSON.parse(JSON.stringify(out.traces));
  JSON.parse(JSON.stringify(out.logs));
});
