import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SizingConfigurator } from './SizingConfigurator';

vi.mock('@/hooks/useMeasurementPoints', () => ({
  useMeasurementPoints: () => ({
    points: Array.from({ length: 38 }, (_, index) => ({
      id: 'synthetic-' + index, key: 'POINT_' + String(index + 1).padStart(2, '0'),
      label: 'Synthetic point ' + String(index + 1).padStart(2, '0'), sortOrder: index,
      category: 'UPPER_BODY', gender: 'UNISEX',
    })),
    isLoading: false,
  }),
}));

function Fixture() {
  const [keys, setKeys] = useState<string[]>([]);
  return <SizingConfigurator
    sizingMode="RTW_PLUS_FITTINGS"
    onSizingModeChange={() => {}}
    rtwSizeSystem="ALPHA"
    onRtwSizeSystemChange={() => {}}
    customMeasurementKeys={keys}
    onCustomMeasurementKeysChange={setKeys}
    measurementGender="UNISEX"
  />;
}

describe('product sizing uses the same bounded measurement viewport', () => {
  beforeEach(()=>vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({matches:false,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  afterEach(()=>vi.unstubAllGlobals());
  it('retains 12-point initial product sizing height and persists selections from the expanded list', () => {
    render(<Fixture />);
    const group=screen.getByRole('group',{name:'Measurement points'});
    const region=within(group).getByRole('region',{name:'Available measurement points'});
    expect(within(region).getAllByRole('button')).toHaveLength(12);
    const measured=vi.spyOn(region,'getBoundingClientRect').mockReturnValue({height:180} as DOMRect);
    fireEvent.click(within(group).getByRole('button',{name:'Show all 38 points'}));
    expect(region).toHaveStyle({height:'180px'});
    expect(within(region).getAllByRole('button')).toHaveLength(38);
    const point=within(region).getByRole('button',{name:'Synthetic point 38'});
    fireEvent.click(point);
    expect(point).toHaveAttribute('aria-pressed','true');
    fireEvent.click(within(group).getByRole('button',{name:'Show less'}));
    expect(within(region).getAllByRole('button')).toHaveLength(12);
    fireEvent.click(within(group).getByRole('button',{name:'Show all 38 points'}));
    expect(within(region).getByRole('button',{name:'Synthetic point 38'})).toHaveAttribute('aria-pressed','true');
    measured.mockRestore();
  });
});
