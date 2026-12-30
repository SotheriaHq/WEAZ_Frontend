import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useAuth } from '@/context/AuthContext';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { customOrdersBuyerApi, type CustomOrderChartFamily } from '@/api/CustomOrderApi';
import UniversalSelect from '@/components/forms/UniversalSelect';
import {
  DISPLAY_CHART_OPTIONS,
  MEN_ALPHA_ROWS,
  SIZE_CHART_SOURCES,
  SIZE_COMPUTATION_METHODS,
  WOMEN_ALPHA_ROWS,
  type AlphaDisplayRow,
} from '@/lib/sizeCharts';
import MeasurementGuideWorkspace from '@/components/sizing/MeasurementGuideWorkspace';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { chartsIconDef } from '@/components/icons/definitions/charts';

const ACTIVE_COLUMN_LABEL: Record<CustomOrderChartFamily, string> = {
  UK: 'uk',
  US: 'us',
  NIGERIA: 'nigeria',
  HYBRID_UK_NIGERIA: 'uk',
  HYBRID_US_NIGERIA: 'us',
  ASIA: 'alpha',
};

const ACTIVE_CHART_EXPLANATION: Record<CustomOrderChartFamily, string> = {
  UK: 'UK display uses standard UK sizing conventions directly.',
  US: 'US display uses US sizing conventions directly.',
  NIGERIA: 'Nigeria display uses Nigeria-market sizing conventions directly.',
  HYBRID_UK_NIGERIA: 'UK-Nigeria hybrid keeps UK-facing labels, while the stricter UK or Nigeria fit band drives bespoke sizing.',
  HYBRID_US_NIGERIA: 'US-Nigeria hybrid keeps US-facing labels, while the stricter US or Nigeria fit band drives bespoke sizing.',
  ASIA: 'Asia display keeps alpha sizing as the visible reference while body measurements remain the authoritative source of truth.',
};

