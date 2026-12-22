import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Plugin } from 'vite';
import { extractFontsPlugin, resolveLicence, type FontFile } from './extractFontsPlugin';

type WriteBundle = Extract<NonNullable<Plugin['writeBundle']>, (...args: never[]) => unknown>;

let root: string;
let outDir: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'extract-fonts-'));
  outDir = path.join(root, 'dist');
  write('package.json', '{"name":"fixture"}');
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

function write(relativePath: string, content: string): string {
  const file = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function read(relativePath: string): string {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

/** An npm font package under the fixture's node_modules, with whichever licence file is named. */
function fontPackage(name: string, files: readonly string[], licenceFile?: string): void {
  write(`node_modules/${name}/package.json`, JSON.stringify({ name }));
  for (const file of files) write(`node_modules/${name}/${file}`, `bytes of ${name}/${file}`);
  if (licenceFile) write(`node_modules/${name}/${licenceFile}`, `licence of ${name}`);
}

const inlined = (label: string): string =>
  `url(data:font/woff2;base64,${Buffer.from(label).toString('base64')})`;

/** Runs the plugin's `writeBundle` hook the way Rollup does after writing one output format to `dir`. */
function runWriteBundle(plugin: Plugin, dir: string | undefined = outDir): void {
  const hook = plugin.writeBundle;
  if (typeof hook !== 'function') throw new Error('writeBundle is not a plain function hook');
  // The hook reads `dir` and nothing else: not the plugin context, the other options or the bundle.
  const context = {} as ThisParameterType<WriteBundle>;
  const options = { dir } as Parameters<WriteBundle>[0];
  void hook.call(context, options, {});
}

function plugin(fonts: readonly FontFile[], cssName: string = 'brand.css'): Plugin {
  return extractFontsPlugin({ fonts, cssName, resolveFrom: root });
}

describe('resolveLicence', () => {
  const resolverFor =
    (existing: readonly string[]) =>
    (specifier: string): string => {
      if (!existing.includes(specifier)) throw new Error(`Cannot find module '${specifier}'`);
      return `/resolved/${specifier}`;
    };

  it('prefers LICENSE when a package has both names', () => {
    const resolve = resolverFor(['font/LICENSE', 'font/LICENSE.txt']);

    expect(resolveLicence(resolve, 'font')).toBe('/resolved/font/LICENSE');
  });

  it('falls back to LICENSE.txt', () => {
    expect(resolveLicence(resolverFor(['@scope/font/LICENSE.txt']), '@scope/font')).toBe(
      '/resolved/@scope/font/LICENSE.txt'
    );
  });

  it('fails, naming the package, when it has neither', () => {
    expect(() => resolveLicence(resolverFor(['font/OFL.txt']), 'font')).toThrow(
      'extractFontsPlugin: font has no LICENSE or LICENSE.txt to ship as OFL.txt'
    );
  });
});

describe('extractFontsPlugin', () => {
  it('is named after the stylesheet it rewrites', () => {
    expect(plugin([], 'publicpress.css').name).toBe('publicpress-extract-fonts');
  });

  it('replaces each inlined font, in order, with a relative url to a copied file and ships each licence', () => {
    fontPackage('plain-font', ['files/regular.woff2', 'files/italic.woff2'], 'LICENSE');
    fontPackage('@scope/mono', ['files/mono.woff2'], 'LICENSE.txt');
    write(
      'dist/brand.css',
      `@font-face{font-family:A;src:${inlined('one')} format('woff2')}` +
        `@font-face{font-family:A;font-style:italic;src:${inlined('two')} format('woff2')}` +
        `@font-face{font-family:M;src:${inlined('three')} format('woff2')}`
    );

    runWriteBundle(
      plugin([
        { dest: 'Plain/Plain-Regular.woff2', source: 'plain-font/files/regular.woff2' },
        { dest: 'Plain/Plain-Italic.woff2', source: 'plain-font/files/italic.woff2' },
        { dest: 'Mono/Mono.woff2', source: '@scope/mono/files/mono.woff2' },
      ])
    );

    expect(read('dist/brand.css')).toBe(
      `@font-face{font-family:A;src:url('./fonts/Plain/Plain-Regular.woff2') format('woff2')}` +
        `@font-face{font-family:A;font-style:italic;src:url('./fonts/Plain/Plain-Italic.woff2') format('woff2')}` +
        `@font-face{font-family:M;src:url('./fonts/Mono/Mono.woff2') format('woff2')}`
    );
    expect(read('dist/fonts/Plain/Plain-Regular.woff2')).toBe(
      'bytes of plain-font/files/regular.woff2'
    );
    expect(read('dist/fonts/Plain/Plain-Italic.woff2')).toBe(
      'bytes of plain-font/files/italic.woff2'
    );
    expect(read('dist/fonts/Mono/Mono.woff2')).toBe('bytes of @scope/mono/files/mono.woff2');
    expect(read('dist/fonts/Plain/OFL.txt')).toBe('licence of plain-font');
    expect(read('dist/fonts/Mono/OFL.txt')).toBe('licence of @scope/mono');
  });

  it('takes a vendored font from its absolute path, with the OFL.txt beside it', () => {
    const vendored = write('vendor/Display/Display.woff2', 'vendored bytes');
    write('vendor/Display/OFL.txt', 'vendored licence');
    write('dist/brand.css', `@font-face{src:${inlined('one')}}`);

    runWriteBundle(plugin([{ dest: 'Display/Display.woff2', source: vendored }]));

    expect(read('dist/brand.css')).toBe(`@font-face{src:url('./fonts/Display/Display.woff2')}`);
    expect(read('dist/fonts/Display/Display.woff2')).toBe('vendored bytes');
    expect(read('dist/fonts/Display/OFL.txt')).toBe('vendored licence');
  });

  it('leaves every other url alone, inlined or not', () => {
    fontPackage('plain-font', ['a.woff2'], 'LICENSE');
    const rest =
      `.logo{background:url(data:image/png;base64,AAAA)}` +
      `.old{src:url(data:font/woff;base64,AAAA)}` +
      `.remote{src:url('./fonts/Other/Other.woff2')}`;
    write('dist/brand.css', `@font-face{src:${inlined('one')}}${rest}`);

    runWriteBundle(plugin([{ dest: 'Plain/Plain.woff2', source: 'plain-font/a.woff2' }]));

    expect(read('dist/brand.css')).toBe(`@font-face{src:url('./fonts/Plain/Plain.woff2')}${rest}`);
  });

  it('does nothing for an output format that wrote no stylesheet', () => {
    fontPackage('plain-font', ['a.woff2'], 'LICENSE');
    fs.mkdirSync(outDir);

    runWriteBundle(plugin([{ dest: 'Plain/Plain.woff2', source: 'plain-font/a.woff2' }]));

    expect(fs.readdirSync(outDir)).toEqual([]);
  });

  it('fails when the output has no directory to write fonts into', () => {
    expect(() => runWriteBundle(plugin([]), '')).toThrow(
      'extractFontsPlugin requires build.rollupOptions.output.dir'
    );
  });

  it('fails, leaving the stylesheet as built, when it inlines more fonts than are listed', () => {
    fontPackage('plain-font', ['a.woff2'], 'LICENSE');
    const built = `@font-face{src:${inlined('one')}}@font-face{src:${inlined('two')}}`;
    write('dist/brand.css', built);

    expect(() =>
      runWriteBundle(plugin([{ dest: 'Plain/Plain.woff2', source: 'plain-font/a.woff2' }]))
    ).toThrow('found more inlined fonts in the built CSS than FONT_FILES lists (expected 1)');
    expect(read('dist/brand.css')).toBe(built);
  });

  it('fails, leaving the stylesheet as built, when it inlines fewer fonts than are listed', () => {
    fontPackage('plain-font', ['a.woff2', 'b.woff2'], 'LICENSE');
    const built = `@font-face{src:${inlined('one')}}`;
    write('dist/brand.css', built);

    expect(() =>
      runWriteBundle(
        plugin([
          { dest: 'Plain/A.woff2', source: 'plain-font/a.woff2' },
          { dest: 'Plain/B.woff2', source: 'plain-font/b.woff2' },
        ])
      )
    ).toThrow('found 1 inlined fonts in the built CSS but FONT_FILES lists 2');
    expect(read('dist/brand.css')).toBe(built);
    expect(fs.existsSync(path.join(outDir, 'fonts/Plain/OFL.txt'))).toBe(false);
  });

  it('refuses, before any build, a family directory drawing on two licences', () => {
    fontPackage('plain-font', ['a.woff2'], 'LICENSE');
    fontPackage('other-font', ['b.woff2'], 'LICENSE');

    expect(() =>
      plugin([
        { dest: 'Plain/A.woff2', source: 'plain-font/a.woff2' },
        { dest: 'Plain/B.woff2', source: 'other-font/b.woff2' },
      ])
    ).toThrow(/dist\/fonts\/Plain draws on both .*plain-font.*LICENSE and .*other-font.*LICENSE/);
  });

  it('refuses, before any build, a font package with no licence file', () => {
    fontPackage('unlicensed-font', ['a.woff2']);

    expect(() => plugin([{ dest: 'Plain/A.woff2', source: 'unlicensed-font/a.woff2' }])).toThrow(
      'extractFontsPlugin: unlicensed-font has no LICENSE or LICENSE.txt'
    );
  });

  it('fails the build when a vendored font has no OFL.txt beside it', () => {
    const vendored = write('vendor/Display/Display.woff2', 'vendored bytes');
    write('dist/brand.css', `@font-face{src:${inlined('one')}}`);

    expect(() =>
      runWriteBundle(plugin([{ dest: 'Display/Display.woff2', source: vendored }]))
    ).toThrow(/ENOENT.*OFL\.txt/);
  });
});
