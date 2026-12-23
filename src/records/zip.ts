// Zips on Node's zlib (stored and deflated files, under 4 GB): written for an export of records, read
// where Playwright wrote one (a trace, a report), and files of such a one changed: the last in its place,
// or any of them, each that nothing changes as it was packed.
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

/** A file's bytes as they are packed. */
interface Packed {
  name: string;
  /** 8: deflated; 0: as they are. */
  method: number;
  crc: number;
  data: Buffer;
  /** Of how many bytes it is unpacked. */
  full: number;
  time: number;
  date: number;
}

const deflated = ({ name, data }: ZipEntry, when: Date): Packed => ({
  name: toPosix(name),
  method: 8,
  crc: crc32(data),
  data: deflateRawSync(data),
  full: data.length,
  ...dosTime(when),
});

/** A file as a zip holds it: what stands at its place, and its line in the list at the zip's end. */
function placed(p: Packed, offset: number): { local: Buffer; central: Buffer } {
  const { method, crc, data, full, time, date } = p;
  const name = Buffer.from(p.name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(full, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(full, 24);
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

function zipOf(files: Packed[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const { local, central } = placed(f, offset);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const list = Buffer.concat(centrals);
  return Buffer.concat([...locals, list, ending(files.length, list.length, offset)]);
}

export const zip = (entries: ZipEntry[], when = new Date()): Buffer =>
  zipOf(entries.map((e) => deflated(e, when)));

/** A zip's files, as the list at its end has them. */
interface Listed {
  name: string;
  method: number;
  size: number;
  offset: number;
  /** Its line in the list. */
  line: Buffer;
}

/** A file's bytes as they are packed, from its place in the zip on. */
function packedIn(f: Listed, local: Buffer): Buffer {
  const from = 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  return local.subarray(from, from + f.size);
}

/** What a file of a zip holds, from its place there on: empty where it is packed in a way nothing here reads. */
function dataOf(f: Listed, local: Buffer): Buffer {
  const data = packedIn(f, local);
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

/** A file of a zip, unpacked only when it is asked for. */
export interface Unopened {
  name: string;
  /** What tells its bytes from another's: a sum of them, and how many. */
  is: string;
  data: () => Buffer;
}

/** A zip's files, and the zip with other bytes for some of them, by name; none where nothing here can read it. */
export function openZip(
  buf: Buffer,
): { files: Unopened[]; withChanged: (changed: Map<string, Buffer>, when?: Date) => Buffer } | undefined {
  const files = listOf((from, length) => buf.subarray(from, from + length), buf.length)?.files;
  if (!files) return undefined;
  const local = (f: Listed) => buf.subarray(f.offset);
  return {
    files: files.map((f) => ({
      name: f.name,
      is: `${f.line.readUInt32LE(16)}-${f.line.readUInt32LE(24)}`,
      data: () => dataOf(f, local(f)),
    })),
    withChanged: (changed, when = new Date()) =>
      zipOf(
        files.map((f) => {
          const data = changed.get(f.name);
          return data
            ? deflated({ name: f.name, data }, when)
            : {
                name: f.name,
                method: f.method,
                crc: f.line.readUInt32LE(16),
                data: packedIn(f, local(f)),
                full: f.line.readUInt32LE(24),
                time: f.line.readUInt16LE(12),
                date: f.line.readUInt16LE(14),
              };
        }),
      ),
  };
}

/** The files in a zip, by name (stored or deflated ones). */
export function unzipEntries(buf: Buffer, want: (name: string) => boolean): Map<string, Buffer> {
  const wanted = (openZip(buf)?.files ?? []).filter((f) => want(f.name));
  return new Map(wanted.map((f) => [f.name, f.data()]));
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
    const now = placed(deflated({ name, data: changed }, when), last.offset);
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
