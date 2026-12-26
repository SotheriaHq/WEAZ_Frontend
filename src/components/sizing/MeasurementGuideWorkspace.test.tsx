import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MEASUREMENT_GUIDES } from '@/lib/measurementGuideData';
import MeasurementGuideWorkspace, { getVisibleGuides, guideRegion } from './MeasurementGuideWorkspace';
import { GUIDE_MEASUREMENT_MARKS, MeasurementGuideFigure } from './MeasurementGuideFigure';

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

  it('reuses every exact canonical tape path and projection on the 3D model without inventing coordinates',()=>{
    for(const {key,label} of MEASUREMENT_GUIDES){
      const view=GUIDE_MEASUREMENT_MARKS[key].v;
      const {container,unmount}=render(<div><MeasurementGuideFigure label={label} pointKey={key} view={view}/><MeasurementGuideFigure label={label} pointKey={key} view={view} tapeOnly/></div>);
      const [reference,overlay]=container.querySelectorAll('svg');
      const marks=(svg:SVGSVGElement)=>[...svg.querySelectorAll('.aru-guide-tape,.aru-guide-endpoint,.aru-guide-projection')].map(el=>el.outerHTML);
      expect(marks(reference).length).toBeGreaterThan(0);
      expect(marks(overlay)).toEqual(marks(reference));
      expect(overlay).toHaveAttribute('aria-hidden','true');
      expect(overlay.querySelector('.anatomy')).toBeNull();
      unmount();
    }
  });

  it('uses an accessible static fallback and truthful canonical side instructions', () => {
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Lower body/ }));
    const list = screen.getByRole('listbox', { name: 'Measurement points' });
    expect(within(list).getAllByRole('option')).toHaveLength(10);
    fireEvent.click(within(list).getByRole('option', { name: /Total Crotch/ }));
    expect(screen.getByRole('img', { name: /Total Crotch.*side view/ })).toBeTruthy();
    expect(screen.getByRole('button',{name:'2D reference'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button',{name:'3D model'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Front'}));
    expect(screen.getByRole('img', { name: /Total Crotch.*front view.*side measurement instructions/ })).toBeTruthy();
    expect(screen.getByText(/Measured from the side/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Measuring view'}));
    expect(screen.getByRole('img', { name: /Total Crotch.*side view/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab',{name:'Instructions'}));
    expect(screen.getByRole('tabpanel',{name:'Instructions'})).toBeVisible();
    expect(screen.getByText(/front waistband, through the legs, to the back waistband/)).toBeVisible();
    expect(screen.queryByRole('listbox',{name:'Measurement points'})).toBeNull();
    expect(screen.getByRole('button', { name: 'Side' })).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button', { name: 'Back' })).toHaveAttribute('aria-pressed','false');
  });

  it('keeps every registered point reachable and instructions visible beside the figure', () => {
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={vi.fn()} />);
    const list=screen.getByRole('listbox',{name:'Measurement points'});
    expect(within(list).getAllByRole('option')).toHaveLength(MEASUREMENT_GUIDES.length);
    expect(screen.getByRole('img',{name:/Chest.*front view/i})).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'elbow' } });
    expect(screen.getByRole('option',{name:/Elbow Circumference/}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('img',{name:/Elbow Circumference.*side view/})).toBeTruthy();
    fireEvent.click(screen.getByRole('tab',{name:'Instructions'}));
    expect(screen.getByLabelText('Complete measurement instructions')).toBeVisible();
  });

  it('restores accessible two-pane tabs with keyboard switching and preserved selected measurement',()=>{
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={vi.fn()} />);
    const finder=screen.getByRole('tab',{name:'Find point'});
    const instructions=screen.getByRole('tab',{name:'Instructions'});
    expect(finder).toHaveAttribute('aria-selected','true');
    expect(instructions).toHaveAttribute('aria-selected','false');
    expect(finder).toHaveAttribute('tabindex','0');
    expect(instructions).toHaveAttribute('tabindex','-1');
    expect(screen.getByRole('tabpanel',{name:'Find point'})).toBeVisible();
    const search=screen.getByRole('searchbox');
    fireEvent.change(search,{target:{value:'inseam'}});
    expect(screen.getByRole('option',{name:/Inseam/})).toHaveAttribute('aria-selected','true');
    finder.focus();
    fireEvent.keyDown(finder,{key:'ArrowRight'});
    expect(document.activeElement).toBe(instructions);
    expect(instructions).toHaveAttribute('aria-selected','true');
    expect(screen.getByRole('tabpanel',{name:'Instructions'})).toBeVisible();
    expect(screen.queryByRole('searchbox')).toBeNull();
    for(const text of ['What to measure','How to measure','Tailor’s tip','Common mistake']) expect(screen.getByText(text,{exact:true})).toBeVisible();
    expect(screen.getByRole('img',{name:/Inseam.*front view/})).toBeVisible();
    fireEvent.keyDown(instructions,{key:'Home'});
    expect(document.activeElement).toBe(finder);
    expect(screen.getByRole('searchbox')).toHaveValue('inseam');
    expect(screen.getByRole('option',{name:/Inseam/})).toHaveAttribute('aria-selected','true');
    expect(screen.queryByRole('tabpanel',{name:'Instructions'})).toBeNull();
  });

  it('filters by search and retains the shared unit control without scrolling the page', () => {
    const change = vi.fn();
    render(<MeasurementGuideWorkspace unit="cm" onUnitChange={change} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'inseam' } });
    const list = screen.getByRole('listbox', { name: 'Measurement points' });
    expect(within(list).getAllByRole('option')).toHaveLength(1);
    expect(within(list).getByRole('option', { name: /Inseam/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab',{name:'Instructions'}));
    fireEvent.click(screen.getByRole('button', { name: 'in' }));
    expect(change).toHaveBeenCalledWith('in');
    expect(screen.getByRole('img', { name: /Inseam.*front view/ })).toBeTruthy();
  });
});
