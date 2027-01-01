import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { axe } from '../../../../test-utils/axe';
import { ValuesCloud, type Value } from './ValuesCloud';
import { mockMatchMedia } from '../test/mockMatchMedia';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface MotionDivProps {
  readonly className?: string;
  readonly children?: React.ReactNode;
  readonly 'data-accent'?: string;
  readonly transition?: { readonly duration?: number };
  readonly initial?: { readonly scale?: number };
  readonly exit?: { readonly scale?: number };
}

// The real motion.div keeps its animation props out of the DOM and AnimatePresence holds an exiting
// child until its animation ends, which jsdom never runs. The stand-ins unmount at once and record
// the props, keyed by class name, so the reduced-motion branches can be asserted.
const motionProps = new Map<string, MotionDivProps>();

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { readonly children?: React.ReactNode }): React.ReactNode =>
    children,
  motion: {
    div: (props: MotionDivProps): React.JSX.Element => {
      if (props.className !== undefined) motionProps.set(props.className, props);
      return React.createElement(
        'div',
        { className: props.className, 'data-accent': props['data-accent'] },
        props.children
      );
    },
  },
}));

function Leaf({ className }: { readonly className?: string }): React.JSX.Element {
  return <svg className={className} data-testid="leaf-icon" />;
}

const values: readonly Value[] = [
  { title: 'Sustainability', accent: 'sustainability', body: 'We plan for the long term.' },
  { title: 'Openness', accent: 'openness', body: 'We work in the open.', icon: Leaf },
  { title: 'Care', accent: 'care' },
];

let mounted: { container: HTMLDivElement; root: Root } | undefined;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  if (mounted) {
    const { container, root } = mounted;
    act(() => root.unmount());
    container.remove();
    mounted = undefined;
  }
  motionProps.clear();
  window.matchMedia = originalMatchMedia;
});

function mount(props: Partial<React.ComponentProps<typeof ValuesCloud>> = {}): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<ValuesCloud values={values} {...props} />));
  mounted = { container, root };
  return container;
}

function one<T extends Element>(container: Element, selector: string): T {
  const found = container.querySelectorAll<T>(selector);
  if (found.length !== 1) throw new Error(`expected one ${selector}, found ${found.length}`);
  return found[0] as T;
}

function trigger(container: HTMLElement, title: string): HTMLButtonElement {
  return one<HTMLButtonElement>(container, `.bl-values-cloud__trigger[aria-label="${title}"]`);
}

function accordionItem(container: HTMLElement, accent: string): HTMLDetailsElement {
  return one<HTMLDetailsElement>(container, `details[data-accent="${accent}"]`);
}

