// @vitest-environment node
// Plain Node, not the jsdom default: vite's esbuild breaks under jsdom's TextEncoder
// polyfill (see README.md).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolveLicence } from '../../../build-fonts/src/extractFontsPlugin';
import { buildStylesheetDist } from './testUtils/buildStylesheet';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const resolveFromPackage = createRequire(path.join(PACKAGE_ROOT, 'package.json')).resolve;

// Same list, same order as `vite.config.ts`'s `extractFontsPlugin`, which matches
// inlined fonts to files by POSITION. A sha256 comparison checks each copy against its
// package file; the fonts.css test below checks the order, which neither the plugin's
// replaced-count check nor a hash can.
const FONT_FILES = [
  {
    dest: 'Syne/Syne-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/syne/files/syne-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'Syne/Syne-VariableFont_wght.woff2',
    source: '@fontsource-variable/syne/files/syne-latin-wght-normal.woff2',
  },
  {
    dest: 'SpaceGrotesk/SpaceGrotesk-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/space-grotesk/files/space-grotesk-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'SpaceGrotesk/SpaceGrotesk-VariableFont_wght.woff2',
    source: '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-VariableFont_wght.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-Italic-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-ext-wght-italic.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-Italic-VariableFont_wght.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-italic.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Regular.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Italic.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Italic-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Italic-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Medium.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Medium-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Medium-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-SemiBold.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Latin1.woff2',
  },
];

function sha256(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/** The package name of a font file's module specifier: `@scope/name`. */
function packageOf(source: string): string {
  return source.split('/').slice(0, 2).join('/');
}

let outDir: string;

beforeAll(async () => {
  outDir = await buildStylesheetDist();
}, 30_000);

afterAll(() => {
  fs.rmSync(outDir, { recursive: true, force: true });
});

describe('dist/fonts/*.woff2 content matches the font package it comes from', () => {
  it.each(FONT_FILES)('$dest is byte-identical to $source', ({ dest, source }) => {
    const extractedPath = path.join(outDir, 'fonts', dest);

    expect(fs.existsSync(extractedPath)).toBe(true);
    expect(sha256(extractedPath)).toBe(sha256(resolveFromPackage(source)));
  });
});

// One font package per family directory, one licence file each: every font here is SIL OFL 1.1 (see
// fonts.css), and the package's `license: "MIT"` covers only its code. A tarball with the woff2 files but
// no OFL.txt would redistribute the fonts under no stated licence; this closes that gap.
const FAMILIES = Array.from(
  new Map(FONT_FILES.map(({ dest, source }) => [path.dirname(dest), packageOf(source)])),
  ([familyDir, pkg]) => ({ familyDir, pkg })
);

describe('dist/fonts/<Family>/OFL.txt is shipped alongside each family', () => {
  it.each(FAMILIES)('$familyDir/OFL.txt matches the licence file of $pkg', ({ familyDir, pkg }) => {
    const extractedPath = path.join(outDir, 'fonts', familyDir, 'OFL.txt');

    expect(fs.existsSync(extractedPath)).toBe(true);
    expect(fs.readFileSync(extractedPath, 'utf8')).toBe(
      fs.readFileSync(resolveLicence(resolveFromPackage, pkg), 'utf8')
    );
  });
});

// The point of taking the fonts from npm: Dependabot and an SBOM read package.json, so a font that is
// only copied in, or only resolved because something else happens to depend on it, goes unseen.
describe('every font package is a declared dependency, and no copy is committed', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };

  it.each(FAMILIES)('$pkg is in package.json dependencies', ({ pkg }) => {
    expect(Object.keys(manifest.dependencies ?? {})).toContain(pkg);
  });

  it('fonts.css declares exactly FONT_FILES, in order', () => {
    const css = fs.readFileSync(path.join(PACKAGE_ROOT, 'src/styles/fonts.css'), 'utf8');
    const declared = Array.from(css.matchAll(/url\('([^']+)'\)/g), (match) => match[1]);

    expect(declared).toEqual(FONT_FILES.map(({ source }) => source));
  });

  it('src/styles/fonts/ does not exist', () => {
    expect(fs.existsSync(path.join(PACKAGE_ROOT, 'src/styles/fonts'))).toBe(false);
  });
});
