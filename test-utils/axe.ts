import { configureAxe } from 'vitest-axe';

/**
 * Shared axe instance for component tests. Components render as fragments, so
 * axe's `region` rule is disabled here (page landmarks are the consumer's job).
 */
export const axe: ReturnType<typeof configureAxe> = configureAxe({
  rules: {
    region: { enabled: false },

    // jsdom cannot compute colours, so this rule throws on every run; the
    // package ships almost no CSS, and contrast is decided by the consumer's
    // theme. The website's Playwright + axe suite checks it in a real browser.
    'color-contrast': { enabled: false },
  },
});
