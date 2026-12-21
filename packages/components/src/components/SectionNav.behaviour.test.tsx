import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { SectionNav, type Section } from './SectionNav';
import { mockMatchMedia } from '../test/mockMatchMedia';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sections: readonly Section[] = [
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two' },
  { id: 'three', label: 'Three' },
];

// Derived from the DOM types the linter does know by name: it has no entry for the callback, init and options types.
type ObserverCallback = ConstructorParameters<typeof IntersectionObserver>[0];
type ObserverInit = NonNullable<ConstructorParameters<typeof IntersectionObserver>[1]>;
type ScrollArgument = Parameters<Element['scrollIntoView']>[0];

/** jsdom has no IntersectionObserver; this one records what it was given and lets a test deliver entries. */
class FakeIntersectionObserver implements IntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;
  readonly rootMargin: string;
  readonly scrollMargin: string = '';
  readonly thresholds: readonly number[];
  readonly observed: Element[] = [];
  disconnected = false;

  constructor(
    private readonly callback: ObserverCallback,
    options: ObserverInit = {}
  ) {
    this.rootMargin = options.rootMargin ?? '';
    this.thresholds = [options.threshold ?? 0].flat();
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  /** Delivers one entry per `[id, ratio]`; a ratio of 0 is reported as not intersecting. */
  deliver(ratios: Readonly<Record<string, number>>): void {
    const entries: IntersectionObserverEntry[] = Object.entries(ratios).map(([id, ratio]) => {
      const target = sectionElement(id);
      const rect = target.getBoundingClientRect();
      return {
        target,
        isIntersecting: ratio > 0,
        intersectionRatio: ratio,
        boundingClientRect: rect,
        intersectionRect: rect,
        rootBounds: null,
        time: 0,
      };
    });
    act(() => this.callback(entries, this));
  }
}

function onlyObserver(): FakeIntersectionObserver {
  expect(FakeIntersectionObserver.instances).toHaveLength(1);
  const [observer] = FakeIntersectionObserver.instances;
  if (!observer) throw new Error('SectionNav created no IntersectionObserver');
  return observer;
}

let mounted: { container: HTMLDivElement; root: Root } | undefined;
let sectionHost: HTMLDivElement | undefined;
const scrollIntoView = vi.fn<(options?: ScrollArgument) => void>();
const originalMatchMedia = window.matchMedia;
const originalScrollIntoView = Element.prototype.scrollIntoView;

/** Adds the page sections the nav points at; `ids` lets a test leave some out. */
function addSections(ids: readonly string[]): void {
  sectionHost = document.createElement('div');
  for (const id of ids) {
    const section = document.createElement('section');
    section.id = id;
    sectionHost.appendChild(section);
  }
  document.body.appendChild(sectionHost);
}

function sectionElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`no section #${id} in the document`);
  return element;
}

function mount(navSections: readonly Section[] = sections): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<SectionNav sections={navSections} />));
  mounted = { container, root };
  return container;
}

function unmount(): void {
  if (!mounted) return;
  const { container, root } = mounted;
  act(() => root.unmount());
  container.remove();
  mounted = undefined;
}

function link(container: HTMLElement, id: string): HTMLAnchorElement {
  const anchor = container.querySelector<HTMLAnchorElement>(`a[href="#${id}"]`);
  if (!anchor) throw new Error(`no nav link for #${id}`);
  return anchor;
}

function currentId(container: HTMLElement): string | undefined {
  const current = container.querySelectorAll('a[aria-current="location"]');
  expect(current.length).toBeLessThanOrEqual(1);
  return current[0]?.getAttribute('href')?.slice(1);
}

/** Clicks a nav link and returns the event, so a test can read `defaultPrevented`. */
function click(anchor: HTMLAnchorElement): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  act(() => {
    anchor.dispatchEvent(event);
  });
  return event;
}

/** The calls made with a given element as `this`: section scrolls and nav-link scrolls share one spy. */
function scrollCallsOn(element: Element): ScrollArgument[] {
  return scrollIntoView.mock.calls
    .filter((_call, index) => scrollIntoView.mock.contexts[index] === element)
    .map(([options]) => options);
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  Element.prototype.scrollIntoView = scrollIntoView;
  mockMatchMedia(false);
});

afterEach(() => {
  unmount();
  sectionHost?.remove();
  sectionHost = undefined;
  scrollIntoView.mockClear();
  vi.unstubAllGlobals();
  Element.prototype.scrollIntoView = originalScrollIntoView;
  window.matchMedia = originalMatchMedia;
  document.documentElement.style.removeProperty('--nav-offset');
  document.documentElement.style.removeProperty('font-size');
  history.replaceState(null, '', window.location.pathname);
});

