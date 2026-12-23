import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MEASUREMENT_GUIDES } from '@/lib/measurementGuideData';
import MeasurementGuideWorkspace, { getVisibleGuides, guideRegion } from './MeasurementGuideWorkspace';
import { GUIDE_MEASUREMENT_MARKS } from './MeasurementGuideFigure';

describe('responsive measurement workspace', () => {
  it('has one guide illustration per registered measurement', () => {
    expect(Object.keys(GUIDE_MEASUREMENT_MARKS).sort()).toEqual(MEASUREMENT_GUIDES.map(p => p.key).sort());
    expect(GUIDE_MEASUREMENT_MARKS.CROTCH_RISE).toMatchObject({ kind: 'path', v: 'side' });
    expect(GUIDE_MEASUREMENT_MARKS.ELBOW).toMatchObject({ pose: 'bent', v: 'side' });
    expect(GUIDE_MEASUREMENT_MARKS.JACKET_LENGTH).toMatchObject({ v: 'back' });
    expect(guideRegion(MEASUREMENT_GUIDES.find(p => p.key === 'WAIST')!)).toBe('MID');
    expect(getVisibleGuides('LOWER_BODY', '')).toHaveLength(10);
    expect(getVisibleGuides('ALL', 'inseam').map(p => p.key)).toEqual(['INSEAM']);
  });

  it('switches region, selects a point and updates the body view and scrollable instructions', () => {
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Lower body/ }));
    const list = screen.getByRole('listbox', { name: 'Measurement points' });
    expect(within(list).getAllByRole('option')).toHaveLength(10);
    fireEvent.click(within(list).getByRole('option', { name: /Total Crotch/ }));
    expect(screen.getByRole('img', { name: /Total Crotch.*side view/ })).toBeTruthy();
    expect(screen.getByText(/front waistband, through the legs, to the back waistband/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Side' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('changes the mobile pane without resetting the selected guide', () => {
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={vi.fn()} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'elbow' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Instructions' }));
    expect(screen.getByRole('tab', { name: 'Instructions' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('img', { name: /Elbow Circumference.*side view/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Find point' }));
    expect(screen.getByRole('option', { name: /Elbow Circumference/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('filters by search and retains the shared unit control without scrolling the page', () => {
    const change = vi.fn();
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={change} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'inseam' } });
    const list = screen.getByRole('listbox', { name: 'Measurement points' });
    expect(within(list).getAllByRole('option')).toHaveLength(1);
    expect(within(list).getByRole('option', { name: /Inseam/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'in' }));
    expect(change).toHaveBeenCalledWith('in');
    expect(screen.getByRole('img', { name: /Inseam.*front view/ })).toBeTruthy();
  });
});
