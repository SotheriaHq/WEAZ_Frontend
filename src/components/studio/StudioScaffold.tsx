import React, { useEffect } from 'react';
import StudioSidebar from '@/components/studio/StudioSidebar';
import StudioEmbeddedSearchBridge from '@/components/studio/StudioEmbeddedSearchBridge';
import { Navbar } from '@/components/Navbar';
import { Sidebar } from '@/components/SideBar';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { getActiveBrandId, isBrandOwner } from '@/lib/brandAccess';
import { useCustomerDirectoryCriteria } from '@/hooks/useCustomerDirectoryCriteria';
import { closeSidebar } from '@/features/uiSlice';
import { useLocation } from 'react-router-dom';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { announceStudioReady } from '@/utils/studioReadySignal';
import BrandSwitcher from '@/components/brand/BrandSwitcher';
import { useShellViewportLocked } from '@/components/navigation/IslandBottomNav';
import { StudioPlanNotice } from '@/components/studio/StudioPlanNotice';
import { isStudioOrdersList, studioPageNavbarTitle, STUDIO_ORDERS_INFO_EVENT } from './studioPageChrome';

type StudioScaffoldProps = {
  active: string;
  onSelect: (key: string) => void;
  children: React.ReactNode;
};

const StudioScaffold: React.FC<StudioScaffoldProps> = ({ active, onSelect, children }) => {
  const dispatch = useDispatch<AppDispatch>();
  const location = useLocation();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';
  const viewportLocked = useShellViewportLocked();
  const isCollectionEditorRoute = location.pathname.replace(/\/$/, "") === "/studio/store/collections/new";
  const customerCriteria = useCustomerDirectoryCriteria();
  const [customerSearchExpanded, setCustomerSearchExpanded] = React.useState(false);
  useEffect(() => { if (active !== 'customers') setCustomerSearchExpanded(false); }, [active]);
  const profile = useSelector((state: RootState) => state.user.profile);
  const activeBrandId = getActiveBrandId(profile);
  const customerSettings = Boolean(activeBrandId && isBrandOwner(profile, activeBrandId));
  const customerHeader = active === 'customers' ? {
    title: 'Customers',
    search: { value: customerCriteria.search, onChange: customerCriteria.setSearch, onOpenChange: setCustomerSearchExpanded },
    settingsHref: customerSettings ? '/settings?tab=store-customers' : undefined,
  } : undefined;
  const webCustomerSearchSpace = active === 'customers' && customerSearchExpanded ? 'pt-32 sm:pt-[8.75rem]' : 'pt-[4.25rem] sm:pt-20';
  const isCollectionsManagementRoute = location.pathname.replace(/\/$/, "") === "/studio/store" && new URLSearchParams(location.search).get("view") === "collections";
  const hasLocalCollectionNavbar = isCollectionEditorRoute || isCollectionsManagementRoute;
  const storeNavbarInFlow = (location.pathname === '/studio/store' || (location.pathname === '/studio' && active === 'store')) && !isCollectionsManagementRoute;
  const navbarTitle = studioPageNavbarTitle(location.pathname, active);
  const ordersInfo = isStudioOrdersList(location.pathname, location.search);

  const isProductFormRoute =
    location.pathname.startsWith('/studio/store/products/new') ||
    /^\/studio\/store\/products\/[^/]+\/edit/.test(location.pathname);

  useEffect(() => {
    dispatch(closeSidebar());
  }, [dispatch]);

  useEffect(() => {
    if (!isEmbeddedMobile) return;
    announceStudioReady();
  }, [isEmbeddedMobile]);

  const planNotice =
    viewportLocked || isProductFormRoute || hasLocalCollectionNavbar ? null : <StudioPlanNotice />;

  return (
    <div className="studio-shell min-h-dvh bg-[color:var(--surface-primary)] text-[color:var(--text-primary)]">
      {!isEmbeddedMobile && !hasLocalCollectionNavbar ? <Navbar
        minimal={false}
        profileMenuContext="studio"
        studioCustomerHeader={customerHeader}
        secondaryPageTitle={navbarTitle}
        secondaryPageLogo={Boolean(navbarTitle)}
        studioHeaderActions={ordersInfo ? <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(STUDIO_ORDERS_INFO_EVENT))}
          className="grid size-11 shrink-0 place-items-center bg-transparent text-theme rounded-lg focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="About orders"><span aria-hidden="true">ℹ️</span></button> : undefined}

      /> : null}
      {!isEmbeddedMobile ? <Sidebar overlayOnly /> : null}
      {/* Fixed studio sidebar (desktop) — stays put and never grows with the
          page; the mobile island dock lives inside it and self-shows on < lg. */}
      {!isEmbeddedMobile ? <StudioSidebar active={active} onSelect={onSelect} /> : null}

      {/*
        The embedded surface reserves NO bottom space for the island.

        `threadly-mobile/app/(tabs)/studio/webview.tsx` already insets the whole
        WebView by `useScreenChrome().standardScreenBottomPadding`, so the
        viewport handed to this document stops above the floating dock. Adding
        6rem here reserved it a SECOND time — and because Studio pages pin their
        action bar with `sticky bottom-0`, that bar stuck to the bottom of its
        containing block rather than the viewport, parking ~96px of empty page
        underneath it once you scrolled to the end. That is the gap reported
        below the create-product footer.

        The non-embedded branch keeps the padding: on a mobile browser the web
        app draws its own island inside this viewport, and there the reservation
        is the only one there is.
      */}
      {/*
        A viewport-locked page (the messages view) gets neither the minimum
        height nor the bottom clearance: it measures itself to fill exactly what
        is left and scrolls inside its own panes. Adding either underneath it
        makes the document taller than the screen, and scrolling that overflow
        is what drags the conversation header up under the navbar.
      */}
      <div
        className={
          isEmbeddedMobile
            ? `min-h-dvh bg-[color:var(--surface-primary)] px-3 pt-2 sm:px-4 ${
                isProductFormRoute ? 'pb-0' : 'pb-[env(safe-area-inset-bottom)]'
              }`
            : viewportLocked
              ? 'bg-[color:var(--surface-primary)] px-3 pt-[4.25rem] sm:pt-20 sm:px-4 lg:pl-[236px]'
              : `min-h-dvh bg-[color:var(--surface-primary)] px-3 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:px-4 lg:pb-10 lg:pl-[236px] ${hasLocalCollectionNavbar ? 'pt-0' : storeNavbarInFlow ? 'pt-1 lg:pt-20' : webCustomerSearchSpace}`
        }
      >
        <div className="mx-auto max-w-6xl min-w-0">
          {isEmbeddedMobile ? (
            <div className="embedded-studio-surface">
              <StudioEmbeddedSearchBridge />
              {planNotice}
              {children}
            </div>
          ) : (
            <>
              <div className="empty:hidden [&:not(:empty)]:mb-2.5 flex justify-end">
                {!hasLocalCollectionNavbar && <BrandSwitcher />}
              </div>
              {planNotice}
              {children}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudioScaffold;
