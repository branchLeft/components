import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { parseUnicodeRange, woff2Codepoints } from './woff2Codepoints';

export interface FaceCoverage {
  /** `family|style|first weight`, e.g. `Jost|normal|100`. */
  key: string;
  /** The codepoints a browser can draw from the face: each file's cmap within its `unicode-range`. */
  codepoints: Set<number>;
}

/**
 * Reads a stylesheet's `@font-face` rules and returns, per face, the codepoints its files can draw.
 * A `url()` that starts with `.` is a file beside the stylesheet; any other is an npm module specifier
 * resolved from `packageRoot`.
 */
export function faceCoverage(cssPath: string, packageRoot: string): FaceCoverage[] {
  const resolveFromPackage = createRequire(path.join(packageRoot, 'package.json')).resolve;
  const css = fs.readFileSync(cssPath, 'utf8');
  const byKey = new Map<string, Set<number>>();
  for (const [, block = ''] of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
    const property = (name: string): string | undefined =>
      new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
    const family = property('font-family')?.replace(/'/g, '');
    const weight = property('font-weight')?.split(' ')[0];
    const specifier = /url\('([^']+)'\)/.exec(block)?.[1];
    if (!family || !weight || !specifier) throw new Error(`unreadable @font-face: ${block}`);

    const key = `${family}|${property('font-style')}|${weight}`;
    const file = specifier.startsWith('.')
      ? path.resolve(path.dirname(cssPath), specifier)
      : resolveFromPackage(specifier);
    const range = property('unicode-range');
    const drawn = range ? parseUnicodeRange(range) : undefined;
    const covered = byKey.get(key) ?? new Set<number>();
    for (const code of woff2Codepoints(fs.readFileSync(file))) {
      if (!drawn || drawn.has(code)) covered.add(code);
    }
    byKey.set(key, covered);
  }
  return [...byKey].map(([key, codepoints]) => ({ key, codepoints }));
}
