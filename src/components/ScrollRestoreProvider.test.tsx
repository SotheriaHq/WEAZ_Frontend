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
