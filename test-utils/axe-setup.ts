import { afterEach, expect } from 'vitest';
import * as matchers from 'vitest-axe/matchers';
import type { AxeMatchers } from 'vitest-axe';

// Registers `expect(results).toHaveNoViolations()` for use with `axe()` from
// `vitest-axe` in `*.test.tsx` files.
expect.extend(matchers);

// vitest-axe augments the retired `Vi.Assertion` namespace; Vitest 5's
// extension point is `Matchers`, which must be merged with its exact
// type-parameter list.
declare module 'vitest' {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends AxeMatchers {}
  /* eslint-enable @typescript-eslint/no-unused-vars */
}

// axe() restores document.body only within one call, so nodes appended in one
// test would leak into the next and cause duplicate-id false positives.
afterEach(() => {
  // Node-environment test files have no `document`; this guard is required.
  if (typeof document !== 'undefined') {
    document.body.innerHTML = '';
  }
});
