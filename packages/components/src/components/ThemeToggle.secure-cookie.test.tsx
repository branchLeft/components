// @vitest-environment-options { "url": "https://example.test/" }
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { ThemeToggle, THEME_COOKIE_NAME } from './ThemeToggle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { container: HTMLDivElement; root: Root } | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  if (mounted) {
    const { container, root } = mounted;
    act(() => root.unmount());
    container.remove();
    mounted = undefined;
  }
  document.documentElement.removeAttribute('data-theme');
});

describe('ThemeToggle on an https page', () => {
  // The first line of this file gives jsdom an https URL: `window.location` cannot be replaced from inside a test.
  it('adds Secure to the cookie it writes', () => {
    expect(window.location.protocol).toBe('https:');
    const setCookie = vi.spyOn(document, 'cookie', 'set');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(<ThemeToggle action="/theme" theme="light" />));
    mounted = { container, root };

    act(() => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(setCookie.mock.calls).toEqual([
      [`${THEME_COOKIE_NAME}=dark; Path=/; Max-Age=31536000; SameSite=Lax; Secure`],
    ]);
  });
});
