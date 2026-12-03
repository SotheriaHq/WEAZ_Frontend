import { InvitedIdentityCheck } from './components/studio/verification/PersonalIdentityCheck';
import { LegacyStudioBillingRedirect } from './pages/settings/LegacyStudioBillingRedirect';
import { SubscriptionNotice } from '@/components/custom-orders/SubscriptionNotice';

import React, { Suspense, useEffect, lazy, useRef, useState } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, Navigate, useParams, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
// Removed separate BrandPublic visitor page; unified profile view handles both owner & visitor modes
import ProtectedRoute, { RequireAuthenticated } from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import { AuthProvider } from './context/AuthContext';
import { MfaVerificationDialog } from '@/components/settings/MfaSettingsPanel';
import { DropdownManagerProvider } from './context/DropdownManagerContext';
import { BrandPatchProvider } from './context/BrandPatchContext';
import RequireBrand from './components/RequireBrand';
import { Toaster } from 'sonner';
import { ToastBoundary } from './components/ToastBoundary';
import { NoticeModalHost } from '@/components/ui/NoticeModal';
import { LiquidGlassLensLayer } from '@/components/ui/LiquidGlassLensLayer';
import { MuseLoader } from '@/components/loaders/MuseLoader';
const ErrorPage = lazy(() => import('./pages/ErrorPage'));
import SeoHead from './components/seo/SeoHead';
import CookieConsent from './components/privacy/CookieConsent';
import LegacyStoreRedirect from './pages/store/LegacyStoreRedirect';
const NotFound = lazy(() => import('./pages/placeholders/NotFound'));
const SubscriptionBillingSettings = lazy(() => import('./pages/settings/SubscriptionBillingSettings'));
const HistoryPlaceholder = lazy(() => import('./pages/placeholders/HistoryPlaceholder'));
const WatchLaterPlaceholder = lazy(() => import('./pages/placeholders/WatchLaterPlaceholder'));
const TrendingPlaceholder = lazy(() => import('./pages/placeholders/TrendingPlaceholder'));
const StudioScaffold = lazy(() => import('./components/studio/StudioScaffold'));
import StudioHandoffGate from './components/studio/StudioHandoffGate';
import RequireStoreSetup from './components/store/RequireStoreSetup';
import { BagFlowProvider } from './features/bagging/BagFlowProvider';
import { ProfileAliasRedirect } from './pages/redirects/PublicAliasRedirects';
import { useDispatch } from 'react-redux';
import { useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { setViewportWidth } from '@/features/uiSlice';
import RequireAdmin from './components/admin/RequireAdmin';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useNotificationsBootstrap } from '@/hooks/useNotifications';
import { useStudioNativeNavBridge } from '@/hooks/useStudioNativeNavBridge';
import { ThemeBackendSync } from '@/components/theme/ThemeBackendSync';
import { useVerificationStateSync } from '@/hooks/useVerificationStateSync';
import ScrollRestoreProvider from '@/components/ScrollRestoreProvider';
import MobileExitGuard from '@/components/navigation/MobileExitGuard';
import { isNewBuildAvailable } from '@/utils/buildVersionGuard';
import { hasInFlightPublishTask } from '@/utils/publishTracker';
import { GenderPrompt } from '@/components/profile/GenderPrompt';
import { DeferredOverlay } from '@/components/ui/DeferredOverlay';
import { selectCartIsDrawerOpen } from '@/features/cartSlice';
import { selectWishlistIsDrawerOpen } from '@/features/wishlistSlice';

