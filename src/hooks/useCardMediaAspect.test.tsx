import { act, renderHook } from '@testing-library/react';
import type { SyntheticEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CARD_MEDIA_RATIO, useCardMediaAspect, validatedMediaRatio } from './useCardMediaAspect';

function loaded(width: number, height: number) {
  const target = document.createElement('img');
  Object.defineProperties(target, { naturalWidth: { value: width }, naturalHeight: { value: height } });
  return { target } as unknown as SyntheticEvent<HTMLElement>;
}

describe('intrinsic design card geometry', () => {
  it.each([[627,627,1],[640,800,.8],[800,400,2],[300,600,.5]])('accepts %i × %i without inventing a ratio', (width,height,ratio) => {
    expect(validatedMediaRatio(width,height)).toBe(ratio);
    const {result}=renderHook(()=>useCardMediaAspect('design:media',width,height));
    expect(result.current.ratio).toBe(ratio);
  });
  it.each([[0,1],[-1,2],[null,2],['4',5],[Infinity,1],[1,NaN]])('rejects invalid dimensions', (width,height) => {
    expect(validatedMediaRatio(width,height)).toBeNull();
  });
  it('uses a stable fallback until authorized actual image dimensions load, not a stale prior identity', () => {
    const {result,rerender}=renderHook(({id})=>useCardMediaAspect(id),{initialProps:{id:'one'}});
    expect(result.current.ratio).toBe(DEFAULT_CARD_MEDIA_RATIO);
    const old=result.current.onMediaReady;
    act(()=>old(loaded(627,627)));
    expect(result.current.ratio).toBe(1);
    rerender({id:'two'});
    expect(result.current.ratio).toBe(DEFAULT_CARD_MEDIA_RATIO);
    act(()=>old(loaded(800,400)));
    expect(result.current.ratio).toBe(DEFAULT_CARD_MEDIA_RATIO);
    act(()=>result.current.onMediaReady(loaded(800,400)));
    expect(result.current.ratio).toBe(2);
    expect(result.current.railFits).toBe(false);
  });
  it('corrects mismatched metadata exactly from the current element; no padding ratio survives', () => {
    const {result}=renderHook(()=>useCardMediaAspect('one',640,800));
    expect(result.current.ratio).toBe(.8);
    act(()=>result.current.onMediaReady(loaded(508,508)));
    expect(result.current.ratio).toBe(1);
  });
});
