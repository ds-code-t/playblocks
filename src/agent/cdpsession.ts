// One DevTools session per page. Commands and subscriptions share it, so a domain stays enabled
// across calls. Playwright drops events for a flattened child session it did not create, so a
// subscription listens on this session.
import type { CDPSession } from '@playwright/test';
import { openSession } from '../own/index.ts';
import { betweenWords, cutBy, masked, PbError } from '../registry/index.ts';
import type { WatchInput } from '../watch/index.ts';
import { cdpFailure, protocolCandidates, protocolIndex } from './protocol.ts';
import type { Session } from './sessions.ts';

export async function sessionCdp(s: Session): Promise<CDPSession> {
  if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'cdp works on browser sessions');
  if (s.cdp) return s.cdp;
  const client = await openSession(s.page);
  s.cdp = client;
  s.cdpOpens = (s.cdpOpens ?? 0) + 1;
  client.on('close', () => {
    if (s.cdp === client) s.cdp = undefined;
  });
  return client;
}

function unknownMethod(method: string): PbError {
  return new PbError('E_INPUT', `no DevTools method "${method}"`, {
    possibleCause: 'the name may be misspelt (cdp.describe lists a method and its parameters)',
    candidates: protocolCandidates(method),
  });
}

export async function sendCdp(s: Session, method: string, params: Record<string, unknown>): Promise<unknown> {
  if (!protocolIndex().methods.get(method)) throw unknownMethod(method);
  const client = await sessionCdp(s);
  try {
    return await client.send(method as 'Runtime.evaluate', params as never);
  } catch (e) {
    throw cdpFailure(method, e);
  }
}

/** A short row for one DevTools event. The whole payload is not kept. */
function cdpRow(event: string, params: unknown): WatchInput {
  const p = params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
  const request = p.request as { url?: string } | undefined;
  const response = p.response as { url?: string } | undefined;
  const url = request?.url ?? response?.url ?? (typeof p.url === 'string' ? p.url : undefined);
  return {
    kind: 'cdp',
    sub: event,
    ...(typeof p.requestId === 'string' ? { id: p.requestId } : {}),
    ...(typeof p.type === 'string' ? { type: p.type } : {}),
    // Masked while a secret in it is whole.
    ...(url ? { url: cutBy(betweenWords)(masked(url), 200, 2000) } : {}),
  };
}

export async function subscribeCdp(
  s: Session,
  events: string[],
  emit: (row: WatchInput) => void,
): Promise<{ events: string[] }> {
  const client = await sessionCdp(s);
  const domains = (s.cdpDomains ??= new Set<string>());
  const subs = (s.cdpSubs ??= new Map());
  const added: string[] = [];
  for (const event of events) {
    const dot = event.indexOf('.');
    if (dot <= 0) throw unknownMethod(event);
    const domain = event.slice(0, dot);
    if (!protocolIndex().domains.has(domain)) throw unknownMethod(event);
    if (!domains.has(domain)) {
      try {
        await client.send(`${domain}.enable` as 'Runtime.enable');
      } catch (e) {
        throw cdpFailure(`${domain}.enable`, e);
      }
      domains.add(domain);
    }
    if (subs.has(event)) {
      added.push(event);
      continue;
    }
    const handler = (params: unknown) => emit(cdpRow(event, params));
    client.on(event as 'Runtime.consoleAPICalled', handler as never);
    subs.set(event, handler);
    added.push(event);
  }
  return { events: added };
}

export function unsubscribeCdp(s: Session, events?: string[]): { events: string[] } {
  const client = s.cdp;
  const subs = s.cdpSubs;
  if (!subs) return { events: [] };
  const drop = events?.length ? events : [...subs.keys()];
  for (const event of drop) {
    const handler = subs.get(event);
    if (handler && client) client.off(event as 'Runtime.consoleAPICalled', handler as never);
    subs.delete(event);
  }
  return { events: drop };
}
