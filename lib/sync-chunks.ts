/** Record-boundary chunking for archive snapshots, shared by the browser
 * client and the server so both derive identical chunk boundaries.
 *
 * The legacy format sliced the serialized archive at fixed 512KiB offsets,
 * so any edit rewrote every later chunk and a small archive was re-uploaded
 * whole on every save. Here the serialized bytes are split only at record
 * boundaries: chunks are groups of whole records, so an append touches only
 * the tail group and an edit only the group holding that record. Chunk
 * contents still concatenate to the exact archive bytes, which keeps the
 * manifest digest check (and reading legacy fixed-offset manifests, whose
 * chunks also just concatenate) unchanged.
 *
 * Grouping is by record count, never by accumulated size alone, so an edit
 * that changes one record's byte length cannot shift the membership of any
 * other record's group. A byte cap only guards pathological cases: a group
 * is closed early before it would exceed the per-chunk storage cap, and a
 * single record larger than the cap is hard-split as an escape hatch.
 */
export const CHUNK_BYTES = 512 * 1024;
/** Records per chunk group. At the observed ~350 bytes per record this is a
 * ~45KiB chunk; the byte cap below still bounds worst-case record sizes. */
export const CHUNK_RECORDS = 128;

const QUOTE = 0x22, BACKSLASH = 0x5c, LBRACE = 0x7b, RBRACE = 0x7d,
  LBRACK = 0x5b, RBRACK = 0x5d, COMMA = 0x2c, COLON = 0x3a;
const isWs = (b: number) => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09;
function skipWs(b: Uint8Array, i: number) { while (i < b.length && isWs(b[i])) i++; return i; }
function scanString(b: Uint8Array, i: number) {
  i++;
  while (i < b.length) {
    const c = b[i];
    if (c === BACKSLASH) { i += 2; continue; }
    if (c === QUOTE) return i + 1;
    i++;
  }
  return i;
}
function scanValue(b: Uint8Array, i: number): number {
  i = skipWs(b, i);
  const c = b[i];
  if (c === QUOTE) return scanString(b, i);
  if (c === LBRACE || c === LBRACK) {
    let depth = 0;
    while (i < b.length) {
      const ch = b[i];
      if (ch === QUOTE) { i = scanString(b, i); continue; }
      if (ch === LBRACE || ch === LBRACK) depth++;
      else if (ch === RBRACE || ch === RBRACK) { depth--; if (depth === 0) return i + 1; }
      i++;
    }
    return i;
  }
  while (i < b.length && !isWs(b[i]) && b[i] !== COMMA && b[i] !== RBRACE && b[i] !== RBRACK) i++;
  return i;
}
/** Byte ranges of the pieces the archive splits into: the prefix before the
 * first record, one piece per record (a non-final record piece includes its
 * trailing comma), and the suffix after the last record. Returns null when
 * the bytes are not an object with a records array; callers then treat the
 * whole input as a single piece. */
function pieces(b: Uint8Array): Array<{ start: number; end: number; record: boolean }> | null {
  let i = skipWs(b, 0);
  if (b[i] !== LBRACE) return null;
  i++;
  for (;;) {
    i = skipWs(b, i);
    if (i >= b.length || b[i] === RBRACE) return null;
    if (b[i] !== QUOTE) return null;
    const keyStart = i, keyEnd = scanString(b, i);
    let key: unknown;
    try { key = JSON.parse(new TextDecoder().decode(b.subarray(keyStart, keyEnd))); } catch { return null; }
    i = skipWs(b, keyEnd);
    if (b[i] !== COLON) return null;
    i = skipWs(b, i + 1);
    if (key === 'records' && b[i] === LBRACK) {
      const elements: Array<{ start: number; end: number }> = [];
      let j = skipWs(b, i + 1);
      if (b[j] === RBRACK) {
        const split = j;
        return [{ start: 0, end: split, record: false }, { start: split, end: b.length, record: false }];
      }
      for (;;) {
        const start = j, end = scanValue(b, j);
        elements.push({ start, end });
        j = skipWs(b, end);
        if (b[j] === COMMA) { j = skipWs(b, j + 1); continue; }
        break;
      }
      const out: Array<{ start: number; end: number; record: boolean }> = [{ start: 0, end: elements[0].start, record: false }];
      elements.forEach((el, k) => out.push({ start: el.start, end: k + 1 < elements.length ? elements[k + 1].start : el.end, record: true }));
      out.push({ start: elements[elements.length - 1].end, end: b.length, record: false });
      return out;
    }
    i = scanValue(b, i);
    i = skipWs(b, i);
    if (b[i] === COMMA) { i++; continue; }
    return null;
  }
}
/** Split serialized archive bytes into chunk ranges at record boundaries.
 * Concatenating the returned chunks reproduces the input exactly. */
export function chunkRanges(bytes: Uint8Array): Array<{ start: number; end: number }> {
  const parts = pieces(bytes) ?? [{ start: 0, end: bytes.length, record: false }];
  const ranges: Array<{ start: number; end: number }> = [];
  let start = -1, size = 0, records = 0;
  const flush = (end: number) => { if (start >= 0) ranges.push({ start, end }); start = -1; size = 0; records = 0; };
  const hardSplit = (from: number, to: number) => {
    for (let s = from; s < to; s += CHUNK_BYTES) ranges.push({ start: s, end: Math.min(to, s + CHUNK_BYTES) });
  };
  for (const part of parts) {
    const len = part.end - part.start;
    if (len > CHUNK_BYTES) {
      flush(part.start);
      hardSplit(part.start, part.end);
      continue;
    }
    if (start >= 0 && ((part.record && records >= CHUNK_RECORDS) || size + len > CHUNK_BYTES)) flush(part.start);
    if (start < 0) start = part.start;
    size += len;
    if (part.record) records++;
  }
  flush(bytes.length);
  return ranges;
}
export function chunkArchiveBytes(bytes: Uint8Array): Uint8Array[] {
  return chunkRanges(bytes).map(r => bytes.subarray(r.start, r.end));
}
