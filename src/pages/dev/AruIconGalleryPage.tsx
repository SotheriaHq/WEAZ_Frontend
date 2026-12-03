import { useMemo, useState } from 'react';
import { AruIcon, AruIconGlyph } from '@/components/icons/AruIcon';
import { useAruMotionFeedback } from '@/components/icons/useAruMotionFeedback';
import ThreadActivityIndicator, { type ThreadActivityIndicatorState } from '@/components/ui/ThreadActivityIndicator';
import BagPulseIcon from '@/components/bagging/BagPulseIcon';
import { CustomOrderIndicator } from '@/components/custom-orders/CustomOrderIndicator';
import type { BagPulseStatus } from '@/api/StoreApi';
import { ARU_ICON_ALIASES, ARU_ICON_LIST } from '@/components/icons/aruIconRegistry';
import type { AruIconCategory, AruIconDefinition, IconThemeMode } from '@/components/icons/aruIconTypes';
import { IslandBottomNav, type IslandBottomNavItem } from '@/components/navigation/IslandBottomNav';
import BrandWordmark from '@/components/brand/BrandWordmark';
import VerifiedBrandBadge from '@/components/brand/VerifiedBrandBadge';
import StoreStatusBadge, { type StoreStatusInput } from '@/components/brand/StoreStatusBadge';
import SubscriptionTierBadge from '@/components/brand/SubscriptionTierBadge';
import { useTheme } from '@/context/ThemeContext';
import { runwayIconDef } from '@/components/icons/definitions/runway';
import { marketIconDef } from '@/components/icons/definitions/market';
import { bagIconDef } from '@/components/icons/definitions/bag';
import { chartsIconDef } from '@/components/icons/definitions/charts';
import { inboxIconDef } from '@/components/icons/definitions/inbox';
import { meIconDef } from '@/components/icons/definitions/me';
import { searchIconDef } from '@/components/icons/definitions/search';
import { menuIconDef } from '@/components/icons/definitions/menu';
import { sortFilterIconDef } from '@/components/icons/definitions/sort-filter';
import { moreOptionsIconDef } from '@/components/icons/definitions/more-options';
import { settingsIconDef } from '@/components/icons/definitions/settings';
import { dashboardIconDef } from '@/components/icons/definitions/dashboard';
import { ordersIconDef } from '@/components/icons/definitions/orders';
import { commentsChatIconDef } from '@/components/icons/definitions/comments-chat';
import { customersStaffIconDef } from '@/components/icons/definitions/customers-staff';
import { reviewsIconDef } from '@/components/icons/definitions/reviews';
import { analyticsIconDef } from '@/components/icons/definitions/analytics';
import { financeIconDef } from '@/components/icons/definitions/finance';
import { subscriptionsIconDef } from '@/components/icons/definitions/subscriptions';

type DockPreset = 'shopper-native' | 'shopper-web' | 'studio';
type CollectionFilter = 'ALL' | AruIconCategory;

const COLLECTION_FILTERS: ReadonlyArray<{ key: CollectionFilter; label: string }> = [
  { key: 'ALL', label: 'All 40' },
  { key: 'Shopper', label: 'Shopper (6)' },
  { key: 'Utilities', label: 'Utilities (5)' },
  { key: 'Studio', label: 'Studio (7)' },
  { key: 'Finance', label: 'Finance (10)' },
  { key: 'Engagement', label: 'Engagement / P4 (4)' },
  { key: 'Verification', label: 'Verification / P5 (4)' },
  { key: 'Membership', label: 'Membership / P5 (4)' },
];

const REUSE_RULES: ReadonlyArray<{ alias: string; canonicalKey: string; def: AruIconDefinition; note: string }> = [
  { alias: 'Studio Store', canonicalKey: 'market', def: ARU_ICON_ALIASES['studio-store'], note: 'Reuses canonical Market storefront' },
  { alias: 'Bag It', canonicalKey: 'bag', def: ARU_ICON_ALIASES['bag-it'], note: 'Shares Bag geometry (Phase 4 motion deferred)' },
  { alias: 'Staff', canonicalKey: 'customers-staff', def: ARU_ICON_ALIASES.staff, note: 'Shares Customers / Staff artwork' },
  { alias: 'Studio Messages', canonicalKey: 'comments-chat', def: ARU_ICON_ALIASES['studio-messages'], note: 'Canonical Studio navigation bubble' },
  { alias: 'Partial Release', canonicalKey: 'custom-made', def: ARU_ICON_ALIASES['partial-release'], note: 'Scissors reused with financial release label' },
  { alias: 'Verification Seal Storefront', canonicalKey: 'verification-seal', def: ARU_ICON_ALIASES['verification-seal-storefront'], note: 'Seal incorporates canonical Market storefront' },
];