describe('SectionNav link clicks', () => {
  it('scrolls smoothly to the section, records it in the URL fragment and marks the link current', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();

    const event = click(link(container, 'two'));

    expect(event.defaultPrevented).toBe(true);
    expect(scrollCallsOn(sectionElement('two'))).toEqual([{ behavior: 'smooth', block: 'start' }]);
    expect(window.location.hash).toBe('#two');
    expect(currentId(container)).toBe('two');
    expect(link(container, 'two').className).toContain('bl-section-nav__link--active');
    expect(link(container, 'one').className).not.toContain('bl-section-nav__link--active');
  });

  it('replaces the history entry instead of adding one per click', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();
    const lengthBefore = history.length;

    click(link(container, 'two'));
    click(link(container, 'three'));

    expect(history.length).toBe(lengthBefore);
    expect(window.location.hash).toBe('#three');
  });

  it('jumps without animation when the reader prefers reduced motion', () => {
    mockMatchMedia(true);
    addSections(['one', 'two', 'three']);
    const container = mount();

    click(link(container, 'two'));

    expect(scrollCallsOn(sectionElement('two'))).toEqual([{ behavior: 'auto', block: 'start' }]);
  });

  it('leaves the click to the browser when the target section is not in the document', () => {
    addSections(['one']);
    const container = mount();

    const event = click(link(container, 'two'));

    expect(event.defaultPrevented).toBe(false);
    expect(currentId(container)).toBe('one');
  });
});

describe('SectionNav scrollspy', () => {
  it('observes each section that exists and skips the ones that do not', () => {
    addSections(['one', 'three']);
    mount();

    expect(onlyObserver().observed).toEqual([sectionElement('one'), sectionElement('three')]);
  });

  it('creates no observer when none of its sections are in the document', () => {
    mount();

    expect(FakeIntersectionObserver.instances).toHaveLength(0);
  });

  it('marks the most visible section current when several are on screen', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();

    onlyObserver().deliver({ one: 0.25, two: 0.75, three: 0.5 });

    expect(currentId(container)).toBe('two');
  });

  it('remembers ratios between callbacks, so a later entry competes with earlier ones', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();
    const observer = onlyObserver();

    observer.deliver({ one: 0.25, two: 0.75 });
    observer.deliver({ three: 0.5 });
    expect(currentId(container)).toBe('two');

    observer.deliver({ two: 0 });
    expect(currentId(container)).toBe('three');
  });

  it('keeps the last current section when nothing is intersecting', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();
    const observer = onlyObserver();

    observer.deliver({ two: 1 });
    observer.deliver({ one: 0, two: 0, three: 0 });

    expect(currentId(container)).toBe('two');
  });

  it('disconnects the observer on unmount', () => {
    addSections(['one', 'two', 'three']);
    mount();
    const observer = onlyObserver();
    expect(observer.disconnected).toBe(false);

    unmount();

    expect(observer.disconnected).toBe(true);
  });

  it('renders and handles clicks where IntersectionObserver does not exist', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    addSections(['one', 'two', 'three']);
    const container = mount();

    click(link(container, 'three'));

    expect(currentId(container)).toBe('three');
  });
});

describe('SectionNav observer root margin', () => {
  it('falls back to a 56px top inset when --nav-offset is not set', () => {
    addSections(['one']);
    mount();

    expect(onlyObserver().rootMargin).toBe('-56px 0px -55% 0px');
  });

  it('takes a px --nav-offset as it is', () => {
    document.documentElement.style.setProperty('--nav-offset', '72px');
    addSections(['one']);
    mount();

    expect(onlyObserver().rootMargin).toBe('-72px 0px -55% 0px');
  });

  it('resolves a rem --nav-offset against the root font size', () => {
    document.documentElement.style.setProperty('--nav-offset', '4.5rem');
    document.documentElement.style.setProperty('font-size', '20px');
    addSections(['one']);
    mount();

    expect(onlyObserver().rootMargin).toBe('-90px 0px -55% 0px');
  });

  it('falls back to 56px for a unit it cannot resolve to pixels', () => {
    document.documentElement.style.setProperty('--nav-offset', '10vh');
    addSections(['one']);
    mount();

    expect(onlyObserver().rootMargin).toBe('-56px 0px -55% 0px');
  });

  it('watches at quarter steps so the most-visible comparison has ratios to compare', () => {
    addSections(['one']);
    mount();

    expect(onlyObserver().thresholds).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe('SectionNav keeps the current link in view', () => {
  it('scrolls the newly current link into view inside the nav, not the page', () => {
    addSections(['one', 'two', 'three']);
    const container = mount();
    scrollIntoView.mockClear();

    onlyObserver().deliver({ three: 1 });

    expect(scrollCallsOn(link(container, 'three'))).toEqual([
      { behavior: 'smooth', block: 'nearest', inline: 'center' },
    ]);
  });

  it('does so without animation when the reader prefers reduced motion', () => {
    mockMatchMedia(true);
    addSections(['one', 'two', 'three']);
    const container = mount();
    scrollIntoView.mockClear();

    onlyObserver().deliver({ three: 1 });

    expect(scrollCallsOn(link(container, 'three'))).toEqual([
      { behavior: 'auto', block: 'nearest', inline: 'center' },
    ]);
  });
});
