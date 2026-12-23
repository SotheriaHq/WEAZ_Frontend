import { describe, expect, it } from 'vitest';

import {
  getIslandItemAccessibleLabel,
  islandPointerMovedPastSlop,
  resolveIslandCapacity,
  splitIslandItems,
  type IslandBottomNavItem,
} from './IslandBottomNav';

const item = (key: string, active = false): IslandBottomNavItem => ({
  key,
  label: key,
  path: `/${key}`,
  active,
});

const rowWidthFor = (viewport: number, cap: number) =>
  Math.min(viewport - 32, cap) - 12;

const MAIN_DOCK_CAP = 420;
const STUDIO_DOCK_CAP = 560;

describe('islandPointerMovedPastSlop', () => {
  it('keeps a steady finger as a press', () => {
    expect(islandPointerMovedPastSlop(40, 80, 44, 84)).toBe(false);
    expect(islandPointerMovedPastSlop(40, 80, 48, 80)).toBe(false);
  });

  it('treats a sweep in either axis as a scroll, not a choice', () => {
    expect(islandPointerMovedPastSlop(40, 80, 52, 80)).toBe(true);
    expect(islandPointerMovedPastSlop(40, 80, 40, 92)).toBe(true);
  });
});

describe('resolveIslandCapacity', () => {
  it('shows nothing beyond the slot cap, however wide the row', () => {
    expect(resolveIslandCapacity(rowWidthFor(1000, STUDIO_DOCK_CAP), 9)).toBe(6);
    expect(resolveIslandCapacity(10_000, 20)).toBe(6);
  });

  it('fits five chips on a 360px phone and six on a large one', () => {
    expect(resolveIslandCapacity(rowWidthFor(360, STUDIO_DOCK_CAP), 9)).toBe(5);
    expect(resolveIslandCapacity(rowWidthFor(430, STUDIO_DOCK_CAP), 9)).toBe(6);
  });

  it('fits the whole main dock on a 360px phone', () => {
    expect(resolveIslandCapacity(rowWidthFor(360, MAIN_DOCK_CAP), 6)).toBe(5);
    expect(resolveIslandCapacity(rowWidthFor(360, MAIN_DOCK_CAP), 5)).toBe(5);
  });

  it('never returns zero on a very narrow screen', () => {
    expect(resolveIslandCapacity(40, 5)).toBe(1);
  });

  it('assumes everything fits before the first measurement', () => {
    expect(resolveIslandCapacity(0, 4)).toBe(4);
    expect(resolveIslandCapacity(0, 9)).toBe(6);
  });
});

describe('splitIslandItems', () => {
  it('keeps every item visible when they all fit', () => {
    const items = [item('a'), item('b'), item('c')];
    const { visibleItems, overflowItems } = splitIslandItems(items, 5, null);

    expect(visibleItems).toHaveLength(3);
    expect(overflowItems).toHaveLength(0);
  });

  it('reserves one slot for the More chip when it overflows', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((key) => item(key));
    const { visibleItems, overflowItems } = splitIslandItems(items, 5, null);

    expect(visibleItems.map((entry) => entry.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(overflowItems.map((entry) => entry.key)).toEqual(['e', 'f', 'g']);
  });

  it('loses no item to the split', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((key) => item(key));
    const { visibleItems, overflowItems } = splitIslandItems(items, 5, null);

    expect([...visibleItems, ...overflowItems].map((entry) => entry.key).sort()).toEqual(
      items.map((entry) => entry.key).sort(),
    );
  });

  it('promotes the selected item out of the sheet', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'finance'].map((key) =>
      item(key, key === 'finance'),
    );
    const { visibleItems, overflowItems } = splitIslandItems(items, 5, null);

    expect(visibleItems.map((entry) => entry.key)).toEqual(['a', 'b', 'c', 'finance']);
    expect(overflowItems.map((entry) => entry.key)).toEqual(['d', 'e']);
  });

  it('promotes on the optimistic key before the route has caught up', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'finance'].map((key) => item(key));
    const { visibleItems } = splitIslandItems(items, 5, 'finance');

    expect(visibleItems.map((entry) => entry.key)).toContain('finance');
  });

  it('always leaves one real chip beside More', () => {
    const items = ['a', 'b', 'c'].map((key) => item(key));
    const { visibleItems, overflowItems } = splitIslandItems(items, 1, null);

    expect(visibleItems).toHaveLength(1);
    expect(overflowItems).toHaveLength(2);
  });
});


describe('island badge accessibility', () => {
  it('announces bag item counts distinctly from unread messages', () => {
    expect(getIslandItemAccessibleLabel({label:'Bag',badge:1,badgeKind:'items'})).toBe('Bag, 1 item');
    expect(getIslandItemAccessibleLabel({label:'Bag',badge:3,badgeKind:'items'})).toBe('Bag, 3 items');
    expect(getIslandItemAccessibleLabel({label:'Messages',badge:2})).toBe('Messages, 2 unread');
    expect(getIslandItemAccessibleLabel({label:'Bag',badge:0,badgeKind:'items'})).toBe('Bag');
  });
});
