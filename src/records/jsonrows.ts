// A file of JSON rows as bytes: the whole of a long run's is more than one text may hold, so it is read
// and changed row by row, and what nothing changes stays as it was written.

/** Where a row stands: from its first byte up to the next row's. */
export interface RowAt {
  from: number;
  end: number;
}

/** The rows of a file, in their order. */
export function* rowsOf(data: Buffer): Generator<RowAt> {
  for (let from = 0; from < data.length; ) {
    const end = data.indexOf(10, from) + 1 || data.length;
    yield { from, end };
    from = end;
  }
}

/** A file with some of its rows, told in their order, written anew; undefined where none is. */
export function withRows(data: Buffer, rows: Iterable<RowAt & { now: string }>): Buffer | undefined {
  const parts: Buffer[] = [];
  let kept = 0;
  for (const { from, end, now } of rows) {
    // A file's last row may end with no line break.
    const line = data[end - 1] === 10 ? '\n' : '';
    parts.push(data.subarray(kept, from), Buffer.from(now + line, 'utf8'));
    kept = end;
  }
  return parts.length ? Buffer.concat([...parts, data.subarray(kept)]) : undefined;
}
