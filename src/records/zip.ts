// Zips on Node's zlib (stored and deflated files, under 4 GB): written for an export of records, read
// where Playwright wrote one (a trace, a report), and one file of such a report changed in its place.
import { closeSync, fstatSync, ftruncateSync, openSync, readSync, writeSync } from 'node:fs';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { toPosix } from '../paths/index.ts';

export interface ZipEntry {
  name: string;
  data: Buffer;
}

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** A file as a zip holds it: what stands at its place, and its line in the list at the zip's end. */
function packed(e: ZipEntry, offset: number, when: Date): { local: Buffer; central: Buffer } {
  const { time, date } = dosTime(when);
  const name = Buffer.from(toPosix(e.name));
  const data = deflateRawSync(e.data);
  const crc = crc32(e.data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(e.data.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(e.data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);
  return { local: Buffer.concat([local, name, data]), central: Buffer.concat([central, name]) };
}

/** What a zip ends with: how many files it holds, and where their list stands. */
function ending(count: number, size: number, offset: number): Buffer {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return end;
}

export function zip(entries: ZipEntry[], when = new Date()): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const { local, central } = packed(e, offset, when);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const list = Buffer.concat(centrals);
  return Buffer.concat([...locals, list, ending(entries.length, list.length, offset)]);
}

/** A zip's files, as the list at its end has them. */
interface Listed {
  name: string;
  method: number;
  size: number;
  offset: number;
  /** Its line in the list. */
  line: Buffer;
}

/** What a file of a zip holds, from its place there on: empty where it is packed in a way nothing here reads. */
function dataOf(f: Listed, local: Buffer): Buffer {
  const from = 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  const data = local.subarray(from, from + f.size);
  return f.method === 0 ? Buffer.from(data) : f.method === 8 ? inflateRawSync(data) : Buffer.alloc(0);
}

/** The list at a zip's end and where it stands; none where there is none, or the zip is of the kind for over 4 GB. */
function listOf(read: (from: number, length: number) => Buffer, size: number) {
  const tail = read(Math.max(0, size - 22 - 0xffff), Math.min(size, 22 + 0xffff));
  let e = tail.length - 22;
  while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return undefined;
  const count = tail.readUInt16LE(e + 10);
  const at = tail.readUInt32LE(e + 16);
  if (count === 0xffff || at === 0xffffffff) return undefined;
  const list = read(at, tail.readUInt32LE(e + 12));
  const files: Listed[] = [];
  for (let p = 0; files.length < count && list.readUInt32LE(p) === 0x02014b50; ) {
    const name = list.readUInt16LE(p + 28);
    const end = p + 46 + name + list.readUInt16LE(p + 30) + list.readUInt16LE(p + 32);
    files.push({
      name: list.toString('utf8', p + 46, p + 46 + name),
      method: list.readUInt16LE(p + 10),
      size: list.readUInt32LE(p + 20),
      offset: list.readUInt32LE(p + 42),
      line: list.subarray(p, end),
    });
    p = end;
  }
  return files.length === count ? { at, files } : undefined;
}

/** The files in a zip, by name (stored or deflated ones). */
export function unzipEntries(buf: Buffer, want: (name: string) => boolean): Map<string, Buffer> {
  const read = (from: number, length: number) => buf.subarray(from, from + length);
  const wanted = (listOf(read, buf.length)?.files ?? []).filter((f) => want(f.name));
  return new Map(wanted.map((f) => [f.name, dataOf(f, buf.subarray(f.offset))]));
}

/**
 * Change the file that stands last in a zip, in its place: what is in front of it (pictures, videos) is
 * neither read nor written again. False where that file is not the last, or nothing here can read the zip.
 */
export function changeLast(
  file: string,
  name: string,
  change: (data: Buffer) => Buffer | undefined,
  when = new Date(),
): boolean {
  const fd = openSync(file, 'r+');
  try {
    const read = (from: number, length: number) => {
      const bytes = Buffer.alloc(length);
      return bytes.subarray(0, readSync(fd, bytes, 0, length, from));
    };
    const list = listOf(read, fstatSync(fd).size);
    const last = list?.files.toSorted((a, b) => a.offset - b.offset).at(-1);
    if (!list || last?.name !== name || (last.method !== 0 && last.method !== 8)) return false;
    const changed = change(dataOf(last, read(last.offset, list.at - last.offset)));
    if (!changed) return true;
    const now = packed({ name, data: changed }, last.offset, when);
    const lines = Buffer.concat([...list.files.filter((f) => f !== last).map((f) => f.line), now.central]);
    const at = last.offset + now.local.length;
    const bytes = Buffer.concat([now.local, lines, ending(list.files.length, lines.length, at)]);
    writeSync(fd, bytes, 0, bytes.length, last.offset);
    ftruncateSync(fd, last.offset + bytes.length);
    return true;
  } finally {
    closeSync(fd);
  }
}
