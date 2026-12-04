// Node's experimental `globalThis.localStorage` (SQLite-backed, live only with
// --localstorage-file) shadows jsdom's on the `.nvmrc` Node, so `window.localStorage`
// is an inert placeholder. Force an in-memory polyfill: smaller and more portable than
// asking every dev and CI run to pass the flag.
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
 * Installs the polyfill on `globalThis`. Exported so a test that installs jsdom's globals
 * after an esbuild step can call it again once jsdom is in place (see branchleft.a11y.test.tsx).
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
