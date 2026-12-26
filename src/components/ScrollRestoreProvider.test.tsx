import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ScrollRestoreProvider, useScrollRestore } from './ScrollRestoreProvider';

const scrollYDescriptor = Object.getOwnPropertyDescriptor(window,'scrollY');
afterEach(() => {
  if(scrollYDescriptor) Object.defineProperty(window,'scrollY',scrollYDescriptor);
  vi.useRealTimers(); vi.restoreAllMocks();
});

it('retains the immutable intended route position despite late layout scroll events, then yields to deliberate scrolling', () => {
  vi.useFakeTimers();
  let y = 0;
  Object.defineProperty(window,'scrollY',{configurable:true,get:()=>y});
  vi.spyOn(window, 'scrollTo').mockImplementation((_, next) => {
    y = next as number;
    window.dispatchEvent(new Event('scroll'));
  });
  const wrapper = ({children}:{children:React.ReactNode}) => <ScrollRestoreProvider>{children}</ScrollRestoreProvider>;
  const hook = renderHook(({key}) => useScrollRestore(key, undefined, true), {wrapper,initialProps:{key:'home'}});
  act(() => { hook.result.current.saveScrollPosition('home',700); hook.result.current.saveScrollPosition('full',0); });
  hook.rerender({key:'full'});
  expect(y).toBe(0);
  act(() => { window.scrollTo(0,367); vi.advanceTimersByTime(800); });
  expect(y).toBe(0);
  expect(hook.result.current.getScrollPosition('full')?.y).toBe(0);
  hook.rerender({key:'home'});
  expect(y).toBe(700);
  act(() => {
    window.dispatchEvent(new WheelEvent('wheel'));
    window.scrollTo(0,450);
    vi.advanceTimersByTime(800);
  });
  expect(y).toBe(450);
  expect(hook.result.current.getScrollPosition('home')?.y).toBe(450);
});

it('restores a one-shot exact route anchor after late geometry, then stops on deliberate input', () => {
  vi.useFakeTimers();
  let y = 0, documentTop = 900;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
  vi.spyOn(window, 'scrollTo').mockImplementation((first: number | ScrollToOptions, second?: number) => {
    y = typeof first === 'number' ? second ?? 0 : first.top ?? 0;
    window.dispatchEvent(new Event('scroll'));
  });
  const target = document.createElement('a');
  target.id = 'fixture-anchor';
  document.body.append(target);
  const rect = () => ({ top: documentTop - y, bottom: documentTop - y + 20, left: 0, right: 20, width: 20, height: 20,
    x: 0, y: documentTop - y, toJSON: () => ({}) }) as DOMRect;
  vi.spyOn(target, 'getBoundingClientRect').mockImplementation(rect);
  const wrapper = ({ children }: { children: React.ReactNode }) => <ScrollRestoreProvider>{children}</ScrollRestoreProvider>;
  const hook = renderHook(({ key }) => useScrollRestore(key, undefined, true), { wrapper, initialProps: { key: 'home' } });
  const route = window.location.pathname + window.location.search + window.location.hash;
  try {
    act(() => hook.result.current.saveScrollPosition('home', 700, undefined, undefined, {
      elementId: target.id, viewportTop: 200, route, restoreFocus: false,
    }));
    // A layout-induced, nonzero scroll can fire before Link navigation
    // unmounts the source and its scroll listener.
    act(() => {
      window.scrollTo(0, 620);
      // A separate numeric writer cannot evict the exact clicked anchor.
      hook.result.current.saveScrollPosition('home', 610);
    });
    expect(hook.result.current.getScrollPosition('home')?.anchor?.elementId).toBe(target.id);
    expect(hook.result.current.getScrollPosition('home')?.y).toBe(700);
    // Fast Back before the destination mounted keeps the source hook alive.
    act(() => window.dispatchEvent(new PopStateEvent('popstate')));
    expect(y).toBe(700);
    act(() => { documentTop += 220; vi.advanceTimersByTime(1300); });
    expect(y).toBe(920);
    act(() => {
      window.dispatchEvent(new WheelEvent('wheel'));
      window.scrollTo(0, 500);
      documentTop += 200;
      vi.advanceTimersByTime(2500);
    });
    expect(y).toBe(500);
    expect(hook.result.current.getScrollPosition('home')?.y).toBe(500);
    expect(hook.result.current.getScrollPosition('home')?.anchor).toBeUndefined();
  } finally { hook.unmount(); target.remove(); }
});
