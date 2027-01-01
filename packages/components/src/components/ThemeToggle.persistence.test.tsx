import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { ThemeToggle, THEME_COOKIE_NAME, THEME_STORAGE_KEY } from './ThemeToggle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { container: HTMLDivElement; root: Root } | undefined;

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  vi.restoreAllMocks();
  if (mounted) {
    const { container, root } = mounted;
    act(() => root.unmount());
    container.remove();
    mounted = undefined;
  }
  document.cookie = `${THEME_COOKIE_NAME}=; Path=/; Max-Age=0`;
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

/** Mounts a dark-theme toggle and submits its form once, as a click on the button does. */
function mountAndToggle(): HTMLButtonElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<ThemeToggle action="/theme" theme="dark" />));
  mounted = { container, root };

  const form = container.querySelector('form');
  const button = container.querySelector('button');
  if (!form || !button) throw new Error('ThemeToggle rendered no form or button');
  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  return button;
}

describe('ThemeToggle persistence', () => {
  it('writes a site-wide, year-long, SameSite=Lax cookie, without Secure on plain http', () => {
    expect(window.location.protocol).toBe('http:');
    const setCookie = vi.spyOn(document, 'cookie', 'set');

    mountAndToggle();

    expect(setCookie.mock.calls).toEqual([
      [`${THEME_COOKIE_NAME}=light; Path=/; Max-Age=31536000; SameSite=Lax`],
    ]);
  });

  it('still switches the theme, and still writes localStorage, when the cookie cannot be written', () => {
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {
      throw new DOMException('cookies are blocked', 'SecurityError');
    });

    const button = mountAndToggle();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(button.getAttribute('value')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('still switches the theme, and still writes the cookie, when localStorage cannot be written', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('storage is full', 'QuotaExceededError');
    });

    const button = mountAndToggle();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(button.getAttribute('value')).toBe('dark');
    expect(document.cookie).toContain(`${THEME_COOKIE_NAME}=light`);
  });
});
