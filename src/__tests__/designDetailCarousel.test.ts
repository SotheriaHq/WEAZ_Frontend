import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';


const getDesignDetail = vi.fn();

vi.mock('@/api/DesignApi', () => ({
  DesignApi: { getDesignDetail: (...args: unknown[]) => getDesignDetail(...args) },
  default: { getDesignDetail: (...args: unknown[]) => getDesignDetail(...args) },
}));

vi.mock('@/api/BrandApi', () => ({
  brandApi: { getCollectionDetail: vi.fn() },
}));

const DESIGN_ID = '11111111-1111-4111-8111-111111111111';
const FULL_DETAIL = {
  id: DESIGN_ID,
  medias: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }, { id: 'm4' }, { id: 'm5' }],
};

describe('design detail cache short-circuit', () => {
  beforeEach(() => {
    getDesignDetail.mockReset();
    getDesignDetail.mockResolvedValue(FULL_DETAIL);
  });

  it('serves a cached detail that carries its frames, without refetching', async () => {
    const { fetchCollectionDetailQuery } = await import('@/query/queries');
    const { queryKeys } = await import('@/query/queryKeys');
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.design.detail(DESIGN_ID), FULL_DETAIL);

    const result = await fetchCollectionDetailQuery(queryClient, DESIGN_ID, 'design');

    expect((result as typeof FULL_DETAIL).medias).toHaveLength(5);
    expect(getDesignDetail).not.toHaveBeenCalled();
  });

  it('refetches instead of serving a cached detail with no frames', async () => {
    const { fetchCollectionDetailQuery } = await import('@/query/queries');
    const { queryKeys } = await import('@/query/queryKeys');
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.design.detail(DESIGN_ID), { id: DESIGN_ID, medias: [] });

    const result = await fetchCollectionDetailQuery(queryClient, DESIGN_ID, 'design');

    expect((result as typeof FULL_DETAIL).medias).toHaveLength(5);
    expect(getDesignDetail).toHaveBeenCalledWith(DESIGN_ID);
  });

  it('refetches when the cached entry is not a design payload at all', async () => {
    const { fetchCollectionDetailQuery } = await import('@/query/queries');
    const { queryKeys } = await import('@/query/queryKeys');
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.design.detail(DESIGN_ID), { id: DESIGN_ID });

    await fetchCollectionDetailQuery(queryClient, DESIGN_ID, 'design');

    expect(getDesignDetail).toHaveBeenCalledWith(DESIGN_ID);
  });
});

describe('the content viewer controls', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'src/components/designs/DesignViewModalContent.tsx'),
    'utf8',
  );

  it('keeps the arrows out of the scrolling frame', () => {
    const frame = source.indexOf(' : CONTENT_DISPLAY_FRAME_CLASS}');
    const arrow = source.indexOf('aria-label="Previous image"', frame);
    expect(frame).toBeGreaterThan(-1);
    expect(arrow).toBeGreaterThan(frame);

    const between = source.slice(frame, arrow);
    const opens = (between.match(/<div\b/g) ?? []).length;
    const closes = (between.match(/<\/div>/g) ?? []).length;

    expect(between).toContain('{mediaPending ? <DesignGalleryPending /> : <MediaRenderer');
    expect(closes).toBeGreaterThan(opens);
  });

  it('lets the media scroll inside the wrapper that carries the overlay', () => {
    const frame = source.indexOf(' : CONTENT_DISPLAY_FRAME_CLASS}');
    expect(frame).toBeGreaterThan(-1);

    const before = source.slice(0, frame);
    const wrapper = before.lastIndexOf('<div className="');
    const wrapperClass = /^<div className="([^"]*)"/.exec(before.slice(wrapper))?.[1] ?? '';

    expect(wrapperClass).toMatch(/\bmin-h-0\b/);
    expect(wrapperClass).toMatch(/\bh-full\b/);
  });

  it('stacks every overlay control above the media', () => {
    const buttons = [
      ...source.matchAll(/aria-label="(?:Previous|Next) image"\s*className="([^"]*)"/g),
    ];
    expect(buttons).toHaveLength(4);
    for (const [, className] of buttons) {
      expect(className).toMatch(/\bz-10\b/);
    }
  });

  it('calls every hook above the early return', () => {
    const guard = source.indexOf('if (!open || !item) return null;');
    expect(guard).toBeGreaterThan(-1);

    const after = source.slice(guard);
    expect(after).not.toMatch(/\bReact\.use[A-Z]\w*\(/);
    expect(after).not.toMatch(/^\s*const .*= use[A-Z]\w*\(/m);
  });

  it('walks the frames with the arrow keys, except while typing', () => {
    expect(source).toMatch(/window\.addEventListener\('keydown'/);
    expect(source).toContain("event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'");
    expect(source).toMatch(/input, textarea, select, \[contenteditable="true"\]/);
    expect(source).toMatch(/window\.removeEventListener\('keydown'/);
  });
});
