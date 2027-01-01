import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { faceCoverage, type FaceCoverage } from './fontFaceCoverage';
import { woff2Mapping } from './testUtils/buildWoff2';

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'font-face-coverage-'));
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"fixture"}');
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

function write(relativePath: string, content: string | Buffer): string {
  const file = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/** `key -> sorted codepoints`, so a whole result compares in one assertion. */
function summary(faces: readonly FaceCoverage[]): Record<string, number[]> {
  return Object.fromEntries(
    faces.map(({ key, codepoints }) => [key, [...codepoints].sort((a, b) => a - b)])
  );
}

describe('faceCoverage', () => {
  it('reads a font beside the stylesheet and keys the face by family, style and weight', () => {
    write('styles/fonts/body.woff2', woff2Mapping([[0x41, 0x43]]));
    const css = write(
      'styles/fonts.css',
      `@font-face {
        font-family: 'Body Sans';
        font-style: normal;
        font-weight: 400;
        src: url('./fonts/body.woff2') format('woff2');
      }`
    );

    expect(summary(faceCoverage(css, root))).toEqual({
      'Body Sans|normal|400': [0x41, 0x42, 0x43],
    });
  });

  it('resolves any other url as a module specifier from the package root', () => {
    write('node_modules/@fonts/body/package.json', '{"name":"@fonts/body"}');
    write('node_modules/@fonts/body/files/body.woff2', woff2Mapping([[0x61, 0x62]]));
    const css = write(
      'styles/fonts.css',
      `@font-face {
        font-family: 'Body';
        font-style: italic;
        font-weight: 700;
        src: url('@fonts/body/files/body.woff2') format('woff2');
      }`
    );

    expect(summary(faceCoverage(css, root))).toEqual({ 'Body|italic|700': [0x61, 0x62] });
  });

  it('keys a variable face by the first weight of its range', () => {
    write('styles/v.woff2', woff2Mapping([[0x41, 0x41]]));
    const css = write(
      'styles/fonts.css',
      `@font-face { font-family: 'V'; font-style: normal; font-weight: 100 900; src: url('./v.woff2'); }`
    );

    expect(faceCoverage(css, root).map(({ key }) => key)).toEqual(['V|normal|100']);
  });

  it('counts only the codepoints inside the unicode-range a file is declared for', () => {
    write('styles/wide.woff2', woff2Mapping([[0x20, 0x7e]]));
    const css = write(
      'styles/fonts.css',
      `@font-face {
        font-family: 'Body';
        font-style: normal;
        font-weight: 400;
        src: url('./wide.woff2');
        unicode-range: U+0041-0043, U+0100;
      }`
    );

    expect(summary(faceCoverage(css, root))).toEqual({ 'Body|normal|400': [0x41, 0x42, 0x43] });
  });

  it('merges the files of one face, and keeps a different style or weight as its own face', () => {
    write('styles/latin.woff2', woff2Mapping([[0x41, 0x42]]));
    write('styles/ext.woff2', woff2Mapping([[0x100, 0x101]]));
    write('styles/italic.woff2', woff2Mapping([[0x49, 0x49]]));
    const face = (style: string, weight: string, file: string): string =>
      `@font-face { font-family: 'Body'; font-style: ${style}; font-weight: ${weight}; src: url('./${file}'); }`;
    const css = write(
      'styles/fonts.css',
      [
        face('normal', '400', 'latin.woff2'),
        face('normal', '400', 'ext.woff2'),
        face('italic', '400', 'italic.woff2'),
        face('normal', '700', 'latin.woff2'),
      ].join('\n')
    );

    expect(summary(faceCoverage(css, root))).toEqual({
      'Body|normal|400': [0x41, 0x42, 0x100, 0x101],
      'Body|italic|400': [0x49],
      'Body|normal|700': [0x41, 0x42],
    });
  });

  it('gives no faces for a stylesheet with no @font-face rule', () => {
    const css = write('styles/fonts.css', ':root { --font-body: sans-serif; }');

    expect(faceCoverage(css, root)).toEqual([]);
  });

  it.each([
    ['font-family', `font-weight: 400; src: url('./a.woff2');`],
    ['font-weight', `font-family: 'Body'; src: url('./a.woff2');`],
    ['a quoted url', `font-family: 'Body'; font-weight: 400; src: local('Body');`],
  ])('rejects an @font-face with no %s, quoting the rule', (_missing, declarations) => {
    const css = write('styles/fonts.css', `@font-face { ${declarations} }`);

    expect(() => faceCoverage(css, root)).toThrow(`unreadable @font-face:  ${declarations} `);
  });

  it('fails on a font file that is not there', () => {
    const css = write(
      'styles/fonts.css',
      `@font-face { font-family: 'Body'; font-weight: 400; src: url('./missing.woff2'); }`
    );

    expect(() => faceCoverage(css, root)).toThrow(/ENOENT/);
  });
});