const SettingsHome = lazy(() => import('./pages/settings/SettingsHome'));
const CollectionsSettings = lazy(() => import('./pages/settings/CollectionsSettings'));
const MfaRecoveryPage = lazy(() => import('./pages/settings/MfaRecoveryPage'));
const SignupPage = lazy(() => import('./pages/SignUp'));
const Success = lazy(() => import('./pages/Success'));
const LoginPage = lazy(() => import('./pages/Login'));
const AccountReactivationRequestPage = lazy(() => import('./pages/AccountReactivationRequestPage'));
const ProfileLayout = lazy(() => import('./components/catalog/ProfileLayout').then(module => ({ default: module.ProfileLayout })));
const OrderConfirmation = lazy(() => import('./pages/checkout/OrderConfirmation'));
const PaymentReturnPage = lazy(() => import('./pages/checkout/PaymentReturnPage'));
const ShopSetupWizardPage = lazy(() => import('./pages/studio/shop/ShopSetupWizardPage'));
const ShopSetupEssentialsPage = lazy(() => import('./pages/studio/shop/ShopSetupEssentialsPage'));
const VerifiedBadgeMeaningPage = lazy(() => import('./pages/ui/VerifiedBadgeMeaningPage'));
const Runway = lazy(() => import('./pages/Runway'));
const CartDrawer = lazy(() => import('./components/designs/CartDrawer'));
const WishlistDrawer = lazy(() => import('./components/designs/WishlistDrawer'));
const GlobalModalRouter = lazy(() =>
  import('./components/modals/GlobalModalRouter').then((module) => ({
    default: module.GlobalModalRouter,
  })),
);
// The server-composed Market is the only Market (owner, 30 Nov 2026: "Switch
// both on by default. I dont think we should allow any use the old endpoints").
const loadMarketHome = () => import('./pages/MarketComposedPage');
const MarketHome = lazy(loadMarketHome);
const MarketSectionPage = lazy(() => import('./pages/MarketSectionComposedPage'));
const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage'));
const Profile = lazy(() => import('./pages/catalog/Catalog'));
const CreateDesignPage = lazy(() => import('./pages/catalog/CreateDesign'));
const DesignDetailsPage = lazy(() => import('./pages/catalog/DesignDetailsPage'));
const CollectionRouter = lazy(() => import('./pages/catalog/CollectionRouter'));
const ProductDetailsPage = lazy(() => import('./pages/catalog/ProductDetailsPage'));
const BrandCanonicalPage = lazy(() => import('./pages/redirects/BrandCanonicalPage'));
const ProductCanonicalPage = lazy(() => import('./pages/redirects/ProductCanonicalPage'));
const SizeChartsPage = lazy(() => import('./pages/size-charts/SizeChartsPage'));
const StudioHome = lazy(() => import('./pages/studio/StudioHome'));
const EditProduct = lazy(() => import('./pages/studio/products/EditProduct'));
const StoreManagement = lazy(() => import('./pages/studio/store/StoreManagement'));
const StoreVerificationPage = lazy(() => import('./pages/studio/store/StoreVerificationPage'));
const VerificationWizardPage = lazy(() => import('./pages/studio/store/VerificationWizardPage'));
const VerificationSubmittedPage = lazy(() => import('./pages/studio/store/VerificationSubmittedPage'));
const StoreCollectionCreate = lazy(() => import('./pages/studio/store/StoreCollectionCreate'));
const StudioCustomOrdersPage = lazy(() => import('./pages/studio/CustomOrdersPage'));
const StudioCustomOrderDetailPage = lazy(() => import('./pages/studio/StudioCustomOrderDetailPage'));
const BrandPayoutsPage = lazy(() => import('./pages/store/BrandPayoutsPage'));
const BrandStaffPage = lazy(() => import('./pages/studio/BrandStaffPage'));
const BrandStaffInvitePage = lazy(() => import('./pages/studio/BrandStaffInvitePage'));
const MyOrders = lazy(() => import('./pages/orders/MyOrders'));
const MyReviewsPage = lazy(() => import('./pages/account/MyReviewsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const OrderDetail = lazy(() => import('./pages/orders/OrderDetail'));
const CheckoutPage = lazy(() => import('./pages/checkout/CheckoutPage'));
const CustomOrderComposerPage = lazy(() => import('./pages/custom-orders/CustomOrderComposerPage'));
const CustomOrderCheckoutResumePage = lazy(() => import('./pages/custom-orders/CustomOrderCheckoutResumePage'));
const MessagingManagementPage = lazy(() => import('./pages/messages/MessagingManagementPage'));
const DiagnosticsPage = lazy(() => import('./pages/DiagnosticsPage'));
const AruIconGalleryPage = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/AruIconGalleryPage'))
  : null;

// Admin pages — lazy loaded for code splitting
const AdminScaffold = lazy(() => import('./components/admin/AdminScaffold'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminMfaRecoveryPage = lazy(() => import('./pages/admin/AdminMfaRecoveryPage'));
const AdminBrandVerificationReviewPage = lazy(() => import('./pages/admin/AdminBrandVerificationReviewPage'));
const AdminContentManagementPage = lazy(() => import('./pages/admin/AdminContentManagementPage'));
const AdminTaxonomyPage = lazy(() => import('./pages/admin/AdminTaxonomyPage'));
const AdminTagsPage = lazy(() => import('./pages/admin/AdminTagsPage'));
const AdminVerificationVisitsPage = lazy(
  () => import('./pages/admin/AdminVerificationVisitsPage'),
);
const AdminFinancePage = lazy(() => import('./pages/admin/AdminFinancePage'));
const AdminSettlementPoliciesPage = lazy(() => import('./pages/admin/AdminSettlementPoliciesPage'));
const AdminPayoutsPage = lazy(() => import('./pages/admin/AdminPayoutsPage'));
const AdminOrderDetailPage = lazy(() => import('./pages/admin/AdminOrderDetailPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminDisputesPage = lazy(() => import('./pages/admin/AdminDisputesPage'));
const AdminModerationPage = lazy(() => import('./pages/admin/AdminModerationPage'));
const AdminReviewsPage = lazy(() => import('./pages/admin/AdminReviewsPage'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'));
const AdminMonitoringPage = lazy(() => import('./pages/admin/AdminMonitoringPage'));
const AdminMarketGovernancePage = lazy(() => import('./pages/admin/AdminMarketGovernancePage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminForceResetPasswordPage = lazy(() => import('./pages/admin/AdminForceResetPasswordPage'));
const AdminResetPasswordPage = lazy(() => import('./pages/admin/AdminResetPasswordPage'));
const AdminCustomOrdersPage = lazy(() => import('./pages/admin/AdminCustomOrdersPage'));
const AdminCustomOrderDetailPage = lazy(() => import('./pages/admin/AdminCustomOrderDetailPage'));
const AdminMessagingPage = lazy(() => import('./pages/admin/AdminMessagingPage'));

// Password reset pages — lazy loaded
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const EmailVerifyPage = lazy(() => import('./pages/EmailVerify'));
const ChangeEmailConfirmPage = lazy(() => import('./pages/ChangeEmailConfirmPage'));
const LegalIndexPage = lazy(() => import('./pages/legal/LegalIndexPage'));
const LegalDocumentPage = lazy(() => import('./pages/legal/LegalDocumentPage'));

const AppRouteFallback: React.FC = () => (
  /* Route chunk fallback that stays inside content flow instead of rendering
     a global full-screen overlay over navigation/chrome. */
  <div className="px-4 pb-8 pt-20 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="h-10 w-44 animate-pulse rounded-full bg-gray-200/90 dark:bg-gray-800/85" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-52 animate-pulse rounded-2xl bg-gray-200/90 dark:bg-gray-800/80"
          />
        ))}
      </div>
    </div>
  </div>
);

const StudioRouteFallback: React.FC = () => {
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';

  return (
    <div
      className={`flex items-center justify-center bg-[color:var(--surface-primary)] px-5 text-center text-[color:var(--text-primary)] ${
        isEmbeddedMobile ? 'min-h-[calc(100dvh-8rem)]' : 'min-h-[420px]'
      }`}
    >
      {/* A spinner and nothing else. This used to add "Studio" + "Loading
          workspace" underneath — the third narrated loading screen for one
          Studio navigation, after the native shell's staged copy and the
          handoff gate's own caption. */}
      <MuseLoader size={40} label="Loading" />
    </div>
  );
};

const noopStudioSelect = () => {};

// Studio opens for any brand account, store or not: store setup lives inside
// Studio, and RequireStoreSetup sends a brand without a store there.
const StudioProtected: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <StudioHandoffGate>
    <RequireBrand access="brand">{children}</RequireBrand>
  </StudioHandoffGate>
);

const withRouteFallback = (element: React.ReactNode) => (
  <Suspense fallback={<AppRouteFallback />}>{element}</Suspense>
);

const withStudioContentFallback = (element: React.ReactNode) => (
  <Suspense fallback={<StudioRouteFallback />}>{element}</Suspense>
);

const withStudioRouteFallback = (
  active: string,
  element: React.ReactNode,
) => (
  <Suspense
    fallback={
      <Suspense fallback={<StudioRouteFallback />}>
        <StudioScaffold active={active} onSelect={noopStudioSelect}>
          <StudioRouteFallback />
        </StudioScaffold>
      </Suspense>
    }
  >
    {element}
  </Suspense>
);

const AdminProfileRouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const role = useSelector((state: RootState) => state.user.profile?.role);
  if (role === 'SuperAdmin' || role === 'Admin') {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
};

const RequireAdminPermission: React.FC<{
  permission?: string | string[];
  requireAll?: boolean;
  superAdminOnly?: boolean;
  children: React.ReactNode;
}> = ({ permission, requireAll = false, superAdminOnly = false, children }) => {
  const { isSuperAdmin, hasPermission } = useAdminPermissions();

  if (superAdminOnly && !isSuperAdmin) {
    return <Navigate to="/admin" replace />;
  }

  const required = Array.isArray(permission)
    ? permission
    : permission
      ? [permission]
      : [];
  const allowed =
    required.length === 0 ||
    isSuperAdmin ||
    (requireAll
      ? required.every((code) => hasPermission(code))
      : required.some((code) => hasPermission(code)));

  if (allowed) {
    return <>{children}</>;
  }

  return <Navigate to="/admin" replace />;
};

/**
 * Root layout component that wraps all routes
 * Contains global overlays like CartDrawer and WishlistDrawer
 * that need Router context (useNavigate)
 */
/**
 * Applies a detected new deploy (see utils/buildVersionGuard) on the next
 * route navigation — a full document reload picks up the fresh build before
 * the user can hit a dead lazy chunk. Never fires mid-screen, and waits for any
 * running upload: its job lives in memory, so a reload would lose it. The next
 * navigation after the upload finishes picks the new build up.
 */
const BuildVersionReload: React.FC<{ pathname: string }> = ({ pathname }) => {
  const lastPathRef = React.useRef(pathname);
  useEffect(() => {
    if (pathname === lastPathRef.current) return;
    lastPathRef.current = pathname;
    if (isNewBuildAvailable() && !hasInFlightPublishTask()) {
      window.location.reload();
    }
  }, [pathname]);
  return null;
};

const ViewportSync: React.FC<{ watchKey?: string }> = ({ watchKey }) => {
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      dispatch(setViewportWidth(window.innerWidth));
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    const handleVisibility = () => {
      if (!document.hidden) {
        handleResize();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [dispatch]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      dispatch(setViewportWidth(window.innerWidth));
    }
  }, [dispatch, watchKey]);

  return null;
};

const RootLayout: React.FC = () => {
  const bagOpen = useSelector(selectCartIsDrawerOpen);
  const wishlistOpen = useSelector(selectWishlistIsDrawerOpen);
  const location = useLocation();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';

  // The ONE notification bootstrap for the whole app.
  //
  // This used to live in `Layout` (labelled "mount global notifications
  // bootstrap once") and again in `AdminScaffold` — but `StudioScaffold` does
  // not render `Layout`, it composes `Navbar`/`Sidebar` directly. So for the
  // entire time a brand was inside /studio/* there was NO socket subscription,
  // no unread fetch and no polling fallback: an admin could request changes on
  // a product and the brand sat in Studio seeing nothing, with the bell badge
  // frozen at whatever it was when they entered (0 on a direct load).
  //
  // Mounting it at the root instead of per-shell is what makes "every
  // authenticated surface receives notifications" true by construction rather
  // than by remembering to add a line to each new shell.
  useNotificationsBootstrap();
  // Lets the native Studio dock switch sections with a client-side route change
  // instead of `location.assign` (a full document reload). See the hook.
  useStudioNativeNavBridge();
  const [showRouteIntentProgress, setShowRouteIntentProgress] = useState(false);
  const routeIntentTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;

      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      const nextUrl = new URL(href, window.location.origin);
      if (nextUrl.origin !== window.location.origin) return;

      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const next = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
      if (next === current) return;

      setShowRouteIntentProgress(true);
      if (routeIntentTimeoutRef.current !== null) {
        window.clearTimeout(routeIntentTimeoutRef.current);
      }
      routeIntentTimeoutRef.current = window.setTimeout(() => {
        setShowRouteIntentProgress(false);
        routeIntentTimeoutRef.current = null;
      }, 1600);
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      if (routeIntentTimeoutRef.current !== null) {
        window.clearTimeout(routeIntentTimeoutRef.current);
        routeIntentTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setShowRouteIntentProgress(false);
    if (routeIntentTimeoutRef.current !== null) {
      window.clearTimeout(routeIntentTimeoutRef.current);
      routeIntentTimeoutRef.current = null;
    }
  }, [location.pathname]);

  return (
    <BagFlowProvider>
      <>
        {/* Embedded-surface detection reads the current route. Keep theme sync
            inside RouterProvider, alongside the other route-aware effects. */}
        <ThemeBackendSync />
        <SeoHead />
        {/* The native app's own consent covers its web view. */}
        {!isEmbeddedMobile ? <CookieConsent /> : null}
        {showRouteIntentProgress && (
          <div className="pointer-events-none fixed inset-x-0 top-0 z-[2147483646] h-0.5 overflow-hidden">
            <div className="h-full w-full animate-pulse bg-gradient-to-r from-fuchsia-500 via-indigo-500 to-cyan-500" />
          </div>
        )}
        <ViewportSync watchKey={location.pathname} />
        <BuildVersionReload pathname={location.pathname} />
        {/* Native app webview owns its own back behavior — guard browser only. */}
        {!isEmbeddedMobile ? <MobileExitGuard /> : null}
        {!isEmbeddedMobile ? (
          <Suspense fallback={null}>
            <DeferredOverlay open={bagOpen}><CartDrawer /></DeferredOverlay>
            <DeferredOverlay open={wishlistOpen}><WishlistDrawer /></DeferredOverlay>
            <GlobalModalRouter />
          </Suspense>
        ) : null}
        <Suspense fallback={<AppRouteFallback />}>
          <Outlet />
        </Suspense>
        <GenderPrompt />
        <SubscriptionNotice />
        <MfaVerificationDialog />
      </>
    </BagFlowProvider>
  );
};

const LegacyProductEditRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/studio/store/products/${id}/edit` : '/studio/store'} replace />;
};

const StudioRedirect: React.FC<{ to: string; preserveCurrentQuery?: boolean }> = ({ to, preserveCurrentQuery = false }) => {
  const location = useLocation();
  const currentParams = new URLSearchParams(location.search);
  if (currentParams.get('surface') !== 'mobile-app') {
    if (!preserveCurrentQuery) {
      return <Navigate to={to} replace />;
    }
    const [pathnameWithSearch, hash = ''] = to.split('#');
    const [pathname, search = ''] = pathnameWithSearch.split('?');
    const nextParams = new URLSearchParams(search);
    currentParams.forEach((value, key) => {
      if (!nextParams.has(key)) nextParams.set(key, value);
    });
    const query = nextParams.toString();
    return <Navigate to={`${pathname}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`} replace />;
  }

  const [pathnameWithSearch, hash = ''] = to.split('#');
  const [pathname, search = ''] = pathnameWithSearch.split('?');
  const nextParams = new URLSearchParams(search);
  if (preserveCurrentQuery) {
    currentParams.forEach((value, key) => {
      if (!nextParams.has(key)) nextParams.set(key, value);
    });
  }
  nextParams.set('surface', 'mobile-app');
  const currentTheme = currentParams.get('theme');
  if (currentTheme === 'light' || currentTheme === 'dark') {
    nextParams.set('theme', currentTheme);
  }
  const query = nextParams.toString();
  return <Navigate to={`${pathname}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`} replace />;
};

const LegacyProfileDesignCreateRedirect: React.FC = () => {
  const location = useLocation();
  return <Navigate to={`/designs/create${location.search}${location.hash}`} replace />;
};

const LegacyProfileDesignEditRedirect: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const location = useLocation();
  return (
    <Navigate
      to={
        id
          ? `/designs/${encodeURIComponent(id)}/edit${location.search}${location.hash}`
          : '/designs/create'
      }
      replace
    />
  );
};

// Every tab here is account data, so a guest would only see failing requests.
// Guests change cookie choices from the sign-in and sign-up pages.
const accountSettingsRoutes = [
  { path: 'verification/applicant/:brandId', element: <RequireAuthenticated><InvitedIdentityCheck/></RequireAuthenticated> },
  { path: 'settings', element: <RequireAuthenticated><SettingsHome /></RequireAuthenticated> },
  { path: 'settings/collections', element: <RequireAuthenticated><CollectionsSettings /></RequireAuthenticated> },
  { path: 'settings/mfa-recovery', element: <RequireAuthenticated>{withRouteFallback(<MfaRecoveryPage />)}</RequireAuthenticated> },
];

const designEditorRoute = (
  <RequireAuthenticated>
    <RequireBrand>
      <Layout>{withRouteFallback(<CreateDesignPage />)}</Layout>
    </RequireBrand>
  </RequireAuthenticated>
);

const ProductEditAliasRedirect: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  return <StudioRedirect to={id ? `/studio/store/products/${encodeURIComponent(id)}/edit` : '/studio/store/products/new'} preserveCurrentQuery />;
};

const CollectionEditAliasRedirect: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const target = id
    ? `/studio/store/collections/new?collectionId=${encodeURIComponent(id)}&mode=edit`
    : '/studio/store/collections/new';
  return <StudioRedirect to={target} preserveCurrentQuery />;
};

const LegacyBuyerCustomOrdersRedirect: React.FC = () => {
  const { orderId } = useParams<{ orderId?: string }>();
  if (orderId) {
    return (
      <Navigate
        to={`/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(orderId)}`}
        replace
      />
    );
  }
  return <Navigate to="/profile?tab=orders" replace />;
};

/**
 * An extension notification deep-links to the REQUEST, not just the order, so
 * the shopper arrives looking at the decision. The request id is carried into
 * the profile panel, which scrolls it into view.
 */
const BuyerExtensionRequestRedirect: React.FC = () => {
  const { orderId, requestId } = useParams<{
    orderId?: string;
    requestId?: string;
  }>();
  if (!orderId) return <Navigate to="/profile?tab=orders" replace />;
  const base = `/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(orderId)}`;
  return (
    <Navigate
      to={
        requestId
          ? `${base}&extensionRequestId=${encodeURIComponent(requestId)}`
          : base
      }
      replace
    />
  );
};

const profileChildren = [
  { index: true, element: withRouteFallback(<Profile />) },
  {
    path: 'collections',
    element: <RequireBrand />,
    children: [
      { path: 'create', element: <LegacyProfileDesignCreateRedirect /> },
      { path: 'edit/:id', element: <LegacyProfileDesignEditRedirect /> },
    ],
  },
  { path: 'success', element: <Success /> },
  ...accountSettingsRoutes,
];

const router = createBrowserRouter([
  {
    // Root wrapper that provides Router context to global drawers
    element: <RootLayout />,
    errorElement: withRouteFallback(<ErrorPage />),
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          // Runway = design feed UI (backend Design). Market = commerce discover.
          { index: true, element: withRouteFallback(<Runway mode="designs" />) },
          { path: 'runway', element: withRouteFallback(<Runway mode="designs" />) },
          // MARKET (commerce discover) is the primary Market surface.
          { path: 'market', element: withRouteFallback(<MarketHome />) },
          // Legacy alias kept so old /market-place links still open Market.
          { path: 'market-place', element: <Navigate to="/market" replace /> },
          { path: 'market/sections/:sectionKey', element: withRouteFallback(<MarketSectionPage />) },
          { path: 'search', element: withRouteFallback(<SearchResultsPage />) },
          { path: 'diagnostics', element: withRouteFallback(<DiagnosticsPage />) },
          { path: 'subscriptions', element: withRouteFallback(<SubscriptionBillingSettings />) },
          { path: 'history', element: withRouteFallback(<HistoryPlaceholder />) },
          { path: 'watch-later', element: withRouteFallback(<WatchLaterPlaceholder />) },
          { path: 'trending', element: withRouteFallback(<TrendingPlaceholder />) },
          { path: 'size-charts', element: withRouteFallback(<SizeChartsPage />) },
          { path: 'help/verified-badge', element: <VerifiedBadgeMeaningPage /> },
          { path: 'legal', element: withRouteFallback(<LegalIndexPage />) },
          { path: 'terms', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'privacy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'cookies', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'community-guidelines', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'seller-terms', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'buyer-policy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'payment-policy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'copyright', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'account-deletion', element: withRouteFallback(<LegalDocumentPage />) },
          ...accountSettingsRoutes,
        ],
      },
      ...(import.meta.env.DEV && AruIconGalleryPage
        ? [
            {
              path: '/__preview/aru-icons',
              element: withRouteFallback(<AruIconGalleryPage />),
            },
          ]
        : []),
      {
        path: '/designs/create',
        element: designEditorRoute,
      },
      {
        path: '/designs/:id/edit',
        element: designEditorRoute,
      },
      {
        path: '/designs/:id',
        element: <Layout><DesignDetailsPage /></Layout>,
      },
      {
        path: '/products/create',
        element: <StudioRedirect to="/studio/store/products/new" preserveCurrentQuery />,
      },
      {
        path: '/products/:id/edit',
        element: <ProductEditAliasRedirect />,
      },
      {
        path: '/collections/create',
        element: <StudioRedirect to="/studio/store/collections/new" preserveCurrentQuery />,
      },
      {
        path: '/collections/:id/edit',
        element: <CollectionEditAliasRedirect />,
      },
      {
        path: '/studio',
        element: (
          <StudioProtected>
            <LegacyStudioBillingRedirect>
              <RequireStoreSetup>
                {withStudioRouteFallback('overview', <StudioHome />)}
              </RequireStoreSetup>
            </LegacyStudioBillingRedirect>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<StoreManagement />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/verification',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<StoreVerificationPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/verification/apply',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<VerificationWizardPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/verification/submitted',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<VerificationSubmittedPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store/collections',
        element: <StudioRedirect to="/studio/store?view=collections" />,
      },
      {
        path: '/studio/store/custom-orders',
        element: <StudioRedirect to="/studio/custom-orders" />,
      },
      {
        path: '/studio/store/collections/new',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<StoreCollectionCreate />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store/products/new',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<EditProduct />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store/products/:id/edit',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<EditProduct />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store/products/:id',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="store" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<ProductDetailsPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/custom-orders',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="orders" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<StudioCustomOrdersPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/custom-orders/:orderId',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="orders" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<StudioCustomOrderDetailPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/staff',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="staff" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<BrandStaffPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/messages',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <StudioScaffold active="messages" onSelect={noopStudioSelect}>
                {withStudioContentFallback(<MessagingManagementPage />)}
              </StudioScaffold>
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/shop/setup',
        element: <StudioRedirect to="/studio/store/setup" />,
      },
      {
        path: '/studio/shop/essentials',
        element: <StudioRedirect to="/studio/store/essentials" />,
      },
      {
        path: '/studio/store/setup',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <ShopSetupWizardPage />
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/store/essentials',
        element: (
          <StudioProtected>
            <RequireStoreSetup>
              <ShopSetupEssentialsPage />
            </RequireStoreSetup>
          </StudioProtected>
        ),
      },
      {
        path: '/studio/products',
        element: <StudioRedirect to="/studio/store" />,
      },
      {
        path: '/studio/products/create',
        element: <StudioRedirect to="/studio/store/products/new" />,
      },
      {
        path: '/studio/products/edit/:id',
        element: <LegacyProductEditRedirect />,
      },
      {
        path: '/dashboard',
        element: <Navigate to="/studio" replace />,
      },
      {
        path: '/profile',
        element: (
          <RequireAuthenticated>
            <AdminProfileRouteGuard>
              <ProfileLayout />
            </AdminProfileRouteGuard>
          </RequireAuthenticated>
        ),
        children: profileChildren,
      },
      {
        path: '/profile/:id',
        element: (
          <AdminProfileRouteGuard>
            <ProfileLayout />
          </AdminProfileRouteGuard>
        ),
        children: profileChildren,
      },
      {
        path: '/u/:username',
        element: <Layout><ProfileAliasRedirect /></Layout>,
      },
      {
        path: '/brand/:slug',
        element: <Layout>{withRouteFallback(<BrandCanonicalPage />)}</Layout>,
      },
      {
        path: '/verify-email',
        element: <EmailVerifyPage />,
      },
      {
        path: '/change-email/confirm',
        element: withRouteFallback(<ChangeEmailConfirmPage />),
      },
      {
        path: '/brand/staff/invite',
        element: withRouteFallback(<BrandStaffInvitePage />),
      },
      {
        path: '/brand/reviews',
        element: <StudioRedirect to="/studio?tab=reviews" />,
      },
      {
        element: <GuestRoute />,
        children: [
          { path: '/signup', element: <SignupPage /> },
          { path: '/login', element: <LoginPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/reset-password', element: <ResetPasswordPage /> },
          { path: '/account-reactivation', element: <AccountReactivationRequestPage /> },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/bag', element: <Navigate to="/" replace /> },
          { path: '/checkout', element: <Layout>{withRouteFallback(<CheckoutPage />)}</Layout> },
          { path: '/bag/payment-return', element: <Layout><PaymentReturnPage /></Layout> },
          { path: '/bag/confirmation', element: <Layout><OrderConfirmation /></Layout> },
          { path: '/orders', element: <Layout><MyOrders /></Layout> },
          // Declared in seoPaths.ts long before it existed. Until now the bell
          // dropdown was the only way to read a notification, and it is hidden
          // below 640px — so this is the reachable surface on a phone.
          { path: '/notifications', element: <Layout>{withRouteFallback(<NotificationsPage />)}</Layout> },
          { path: '/account/reviews', element: <Layout><MyReviewsPage /></Layout> },
          { path: '/messages', element: <Layout><MessagingManagementPage /></Layout> },
          {
            path: '/store/payouts',
            element: (
              <RequireBrand>
                <Layout>
                  <BrandPayoutsPage />
                </Layout>
              </RequireBrand>
            ),
          },
          {
            path: '/store/payouts/:payoutId',
            element: (
              <RequireBrand>
                <Layout>
                  <BrandPayoutsPage />
                </Layout>
              </RequireBrand>
            ),
          },
          { path: '/custom-orders', element: <LegacyBuyerCustomOrdersRedirect /> },
          { path: '/custom-orders/new', element: <Layout><CustomOrderComposerPage /></Layout> },
          { path: '/custom-orders/resume/:token', element: <Layout><CustomOrderCheckoutResumePage /></Layout> },
          {
            path: '/custom-orders/:orderId/extensions/:requestId',
            element: <BuyerExtensionRequestRedirect />,
          },
          { path: '/custom-orders/:orderId', element: <LegacyBuyerCustomOrdersRedirect /> },
          { path: '/orders/:orderId', element: <Layout><OrderDetail /></Layout> },
        ],
      },
      {
        path: '/store/:brandId',
        element: <LegacyStoreRedirect />,
      },
      {
        // Legacy store essentials route (moved into Studio)
        path: '/store/essentials',
        element: <Navigate to="/studio/store/essentials" replace />,
      },
      {
        // Legacy store wizard route (moved into Studio)
        path: '/store/create',
        element: <Navigate to="/studio/store/setup" replace />,
      },
      {
        // Legacy owner's store view (moved into Studio)
        path: '/store/my',
        element: <Navigate to="/studio/store" replace />,
      },
      {
        // Redirect /store/dashboard to Studio shop
        path: '/store/dashboard',
        element: <Navigate to="/studio/store" replace />,
      },
      {
        path: '/collections/:id',
        element: <CollectionRouter />,
      },
      {
        path: '/products/:id',
        element: <Layout><ProductDetailsPage /></Layout>,
      },
      {
        path: '/p/:slug',
        element: <Layout>{withRouteFallback(<ProductCanonicalPage />)}</Layout>,
      },
      {
        path: '/admin/reset-password',
        element: (
          <Suspense fallback={<div className="flex items-center justify-center min-h-screen text-gray-500 text-sm">Loading reset page...</div>}>
            <AdminResetPasswordPage />
          </Suspense>
        ),
      },
      {
        path: '/admin/force-reset-password',
        element: (
          <RequireAdmin>
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen text-gray-500 text-sm">Loading reset page...</div>}>
              <AdminForceResetPasswordPage />
            </Suspense>
          </RequireAdmin>
        ),
      },
      // ── Admin Console (lazy-loaded, guarded) ──
      {
        path: '/admin',
        element: (
          <RequireAdmin>
            <Suspense fallback={<div className="flex items-center justify-center min-h-screen text-gray-500 text-sm">Loading admin console...</div>}>
              <AdminScaffold />
            </Suspense>
          </RequireAdmin>
        ),
        children: [
          { index: true, element: <AdminDashboard /> },
          { path: 'custom-orders', element: <RequireAdminPermission permission="MODERATION_READ"><AdminCustomOrdersPage /></RequireAdminPermission> },
          { path: 'custom-orders/:orderId', element: <RequireAdminPermission permission="MODERATION_READ"><AdminCustomOrderDetailPage /></RequireAdminPermission> },
          { path: 'users', element: <RequireAdminPermission permission={['USERS_READ', 'BRANDS_READ', 'BRANDS_VERIFY']}><AdminUsersPage /></RequireAdminPermission> },
          { path: 'security/mfa-recovery', element: <RequireAdminPermission permission="USERS_MFA_RECOVER">{withRouteFallback(<AdminMfaRecoveryPage />)}</RequireAdminPermission> },
          // Brands + Verification are now tabs inside the unified Users console.
          { path: 'brands', element: <Navigate to="/admin/users?tab=brands" replace /> },
          { path: 'verification', element: <Navigate to="/admin/users?tab=in-review" replace /> },
          { path: 'brands/:id/verification-review', element: <RequireAdminPermission permission="BRANDS_VERIFY"><AdminBrandVerificationReviewPage /></RequireAdminPermission> },
          { path: 'content', element: <RequireAdminPermission permission={['PRODUCTS_READ', 'COLLECTIONS_READ', 'CONTENT_REVIEW_READ']}><AdminContentManagementPage /></RequireAdminPermission> },
          { path: 'content-review', element: <Navigate to="/admin/content?tab=review" replace /> },
          { path: 'products', element: <Navigate to="/admin/content?tab=products" replace /> },
          { path: 'collections', element: <Navigate to="/admin/content?tab=collections" replace /> },
          { path: 'taxonomy', element: <RequireAdminPermission permission="TAXONOMY_READ"><AdminTaxonomyPage /></RequireAdminPermission> },
          { path: 'tags', element: <RequireAdminPermission permission="TAGS_READ"><AdminTagsPage /></RequireAdminPermission> },
          {
            /* The visit queue. Behind its OWN permission, not `brands.verify`
               — the point of the agent role is an account that can do this and
               nothing else in the brand console. */
            path: 'verification/visits',
            element: (
              <RequireAdminPermission permission="VERIFICATION_PHYSICAL_READ">
                <AdminVerificationVisitsPage />
              </RequireAdminPermission>
            ),
          },
          {
            path: 'verification/visits/:id',
            element: (
              <RequireAdminPermission permission="VERIFICATION_PHYSICAL_READ">
                <AdminVerificationVisitsPage />
              </RequireAdminPermission>
            ),
          },
          { path: 'measurements', element: <Navigate to="/admin/taxonomy?tab=measurements" replace /> },
          { path: 'orders', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminOrdersPage /></RequireAdminPermission> },
          { path: 'finance', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminFinancePage /></RequireAdminPermission> },
          { path: 'finance/payments/:reference', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminFinancePage /></RequireAdminPermission> },
          { path: 'finance/settlement-policies', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminSettlementPoliciesPage /></RequireAdminPermission> },
          { path: 'orders/:orderId', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminOrderDetailPage /></RequireAdminPermission> },
          { path: 'payouts', element: <RequireAdminPermission permission="PAYOUTS_READ"><AdminPayoutsPage /></RequireAdminPermission> },
          { path: 'disputes', element: <RequireAdminPermission permission="DISPUTES_READ"><AdminDisputesPage /></RequireAdminPermission> },
          { path: 'messaging', element: <RequireAdminPermission permission="MESSAGING_READ"><AdminMessagingPage /></RequireAdminPermission> },
          { path: 'moderation', element: <RequireAdminPermission permission="MODERATION_READ"><AdminModerationPage /></RequireAdminPermission> },
          { path: 'reviews', element: <RequireAdminPermission permission="MODERATION_READ"><AdminReviewsPage /></RequireAdminPermission> },
          { path: 'audit', element: <RequireAdminPermission permission="AUDIT_READ"><AdminAuditPage /></RequireAdminPermission> },
          { path: 'monitoring', element: <RequireAdminPermission permission="ALERTS_READ"><AdminMonitoringPage /></RequireAdminPermission> },
          { path: 'alerts', element: <Navigate to="/admin/monitoring" replace /> },
          { path: 'market-governance', element: <RequireAdminPermission permission="MARKET_GOVERNANCE_READ"><AdminMarketGovernancePage /></RequireAdminPermission> },
          { path: 'settings', element: <RequireAdminPermission superAdminOnly permission={['SYSTEM_SLA_READ', 'SYSTEM_FEATURE_FLAGS_WRITE', 'SYSTEM_SETTINGS_WRITE']}><AdminSettingsPage /></RequireAdminPermission> },
          { path: 'settings/sla', element: <RequireAdminPermission superAdminOnly permission={['SYSTEM_SLA_READ', 'SYSTEM_FEATURE_FLAGS_WRITE', 'SYSTEM_SETTINGS_WRITE']}><AdminSettingsPage /></RequireAdminPermission> },
        ],
      },
      // Catch-all 404 route - must be last
      {
        path: '*',
        element: withRouteFallback(<NotFound />),
      },
    ],
  },
]);

/**
 * Idle-time warmup of the route chunks reachable from the persistent chrome
 * (navbar search emoji, bottom dock). React Router v7 wraps navigations in
 * startTransition, and a suspending React.lazy chunk inside a transition
 * keeps the OLD screen on screen (no Suspense fallback) until the chunk
 * finishes downloading — on cold mobile caches that reads as a 10-20s dead
 * tap. Warming these chunks makes those navigations instant. Vite dedupes
 * the dynamic imports against the lazy() declarations above.
 */
const HotRouteChunkPrefetch: React.FC = () => {
  useEffect(() => {
    let cancelled = false;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? '')) return;
    // First paint owns the network and CPU. Warm one route at a time only
    // after page load; an idle deadline must never force work onto a busy boot.
    const routes = [
      () => import('./pages/SearchResultsPage'),
      loadMarketHome,
      () => import('./pages/catalog/Catalog'),
    ];
    let routeIndex = 0;
    let idleId: number | undefined;
    let timerId: number | undefined;
    const canIdle = typeof window.requestIdleCallback === 'function';
    const warm = () => {
      if (cancelled || routeIndex >= routes.length) return;
      const loadRoute = routes[routeIndex++];
      void loadRoute().catch(() => undefined).finally(scheduleNext);
    };
    const scheduleNext = () => {
      if (cancelled || routeIndex >= routes.length) return;
      if (canIdle) idleId = window.requestIdleCallback(warm);
      else timerId = window.setTimeout(warm, 2500);
    };
    const afterLoad = () => { timerId = window.setTimeout(scheduleNext, 5000); };
    if (document.readyState === 'complete') afterLoad();
    else window.addEventListener('load', afterLoad, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', afterLoad);
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);
  return null;
};

/**
 * Pulls a fresh auth profile when an admin approves/rejects this brand's
 * verification, so the verified badge and studio state flip without a reload.
 */
const VerificationStateSync: React.FC = () => {
  useVerificationStateSync();
  return null;
};

const App: React.FC = () => (
  <AuthProvider>
    <VerificationStateSync />
    <HotRouteChunkPrefetch />
    <ScrollRestoreProvider>
      <DropdownManagerProvider>
        <BrandPatchProvider>
          {/* 5s, not sonner's default 4s. Failure toasts carry the whole
              explanation ("Product description is required to publish") and
              four seconds is not enough to read a sentence, notice which field
              it names, and react — the reported symptom was a submit that
              "failed with no message". `closeButton` still lets anyone dismiss
              early. */}
          <ToastBoundary>
            <Toaster
              position="top-center"
              richColors
              closeButton
              duration={5000}
            />
          </ToastBoundary>
          <NoticeModalHost />
          <LiquidGlassLensLayer />
          <RouterProvider router={router} />
        </BrandPatchProvider>
      </DropdownManagerProvider>
    </ScrollRestoreProvider>
  </AuthProvider>
);

export default App;