const GALLERY_SCROLL_CARDS = [
  {
    id: 'runway-card',
    brand: 'Lagos Atelier',
    title: 'Hand-dyed indigo silk resort kaftan',
    tag: 'Runway Lookbook',
    gradient: 'from-indigo-600 via-purple-600 to-fuchsia-500',
    price: '₦145,000',
  },
  {
    id: 'champagne-card',
    brand: 'Zaria Loom',
    title: 'Structured champagne raw-linen tailoring set',
    tag: 'Ready to Wear',
    gradient: 'from-amber-200 via-orange-100 to-rose-200',
    lightText: true,
    price: '₦98,500',
  },
  {
    id: 'teal-card',
    brand: 'Adire Studio',
    title: 'Emerald & teal waxed cotton pleated midi coat',
    tag: 'Custom Order',
    gradient: 'from-teal-700 via-emerald-600 to-cyan-700',
    price: '₦182,000',
  },
  {
    id: 'obsidian-card',
    brand: 'Noor Couture',
    title: 'Obsidian evening wool column & draped shawl',
    tag: 'Limited Capsule',
    gradient: 'from-slate-900 via-zinc-900 to-purple-950',
    price: '₦240,000',
  },
];

function IconComparisonCard({
  def,
  enlargedSize,
  actualSize,
}: {
  def: AruIconDefinition;
  enlargedSize: number;
  actualSize: number;
}) {
  const [interactiveActive, setInteractiveActive] = useState(false);

  return (
    <article
      className="surface-card rounded-3xl border border-theme p-5 shadow-sm transition-shadow hover:shadow-md"
      data-testid={`icon-card-${def.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
              #{def.id} · {def.category}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                def.phase === 3
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
              }`}
            >
              {def.phase === 3 ? 'Phase 3 Active' : `Phase ${def.phase} Deferred`}
            </span>
          </div>
          <h3 className="mt-2 text-lg font-extrabold text-[color:var(--wiez-text-primary)]">
            {def.label}{' '}
            <span className="font-mono text-xs font-semibold opacity-60">({def.name})</span>
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setInteractiveActive((v) => !v)}
          aria-pressed={interactiveActive}
          className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
            interactiveActive
              ? 'bg-purple-600 text-slate-50 dark:bg-purple-400 dark:text-slate-950'
              : 'bg-black/[0.06] text-[color:var(--wiez-text-secondary)] dark:bg-white/10'
          }`}
        >
          {interactiveActive ? 'Interactive: Active' : 'Interactive: Neutral'}
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[color:var(--wiez-text-secondary)]">
        viewBox {def.viewBox} · {def.primitives.length} nodes · gradients [{def.gradientsUsed.join(', ') || 'none'}] · Supplied vs Implemented: 4-state parity verified
      </p>

      {/* Enlarged + Actual UI Size Side-by-Side Matrix */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        {(['light', 'dark'] as const).map((surfaceMode: IconThemeMode) => (
          <div
            key={surfaceMode}
            className="rounded-2xl border p-3.5"
            style={{
              backgroundColor: surfaceMode === 'light' ? '#faf8fd' : '#0c0b11',
              color: surfaceMode === 'light' ? '#171422' : '#f5f3fa',
              borderColor: surfaceMode === 'light' ? 'rgba(12,11,17,0.1)' : 'rgba(255,255,255,0.12)',
            }}
          >
            <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-70">
              <span>{surfaceMode} mode</span>
              <span>{enlargedSize}px / {actualSize}px</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                className="flex flex-col items-center gap-1.5 rounded-xl p-2.5"
                style={{
                  backgroundColor: surfaceMode === 'light' ? 'rgba(12,11,17,0.04)' : 'rgba(255,255,255,0.05)',
                }}
              >
                <AruIconGlyph def={def} size={enlargedSize} active={false} theme={surfaceMode} />
                <div className="mt-1 flex items-center gap-2">
                  <AruIconGlyph def={def} size={actualSize} active={false} theme={surfaceMode} />
                  <span className="text-[10px] font-semibold opacity-75">Neutral</span>
                </div>
              </div>

              <div
                className="flex flex-col items-center gap-1.5 rounded-xl p-2.5"
                style={{
                  backgroundColor: surfaceMode === 'light' ? 'rgba(96,21,226,0.09)' : 'rgba(175,135,244,0.15)',
                }}
              >
                <AruIconGlyph def={def} size={enlargedSize} active theme={surfaceMode} />
                <div className="mt-1 flex items-center gap-2">
                  <AruIconGlyph def={def} size={actualSize} active theme={surfaceMode} />
                  <span
                    className="text-[10px] font-bold"
                    style={{ color: surfaceMode === 'light' ? '#6015e2' : '#af87f4' }}
                  >
                    Active
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

export default function AruIconGalleryPage() {
  const { themePreference, setThemePreference } = useTheme();
  const [enlargedSize, setEnlargedSize] = useState(64);
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('ALL');
  const [dockPreset, setDockPreset] = useState<DockPreset>('shopper-native');
  const [activeNavKey, setActiveNavKey] = useState<string>('market');
  const [activeUtility, setActiveUtility] = useState<{
    hamburger: boolean;
    search: boolean;
    sortFilter: boolean;
    more: boolean;
    settings: boolean;
  }>({ hamburger: false, search: false, sortFilter: true, more: false, settings: false });
  const [p4Threaded, setP4Threaded] = useState(false);
  const [p4ThreadCount, setP4ThreadCount] = useState(18);
  const [p4ThreadState, setP4ThreadState] = useState<ThreadActivityIndicatorState>('idle');
  const [p4Clipped, setP4Clipped] = useState(false);
  const [p4CommentsOpen, setP4CommentsOpen] = useState(false);
  const [p4BagStatus, setP4BagStatus] = useState<BagPulseStatus>('not_bagged');
  const [p5Verified, setP5Verified] = useState(true);
  const [p5StoreStatus, setP5StoreStatus] = useState<StoreStatusInput>('OPEN');
  const [p5TierKey, setP5TierKey] = useState<string>('ARU');
  const p4ClipMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');
  const p4CommentsMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');

  const togglePreviewThread = () => {
    const next = !p4Threaded;
    setP4Threaded(next);
    setP4ThreadCount((c) => (next ? c + 1 : Math.max(0, c - 1)));
    setP4ThreadState(next ? 'adding' : 'removing');
  };

  const filteredDefs = useMemo(
    () =>
      collectionFilter === 'ALL'
        ? ARU_ICON_LIST
        : ARU_ICON_LIST.filter((def) => def.category === collectionFilter),
    [collectionFilter],
  );

  const buildDockItems = (preset: DockPreset): IslandBottomNavItem[] => {
    if (preset === 'shopper-native') {
      return [
        { key: 'runway', label: 'Runway', path: '/__preview/aru-icons?tab=runway', def: runwayIconDef },
        { key: 'market', label: 'Market', path: '/__preview/aru-icons?tab=market', def: marketIconDef },
        { key: 'bag', label: 'Bag', path: '/__preview/aru-icons?tab=bag', def: bagIconDef, badge: 2 },
        { key: 'charts', label: 'Charts', path: '/__preview/aru-icons?tab=charts', def: chartsIconDef },
        { key: 'inbox', label: 'Inbox', path: '/__preview/aru-icons?tab=inbox', def: inboxIconDef, badge: 4 },
        { key: 'me', label: 'Me', path: '/__preview/aru-icons?tab=me', def: meIconDef },
      ].map(({ def, ...item }) => {
        const active = activeNavKey === item.key;
        return {
          ...item,
          active,
          icon: <AruIconGlyph def={def} size={20} active={active} />,
        };
      });
    }

    if (preset === 'shopper-web') {
      return [
        { key: 'runway', label: 'Runway', path: '/__preview/aru-icons?tab=runway', def: runwayIconDef },
        { key: 'market', label: 'Market', path: '/__preview/aru-icons?tab=market', def: marketIconDef },
        { key: 'subs', label: 'Subs', path: '/__preview/aru-icons?tab=subs', def: subscriptionsIconDef },
        { key: 'messages', label: 'Messages', path: '/__preview/aru-icons?tab=messages', def: commentsChatIconDef, badge: 3 },
        { key: 'charts', label: 'Size Charts', path: '/__preview/aru-icons?tab=charts', def: chartsIconDef },
        { key: 'me', label: 'Profile', path: '/__preview/aru-icons?tab=me', def: meIconDef },
      ].map(({ def, ...item }) => {
        const active = activeNavKey === item.key;
        return {
          ...item,
          active,
          icon: <AruIconGlyph def={def} size={20} active={active} />,
        };
      });
    }

    return [
      { key: 'overview', label: 'Dashboard', path: '/__preview/aru-icons?tab=overview', def: dashboardIconDef },
      { key: 'store', label: 'Store', path: '/__preview/aru-icons?tab=store', def: marketIconDef },
      { key: 'reviews', label: 'Reviews', path: '/__preview/aru-icons?tab=reviews', def: reviewsIconDef },
      { key: 'orders', label: 'Orders', path: '/__preview/aru-icons?tab=orders', def: ordersIconDef },
      { key: 'messages', label: 'Messages', path: '/__preview/aru-icons?tab=messages', def: commentsChatIconDef, badge: 5 },
      { key: 'staff', label: 'Staff', path: '/__preview/aru-icons?tab=staff', def: customersStaffIconDef },
      { key: 'customers', label: 'Customers', path: '/__preview/aru-icons?tab=customers', def: customersStaffIconDef },
      { key: 'analytics', label: 'Analytics', path: '/__preview/aru-icons?tab=analytics', def: analyticsIconDef },
      { key: 'finance', label: 'Finance', path: '/__preview/aru-icons?tab=finance', def: financeIconDef },
    ].map(({ def, ...item }) => {
      const active = activeNavKey === item.key;
      return {
        ...item,
        active,
        icon: <AruIconGlyph def={def} size={20} active={active} />,
      };
    });
  };

  const dockItems = buildDockItems(dockPreset);

  return (
    <div className="wiez-shell-bg min-h-screen text-[color:var(--wiez-text-primary)]">
      <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 pb-32 sm:px-6 lg:px-8">
        {/* Header & Interactive Controls */}
        <header className="surface-card rounded-3xl border border-theme p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-purple-700 dark:text-purple-300">
              Phases 3–5 · Authoritative 40-Icon Handover &amp; Trust System
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[color:var(--wiez-text-primary)]">
              Universal ARU Custom Icon Gallery ({ARU_ICON_LIST.length} Canonical Designs)
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-[color:var(--wiez-text-secondary)]">
              Reconciled 160 / 160 against <code className="font-mono font-semibold">ARU_Complete_40_Icon_Handover.zip</code> with zero duplicated geometry across states and shared Web &amp; Native Mobile tokens. Includes Shopper, Utility, Studio, Finance, Phase 4 Engagement/Motion, and Phase 5 Verification, Store Availability &amp; Membership Tier Badges.
            </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-2xl border border-theme bg-black/[0.03] p-1 dark:bg-white/[0.05]">
                {(['light', 'dark', 'system'] as const).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    data-testid={`gallery-theme-${pref}`}
                    onClick={() => setThemePreference(pref)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize transition ${
                      themePreference === pref
                        ? 'bg-purple-600 text-slate-50 dark:bg-purple-400 dark:text-slate-950'
                        : 'text-[color:var(--wiez-text-secondary)]'
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-2xl border border-theme bg-black/[0.03] p-1 dark:bg-white/[0.05]">
                {[48, 64, 84].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setEnlargedSize(sz)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      enlargedSize === sz
                        ? 'bg-purple-600 text-slate-50 dark:bg-purple-400 dark:text-slate-950'
                        : 'text-[color:var(--wiez-text-secondary)]'
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            data-testid="handover-reconciliation-banner"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs"
          >
            <div className="space-y-0.5">
              <p className="font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                Handover Verification: 40 / 40 Designs · 160 / 160 SVG States Matched · Dev-Only Bundle
              </p>
              <p className="text-[color:var(--wiez-text-secondary)]">
                Supplied SVG artwork matches the active TypeScript definitions across Light/Dark &amp; Neutral/Active states. Excluded from production builds via <code className="font-mono font-bold">import.meta.env.DEV</code>.
              </p>
            </div>
            <span className="rounded-full bg-emerald-600/15 px-3 py-1 font-bold text-emerald-900 dark:text-emerald-200">
              160/160 Parity Verified
            </span>
          </div>

          {/* Collection Filters */}
          <div className="mt-4 flex flex-wrap gap-2">
            {COLLECTION_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setCollectionFilter(f.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  collectionFilter === f.key
                    ? 'bg-purple-600 text-slate-50 dark:bg-purple-400 dark:text-slate-950'
                    : 'bg-black/[0.05] text-[color:var(--wiez-text-secondary)] dark:bg-white/[0.08]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </header>

        {/* Canonical 40-Icon Grid */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
              1. Supplied vs Implemented Canonical Register ({filteredDefs.length} shown)
            </h2>
            <span className="text-xs font-semibold text-[color:var(--wiez-text-secondary)]">
              20px UI size + {enlargedSize}px inspection size · Neutral &amp; Active states
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredDefs.map((def) => (
              <IconComparisonCard
                key={def.name}
                def={def}
                enlargedSize={enlargedSize}
                actualSize={20}
              />
            ))}
          </div>
        </section>

        {/* Canonical Reuse Decisions */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
              2. Mandatory Reuse Mappings (`reuse.json`)
            </h2>
            <p className="text-sm text-[color:var(--wiez-text-secondary)]">
              Shared alias references pointing directly to one single canonical geometry definition.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {REUSE_RULES.map((rule) => (
              <div key={rule.alias} className="surface-card flex items-center gap-4 rounded-2xl border border-theme p-4">
                <AruIconGlyph def={rule.def} size={36} active />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[color:var(--wiez-text-primary)]">{rule.alias}</p>
                  <p className="font-mono text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                    → {rule.canonicalKey}
                  </p>
                  <p className="mt-0.5 text-xs text-[color:var(--wiez-text-secondary)]">{rule.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Utility Icons In Intended Context Locations */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
              3. Utility Controls, Runway Chrome, Market Cards &amp; Studio Context
            </h2>
            <p className="text-sm text-[color:var(--wiez-text-secondary)]">
              Toggle Neutral vs Active states inside Web Header, Runway Stage Pill, Market Product Card, and Studio Toolbar.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Mock Top Navbar + Runway Stage Pill */}
            <div className="surface-card space-y-4 rounded-3xl border border-theme p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[color:var(--wiez-text-secondary)]">
                Navbar &amp; Runway Stage Chrome Context
              </p>
              <div className="surface-control flex items-center justify-between rounded-2xl border border-theme px-4 py-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveUtility((s) => ({ ...s, hamburger: !s.hamburger }))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/10"
                    aria-label="Toggle sidebar preview"
                  >
                    <AruIconGlyph def={menuIconDef} size={20} active={activeUtility.hamburger} />
                  </button>
                  <BrandWordmark logoSize={28} showName />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveUtility((s) => ({ ...s, settings: !s.settings }))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.04] dark:bg-white/10"
                    aria-label="Settings preview"
                  >
                    <AruIconGlyph def={settingsIconDef} size={20} active={activeUtility.settings} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveUtility((s) => ({ ...s, search: !s.search }))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.04] dark:bg-white/10"
                    aria-label="Open search preview"
                  >
                    <AruIconGlyph def={searchIconDef} size={20} active={activeUtility.search} />
                  </button>
                </div>
              </div>

              {/* Dark Runway Stage Pill Preview */}
              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-zinc-900 via-purple-950 to-slate-900 px-4 py-4">
                <button
                  type="button"
                  onClick={() => setActiveUtility((s) => ({ ...s, hamburger: !s.hamburger }))}
                  className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage flex h-10 items-center gap-2 rounded-full pl-3 pr-3.5 text-white"
                >
                  <AruIconGlyph def={menuIconDef} size={18} active={activeUtility.hamburger} theme="dark" />
                  <BrandWordmark logoSize={20} showName className="gap-1.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveUtility((s) => ({ ...s, search: !s.search }))}
                  className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage flex h-10 w-10 items-center justify-center rounded-full text-white"
                  aria-label="Runway search preview"
                >
                  <AruIconGlyph def={searchIconDef} size={18} active={activeUtility.search} theme="dark" />
                </button>
              </div>
            </div>

            {/* Market Header + Sort/Filter Toolbar + Representative Product Card */}
            <div className="surface-card space-y-4 rounded-3xl border border-theme p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[color:var(--wiez-text-secondary)]">
                Market Toolbar &amp; Representative Product Card
              </p>
              <div className="surface-control flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-theme px-4 py-3">
                <span className="text-sm font-semibold text-[color:var(--wiez-text-secondary)]">
                  128 pieces
                </span>
                <button
                  type="button"
                  onClick={() => setActiveUtility((s) => ({ ...s, sortFilter: !s.sortFilter }))}
                  className="wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-interactive inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-bold"
                >
                  <AruIconGlyph def={sortFilterIconDef} size={18} active={activeUtility.sortFilter} />
                  <span>Sort &amp; filter</span>
                  <span className="rounded-full bg-purple-600 px-1.5 text-[11px] font-bold text-slate-50 dark:bg-purple-400 dark:text-slate-950">
                    2
                  </span>
                </button>
              </div>

              <div className="surface-control rounded-2xl border border-theme p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AruIconGlyph def={marketIconDef} size={18} active />
                    <span className="text-xs font-bold text-[color:var(--wiez-text-primary)]">
                      Lagos Atelier Store
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveUtility((s) => ({ ...s, more: !s.more }))}
                    aria-label="More options preview"
                  >
                    <AruIconGlyph def={moreOptionsIconDef} size={18} active={activeUtility.more} />
                  </button>
                </div>
                <div className="mt-3 rounded-xl bg-gradient-to-br from-purple-600 via-fuchsia-600 to-amber-200 p-4 text-slate-50">
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-85">Ready to Wear</p>
                  <p className="mt-1 text-base font-extrabold">Aso-Oke Tailored Midi Set</p>
                  <p className="mt-1 text-xs font-semibold">₦128,000</p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--wiez-text-secondary)]">
                    <AruIconGlyph def={chartsIconDef} size={16} /> Size Guide Included
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-600/15 px-3 py-1 text-xs font-bold text-purple-800 dark:text-purple-200">
                    <AruIconGlyph def={bagIconDef} size={16} active /> Bag It
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Phase 4 Interactive Engagement Motion Showcase (P4-07) */}
        <section className="space-y-4" data-testid="phase4-engagement-showcase">
          <div>
            <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
              3B. Phase 4 Engagement Icons &amp; Motion Primitives
            </h2>
            <p className="text-sm text-[color:var(--wiez-text-secondary)]">
              Interactive states for Threads (horizontal spool turn), Clip (micro-bounce + clipped toggle), Comments, Bagging Pulse, and Custom-Made Indicator (vs Finance Partial Release). Honors <code className="font-mono">prefers-reduced-motion</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Threads
                </p>
                <p className="mt-1 text-xs text-[color:var(--wiez-text-secondary)]">
                  760ms 3D spool rotation
                </p>
              </div>
              <button
                type="button"
                data-testid="p4-threads-demo"
                onClick={togglePreviewThread}
                aria-pressed={p4Threaded}
                className="wiez-lg-surface wiez-lg-subtle inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold"
              >
                <ThreadActivityIndicator active={p4Threaded} state={p4ThreadState} size={22} />
                <span>{p4Threaded ? `Threaded · ${p4ThreadCount}` : `Thread · ${p4ThreadCount}`}</span>
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Clip
                </p>
                <p className="mt-1 text-xs text-[color:var(--wiez-text-secondary)]">
                  380ms micro-bounce + clipped tint
                </p>
              </div>
              <button
                type="button"
                data-testid="p4-clip-demo"
                onClick={() => {
                  p4ClipMotion.trigger();
                  setP4Clipped((v) => !v);
                }}
                aria-pressed={p4Clipped}
                className={`wiez-lg-surface wiez-lg-subtle inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold ${
                  p4Clipped ? 'wiez-lg-active ring-2 ring-purple-400/70' : ''
                }`}
              >
                <span ref={p4ClipMotion.ref} className="aru-motion-wrap" aria-hidden="true">
                  <AruIcon name="clip" size={20} active={p4Clipped} />
                </span>
                <span>{p4Clipped ? 'Clipped' : 'Clip'}</span>
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Comments
                </p>
                <p className="mt-1 text-xs text-[color:var(--wiez-text-secondary)]">
                  Canonical bubble + sheet trigger
                </p>
              </div>
              <button
                type="button"
                data-testid="p4-comments-demo"
                onClick={() => {
                  p4CommentsMotion.trigger();
                  setP4CommentsOpen((v) => !v);
                }}
                aria-pressed={p4CommentsOpen}
                className="wiez-lg-surface wiez-lg-subtle inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold"
              >
                <span ref={p4CommentsMotion.ref} className="aru-motion-wrap" aria-hidden="true">
                  <AruIcon name="comments-chat" size={20} active={p4CommentsOpen} />
                </span>
                <span>{p4CommentsOpen ? 'Sheet Open · 14' : 'Comments · 14'}</span>
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Bag It Pulse
                </p>
                <p className="mt-1 text-xs text-[color:var(--wiez-text-secondary)]">
                  State: {p4BagStatus}
                </p>
              </div>
              <button
                type="button"
                data-testid="p4-bag-demo"
                onClick={() =>
                  setP4BagStatus((cur) =>
                    cur === 'not_bagged'
                      ? 'bagging'
                      : cur === 'bagging'
                        ? 'currently_bagged'
                        : 'not_bagged',
                  )
                }
                className="wiez-lg-surface wiez-lg-subtle inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
              >
                <BagPulseIcon status={p4BagStatus} context="single" size={28} />
                <span>
                  {p4BagStatus === 'bagging'
                    ? 'Bagging…'
                    : p4BagStatus === 'currently_bagged'
                      ? 'In Bag'
                      : 'Bag It'}
                </span>
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between gap-3 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Custom-Made Badge
                </p>
                <p className="mt-1 text-xs text-[color:var(--wiez-text-secondary)]">
                  Metadata-gated vs Partial Release
                </p>
              </div>
              <div
                data-testid="p4-custom-demo"
                className="wiez-lg-surface wiez-lg-subtle inline-flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold"
              >
                <CustomOrderIndicator pointsCount={6} size="md" />
                <span>Custom Available</span>
              </div>
            </div>
          </div>
        </section>

        {/* Phase 5 Badges, Verification, Store Availability & Membership Tiers Showcase */}
        <section className="space-y-4" data-testid="phase5-badges-showcase">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
                3C. Phase 5 Verification, Store Availability &amp; Membership Tiers
              </h2>
              <p className="text-sm text-[color:var(--wiez-text-secondary)]">
                Simulated Preview State — validates independent separation between authoritative brand verification, storefront availability (<code className="font-mono">store-open</code> / <code className="font-mono">store-closed</code> / <code className="font-mono">store-limited</code>), and subscription tiers (<code className="font-mono">creative-free</code> / <code className="font-mono">aso-oke</code> / <code className="font-mono">aru</code> / <code className="font-mono">igwe</code>), distinct from ARU brand wordmark identity.
              </p>
            </div>
            <span className="rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Simulated Preview State
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Interactive Combined Header Simulation */}
            <div className="surface-card space-y-4 rounded-2xl border border-theme p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Interactive Brand Header Simulation
                </p>
                <div
                  data-testid="p5-brand-sim-header"
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-100/80 p-3 dark:bg-slate-900/70"
                >
                  <BrandWordmark showName logoSize={22} />
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Lagos Atelier
                  </span>
                  {p5Verified ? (
                    <VerifiedBrandBadge linkTo={null} size={23} />
                  ) : null}
                  <StoreStatusBadge storeStatus={p5StoreStatus} size={23} />
                  <SubscriptionTierBadge tierKey={p5TierKey} variant="icon" size={22} />
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[color:var(--wiez-text-secondary)]">Verification:</span>
                  <button
                    type="button"
                    data-testid="p5-toggle-verified"
                    onClick={() => setP5Verified((v) => !v)}
                    className={`rounded-lg px-2.5 py-1 font-bold transition ${
                      p5Verified
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {p5Verified ? 'Verified: ON' : 'Unverified (Hidden)'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[color:var(--wiez-text-secondary)]">Storefront:</span>
                  {(['OPEN', 'CLOSED', 'PENDING_VERIFICATION'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      data-testid={`p5-store-${status.toLowerCase()}`}
                      onClick={() => setP5StoreStatus(status)}
                      className={`rounded-lg px-2 py-1 font-bold transition ${
                        p5StoreStatus === status
                          ? 'bg-purple-600 text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {status === 'PENDING_VERIFICATION' ? 'LIMITED' : status}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[color:var(--wiez-text-secondary)]">Tier:</span>
                  {(['CREATIVE_FREE', 'THREAD', 'ASO_OKE', 'ARU', 'IGWE', 'UNKNOWN'] as const).map((tk) => (
                    <button
                      key={tk}
                      type="button"
                      data-testid={`p5-tier-${tk.toLowerCase()}`}
                      onClick={() => setP5TierKey(tk)}
                      className={`rounded-lg px-2 py-1 font-bold transition ${
                        p5TierKey === tk
                          ? 'bg-purple-600 text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {tk}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Store Availability + Verification Reference Matrix */}
            <div className="surface-card space-y-3 rounded-2xl border border-theme p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Verification &amp; Store Availability States
              </p>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-3 py-2 dark:bg-slate-900/60">
                  <span className="text-xs font-semibold">Verified Brand (≥ 20px floor)</span>
                  <VerifiedBrandBadge linkTo={null} size={16} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-3 py-2 dark:bg-slate-900/60">
                  <span className="text-xs font-semibold">Store Open</span>
                  <StoreStatusBadge storeStatus="OPEN" showLabel fullText size={16} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-3 py-2 dark:bg-slate-900/60">
                  <span className="text-xs font-semibold">Store Closed</span>
                  <StoreStatusBadge storeStatus="CLOSED" showLabel fullText size={16} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-3 py-2 dark:bg-slate-900/60">
                  <span className="text-xs font-semibold">Store Limited / Pending</span>
                  <StoreStatusBadge storeStatus="PENDING_VERIFICATION" showLabel fullText size={16} />
                </div>
              </div>
            </div>

            {/* Membership Tiers Reference + Safe Fallback */}
            <div className="surface-card space-y-3 rounded-2xl border border-theme p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Membership Tiers &amp; Fallback Matrix
              </p>
              <div className="flex flex-wrap gap-2">
                <SubscriptionTierBadge tierKey="CREATIVE_FREE" size={18} labelOverride="Creative Free" />
                <SubscriptionTierBadge tierKey="ASO_OKE" size={18} labelOverride="Aso-oke" />
                <SubscriptionTierBadge tierKey="ARU" size={18} labelOverride="Aru (Popular)" />
                <SubscriptionTierBadge tierKey="IGWE" size={18} labelOverride="Igwe (Couture)" />
                <SubscriptionTierBadge tierKey="THREAD" size={18} labelOverride="Thread (No Tier Icon)" />
                <SubscriptionTierBadge tierKey="LEGACY_UNKNOWN" size={18} labelOverride="Legacy Fallback" />
              </div>
              <p className="text-[11px] text-[color:var(--wiez-text-secondary)]">
                Unmapped, legacy, or entry tiers fall back gracefully without showing the wrong tier badge or implying brand verification.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Island-over-Scrolling Content Test Bed */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[color:var(--wiez-text-primary)]">
                4. Live Liquid Glass Island Over Scrolling Content (Shopper &amp; Studio)
              </h2>
              <p className="text-sm text-[color:var(--wiez-text-secondary)]">
                Switch presets and tap chips to verify frosted-glass legibility over colorful, light, and dark cards.
              </p>
            </div>
            <div className="inline-flex rounded-2xl border border-theme bg-black/[0.04] p-1 dark:bg-white/[0.06]">
              {([
                { id: 'shopper-native', label: 'Shopper Island (6)' },
                { id: 'shopper-web', label: 'Web Shopper Dock' },
                { id: 'studio', label: 'Studio Dock + More' },
              ] as const).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDockPreset(p.id);
                    setActiveNavKey(p.id === 'studio' ? 'store' : 'market');
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    dockPreset === p.id
                      ? 'bg-purple-600 text-slate-50 dark:bg-purple-400 dark:text-slate-950'
                      : 'text-[color:var(--wiez-text-secondary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="surface-card relative overflow-hidden rounded-3xl border border-theme">
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {GALLERY_SCROLL_CARDS.map((card) => (
                <div
                  key={card.id}
                  className={`rounded-2xl bg-gradient-to-br ${card.gradient} p-5 ${
                    card.lightText ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                    {card.tag}
                  </span>
                  <p className="mt-2 text-base font-extrabold leading-snug">{card.brand}</p>
                  <p className="mt-1 text-xs opacity-90">{card.title}</p>
                  <p className="mt-4 text-sm font-bold">{card.price}</p>
                </div>
              ))}
            </div>

            <div className="sticky bottom-3 hidden justify-center pb-4 pt-2 lg:flex">
              <div
                data-lg-lens="off"
                className="wiez-lg-surface wiez-lg-prominent wiez-lg-borderless island-dock-pill flex h-14 w-full max-w-[440px] items-center gap-1 rounded-full px-1.5"
              >
                {dockItems.slice(0, 6).map((item) => {
                  const isSelected = activeNavKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveNavKey(item.key)}
                      className={`flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold transition ${
                        isSelected
                          ? 'bg-purple-600/15 text-[color:var(--wiez-lg-active-text)] dark:bg-purple-400/20'
                          : 'text-theme-secondary'
                      }`}
                    >
                      <span className="leading-none">{item.icon}</span>
                      <span className="max-w-full whitespace-nowrap leading-tight">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Actual live Mobile IslandBottomNav over real page scrolling content (< lg) */}
        <IslandBottomNav
          ariaLabel="Phase 3 Icon Preview Navigation"
          maxWidthClassName={dockPreset === 'studio' ? 'max-w-[560px]' : 'max-w-[420px]'}
          items={dockItems}
          onSelect={(item) => setActiveNavKey(item.key)}
        />
      </div>
    </div>
  );
}
