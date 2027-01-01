import { describe, it, expect } from 'vitest';
import { formatUnicodeRange, parseUnicodeRange, woff2Codepoints } from './woff2Codepoints';
import {
  KNOWN_TAG,
  buildCmap,
  buildWoff2,
  format12,
  format4,
  woff2Mapping,
  type Woff2Table,
} from './testUtils/buildWoff2';

function sorted(codepoints: ReadonlySet<number>): number[] {
  return [...codepoints].sort((a, b) => a - b);
}

const WINDOWS_BMP = { platformId: 3, encodingId: 1 } as const;
const ABC: readonly number[] = [0x41, 0x42, 0x43];
const abcCmap: Buffer = buildCmap([{ ...WINDOWS_BMP, body: format4([[0x41, 0x43]]) }]);
const filler = (length: number): Buffer => Buffer.alloc(length, 0xee);

describe('parseUnicodeRange', () => {
  it('reads single codepoints and inclusive ranges', () => {
    expect(sorted(parseUnicodeRange('U+0041'))).toEqual([0x41]);
    expect(sorted(parseUnicodeRange('U+0041-0044'))).toEqual([0x41, 0x42, 0x43, 0x44]);
  });

  it('reads a comma-separated list whatever the spacing and the case of the prefix', () => {
    expect(sorted(parseUnicodeRange('U+20-22,u+A0 ,  U+2014'))).toEqual([
      0x20, 0x21, 0x22, 0xa0, 0x2014,
    ]);
  });

  it('reads a range whose end repeats the U+ prefix', () => {
    expect(sorted(parseUnicodeRange('U+0030-U+0032'))).toEqual([0x30, 0x31, 0x32]);
  });

  it('reads codepoints beyond the Basic Multilingual Plane', () => {
    expect(sorted(parseUnicodeRange('U+1F600-1F602'))).toEqual([0x1f600, 0x1f601, 0x1f602]);
  });

  it('skips empty entries, so a trailing comma or an empty value yields nothing extra', () => {
    expect(sorted(parseUnicodeRange('U+0041,'))).toEqual([0x41]);
    expect(parseUnicodeRange('').size).toBe(0);
  });
});

describe('formatUnicodeRange', () => {
  it('sorts, collapses runs and pads to four hex digits', () => {
    expect(formatUnicodeRange(new Set([0xa0, 0x22, 0x20, 0x21]))).toBe('U+0020-0022, U+00A0');
  });

  it('writes a lone codepoint without a range and a pair as a two-wide range', () => {
    expect(formatUnicodeRange(new Set([0x41]))).toBe('U+0041');
    expect(formatUnicodeRange(new Set([0x41, 0x42]))).toBe('U+0041-0042');
  });

  it('does not pad or truncate codepoints wider than four hex digits', () => {
    expect(formatUnicodeRange(new Set([0x1f600, 0x1f601]))).toBe('U+1F600-1F601');
  });

  it('gives an empty string for no codepoints', () => {
    expect(formatUnicodeRange(new Set())).toBe('');
  });

  it('round-trips through parseUnicodeRange', () => {
    const range = 'U+0020-007E, U+00A0, U+2013-2014, U+1F600';
    expect(formatUnicodeRange(parseUnicodeRange(range))).toBe(range);
  });
});

