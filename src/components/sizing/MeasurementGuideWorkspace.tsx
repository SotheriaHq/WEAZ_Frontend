import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MEASUREMENT_GUIDES, type MeasurementGuideItem } from '@/lib/measurementGuideData';
import { GUIDE_MEASUREMENT_MARKS, MeasurementGuideFigure, type GuideBodyView } from './MeasurementGuideFigure';
import MeasurementMannequin from './MeasurementMannequin';
import { canonicalView, measuringAngle } from './measurementMannequinMesh';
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


interface MeasurementGuideWorkspaceProps {
  unit: 'cm' | 'in';
  onUnitChange: (unit: 'cm' | 'in') => void;
}

export default function MeasurementGuideWorkspace({ unit, onUnitChange }: MeasurementGuideWorkspaceProps) {
  const [category, setCategory] = useState<GuideRegion>('ALL');
  const [query, setQuery] = useState('');
  const [activeKey, setActiveKey] = useState('CHEST_BUST');
  const [angle,setAngle]=useState(0);
  const [figureMode,setFigureMode]=useState<'model'|'reference'>('model');
  const [modelAvailable,setModelAvailable]=useState(true);
  const modelUnavailable=useCallback(()=>{
    setModelAvailable(false);
    setFigureMode('reference');
    setAngle(current=>canonicalView(current)?current:0);
  },[]);
  const [pane, setPane] = useState<'finder' | 'guide'>('finder');
  const paneId = useId();
  const finderTab = useRef<HTMLButtonElement>(null);
  const guideTab = useRef<HTMLButtonElement>(null);
  const lastInstructionKey = useRef(activeKey);
  const pointList = useRef<HTMLDivElement>(null);
  const instructionScroll = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => getVisibleGuides(category, query), [category, query]);
  const active = MEASUREMENT_GUIDES.find((p) => p.key === activeKey) ?? MEASUREMENT_GUIDES[0];
  const mark = GUIDE_MEASUREMENT_MARKS[active.key];
  const region = guideRegion(active);
  const view=canonicalView(angle);
  const measuringView=mark?.v??'front';
  const referenceView=view??measuringView;
  const showingTape=view===measuringView;
  const chooseView=(next:GuideBodyView)=>setAngle(measuringAngle(next));

  const selectPoint = (point: MeasurementGuideItem) => {
    setActiveKey(point.key);
    // A new point shows its established teaching view, without changing the
    // stage camera, scale or position. Manual rotation remains available.
    setAngle(measuringAngle(GUIDE_MEASUREMENT_MARKS[point.key]?.v??'front'));
    if (instructionScroll.current) instructionScroll.current.scrollTop = 0;
  };

  const selectRegion = (next: GuideRegion) => {
    setPane('finder');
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

  // Both panels remain mounted so filters, selection and scroll positions
  // survive switching. Reset instructions only for a newly chosen point.
  useLayoutEffect(() => {
    if (pane !== 'guide' || lastInstructionKey.current === activeKey) return;
    if (instructionScroll.current) instructionScroll.current.scrollTop = 0;
    lastInstructionKey.current = activeKey;
  }, [pane, activeKey]);

  const onPaneKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'finder' : event.key === 'End' ? 'guide' :
      pane === 'finder' ? 'guide' : 'finder';
    setPane(next);
    (next === 'finder' ? finderTab : guideTab).current?.focus({preventScroll: true});
  };

  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...(pointList.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    if (options.length === 0 || !pointList.current) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
      Math.max(0, Math.min(options.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
    const option=options[target];
    option.focus({preventScroll:true});
    const list=pointList.current, box=list.getBoundingClientRect(), row=option.getBoundingClientRect();
    if(row.top<box.top)list.scrollTop+=row.top-box.top;
    else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom;
  };

  return (
    <section className="aru-desktop-guide" aria-label="Interactive measurement guide">
      <header className="aru-guide-title">
        <div><h1>Find the right measurement.</h1><p>Choose a point to see its reference and full measuring instructions.</p></div>
        <a href="#size-chart-preferences">Size charts &amp; preferences</a>
      </header>
      <div className="aru-guide-category-list" role="group" aria-label="Body region categories" tabIndex={0}>
        {GUIDE_REGIONS.map(([key,label]) => <button key={key} type="button" aria-pressed={category === key} className="aru-guide-category" onClick={()=>selectRegion(key)}>
          <span>{label}</span><small>{MEASUREMENT_GUIDES.filter(p=>key==='ALL'||guideRegion(p)===key).length}</small>
        </button>)}
      </div>
      <div className="aru-guide-grid">
        <section className="aru-guide-diagram" aria-label="Interactive body illustration">
          <div className="aru-guide-board">
            {figureMode==='model'?<div className="aru-guide-model-frame">
              <MeasurementMannequin label={`${active.label}, 3D mannequin, ${view?`${view} view`:`${angle} degrees`}${!showingTape?`, see ${measuringView} measuring view for the tape path`:''}`}
                angle={angle} bentElbow={mark?.pose==='bent'} onRotate={setAngle} onUnavailable={modelUnavailable}/>
              {showingTape&&<MeasurementGuideFigure label={active.label} pointKey={active.key} view={measuringView} tapeOnly/>}
            </div>:<MeasurementGuideFigure label={active.label} pointKey={active.key} view={referenceView} dimensional/>}
          </div>
          <div className="aru-guide-view-controls" aria-label="Body illustration controls">
            <div className="aru-guide-view-row">
              <div className="aru-guide-view-options" role="group" aria-label="Body views">
                {(['front','side','back'] as const).map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>chooseView(v)}><span>{v[0].toUpperCase()+v.slice(1)}</span></button>)}
              </div>
              <div className="aru-guide-view-options" role="group" aria-label="Illustration mode">
                <button type="button" disabled={!modelAvailable} aria-pressed={figureMode==='model'} onClick={()=>setFigureMode('model')} title={!modelAvailable?'3D rendering is unavailable on this device':undefined}><span>3D model</span></button>
                <button type="button" aria-pressed={figureMode==='reference'} onClick={()=>{setFigureMode('reference');if(!view)chooseView(measuringView);}}><span>2D reference</span></button>
              </div>
            </div>
            <div className="aru-guide-view-row">
              <label className="aru-guide-rotation">Rotate
                <input type="range" aria-label="Rotate body" min={0} max={359} step={1} value={angle} aria-valuetext={view?`${view} view`:`${angle} degrees`}
                  disabled={figureMode==='reference'} onChange={e=>setAngle(Number(e.currentTarget.value))}/>
              </label>
              <button type="button" className="aru-guide-measuring-view" disabled={showingTape} onClick={()=>chooseView(measuringView)}>Measuring view</button>
            </div>
          </div>
          <div className="aru-guide-caption" aria-live="polite" tabIndex={0} role="region" aria-label="Measurement illustration note"><strong>{active.label}</strong>
            {mark && <small>{showingTape?mark.note:`Measured from the ${mark.v}. Choose Measuring view for the exact tape path.`}</small>}
          </div>
          <div className="aru-guide-legend"><span><i className="aru-guide-legend-line" />Tape path</span><span><i className="aru-guide-legend-around" />Around body</span><span><i className="aru-guide-legend-point" />Landmark</span></div>
        </section>
        <div className="aru-guide-details">
          <div className="aru-guide-side-tabs" role="tablist" aria-label="Measurement details" onKeyDown={onPaneKey}>
            <button type="button" role="tab" ref={finderTab} id={paneId+'-finder-tab'} aria-selected={pane==='finder'} aria-controls={paneId+'-finder'} tabIndex={pane==='finder'?0:-1} onClick={()=>setPane('finder')}><span>Find point</span></button>
            <button type="button" role="tab" ref={guideTab} id={paneId+'-guide-tab'} aria-selected={pane==='guide'} aria-controls={paneId+'-guide'} tabIndex={pane==='guide'?0:-1} onClick={()=>setPane('guide')}><span>Instructions</span></button>
          </div>
          <aside id={paneId+'-finder'} role="tabpanel" aria-labelledby={paneId+'-finder-tab'} hidden={pane!=='finder'} className="aru-guide-rail">
            <input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Find point" aria-label="Search measurement points" className="aru-guide-search" />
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
        <article id={paneId+'-guide'} role="tabpanel" aria-labelledby={paneId+'-guide-tab'} hidden={pane!=='guide'} className="aru-guide-panel aru-guide-instructions">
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
      </div>
      <small className="aru-guide-footer">Illustrative body model and garment-fitting reference · No personal measurements collected.</small>
    </section>
  );
}
