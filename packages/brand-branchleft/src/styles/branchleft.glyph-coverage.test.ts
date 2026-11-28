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
  'Syne|normal|400':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+2013-2014, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2030, U+2039-203A, U+2044, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215',
  'Space Grotesk|normal|300':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+2007-200B, U+2010, U+2012-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2030, U+2032-2033, U+2039-203A, U+2044, U+2052, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215',
  'Roboto Mono|normal|100':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BC, U+2000-200B, U+2013-2015, U+2017-201E, U+2020-2022, U+2025-2026, U+2030, U+2032-2033, U+2039-203A, U+203C, U+2044, U+2074, U+20AC, U+2122, U+2212, U+2215, U+FEFF, U+FFFD',
  'Roboto Mono|italic|100':
    'U+000D, U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BC, U+2000-200B, U+2013-2015, U+2017-201E, U+2020-2022, U+2025-2026, U+2030, U+2032-2033, U+2039-203A, U+203C, U+2044, U+2074, U+20AC, U+2122, U+2212, U+2215, U+FEFF, U+FFFD',
  'IBM Plex Sans|normal|400':
    'U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+2000-200D, U+2010-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2028-2029, U+202F-2030, U+2032-2033, U+2039-203A, U+2044, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+FEFF, U+FFFD',
  'IBM Plex Sans|italic|400':
    'U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+2000-200D, U+2010-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2028-2029, U+202F-2030, U+2032-2033, U+2039-203A, U+2044, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+FEFF, U+FFFD',
  'IBM Plex Sans|normal|500':
    'U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+2000-200D, U+2010-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2028-2029, U+202F-2030, U+2032-2033, U+2039-203A, U+2044, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+FEFF, U+FFFD',
  'IBM Plex Sans|normal|600':
    'U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+2000-200D, U+2010-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2028-2029, U+202F-2030, U+2032-2033, U+2039-203A, U+2044, U+2074, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+FEFF, U+FFFD',
};

// Nothing may be lost. A family moved to an npm package that lacks a codepoint here fails; so does regaining one.
const LOST_CODEPOINTS: Record<string, string> = {
  'Syne|normal|400': '',
  'Space Grotesk|normal|300': '',
  'Roboto Mono|normal|100': '',
  'Roboto Mono|italic|100': '',
  'IBM Plex Sans|normal|400': '',
  'IBM Plex Sans|italic|400': '',
  'IBM Plex Sans|normal|500': '',
  'IBM Plex Sans|normal|600': '',
};

describe('brand-branchleft fonts keeps the codepoints the earlier copies had', () => {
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