const SizeTable: React.FC<{
  title: string;
  rows: AlphaDisplayRow[];
  displayChartFamily: CustomOrderChartFamily;
  unit: 'cm' | 'in';
}> = ({ title, rows, displayChartFamily, unit }) => {
  const activeColumn = ACTIVE_COLUMN_LABEL[displayChartFamily];

  const cellClassName = (column: string) =>
    column === activeColumn
      ? 'text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)] font-semibold'
      : 'text-slate-700 dark:text-slate-300';

  const formatTableRange = (rawVal: string) => {
    if (unit === 'cm') return rawVal;
    const match = rawVal.match(/(\d+)(?:-(\d+))?/);
    if (!match) return rawVal;
    const minCm = Number(match[1]);
    const maxCm = match[2] ? Number(match[2]) : null;
    const minIn = Math.round(minCm / 2.54);
    if (maxCm !== null) {
      const maxIn = Math.round(maxCm / 2.54);
      return `${minIn}-${maxIn} in`;
    }
    return `${minIn} in`;
  };

  return (
    <section className="min-w-0 rounded-3xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-white/5 backdrop-blur-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span aria-hidden="true" className="inline-flex items-center">
              <AruIconGlyph def={chartsIconDef} size={20} active />
            </span>
            <span>{title}</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {ACTIVE_CHART_EXPLANATION[displayChartFamily]}
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--wiez-brand-subtle,rgba(147,51,234,0.1))] text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)] border border-[var(--wiez-border-subtle,#e5e7eb)]">
          Unit: {unit.toUpperCase()}
        </span>
      </div>
      <div className="min-w-0 max-w-full overflow-x-auto glass-scrollbar">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-black/10 text-left text-slate-500 dark:border-white/10 dark:text-slate-400 text-xs uppercase tracking-wider">
              <th className="py-2.5 pr-4 font-semibold">Alpha</th>
              <th className="py-2.5 pr-4 font-semibold">UK</th>
              <th className="py-2.5 pr-4 font-semibold">US</th>
              <th className="py-2.5 pr-4 font-semibold">EU</th>
              <th className="py-2.5 pr-4 font-semibold">Nigeria</th>
              <th className="py-2.5 pr-4 font-semibold">Bust/Chest</th>
              <th className="py-2.5 pr-4 font-semibold">Waist</th>
              <th className="py-2.5 pr-4 font-semibold">Hips</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5 dark:divide-white/5">
            {rows.map((row) => (
              <tr key={`${title}-${row.alpha}`} className="hover:bg-[var(--wiez-brand-subtle,rgba(147,51,234,0.05))] transition-colors">
                <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-slate-100">{row.alpha}</td>
                <td className={`py-2.5 pr-4 ${cellClassName('uk')}`}>{row.uk}</td>
                <td className={`py-2.5 pr-4 ${cellClassName('us')}`}>{row.us}</td>
                <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">{row.eu}</td>
                <td className={`py-2.5 pr-4 ${cellClassName('nigeria')}`}>{row.nigeria}</td>
                <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300 font-mono text-xs">{formatTableRange(row.bust)}</td>
                <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300 font-mono text-xs">{formatTableRange(row.waist)}</td>
                <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300 font-mono text-xs">{formatTableRange(row.hips)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const SizeChartsPage: React.FC = () => {
  const navigate = useNavigate();
  const { loading, restoring, sessionUnconfirmed } = useAuth();
  const viewerId = useSelector((state: RootState) => state.user.isAuthenticated ? state.user.profile?.id : undefined);
  const confirmedViewerId = !loading && !restoring && !sessionUnconfirmed ? viewerId : undefined;
  const [chartPreference, setChartPreference] = useState<{ viewerId: string | undefined; family: CustomOrderChartFamily }>({ viewerId: confirmedViewerId, family: 'UK' });
  const displayChartFamily = chartPreference.viewerId === confirmedViewerId ? chartPreference.family : 'UK';
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');

  useEffect(() => {
    // The preference endpoint requires a confirmed account. Guests use the
    // existing UK default, without issuing a protected request/refresh.
    setChartPreference({ viewerId: confirmedViewerId, family: 'UK' });
    if (!confirmedViewerId) return;
    let active = true;
    const load = async () => {
      try {
        const preference = await customOrdersBuyerApi.getDisplayChartPreference().catch(() => ({
          displayChartFamily: 'UK' as CustomOrderChartFamily,
          updatedAtMs: Date.now(),
        }));
        if (!active) return;
        setChartPreference({ viewerId: confirmedViewerId, family: preference.displayChartFamily });
      } catch {
        // Fallback to UK
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [confirmedViewerId]);

  const activeDisplayLabel = useMemo(
    () => DISPLAY_CHART_OPTIONS.find((option) => option.value === displayChartFamily)?.label ?? displayChartFamily,
    [displayChartFamily],
  );

  const handleChartPreferenceChange = (next: CustomOrderChartFamily) => {
    setChartPreference({ viewerId: confirmedViewerId, family: next });
    // Guest chart exploration is local to this page, never a protected write.
    if (!confirmedViewerId) return;
    void customOrdersBuyerApi.updateDisplayChartPreference({
      displayChartFamily: next,
      updatedAtMs: Date.now(),
    });
  };

  return (
    <div className="min-h-screen bg-background-light text-slate-900 dark:bg-background-dark dark:text-slate-100">
      <main className="mx-auto w-full max-w-7xl px-2 py-2 sm:px-4 lg:px-8 lg:py-8 space-y-8">
        <MeasurementGuideWorkspace unit={unit} onUnitChange={setUnit} />

        {/* Hero Header */}
        <header id="size-chart-preferences" className="scroll-mt-24 relative overflow-hidden rounded-[2.5rem] border border-black/10 bg-gradient-to-br from-white via-purple-50/20 to-pink-50/30 p-6 sm:p-8 dark:border-white/10 dark:from-[#151020] dark:via-[#110d18] dark:to-[#1a1228] shadow-sm">
          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl space-y-2">
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Bespoke Size Charts &amp; Measurement Guide
              </h1>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Whether you are measuring yourself at home or having an assistant help, use this comprehensive anatomical reference to take accurate fittings for custom-tailored apparel.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {/* Unit Switcher */}
              <div role="group" aria-label="Measurement units" className="flex rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setUnit('cm')}
                  aria-pressed={unit === 'cm'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold bg-transparent border-0 focus-visible:[filter:var(--aru-focus-lift)] ${unit === 'cm' ? 'text-theme' : 'text-theme-secondary hover:text-theme'}`}
                >
                  <span className={`inline-block transition-transform motion-reduce:transition-none ${unit === 'cm' ? 'scale-[1.08]' : ''}`}>Centimeters (cm)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('in')}
                  aria-pressed={unit === 'in'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold bg-transparent border-0 focus-visible:[filter:var(--aru-focus-lift)] ${unit === 'in' ? 'text-theme' : 'text-theme-secondary hover:text-theme'}`}
                >
                  <span className={`inline-block transition-transform motion-reduce:transition-none ${unit === 'in' ? 'scale-[1.08]' : ''}`}>Inches (in)</span>
                </button>
              </div>

              {/* Profile CTA */}
              <button
                type="button"
                onClick={() => navigate('/profile?tab=fittings')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--wiez-action-brand,#9333ea)] to-[var(--wiez-brand-mark,#6015e2)] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:opacity-95 active:scale-95 transition-all"
              >
                <span>Update My Saved Fittings</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Sizing Standard Selector Strip */}
          <div className="mt-6 grid grid-cols-1 gap-4 border-t border-black/5 pt-6 dark:border-white/5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
            <UniversalSelect
              label="International Chart Family"
              value={displayChartFamily}
              onChange={(value) => handleChartPreferenceChange(value as CustomOrderChartFamily)}
              options={DISPLAY_CHART_OPTIONS}
            />
            <div className="flex items-center rounded-2xl border border-[var(--wiez-border-subtle,#e5e7eb)] bg-purple-50/80 px-4 py-3 text-xs text-purple-900 dark:border-[var(--wiez-border-subtle,#e5e7eb)] dark:bg-[var(--wiez-brand-subtle,rgba(147,51,234,0.1))] dark:text-purple-100">
              <div>
                <span className="font-bold">Active Preference: {activeDisplayLabel}</span>
                <p className="mt-0.5 opacity-90">
                  Updates conversion tables and bespoke recommendations live across the entire catalog and custom order checkout.
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* 4 Golden Tailoring Principles Bar */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-black/5 bg-white/60 p-4 dark:border-white/5 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Use a Flexible Tape</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Use a flexible fiberglass or tailor&apos;s cloth tape. Do not use rigid metal construction tape measures.
            </p>
          </div>
          <div className="rounded-2xl border border-black/5 bg-white/60 p-4 dark:border-white/5 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Keep Tape Level</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Circumference measurements must stay parallel to the floor all the way around your body.
            </p>
          </div>
          <div className="rounded-2xl border border-black/5 bg-white/60 p-4 dark:border-white/5 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Natural Stance &amp; Ease</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Stand naturally with regular breathing. Never suck in your abdomen or pull the tape tight into skin.
            </p>
          </div>
          <div className="rounded-2xl border border-black/5 bg-white/60 p-4 dark:border-white/5 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Foundation Garments</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Measure over the exact bra style or base layers you plan to wear under the finished garment.
            </p>
          </div>
        </section>


        {/* International Conversion Tables */}
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <SizeTable
            title="Women Alpha Size Conversion Chart"
            rows={WOMEN_ALPHA_ROWS}
            displayChartFamily={displayChartFamily}
            unit={unit}
          />
          <SizeTable
            title="Men Alpha Size Conversion Chart"
            rows={MEN_ALPHA_ROWS}
            displayChartFamily={displayChartFamily}
            unit={unit}
          />
        </div>

        {/* Computation Methods by Preference */}
        <section className="rounded-3xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-white/5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Fit Band Computation by Sizing Preference
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {SIZE_COMPUTATION_METHODS.map((method) => (
              <div
                key={method.family}
                aria-current={method.family === displayChartFamily ? 'true' : undefined}
                className="rounded-2xl border border-black/5 bg-black/[0.02] px-4 py-3 text-sm text-slate-700 dark:border-white/5 dark:bg-white/[0.03] dark:text-slate-300"
              >
                <div className="font-bold flex items-center gap-1.5">
                  {method.family === displayChartFamily ? (
                    <><CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-theme-secondary" /><span className="sr-only">Current preference: </span></>
                  ) : null}
                  <span>
                    {DISPLAY_CHART_OPTIONS.find((option) => option.value === method.family)?.label ?? method.family}
                  </span>
                </div>
                <p className="mt-1 text-xs opacity-90 leading-relaxed">{method.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Industry References & Standards */}
        <section className="rounded-3xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-white/5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Industry Standards &amp; Anthropometric Sources
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {SIZE_CHART_SOURCES.map((source) => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl border border-black/5 bg-black/[0.02] px-4 py-3 transition-all hover:border-[var(--wiez-action-brand,#9333ea)] hover:bg-purple-50/50 dark:border-white/5 dark:bg-white/[0.03] dark:hover:border-[var(--wiez-border-subtle,#e5e7eb)] dark:hover:bg-[var(--wiez-brand-subtle,rgba(147,51,234,0.1))]"
              >
                <div className="font-semibold text-slate-900 dark:text-white">{source.label}</div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{source.note}</p>
                <div className="mt-2 text-[11px] font-medium text-[var(--wiez-action-brand,#9333ea)] dark:text-[var(--wiez-brand-mark-on-dark,#af87f4)] truncate">{source.url}</div>
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default SizeChartsPage;
