import type { Plugin } from 'vite';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';

export interface FontFile {
  /**
   * Where the file is written, relative to `dist/fonts/` — `<Family>/<File>.woff2`.
   * This is the public `./fonts/*` export's contract (the website imports files by
   * these paths), so it does not follow the font package's own file names.
   */
  dest: string;
  /**
   * The file inside its npm font package, as a module specifier, e.g.
   * `@fontsource-variable/syne/files/syne-latin-wght-normal.woff2`. The font
   * package is a declared dependency, so Dependabot and the SBOM track it.
   */
  source: string;
}

export interface ExtractFontsOptions {
  /**
   * The brand's font files, in the exact order their @font-face rules are
   * declared in the brand's fonts.css. The plugin relies on that order to match
   * each base64 data URI Vite produces back to the real file it came from.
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

/**
 * Emits every font as its own file under `dist/fonts/`, addressed by a
 * plain relative `url()` from the brand's stylesheet — Vite's library mode
 * always base64-inlines assets regardless of `assetsInlineLimit` (its docs
 * say so; confirmed by testing `0` directly, which made no difference).
 * There is no library-mode "don't inline" switch to reach for.
 *
 * Runs in `writeBundle` (once the real files exist on disk — NOT
 * `generateBundle`, where the CSS chunk isn't in the bundle map yet in lib
 * mode), reading the written CSS back and replacing each inlined font
 * `url()` with a real relative path, in declaration order, to a font file
 * copied alongside it. Filenames aren't content-hashed — a font's bytes
 * never change between releases — so an unrelated colour/spacing tweak
 * only touches the stylesheet, never re-fetches untouched font bytes.
 *
 * The font bytes come from the npm font packages the brand package declares
 * (never from a committed copy), resolved through Node's module resolution.
 * Every family is SIL OFL 1.1: its package's LICENSE ships alongside the woff2
 * it covers, as dist/fonts/<Family>/OFL.txt. The licence list is derived from
 * `fonts`, so a new family can't be added to one list and forgotten in the
 * other, and a family drawn from two packages fails the build. Copied here
 * (not left to package.json's `files: ["dist"]` alone to discover) so a
 * missing file fails the build loudly instead of silently shipping a font with
 * no licence text.
 */
export function extractFontsPlugin({ fonts, cssName, resolveFrom }: ExtractFontsOptions): Plugin {
  const resolve = createRequire(path.join(resolveFrom, 'package.json')).resolve;

  const licencePackageByDir = new Map<string, string>();
  for (const { dest, source } of fonts) {
    const dir = path.dirname(dest);
    const pkg = packageName(source);
    const seen = licencePackageByDir.get(dir);
    if (seen !== undefined && seen !== pkg) {
      throw new Error(
        `extractFontsPlugin: dist/fonts/${dir} draws on both ${seen} and ${pkg} — one family directory, one font package, so its OFL.txt is unambiguous.`
      );
    }
    licencePackageByDir.set(dir, pkg);
  }

  return {
    name: `${path.parse(cssName).name}-extract-fonts`,
    writeBundle(outputOptions) {
      // `build.lib`'s two formats (es, cjs) each run a fully independent
      // render+write of the stylesheet to this same path — NOT the same file
      // re-visited, a fresh (still base64-inlined) one each time, so this hook
      // must process every pass rather than skip after the first (confirmed by
      // testing: skipping left the second format's pass overwriting the first
      // pass's fix with its own untouched inlined output).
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
        fs.copyFileSync(resolve(font.source), destPath);
        return `url('./fonts/${font.dest}')`;
      });

      if (index !== fonts.length) {
        throw new Error(
          `extractFontsPlugin found ${index} inlined fonts in the built CSS but FONT_FILES lists ${fonts.length} — one of fonts.css's @font-face rules stopped matching FONT_FILES's order.`
        );
      }

      fs.writeFileSync(cssPath, rewritten);

      for (const [dir, pkg] of licencePackageByDir) {
        const destPath = path.join(outDir, 'fonts', dir, 'OFL.txt');
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(resolve(`${pkg}/LICENSE`), destPath);
      }
    },
  };
}
