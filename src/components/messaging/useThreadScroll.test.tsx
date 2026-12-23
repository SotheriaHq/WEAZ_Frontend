import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi, expect, it } from 'vitest';
import { readThreadViewport, useThreadScroll } from './useThreadScroll';

let prepareUpdate: (sentByMe?: boolean) => void;

const rect = (top: number, height: number) => ({
  x: 0, y: top, top, bottom: top + height, height, left: 0, right: 300, width: 300,
  toJSON: () => ({}),
});

function Thread({ ids, thread = 'one', highlight = null }: { ids: string[]; thread?: string; highlight?: string | null }) {
  const { ref, contentRef, onScroll, prepareUpdate: prepare } = useThreadScroll(thread, ids, highlight, 1000);
  prepareUpdate = prepare;
  return <div
    aria-label="Thread"
    onScroll={onScroll}
    ref={(node) => {
      ref.current = node;
      if (!node || Object.prototype.hasOwnProperty.call(node, 'scrollTop')) return;
      let position = 0;
      Object.defineProperties(node, {
        clientHeight: { configurable: true, value: 150 },
        scrollHeight: { configurable: true, get: () => node.querySelectorAll('[data-chat-message-id]').length * 100 },
        scrollTop: {
          configurable: true,
          get: () => position,
          set: (value: number) => { position = Math.max(0, Math.min(value, node.scrollHeight - node.clientHeight)); },
        },
      });
      node.getBoundingClientRect = () => rect(64, 150);
    }}
  ><div ref={contentRef}>
    {ids.map((id, index) => <div key={id} data-chat-message-id={id} ref={(row) => {
      if (!row) return;
      Object.defineProperty(row, 'offsetHeight', { configurable: true, value: 100 });
      row.getBoundingClientRect = () => rect(64 + index * 100 - (ref.current?.scrollTop ?? 0), 100);
    }}>{id}</div>)}
  </div></div>;
}

const initial = ['a', 'b', 'c', 'd', 'e'];

it('pins initial and near-bottom traffic, but retains the manual position through refresh, prepend and resize', () => {
  let resized: ResizeObserverCallback | undefined;
  const MockResizeObserver = class {
    constructor(callback: ResizeObserverCallback) { resized = callback; }
    observe() {}
    disconnect() {}
  };
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  try {
    const { rerender } = render(<Thread ids={initial} />);
    const pane = screen.getByLabelText('Thread');
    expect(pane.scrollTop).toBe(350);
    pane.scrollTop = 320;
    fireEvent.scroll(pane);
    prepareUpdate();
    rerender(<Thread ids={[...initial, 'f']} />);
    expect(pane.scrollTop).toBe(450);

    pane.scrollTop = 115;
    fireEvent.scroll(pane);
    prepareUpdate();
    rerender(<Thread ids={['older', ...initial, 'f', 'g']} />);
    expect(pane.scrollTop).toBe(215);
    Object.defineProperty(pane, 'clientHeight', { configurable: true, value: 120 });
    act(() => resized?.([], {} as ResizeObserver));
    expect(pane.scrollTop).toBe(215);

    prepareUpdate(true);
    rerender(<Thread ids={['older', ...initial, 'f', 'g', 'own']} />);
    expect(pane.scrollTop).toBe(780);
    Object.defineProperty(pane, 'clientHeight', { configurable: true, value: 90 });
    act(() => resized?.([], {} as ResizeObserver));
    expect(pane.scrollTop).toBe(810);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('jumps to a linked message once without scrolling the page and reinitializes a different thread', () => {
  const external = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    const { rerender } = render(<Thread ids={initial} highlight="b" />);
    const pane = screen.getByLabelText('Thread');
    expect(pane.scrollTop).toBe(75);
    expect(screen.getByText('b')).toHaveClass('wiez-message-jump');
    pane.scrollTop = 25;
    fireEvent.scroll(pane);
    prepareUpdate();
    rerender(<Thread ids={[...initial, 'f']} highlight="b" />);
    expect(pane.scrollTop).toBe(25);
    rerender(<Thread ids={initial} thread="two" />);
    expect(pane.scrollTop).toBe(350);
    expect(external).not.toHaveBeenCalled();
  } finally {
    external.mockRestore();
  }
});

it('keeps the chat below the navbar and above keyboards without imposing a minimum or island gap', () => {
  const view = (height: number, offsetTop = 0) => ({
    innerHeight: 800,
    visualViewport: { height, offsetTop } as VisualViewport,
  });

  expect(readThreadViewport(view(800), 64)).toEqual({ top: 64, height: 736 });
  expect(readThreadViewport(view(320), 64)).toEqual({ top: 64, height: 256 });
  expect(readThreadViewport(view(320, 90), 64)).toEqual({ top: 90, height: 320 });
  expect(readThreadViewport({ innerHeight: 700, visualViewport: null }, 64)).toEqual({ top: 64, height: 636 });
});