describe('woff2Codepoints', () => {
  it('reads the codepoints of a format 4 cmap, leaving out the closing 0xFFFF segment', () => {
    const font = woff2Mapping([
      [0x41, 0x43],
      [0x2014, 0x2014],
    ]);

    expect(sorted(woff2Codepoints(font))).toEqual([...ABC, 0x2014]);
  });

  it('reads the codepoints of a format 12 cmap, beyond the Basic Multilingual Plane', () => {
    const cmap = buildCmap([
      {
        platformId: 3,
        encodingId: 10,
        body: format12([
          [0x61, 0x62],
          [0x1f600, 0x1f601],
        ]),
      },
    ]);

    expect(sorted(woff2Codepoints(buildWoff2([{ tag: KNOWN_TAG.cmap, data: cmap }])))).toEqual([
      0x61, 0x62, 0x1f600, 0x1f601,
    ]);
  });

  it('merges every Unicode subtable and ignores the non-Unicode ones', () => {
    const cmap = buildCmap([
      { platformId: 0, encodingId: 3, body: format4([[0x41, 0x41]]) },
      { platformId: 1, encodingId: 0, body: format4([[0x7a, 0x7a]]) },
      { platformId: 3, encodingId: 0, body: format4([[0x79, 0x79]]) },
      { platformId: 3, encodingId: 1, body: format4([[0x42, 0x42]]) },
      { platformId: 3, encodingId: 10, body: format12([[0x43, 0x43]]) },
    ]);

    expect(sorted(woff2Codepoints(buildWoff2([{ tag: KNOWN_TAG.cmap, data: cmap }])))).toEqual(ABC);
  });

  it('ignores a Unicode subtable in a format it does not read', () => {
    const format6 = Buffer.alloc(12);
    format6.writeUInt16BE(6, 0);
    const cmap = buildCmap([
      { ...WINDOWS_BMP, body: format6 },
      { platformId: 0, encodingId: 3, body: format4([[0x41, 0x43]]) },
    ]);

    expect(sorted(woff2Codepoints(buildWoff2([{ tag: KNOWN_TAG.cmap, data: cmap }])))).toEqual(ABC);
  });

  // The cmap's offset in the decompressed stream is the sum of the lengths of the tables before it, and
  // which length field applies depends on the table and its transform version (W3C WOFF2 §5.1).
  describe('finding the cmap after other tables', () => {
    const cases: readonly (readonly [string, Woff2Table])[] = [
      ['an untransformed table', { tag: KNOWN_TAG.head, data: filler(54) }],
      ['a table with an explicit four-character tag', { tag: 'DSIG', data: filler(9) }],
      ['a transformed glyf table', { tag: KNOWN_TAG.glyf, data: filler(31), transformLength: 31 }],
      [
        'a transformed loca table',
        { tag: KNOWN_TAG.loca, data: Buffer.alloc(0), transformLength: 0 },
      ],
      [
        'an untransformed glyf table',
        { tag: KNOWN_TAG.glyf, data: filler(17), transformVersion: 3 },
      ],
      [
        'a transformed hmtx table',
        { tag: KNOWN_TAG.hmtx, data: filler(13), transformVersion: 1, transformLength: 13 },
      ],
      ['an untransformed hmtx table', { tag: KNOWN_TAG.hmtx, data: filler(21) }],
      ['a table long enough for a multi-byte length', { tag: KNOWN_TAG.head, data: filler(20000) }],
    ];

    it.each(cases)('skips %s', (_name, table) => {
      const font = buildWoff2([table, { tag: KNOWN_TAG.cmap, data: abcCmap }]);

      expect(sorted(woff2Codepoints(font))).toEqual(ABC);
    });

    it('skips several tables of different kinds at once', () => {
      const font = buildWoff2([
        ...cases.map(([, table]) => table),
        { tag: KNOWN_TAG.cmap, data: abcCmap },
        { tag: KNOWN_TAG.head, data: filler(8) },
      ]);

      expect(sorted(woff2Codepoints(font))).toEqual(ABC);
    });
  });

  it('rejects a file that does not start with the WOFF2 signature', () => {
    const woff1 = woff2Mapping([[0x41, 0x43]]);
    woff1.write('wOFF', 0, 'latin1');

    expect(() => woff2Codepoints(woff1)).toThrow('not a WOFF2 file');
  });

  it('rejects a font with no cmap table', () => {
    const font = buildWoff2([{ tag: KNOWN_TAG.head, data: filler(54) }]);

    expect(() => woff2Codepoints(font)).toThrow('woff2: no cmap table');
  });

  it('rejects a table length that runs past the five bytes UIntBase128 allows', () => {
    const header = Buffer.alloc(48);
    header.write('wOF2', 0, 'latin1');
    header.writeUInt16BE(1, 12);
    const endlessLength = Buffer.from([KNOWN_TAG.cmap, 0x81, 0x81, 0x81, 0x81, 0x81, 0x01]);

    expect(() => woff2Codepoints(Buffer.concat([header, endlessLength]))).toThrow(
      'woff2: UIntBase128 longer than 5 bytes'
    );
  });
});
