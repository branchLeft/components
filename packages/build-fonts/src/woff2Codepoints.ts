import { brotliDecompressSync } from 'node:zlib';

// Positions in the WOFF 2.0 known-tag table (W3C WOFF2 §5.1) of the tables this reader has to tell
// apart: `cmap` is the one it extracts; `glyf`, `loca` and `hmtx` are the ones with a transform whose
// version number reads differently from every other table's.
const TAG_INDEX_CMAP = 0;
const TAG_INDEX_HMTX = 3;
const TAG_INDEX_GLYF = 10;
const TAG_INDEX_LOCA = 11;
const TAG_INDEX_EXPLICIT = 63;

interface Reader {
  buffer: Buffer;
  offset: number;
}

function readUIntBase128(reader: Reader): number {
  let value = 0;
  for (let i = 0; i < 5; i += 1) {
    const byte = reader.buffer.readUInt8(reader.offset);
    reader.offset += 1;
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return value;
  }
  throw new Error('woff2: UIntBase128 longer than 5 bytes');
}

/** The cmap table's bytes inside a WOFF2 file. */
function extractCmapTable(woff2: Buffer): Buffer {
  if (woff2.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const numTables = woff2.readUInt16BE(12);
  const compressedLength = woff2.readUInt32BE(20);

  const reader: Reader = { buffer: woff2, offset: 48 };
  const lengths: number[] = [];
  let cmapSlot = -1;
  for (let i = 0; i < numTables; i += 1) {
    const flags = woff2.readUInt8(reader.offset);
    reader.offset += 1;
    const tagIndex = flags & 0x3f;
    const transformVersion = flags >> 6;
    if (tagIndex === TAG_INDEX_EXPLICIT) reader.offset += 4;
    const originalLength = readUIntBase128(reader);
    const isTransformed =
      tagIndex === TAG_INDEX_GLYF || tagIndex === TAG_INDEX_LOCA
        ? transformVersion === 0
        : tagIndex === TAG_INDEX_HMTX
          ? transformVersion === 1
          : false;
    lengths.push(isTransformed ? readUIntBase128(reader) : originalLength);
    if (tagIndex === TAG_INDEX_CMAP) cmapSlot = i;
  }
  if (cmapSlot < 0) throw new Error('woff2: no cmap table');

  const stream = brotliDecompressSync(
    woff2.subarray(reader.offset, reader.offset + compressedLength)
  );
  const start = lengths.slice(0, cmapSlot).reduce((sum, length) => sum + length, 0);
  return stream.subarray(start, start + (lengths[cmapSlot] ?? 0));
}

/** Every Unicode codepoint a `cmap` table maps (formats 4 and 12, Unicode platforms). */
function codepointsOf(cmap: Buffer): Set<number> {
  const codepoints = new Set<number>();
  const numSubtables = cmap.readUInt16BE(2);
  for (let i = 0; i < numSubtables; i += 1) {
    const platformId = cmap.readUInt16BE(4 + i * 8);
    const encodingId = cmap.readUInt16BE(6 + i * 8);
    const isUnicode =
      platformId === 0 || (platformId === 3 && (encodingId === 1 || encodingId === 10));
    if (!isUnicode) continue;
    const base = cmap.readUInt32BE(8 + i * 8);
    const format = cmap.readUInt16BE(base);
    if (format === 4) {
      const segCount = cmap.readUInt16BE(base + 6) / 2;
      const endCodes = base + 14;
      const startCodes = endCodes + segCount * 2 + 2;
      for (let s = 0; s < segCount; s += 1) {
        const end = cmap.readUInt16BE(endCodes + s * 2);
        const first = cmap.readUInt16BE(startCodes + s * 2);
        for (let code = first; code <= end && code !== 0xffff; code += 1) codepoints.add(code);
      }
    } else if (format === 12) {
      const numGroups = cmap.readUInt32BE(base + 12);
      for (let g = 0; g < numGroups; g += 1) {
        const first = cmap.readUInt32BE(base + 16 + g * 12);
        const end = cmap.readUInt32BE(base + 20 + g * 12);
        for (let code = first; code <= end; code += 1) codepoints.add(code);
      }
    }
  }
  return codepoints;
}

/** The codepoints a WOFF2 font file has a glyph mapped for. */
export function woff2Codepoints(woff2: Buffer): Set<number> {
  return codepointsOf(extractCmapTable(woff2));
}

/** Parses a CSS `unicode-range` value (`U+0020-007E, U+00A0`) into its codepoints. */
export function parseUnicodeRange(range: string): Set<number> {
  const codepoints = new Set<number>();
  for (const part of range.split(',')) {
    const [first, last = first] = part.trim().replace(/U\+/gi, '').split('-');
    if (first === undefined || first === '') continue;
    const end = parseInt(last ?? first, 16);
    for (let code = parseInt(first, 16); code <= end; code += 1) codepoints.add(code);
  }
  return codepoints;
}

/** The inverse of `parseUnicodeRange`: sorted, with runs collapsed (`U+0020-007E, U+00A0`). */
export function formatUnicodeRange(codepoints: ReadonlySet<number>): string {
  const sorted = [...codepoints].sort((a, b) => a - b);
  const hex = (code: number): string => code.toString(16).toUpperCase().padStart(4, '0');
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const first = sorted[i] as number;
    let last = first;
    while (sorted[i + 1] === last + 1) {
      last += 1;
      i += 1;
    }
    parts.push(first === last ? `U+${hex(first)}` : `U+${hex(first)}-${hex(last)}`);
  }
  return parts.join(', ');
}
