import { brotliCompressSync } from 'node:zlib';

/** Positions in the WOFF 2.0 known-tag table (W3C WOFF2 §5.1). */
export const KNOWN_TAG = { cmap: 0, head: 1, hmtx: 3, glyf: 10, loca: 11 } as const;

export interface Woff2Table {
  /** A known-tag index, or a four-character tag written out in full (flag value 63). */
  readonly tag: number | string;
  readonly data: Buffer;
  /** Bits 6-7 of the flags byte. Defaults to 0, which means "transformed" for glyf and loca only. */
  readonly transformVersion?: number;
  /**
   * Written as `transformLength` when given: the table's length in the compressed stream. `origLength` is then
   * written one byte longer, so a reader that picks the wrong field lands on the wrong offset.
   */
  readonly transformLength?: number;
}

function uIntBase128(value: number): Buffer {
  const bytes: number[] = [value & 0x7f];
  for (let rest = value >>> 7; rest > 0; rest >>>= 7) bytes.unshift((rest & 0x7f) | 0x80);
  return Buffer.from(bytes);
}

/** A WOFF2 file holding `tables`, with only the header fields a table reader needs filled in. */
export function buildWoff2(tables: readonly Woff2Table[]): Buffer {
  const directory: Buffer[] = tables.map(({ tag, data, transformVersion = 0, transformLength }) => {
    const flags = (transformVersion << 6) | (typeof tag === 'number' ? tag : 63);
    return Buffer.concat([
      Buffer.from([flags]),
      typeof tag === 'string' ? Buffer.from(tag, 'latin1') : Buffer.alloc(0),
      uIntBase128(transformLength === undefined ? data.length : data.length + 1),
      transformLength === undefined ? Buffer.alloc(0) : uIntBase128(transformLength),
    ]);
  });
  const compressed = brotliCompressSync(Buffer.concat(tables.map(({ data }) => data)));

  const header = Buffer.alloc(48);
  header.write('wOF2', 0, 'latin1');
  header.writeUInt16BE(tables.length, 12);
  header.writeUInt32BE(compressed.length, 20);
  return Buffer.concat([header, ...directory, compressed]);
}

export interface CmapSubtable {
  readonly platformId: number;
  readonly encodingId: number;
  readonly body: Buffer;
}

/** A `cmap` table: the header, one encoding record per subtable, then the subtable bodies. */
export function buildCmap(subtables: readonly CmapSubtable[]): Buffer {
  const header = Buffer.alloc(4 + subtables.length * 8);
  header.writeUInt16BE(subtables.length, 2);
  let offset = header.length;
  subtables.forEach(({ platformId, encodingId, body }, index) => {
    header.writeUInt16BE(platformId, 4 + index * 8);
    header.writeUInt16BE(encodingId, 6 + index * 8);
    header.writeUInt32BE(offset, 8 + index * 8);
    offset += body.length;
  });
  return Buffer.concat([header, ...subtables.map(({ body }) => body)]);
}

export type CodeRange = readonly [first: number, last: number];

/** A format 4 (BMP) subtable body. The closing 0xFFFF segment the format requires is added here. */
export function format4(ranges: readonly CodeRange[]): Buffer {
  const segments: readonly CodeRange[] = [...ranges, [0xffff, 0xffff]];
  const segCount = segments.length;
  const body = Buffer.alloc(16 + segCount * 8);
  body.writeUInt16BE(4, 0);
  body.writeUInt16BE(body.length, 2);
  body.writeUInt16BE(segCount * 2, 6);
  segments.forEach(([first, last], index) => {
    body.writeUInt16BE(last, 14 + index * 2);
    body.writeUInt16BE(first, 16 + segCount * 2 + index * 2);
  });
  return body;
}

/** A format 12 (full Unicode) subtable body. */
export function format12(ranges: readonly CodeRange[]): Buffer {
  const body = Buffer.alloc(16 + ranges.length * 12);
  body.writeUInt16BE(12, 0);
  body.writeUInt32BE(body.length, 4);
  body.writeUInt32BE(ranges.length, 12);
  ranges.forEach(([first, last], index) => {
    body.writeUInt32BE(first, 16 + index * 12);
    body.writeUInt32BE(last, 20 + index * 12);
  });
  return body;
}

/** A WOFF2 file whose only table is a Windows-Unicode-BMP `cmap` mapping `ranges`. */
export function woff2Mapping(ranges: readonly CodeRange[]): Buffer {
  const cmap = buildCmap([{ platformId: 3, encodingId: 1, body: format4(ranges) }]);
  return buildWoff2([{ tag: KNOWN_TAG.cmap, data: cmap }]);
}
