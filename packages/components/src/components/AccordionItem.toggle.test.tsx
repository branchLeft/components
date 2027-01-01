import { describe, it, expect, vi, afterEach } from 'vitest';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { AccordionItem } from './AccordionItem';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { container: HTMLDivElement; root: Root } | undefined;

afterEach(() => {
  if (!mounted) return;
  const { container, root } = mounted;
  act(() => root.unmount());
  container.remove();
  mounted = undefined;
});

function mount(node: React.ReactNode): HTMLDetailsElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(node));
  mounted = { container, root };
  const details = container.querySelector('details');
  if (!details) throw new Error('AccordionItem rendered no <details>');
  return details;
}

/** What the browser does when the reader activates the summary: flip `open`, then fire `toggle`. */
function nativeToggle(details: HTMLDetailsElement, open: boolean): void {
  act(() => {
    details.open = open;
    details.dispatchEvent(new Event('toggle'));
  });
}

describe('AccordionItem toggling', () => {
  it('reports true to onOpenChange when the browser opens it', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    const details = mount(
      <AccordionItem summary="Title" open={false} onOpenChange={onOpenChange}>
        Body
      </AccordionItem>
    );

    nativeToggle(details, true);

    expect(onOpenChange.mock.calls).toEqual([[true]]);
  });

  it('reports false to onOpenChange when the browser closes it', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    const details = mount(
      <AccordionItem summary="Title" open onOpenChange={onOpenChange}>
        Body
      </AccordionItem>
    );

    nativeToggle(details, false);

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it('does not call onOpenChange on mount, whichever way `open` starts', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    mount(
      <AccordionItem summary="Title" open onOpenChange={onOpenChange}>
        Body
      </AccordionItem>
    );

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('hands the parent a value it can store and pass back as `open`', () => {
    function Controlled(): React.JSX.Element {
      const [open, setOpen] = React.useState<boolean>(false);
      return (
        <AccordionItem summary="Title" open={open} onOpenChange={setOpen} data-parent-open={open}>
          Body
        </AccordionItem>
      );
    }
    const details = mount(<Controlled />);
    expect(details.getAttribute('data-parent-open')).toBe('false');

    nativeToggle(details, true);
    expect(details.getAttribute('data-parent-open')).toBe('true');
    expect(details.hasAttribute('open')).toBe(true);

    nativeToggle(details, false);
    expect(details.getAttribute('data-parent-open')).toBe('false');
    expect(details.hasAttribute('open')).toBe(false);
  });

  it('passes a consumer event prop through alongside its own toggle handler', () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    const onClick = vi.fn<() => void>();
    const details = mount(
      <AccordionItem summary="Title" open={false} onOpenChange={onOpenChange} onClick={onClick}>
        Body
      </AccordionItem>
    );

    act(() => {
      details.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    nativeToggle(details, true);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls).toEqual([[true]]);
  });
});
