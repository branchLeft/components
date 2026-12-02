import type { Plugin } from 'vite';
import path from 'path';
import fs from 'fs';

export interface ExtractFontsOptions {
  /** Absolute directory holding one sub-directory per font family. */
  fontsDir: string;
  /** Font files relative to `fontsDir`, in @font-face declaration order. */
  fontFiles: readonly string[];
  /** The stylesheet Vite writes to the output dir, e.g. `branchleft.css`. */
  cssName: string;
}

/** Emits fonts as files under `dist/fonts/`, since Vite library mode always inlines them. */
export function extractFontsPlugin({ fontsDir, fontFiles, cssName }: ExtractFontsOptions): Plugin {
  const licenceFiles = Array.from(
    new Set(fontFiles.map((relativePath) => path.dirname(relativePath) + '/OFL.txt'))
  );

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
        const relativePath = fontFiles[index];
        index += 1;
        if (!relativePath) {
          throw new Error(
            `extractFontsPlugin found more inlined fonts in the built CSS than FONT_FILES lists (expected ${fontFiles.length}) — fonts.css likely gained a @font-face rule that FONT_FILES wasn't updated to match.`
          );
        }
        const destPath = path.join(outDir, 'fonts', relativePath);
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(path.join(fontsDir, relativePath), destPath);
        return `url('./fonts/${relativePath}')`;
      });

      if (index !== fontFiles.length) {
        throw new Error(
          `extractFontsPlugin found ${index} inlined fonts in the built CSS but FONT_FILES lists ${fontFiles.length} — one of fonts.css's @font-face rules stopped matching FONT_FILES's order.`
        );
      }

      fs.writeFileSync(cssPath, rewritten);

      for (const relativePath of licenceFiles) {
        const destPath = path.join(outDir, 'fonts', relativePath);
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(path.join(fontsDir, relativePath), destPath);
      }
    },
  };
}
