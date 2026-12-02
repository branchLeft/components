import { afterEach, expect } from 'vitest';
import * as matchers from 'vitest-axe/matchers';
import type { AxeMatchers } from 'vitest-axe';

// Registers toHaveNoViolations() for axe() results.
expect.extend(matchers);

// Vitest 5 reads `Matchers`, not the Vi.Assertion namespace vitest-axe augments.
declare module 'vitest' {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends AxeMatchers {}
  /* eslint-enable @typescript-eslint/no-unused-vars */
}

// Clear the body between tests, or leftover nodes cause duplicate-id false positives.
afterEach(() => {
  // Node-environment tests have no document, and this setup file runs for them too.
  if (typeof document !== 'undefined') {
    document.body.innerHTML = '';
  }
});
