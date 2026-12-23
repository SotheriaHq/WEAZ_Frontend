import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MEASUREMENT_GUIDES, type MeasurementGuideItem } from '@/lib/measurementGuideData';
import { GUIDE_MEASUREMENT_MARKS, MeasurementGuideFigure, type GuideBodyView } from './MeasurementGuideFigure';
import './MeasurementGuideWorkspace.css';

export const GUIDE_REGIONS = [
  ['ALL', 'All points'], ['UPPER', 'Upper body'], ['MID', 'Mid-body / torso'],
  ['ARMS', 'Arms & sleeves'], ['LOWER_BODY', 'Lower body'], ['LENGTH', 'Garment lengths'],
  ['GENERAL', 'General dimensions'], ['ACCESSORIES', 'Head & accessories'],
] as const;
export type GuideRegion = typeof GUIDE_REGIONS[number][0];

const MID_BODY = new Set(['WAIST', 'STOMACH', 'UPPER_HIP', 'UNDERBUST']);

export function guideRegion(point: MeasurementGuideItem): Exclude<GuideRegion, 'ALL'> {
  if (point.category === 'UPPER_BODY') return MID_BODY.has(point.key) ? 'MID' : 'UPPER';
  return point.category;
}

export function getVisibleGuides(region: GuideRegion, query: string) {
  const q = query.trim().toLowerCase();
  return MEASUREMENT_GUIDES.filter((p) => (region === 'ALL' || guideRegion(p) === region) &&
    (!q || [p.label, p.key.replaceAll('_', ' '), p.categoryLabel, p.summary].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => GUIDE_REGIONS.findIndex(([key]) => key === guideRegion(a)) -
      GUIDE_REGIONS.findIndex(([key]) => key === guideRegion(b)));
}

const regionName = (region: GuideRegion) => GUIDE_REGIONS.find(([key]) => key === region)?.[1] ?? region;
const BODY_VIEWS: GuideBodyView[] = ['front', 'side', 'back'];

interface MeasurementGuideWorkspaceProps {
  unit: 'cm' | 'in';
  onUnitChange: (unit: 'cm' | 'in') => void;
}

export default function MeasurementGuideWorkspace({ unit, onUnitChange }: MeasurementGuideWorkspaceProps) {
  const [category, setCategory] = useState<GuideRegion>('ALL');
  const [query, setQuery] = useState('');
  const [activeKey, setActiveKey] = useState('CHEST_BUST');
  const [view, setView] = useState<GuideBodyView>('front');
  const [phonePane, setPhonePane] = useState<'finder' | 'guide'>('finder');
  const pointList = useRef<HTMLDivElement>(null);
  const instructionScroll = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => getVisibleGuides(category, query), [category, query]);
  const active = MEASUREMENT_GUIDES.find((p) => p.key === activeKey) ?? MEASUREMENT_GUIDES[0];
  const mark = GUIDE_MEASUREMENT_MARKS[active.key];
  const region = guideRegion(active);

  const selectPoint = (point: MeasurementGuideItem) => {
    setActiveKey(point.key);
    setView(GUIDE_MEASUREMENT_MARKS[point.key]?.v ?? 'front');
    if (instructionScroll.current) instructionScroll.current.scrollTop = 0;
  };

  const selectRegion = (next: GuideRegion) => {
    setCategory(next);
    setQuery('');
    const points = getVisibleGuides(next, '');
    if (points.length && !points.some((p) => p.key === activeKey)) selectPoint(points[0]);
    if (pointList.current) pointList.current.scrollTop = 0;
  };

  const search = (value: string) => {
    setQuery(value);
    setCategory('ALL');
    const points = getVisibleGuides('ALL', value);
    if (points.length && !points.some((p) => p.key === activeKey)) selectPoint(points[0]);
    if (pointList.current) pointList.current.scrollTop = 0;
  };

  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...(pointList.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0 || options.length === 0) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
      Math.max(0, Math.min(options.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
    options[target]?.focus();
  };

  return (
    <section className="aru-desktop-guide" aria-label="Interactive measurement guide">
      <header className="aru-guide-title">
        <div><h1>Find the right measurement.</h1><p>Select a region and point. The body view, measurement line and instructions update together.</p></div>
        <a href="#size-chart-preferences">Size charts &amp; preferences</a>
      </header>
      <div className="aru-guide-grid" data-phone-pane={phonePane}>
        <div className="aru-guide-phone-tabs" role="tablist" aria-label="Measurement details">
          <button type="button" role="tab" id="aru-guide-finder-tab" aria-selected={phonePane === 'finder'} aria-controls="aru-guide-finder" onClick={() => setPhonePane('finder')}>Find point</button>
          <button type="button" role="tab" id="aru-guide-instructions-tab" aria-selected={phonePane === 'guide'} aria-controls="aru-guide-instructions" onClick={() => setPhonePane('guide')}>Instructions</button>
        </div>
        <aside id="aru-guide-finder" className="aru-guide-panel aru-guide-rail">
          <input type="search" value={query} onChange={(e) => search(e.target.value)} placeholder="Search measurement points" aria-label="Search measurement points" className="aru-guide-search" />
          <section className="aru-guide-section">
            <div className="aru-guide-section-title"><strong>Body regions</strong><span>Categories</span></div>
            <div className="aru-guide-scroll aru-guide-category-list" tabIndex={0} role="group" aria-label="Body region categories">
              {GUIDE_REGIONS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={category === key} className="aru-guide-category" onClick={() => selectRegion(key)}>
                  <i aria-hidden="true" /><span>{label}</span><small>{MEASUREMENT_GUIDES.filter((p) => key === 'ALL' || guideRegion(p) === key).length}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="aru-guide-section">
            <div className="aru-guide-section-title"><strong>Measurement points</strong><span>{visible.length} of {MEASUREMENT_GUIDES.length}</span></div>
            <div ref={pointList} className="aru-guide-scroll aru-guide-point-list" tabIndex={0} role="listbox" aria-label="Measurement points" onKeyDown={onListKey}>
              {!visible.length && <p className="aru-guide-empty">No matching point. Try another word.</p>}
              {visible.map((p, index) => {
                const group = guideRegion(p);
                const showGroup = category === 'ALL' && (index === 0 || group !== guideRegion(visible[index - 1]));
                return <div key={p.key} role="presentation">
                  {showGroup && <div className="aru-guide-group">{regionName(group)}</div>}
                  <button type="button" role="option" aria-selected={active.key === p.key} className="aru-guide-point" onClick={() => selectPoint(p)}>
                    <span>{p.label}</span><span aria-hidden="true" className="aru-guide-check">✓</span>
                  </button>
                </div>;
              })}
            </div>
          </section>
        </aside>
        <section className="aru-guide-panel aru-guide-diagram" aria-label="Body diagram">
          <header className="aru-guide-diagram-heading">
            <h2>{view[0].toUpperCase() + view.slice(1)} body</h2>
            <div role="group" aria-label="Body view" className="aru-guide-segment">
              {BODY_VIEWS.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
            </div>
          </header>
          <div className="aru-guide-board"><MeasurementGuideFigure label={active.label} pointKey={active.key} view={view} /></div>
          <div className="aru-guide-caption" aria-live="polite"><strong>{active.label}</strong>{mark && <small>{view === mark.v ? mark.note : `Tape guide shown in ${mark.v} view`}</small>}</div>
          <div className="aru-guide-legend"><span><i className="aru-guide-legend-line" />Tape path</span><span><i className="aru-guide-legend-around" />Around body</span><span><i className="aru-guide-legend-point" />Landmark</span></div>
        </section>
        <article id="aru-guide-instructions" className="aru-guide-panel aru-guide-instructions">
          <header className="aru-guide-inspector-heading" aria-live="polite">
            <div className="aru-guide-eyebrow">{regionName(region)}</div><h2>{active.label}</h2>
            <div className="aru-guide-range"><span>Reference range <strong>{unit === 'cm' ? `${active.minCm} – ${active.maxCm} cm` : `${active.minInches} – ${active.maxInches} in`}</strong></span>
              <div role="group" aria-label="Reference unit" className="aru-guide-segment">
                {(['cm','in'] as const).map(u => <button key={u} type="button" aria-pressed={unit === u} onClick={() => onUnitChange(u)}>{u}</button>)}
              </div>
            </div>
          </header>
          <div className="aru-guide-scroll aru-guide-instructions-body" tabIndex={0} ref={instructionScroll} aria-label="Complete measurement instructions">
            <h3>What to measure</h3><p>{active.summary}</p>
            <h3>How to measure</h3><ol>{active.howToMeasure.map((step, index) => <li key={step}><span aria-hidden="true">{index+1}</span><div>{step}</div></li>)}</ol>
            <div className="aru-guide-tip"><strong>Tailor’s tip</strong><p>{active.proTip}</p></div>
            <div className="aru-guide-tip aru-guide-mistake"><strong>Common mistake</strong><p>{active.commonMistake}</p></div>
          </div>
        </article>
      </div>
      <small className="aru-guide-footer">Illustrative garment-fitting reference · No personal measurements collected.</small>
    </section>
  );
}
