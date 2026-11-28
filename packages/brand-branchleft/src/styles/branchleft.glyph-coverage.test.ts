// @vitest-environment node
// Plain Node, not the jsdom default (see README.md).
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  formatUnicodeRange,
  parseUnicodeRange,
  woff2Codepoints,
} from '../../../build-fonts/src/woff2Codepoints';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const resolveFromPackage = createRequire(path.join(PACKAGE_ROOT, 'package.json')).resolve;

// Codepoints each face's files held before the fonts moved to npm packages, recorded once from the
// committed copies on `main` (read from their cmap tables); key is `family|style|first weight`.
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

// What the npm packages truly lack: no file of theirs maps these, so they fall back to the next
// font in the stack. Exact, so losing another codepoint fails, and so does regaining one (update it).
const LOST_CODEPOINTS: Record<string, string> = {
  'Syne|normal|400': 'U+2021, U+2030, U+2074, U+2190, U+2192',
  'Space Grotesk|normal|300':
    'U+2007-2008, U+200A, U+2010, U+2012, U+2015, U+2021, U+2030, U+2052, U+2074, U+2190, U+2192',
  'Roboto Mono|normal|100':
    'U+2000-2001, U+2003-2008, U+200A, U+2015, U+2017, U+201B, U+2021, U+2025, U+2030, U+203C, U+2074',
  'Roboto Mono|italic|100':
    'U+2000-2001, U+2003-2008, U+200A, U+2015, U+2017, U+201B, U+2021, U+2025, U+2030, U+203C, U+2074',
  'IBM Plex Sans|normal|400': '',
  'IBM Plex Sans|italic|400': '',
  'IBM Plex Sans|normal|500': '',
  'IBM Plex Sans|normal|600': '',
};

interface Face {
  key: string;
  codepoints: Set<number>;
}

/** Per face, the codepoints a browser can draw from it: each file's cmap within its `unicode-range`. */
function facesInStylesheet(): Face[] {
  const css = fs.readFileSync(path.join(PACKAGE_ROOT, 'src/styles/fonts.css'), 'utf8');
  const byKey = new Map<string, Set<number>>();
  for (const [, block = ''] of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
    const property = (name: string): string | undefined =>
      new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
    const family = property('font-family')?.replace(/'/g, '');
    const weight = property('font-weight')?.split(' ')[0];
    const specifier = /url\('([^']+)'\)/.exec(block)?.[1];
    if (!family || !weight || !specifier) throw new Error(`unreadable @font-face: ${block}`);

    const key = `${family}|${property('font-style')}|${weight}`;
    const range = property('unicode-range');
    const inFile = woff2Codepoints(fs.readFileSync(resolveFromPackage(specifier)));
    const drawn = range ? parseUnicodeRange(range) : undefined;
    const covered = byKey.get(key) ?? new Set<number>();
    for (const code of inFile) if (!drawn || drawn.has(code)) covered.add(code);
    byKey.set(key, covered);
  }
  return [...byKey].map(([key, codepoints]) => ({ key, codepoints }));
}

describe('the npm font packages keep the codepoints the committed copies had', () => {
  const faces = facesInStylesheet();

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
