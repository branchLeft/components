// @vitest-environment node
// Plain Node, not the jsdom default (see README.md).
import { describe, it, expect } from 'vitest';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceCoverage } from '../../../build-fonts/src/fontFaceCoverage';
import { formatUnicodeRange, parseUnicodeRange } from '../../../build-fonts/src/woff2Codepoints';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Codepoints each face's files held in the copies committed before 28 Nov 2026, recorded once from
// their cmap tables on `main`; key is `family|style|first weight`.
const OLD_CODEPOINTS: Record<string, string> = {
  'Jost|normal|100':
    'U+0000, U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+0300-0301, U+0303-0304, U+0308, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
  'Jost|italic|100':
    'U+0000, U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+0300-0301, U+0303-0304, U+0308, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
  'Courier Prime|normal|400':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
  'Courier Prime|italic|400':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
  'Courier Prime|normal|700':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
  'Courier Prime|italic|700':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
};

// Nothing may be lost. A family moved to an npm package that lacks a codepoint here fails; so does regaining one.
const LOST_CODEPOINTS: Record<string, string> = {
  'Jost|normal|100': '',
  'Jost|italic|100': '',
  'Courier Prime|normal|400': '',
  'Courier Prime|italic|400': '',
  'Courier Prime|normal|700': '',
  'Courier Prime|italic|700': '',
};

describe('brand-publicpress fonts keeps the codepoints the earlier copies had', () => {
  const faces = faceCoverage(path.join(PACKAGE_ROOT, 'src/styles/fonts.css'), PACKAGE_ROOT);

  it('declares exactly the faces the fixture records', () => {
    expect(faces.map((face) => face.key).sort()).toEqual(Object.keys(OLD_CODEPOINTS).sort());
  });

  it.each(Object.keys(OLD_CODEPOINTS))('%s loses only the recorded codepoints', (key) => {
    const face = faces.find((candidate) => candidate.key === key);
    const old = parseUnicodeRange(OLD_CODEPOINTS[key] ?? '');
    const lost = new Set([...old].filter((code) => !face?.codepoints.has(code)));

    expect(formatUnicodeRange(lost)).toBe(LOST_CODEPOINTS[key]);
  });
});
