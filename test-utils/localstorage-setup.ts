// Node's experimental globalThis.localStorage (on the .nvmrc Node version)
// shadows jsdom's, leaving window.localStorage inert. Force an in-memory
// polyfill rather than require a Node flag on every run.
class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  get length(): number {
    return this.store.size;
  }
}

/**
 * Installs the polyfill on `globalThis`. Exported so a test can re-run it after
 * jsdom's globals are set up (see `branchleft.a11y.test.tsx`).
 */
export function installLocalStorage(target: typeof globalThis = globalThis): void {
  Object.defineProperty(target, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
}

// Side-effect entry point for vitest's `setupFiles` (runs once per test
// file, before jsdom's own environment setup has a chance to skip
// installing its own — see the header comment above).
installLocalStorage();
