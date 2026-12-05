import type { Plugin } from 'vite';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';

export interface FontFile {
  /**
   * Written relative to `dist/fonts/` as `<Family>/<File>.woff2`. This is the public
   * `./fonts/*` contract, so it does not follow the font package's file names.
   */
  dest: string;
  /**
   * The file inside its npm font package, e.g. `@fontsource-variable/jost/files/jost-latin-wght-normal.woff2`.
   * An absolute path names a vendored copy, whose `OFL.txt` sits beside it.
   */
  source: string;
}

export interface ExtractFontsOptions {
  /**
   * In the order their @font-face rules appear in fonts.css: the plugin matches
   * each base64 data URI back to its file by position.
   */
  fonts: readonly FontFile[];
  /** The stylesheet Vite writes to the output dir, e.g. `branchleft.css`. */
  cssName: string;
  /** Directory the `source` specifiers resolve from: the brand package root. */
  resolveFrom: string;
}

/** The module specifier's package name: `@scope/name` or `name`. */
function packageName(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}

/** A font package's licence file: `LICENSE` (fontsource) or `LICENSE.txt` (IBM). */
export function resolveLicence(resolve: (specifier: string) => string, pkg: string): string {
  for (const name of ['LICENSE', 'LICENSE.txt']) {
    try {
      return resolve(`${pkg}/${name}`);
    } catch {
      // not this name; try the next
    }
  }
  throw new Error(`extractFontsPlugin: ${pkg} has no LICENSE or LICENSE.txt to ship as OFL.txt`);
}

/**
 * Emits each font under `dist/fonts/` at a relative `url()`. It copies in `writeBundle`,
 * after Vite has written the stylesheet.
 */
export function extractFontsPlugin({ fonts, cssName, resolveFrom }: ExtractFontsOptions): Plugin {
  const resolve = createRequire(path.join(resolveFrom, 'package.json')).resolve;

  const sourcePath = (source: string): string =>
    path.isAbsolute(source) ? source : resolve(source);

  const licenceByDir = new Map<string, string>();
  for (const { dest, source } of fonts) {
    const dir = path.dirname(dest);
    const licence = path.isAbsolute(source)
      ? path.join(path.dirname(source), 'OFL.txt')
      : resolveLicence(resolve, packageName(source));
    const seen = licenceByDir.get(dir);
    if (seen !== undefined && seen !== licence) {
      throw new Error(
        `extractFontsPlugin: dist/fonts/${dir} draws on both ${seen} and ${licence} — one family directory, one licence file, so its OFL.txt is unambiguous.`
      );
    }
    licenceByDir.set(dir, licence);
  }

  return {
    name: `${path.parse(cssName).name}-extract-fonts`,
    writeBundle(outputOptions) {
      // Each lib format (es, cjs) rewrites this stylesheet afresh, so process
      // every pass; skipping after the first lets the second overwrite the fix.
      const outDir = outputOptions.dir;
      if (!outDir) throw new Error('extractFontsPlugin requires build.rollupOptions.output.dir');

      const cssPath = path.join(outDir, cssName);
      if (!fs.existsSync(cssPath)) return; // this output format didn't produce the CSS chunk

      let index = 0;
      const original = fs.readFileSync(cssPath, 'utf8');
      const rewritten = original.replace(/url\(data:font\/woff2;base64,[^)]*\)/g, () => {
        const font = fonts[index];
        index += 1;
        if (!font) {
          throw new Error(
            `extractFontsPlugin found more inlined fonts in the built CSS than FONT_FILES lists (expected ${fonts.length}) — fonts.css likely gained a @font-face rule that FONT_FILES wasn't updated to match.`
          );
        }
        const destPath = path.join(outDir, 'fonts', font.dest);
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(sourcePath(font.source), destPath);
        return `url('./fonts/${font.dest}')`;
      });

      if (index !== fonts.length) {
        throw new Error(
          `extractFontsPlugin found ${index} inlined fonts in the built CSS but FONT_FILES lists ${fonts.length} — one of fonts.css's @font-face rules stopped matching FONT_FILES's order.`
        );
      }

      fs.writeFileSync(cssPath, rewritten);

      for (const [dir, licence] of licenceByDir) {
        const destPath = path.join(outDir, 'fonts', dir, 'OFL.txt');
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(licence, destPath);
      }
    },
  };
}