function click(element: HTMLElement): void {
  act(() => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

function pressKey(key: string): void {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

/** The titles of the ring triggers reporting `aria-expanded="true"`. */
function expandedTitles(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.bl-values-cloud__trigger[aria-expanded="true"]')].map(
    (button) => button.getAttribute('aria-label')
  );
}

/** The accents of the accordion items React is holding open. */
function openAccordionAccents(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('details[open]')].map((details) =>
    details.getAttribute('data-accent')
  );
}

function speechTitle(container: HTMLElement): string | null {
  return container.querySelector('.bl-values-cloud__speech-title')?.textContent ?? null;
}

describe('ValuesCloud ring selection', () => {
  it('opens the speech bubble for the clicked value and marks the cloud, node and trigger selected', () => {
    const container = mount();

    click(trigger(container, 'Openness'));

    expect(expandedTitles(container)).toEqual(['Openness']);
    expect(speechTitle(container)).toBe('Openness');
    expect(one(container, '.bl-values-cloud__speech-body').textContent).toBe(
      'We work in the open.'
    );
    expect(one(container, '.bl-values-cloud__speech-box').getAttribute('data-accent')).toBe(
      'openness'
    );
    expect(one(container, '.bl-values-cloud').className).toContain('bl-values-cloud--selected');
    expect(one(container, '.bl-values-cloud__node--selected').textContent).toContain('Openness');
    expect(one(container, '.bl-values-cloud__speech').getAttribute('aria-hidden')).toBe('false');
  });

  it('points every trigger at the speech region it controls', () => {
    const container = mount();
    const speech = one(container, '.bl-values-cloud__speech');

    for (const button of container.querySelectorAll('.bl-values-cloud__trigger')) {
      expect(button.getAttribute('aria-controls')).toBe(speech.id);
    }
    expect(speech.getAttribute('aria-hidden')).toBe('true');
  });

  it('closes the bubble when the selected trigger is clicked again', () => {
    const container = mount();

    click(trigger(container, 'Openness'));
    click(trigger(container, 'Openness'));

    expect(expandedTitles(container)).toEqual([]);
    expect(speechTitle(container)).toBeNull();
    expect(one(container, '.bl-values-cloud').className).not.toContain('--selected');
  });

  it('moves the selection when another trigger is clicked, keeping one value open', () => {
    const container = mount();

    click(trigger(container, 'Openness'));
    click(trigger(container, 'Sustainability'));

    expect(expandedTitles(container)).toEqual(['Sustainability']);
    expect(speechTitle(container)).toBe('Sustainability');
    expect(container.querySelectorAll('.bl-values-cloud__speech-box')).toHaveLength(1);
  });

  it('shows a title-only bubble for a value with no body', () => {
    const container = mount();

    click(trigger(container, 'Care'));

    expect(speechTitle(container)).toBe('Care');
    expect(container.querySelector('.bl-values-cloud__speech-body')).toBeNull();
  });

  it('renders a value icon, hidden from assistive technology, in the trigger and the bubble title', () => {
    const container = mount();

    click(trigger(container, 'Openness'));

    const icons = [
      one(trigger(container, 'Openness'), '[data-testid="leaf-icon"]'),
      one(one(container, '.bl-values-cloud__speech-title'), '[data-testid="leaf-icon"]'),
    ];
    for (const icon of icons) {
      expect(icon.getAttribute('class')).toBe('bl-values-cloud__icon');
    }
    expect(trigger(container, 'Sustainability').querySelector('svg')).toBeNull();
  });

  it('has no axe violations with a value selected', async () => {
    const container = mount();

    click(trigger(container, 'Openness'));

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('ValuesCloud closing the bubble', () => {
  it('closes on Escape and returns focus to the trigger that opened it', () => {
    const container = mount();
    click(trigger(container, 'Openness'));

    pressKey('Escape');

    expect(expandedTitles(container)).toEqual([]);
    expect(document.activeElement).toBe(trigger(container, 'Openness'));
  });

  it('ignores other keys', () => {
    const container = mount();
    click(trigger(container, 'Openness'));

    pressKey('Enter');
    pressKey('Tab');

    expect(expandedTitles(container)).toEqual(['Openness']);
  });

  it('listens for Escape only while a value is open', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const keydownCalls = (spy: typeof add | typeof remove): number =>
      spy.mock.calls.filter(([type]) => type === 'keydown').length;

    const container = mount();
    expect(keydownCalls(add)).toBe(0);

    click(trigger(container, 'Openness'));
    expect(keydownCalls(add)).toBe(1);
    expect(keydownCalls(remove)).toBe(0);

    pressKey('Escape');
    expect(keydownCalls(remove)).toBe(1);

    add.mockRestore();
    remove.mockRestore();
  });

  it('closes from the bubble close button, named for the value, and returns focus to the trigger', () => {
    const container = mount();
    click(trigger(container, 'Sustainability'));
    const close = one<HTMLButtonElement>(container, '.bl-values-cloud__speech-close');
    expect(close.getAttribute('aria-label')).toBe('Close Sustainability');

    click(close);

    expect(expandedTitles(container)).toEqual([]);
    expect(document.activeElement).toBe(trigger(container, 'Sustainability'));
  });
});

describe('ValuesCloud accordion shares the ring selection', () => {
  /** Fires the `toggle` events a browser queues, in order, inside one React batch. */
  function nativeToggles(
    container: HTMLElement,
    toggles: readonly (readonly [string, boolean])[]
  ): void {
    act(() => {
      for (const [accent, open] of toggles) {
        const details = accordionItem(container, accent);
        details.open = open;
        details.dispatchEvent(new Event('toggle'));
      }
    });
  }

  it('opens the matching accordion item when a ring value is selected', () => {
    const container = mount();

    click(trigger(container, 'Openness'));

    expect(openAccordionAccents(container)).toEqual(['openness']);
  });

  it('selects the ring value when its accordion item is opened', () => {
    const container = mount();

    nativeToggles(container, [['sustainability', true]]);

    expect(expandedTitles(container)).toEqual(['Sustainability']);
    expect(speechTitle(container)).toBe('Sustainability');
  });

  it('clears the selection when the open accordion item is closed', () => {
    const container = mount();
    nativeToggles(container, [['sustainability', true]]);

    nativeToggles(container, [['sustainability', false]]);

    expect(expandedTitles(container)).toEqual([]);
    expect(openAccordionAccents(container)).toEqual([]);
  });

  // Opening one named <details> makes the browser close its open sibling, so one click yields an
  // "opened" toggle and a "closed" toggle. Neither order may leave the new selection cleared.
  it.each([
    ['the sibling close arrives after the open', ['openness', true], ['sustainability', false]],
    ['the sibling close arrives before the open', ['sustainability', false], ['openness', true]],
  ] as const)('keeps the new selection when %s', (_order, first, second) => {
    const container = mount();
    nativeToggles(container, [['sustainability', true]]);

    nativeToggles(container, [first, second]);

    expect(expandedTitles(container)).toEqual(['Openness']);
    expect(openAccordionAccents(container)).toEqual(['openness']);
  });

  it('gives every accordion item the same name, so the browser enforces one open at a time', () => {
    const container = mount();
    const names = [...container.querySelectorAll('details')].map((d) => d.getAttribute('name'));

    expect(names).toHaveLength(values.length);
    expect(new Set(names).size).toBe(1);
    expect(names[0]).toBeTruthy();
  });
});

describe('ValuesCloud motion', () => {
  function motionFor(className: string): MotionDivProps {
    const props = motionProps.get(className);
    if (!props) throw new Error(`no motion.div rendered with class ${className}`);
    return props;
  }

  it('animates the stage and the bubble when no reduced-motion preference is set', () => {
    const container = mount();
    click(trigger(container, 'Openness'));

    expect(motionFor('bl-values-cloud__stage').transition?.duration).toBe(0.4);
    const bubble = motionFor('bl-values-cloud__speech-box');
    expect(bubble.transition?.duration).toBe(0.25);
    expect(bubble.initial?.scale).toBe(0.9);
    expect(bubble.exit?.scale).toBe(0.9);
  });

  it('zeroes both durations and drops the scale under prefers-reduced-motion', () => {
    mockMatchMedia(true);
    const container = mount();
    click(trigger(container, 'Openness'));

    expect(motionFor('bl-values-cloud__stage').transition?.duration).toBe(0);
    const bubble = motionFor('bl-values-cloud__speech-box');
    expect(bubble.transition?.duration).toBe(0);
    expect(bubble.initial?.scale).toBe(1);
    expect(bubble.exit?.scale).toBe(1);
  });

  it('keeps the no-wiggle and selected modifiers together on the root', () => {
    const container = mount({ disableWiggle: true });

    click(trigger(container, 'Care'));

    expect(one(container, '.bl-values-cloud').className).toBe(
      'bl-values-cloud bl-values-cloud--selected bl-values-cloud--no-wiggle'
    );
  });
});
