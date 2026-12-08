// The IP allowlist (Dan, 2026-12-06): addresses and subnets in CIDR form (10.20.0.0/16,
// 192.168.1.7, fd00::/8). Loopback is never implied: a machine server lists what it accepts.
import { isIP } from 'node:net';
import { PbError } from '../registry/index.ts';

function toBig(ip: string): { v: 4 | 6; n: bigint } {
  let a = ip;
  // An IPv4 address seen through an IPv6 socket (::ffff:10.0.0.1) is the IPv4 address.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(a);
  if (mapped) a = mapped[1];
  if (isIP(a) === 4) return { v: 4, n: a.split('.').reduce((x, p) => (x << 8n) | BigInt(Number(p)), 0n) };
  if (isIP(a) !== 6) throw new PbError('E_INPUT', `"${ip}" is not an IP address`);
  const [h, t = ''] = a.split('::');
  const head = h ? h.split(':') : [];
  const tail = t ? t.split(':') : [];
  const groups = a.includes('::')
    ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail]
    : head;
  return { v: 6, n: groups.reduce((x, g) => (x << 16n) | BigInt(parseInt(g || '0', 16)), 0n) };
}

/** Check an allowlist entry's form; throws a clear error for a bad one. */
export function checkAllowEntry(entry: string): void {
  const [ip, bits] = entry.split('/');
  const { v } = toBig(ip);
  if (bits !== undefined) {
    const b = Number(bits);
    if (!Number.isInteger(b) || b < 0 || b > (v === 4 ? 32 : 128))
      throw new PbError('E_INPUT', `"${entry}" has a bad prefix length`, {
        possibleCause: 'the prefix length may be out of range (10.20.0.0/16 is one form)',
      });
  }
}

/** Whether an address is in the list (an address or a subnet per entry). */
export function ipAllowed(ip: string | undefined, list: string[]): boolean {
  if (!ip) return false;
  let addr: { v: 4 | 6; n: bigint };
  try {
    addr = toBig(ip);
  } catch {
    return false;
  }
  for (const entry of list) {
    const [net, bits] = entry.split('/');
    let n: { v: 4 | 6; n: bigint };
    try {
      n = toBig(net);
    } catch {
      continue;
    }
    if (n.v !== addr.v) continue;
    const width = n.v === 4 ? 32n : 128n;
    const b = bits === undefined ? width : BigInt(Number(bits));
    const shift = width - b;
    if (addr.n >> shift === n.n >> shift) return true;
  }
  return false;
}

/** Whether an address is this machine's own loopback. */
export function isLoopback(ip: string | undefined): boolean {
  return ipAllowed(ip, ['127.0.0.0/8', '::1']);
}
