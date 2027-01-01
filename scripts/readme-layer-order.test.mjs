// Checks the usage guide's recommended cascade-layer order is consistent.
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const DOC_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'docs',
  'usage.md'
);

/** Layer names, in order, from the usage guide's recommended `@layer` statement in a css block. */
function readRecommendedOrder() {
  const doc = fs.readFileSync(DOC_PATH, 'utf8');
  // Match by name membership, not prefix: Tailwind's bare `@layer theme, ...`
  // line must not be mistaken for the recommended statement.
  const candidates = doc.match(/@layer\s+theme,[^;]*;/g) ?? [];
  const statement = candidates.find(
    (line) => line.includes('branchleft-base') && line.includes('branchleft-components')
  );
  if (!statement) {
    throw new Error("Could not find the usage guide's recommended @layer statement");
  }
  return statement
    .replace(/^@layer\s+/, '')
    .replace(/;$/, '')
    .split(',')
    .map((name) => name.trim());
}

describe('Recommended @layer order', () => {
  it('lists branchleft-base before base, and base before branchleft-components', () => {
    const order = readRecommendedOrder();
    const baseIndex = order.indexOf('branchleft-base');
    const siteBaseIndex = order.indexOf('base');
    const componentsIndex = order.indexOf('branchleft-components');

    expect(baseIndex, `branchleft-base found in: ${order.join(', ')}`).toBeGreaterThanOrEqual(0);
    expect(siteBaseIndex, `base found in: ${order.join(', ')}`).toBeGreaterThanOrEqual(0);
    expect(
      componentsIndex,
      `branchleft-components found in: ${order.join(', ')}`
    ).toBeGreaterThanOrEqual(0);

    expect(baseIndex, 'branchleft-base before base').toBeLessThan(siteBaseIndex);
    expect(siteBaseIndex, 'base before branchleft-components').toBeLessThan(componentsIndex);
  });

  it("also lists branchleft-components before utilities (the site's utility classes must still win)", () => {
    const order = readRecommendedOrder();
    const componentsIndex = order.indexOf('branchleft-components');
    const utilitiesIndex = order.indexOf('utilities');

    expect(utilitiesIndex, `utilities found in: ${order.join(', ')}`).toBeGreaterThanOrEqual(0);
    expect(componentsIndex).toBeLessThan(utilitiesIndex);
  });
});
