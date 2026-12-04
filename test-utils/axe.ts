import { configureAxe } from 'vitest-axe';

// Fragments, not pages: page landmarks are the consumer's job, so `region` is off.
export const axe: ReturnType<typeof configureAxe> = configureAxe({
  rules: {
    region: { enabled: false },

    // jsdom cannot resolve colours, and the consumer's theme decides contrast.
    // Contrast is checked in a real browser by the website's Playwright + axe suite.
    'color-contrast': { enabled: false },
  },
});
