import { loadSearchPage } from '@/lib/preloadSearch';
import { buildRunwayDesignFocusHref } from '@/lib/runwayDesignFocus';
import { InvitedIdentityCheck } from './components/studio/verification/PersonalIdentityCheck';
import { LegacyStudioBillingRedirect } from './pages/settings/LegacyStudioBillingRedirect';
import { SubscriptionNotice } from '@/components/custom-orders/SubscriptionNotice';

import React, { Suspense, useEffect, lazy, useRef, useState } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, Navigate, useParams, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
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
import StudioLoadingScreen from './components/studio/StudioLoadingScreen';
import { useHoldStudioReady } from '@/utils/studioReadySignal';
import RequireStoreSetup from './components/store/RequireStoreSetup';
import { BagFlowProvider } from './features/bagging/BagFlowProvider';
import { ProfileAliasRedirect } from './pages/redirects/PublicAliasRedirects';
import { useDispatch } from 'react-redux';
import { useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { selectIsMobile, setViewportWidth } from '@/features/uiSlice';
import RequireAdmin from './components/admin/RequireAdmin';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { useProductLayerSecurityFence } from '@/components/catalog/productLayerNavigation';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useNotificationsBootstrap } from '@/hooks/useNotifications';
import { useStudioNativeNavBridge } from '@/hooks/useStudioNativeNavBridge';
import { ThemeBackendSync } from '@/components/theme/ThemeBackendSync';
import { useVerificationStateSync } from '@/hooks/useVerificationStateSync';
import ScrollRestoreProvider from '@/components/ScrollRestoreProvider';
import MobileExitGuard from '@/components/navigation/MobileExitGuard';
import NavigationTrailRecorder from '@/components/navigation/NavigationTrailRecorder';
import { isNewBuildAvailable } from '@/utils/buildVersionGuard';
import { hasInFlightPublishTask } from '@/utils/publishTracker';
import { GenderPrompt } from '@/components/profile/GenderPrompt';
import { DeferredOverlay } from '@/components/ui/DeferredOverlay';
import { closeCartDrawer, selectCartIsDrawerOpen } from '@/features/cartSlice';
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
const PaymentHistoryPage = lazy(() => import('./pages/checkout/PaymentHistoryPage'));
const ShopSetupWizardPage = lazy(() => import('./pages/studio/shop/ShopSetupWizardPage'));
const ShopSetupEssentialsPage = lazy(() => import('./pages/studio/shop/ShopSetupEssentialsPage'));
const VerifiedBadgeMeaningPage = lazy(() => import('./pages/ui/VerifiedBadgeMeaningPage'));
const Runway = lazy(() => import('./pages/Runway'));
const CartDrawer = lazy(() => import('./components/designs/CartDrawer'));
const BagPage = lazy(() => import('./pages/bag/BagPage'));
const WishlistDrawer = lazy(() => import('./components/designs/WishlistDrawer'));
const GlobalModalRouter = lazy(() =>
  import('./components/modals/GlobalModalRouter').then((module) => ({
    default: module.GlobalModalRouter,
  })),
);
const loadMarketHome = () => import('./pages/MarketComposedPage');
const MarketHome = lazy(loadMarketHome);
const MarketSectionPage = lazy(() => import('./pages/MarketSectionComposedPage'));
const SearchResultsPage = lazy(loadSearchPage);
const Profile = lazy(() => import('./pages/catalog/Catalog'));
const CreateDesignPage = lazy(() => import('./pages/catalog/CreateDesign'));
const CollectionRouter = lazy(() => import('./pages/catalog/CollectionRouter'));
const ProductLayerHost = lazy(() => import('./components/catalog/ProductLayerHost'));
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

const AdminScaffold = lazy(() => import('./components/admin/AdminScaffold'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminNeedsAttentionPage = lazy(() => import('./pages/admin/AdminNeedsAttentionPage'));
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
const AdminSponsoredPlacementsPage = lazy(() => import('./pages/admin/AdminSponsoredPlacementsPage'));
const AdminMarketGovernancePage = lazy(() => import('./pages/admin/AdminMarketGovernancePage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminForceResetPasswordPage = lazy(() => import('./pages/admin/AdminForceResetPasswordPage'));
const AdminResetPasswordPage = lazy(() => import('./pages/admin/AdminResetPasswordPage'));
const AdminCustomOrdersPage = lazy(() => import('./pages/admin/AdminCustomOrdersPage'));
const AdminCustomOrderDetailPage = lazy(() => import('./pages/admin/AdminCustomOrderDetailPage'));
const AdminMessagingPage = lazy(() => import('./pages/admin/AdminMessagingPage'));

const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const EmailVerifyPage = lazy(() => import('./pages/EmailVerify'));

function EmailVerificationSignInFallback() {
  const user = useSelector((state: RootState) => state.user.profile?.id);
  return <Navigate to={user ? '/profile' : '/login'} replace />;
}
const ChangeEmailConfirmPage = lazy(() => import('./pages/ChangeEmailConfirmPage'));
const LegalIndexPage = lazy(() => import('./pages/legal/LegalIndexPage'));
const LegalArchivePage = lazy(() => import('./pages/legal/LegalArchivePage'));
const AccountDeletionPortalPage = lazy(() => import('./pages/account/AccountDeletionPortalPage'));
const HelpCenterPage = lazy(() => import('./pages/help/HelpCenterPage'));
const LegalDocumentPage = lazy(() => import('./pages/legal/LegalDocumentPage'));

const PRIMARY_LOADING_LABELS: Record<string, string> = {
  '/': 'Runway', '/runway': 'Runway', '/market': 'Market', '/bag': 'Bag',
  '/messages': 'Messages', '/size-charts': 'Size Charts', '/profile': 'Profile',
};

const AppRouteFallback: React.FC = () => {
  useHoldStudioReady();
  const { pathname } = useLocation();
  const isMobile = useSelector(selectIsMobile);
  const label = PRIMARY_LOADING_LABELS[pathname];
  if (isMobile && label) {
    const runway = label === 'Runway';
    return (
      <div role="status" aria-live="polite" aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`}
        data-primary-route-shell={label.toLowerCase().replace(/ /g, '-')}
        className={runway ? 'fixed inset-0 z-10 bg-black text-white' : 'min-h-[calc(100dvh-10rem)] bg-[color:var(--surface-primary)] px-4 py-5'}>
        {runway ? <div className="flex h-full flex-col items-center justify-center gap-3 pb-20">
          <h1 className="text-lg font-semibold">Runway</h1>
          <div className="h-3 w-20 rounded-full bg-white/15 motion-safe:animate-pulse" aria-hidden="true" />
          <p className="text-sm text-white/75">Loading designs…</p>
        </div> : <div className="mx-auto max-w-6xl space-y-4">
          <h1 className="text-xl font-semibold">{label}</h1>
          <div className="h-10 w-40 max-w-full rounded-full bg-gray-200 motion-safe:animate-pulse dark:bg-gray-800" aria-hidden="true" />
          <div className="grid grid-cols-2 gap-3" aria-hidden="true">
            {[0,1,2,3].map(index => <div key={index} className="h-44 rounded-xl bg-gray-200 motion-safe:animate-pulse dark:bg-gray-800" />)}
          </div>
        </div>}
      </div>
    );
  }
  return (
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
};

const noopStudioSelect = () => {};

const StudioProtected: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <StudioHandoffGate>
    <RequireBrand access="brand">{children}</RequireBrand>
  </StudioHandoffGate>
);

const withRouteFallback = (element: React.ReactNode, routeKey?: string) => (
  <Suspense key={routeKey} fallback={<AppRouteFallback />}>{element}</Suspense>
);

const withStudioContentFallback = (element: React.ReactNode) => (
  <Suspense fallback={<StudioLoadingScreen />}>{element}</Suspense>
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
  const dispatch = useDispatch<AppDispatch>();
  const closeBagFromLayer = React.useCallback(() => dispatch(closeCartDrawer()), [dispatch]);
  const bagOpen = useSelector(selectCartIsDrawerOpen);
  const wishlistOpen = useSelector(selectWishlistIsDrawerOpen);
  const location = useLocation();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';
  const { active: layerActive } = useProductLayerSecurityFence();

  useNotificationsBootstrap();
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
        <NavigationTrailRecorder />
        {/* Native app webview owns its own back behavior — guard browser only. */}
        {!isEmbeddedMobile ? <MobileExitGuard /> : null}
        {!isEmbeddedMobile ? (
          <Suspense fallback={null}>
            {location.pathname !== '/bag' && <DeferredOverlay open={bagOpen}><CartDrawer /></DeferredOverlay>}
            <DeferredOverlay open={wishlistOpen}><WishlistDrawer /></DeferredOverlay>
            <GlobalModalRouter />
          </Suspense>
        ) : null}
        <Suspense fallback={<AppRouteFallback />}>
          <div style={{ display: 'contents' }} inert={layerActive} aria-hidden={layerActive ? true : undefined}><Outlet /></div>
        </Suspense>
        {!isEmbeddedMobile && <Suspense fallback={null}><ProductLayerHost covered={bagOpen || wishlistOpen} bagOpen={bagOpen} onBagBack={closeBagFromLayer} /></Suspense>}
        <GenderPrompt deferred={layerActive} />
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

const accountSettingsRoutes = [
  { path: 'verification/applicant/:brandId', element: <RequireAuthenticated><InvitedIdentityCheck/></RequireAuthenticated> },
  { path: 'settings', element: <RequireAuthenticated><SettingsHome /></RequireAuthenticated> },
  { path: 'settings/collections', element: <RequireAuthenticated><CollectionsSettings /></RequireAuthenticated> },
  // The address the privacy policy gives for deleting an account.
  { path: 'settings/delete-account', element: <Navigate to="/settings?tab=account-security" replace /> },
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

function DesignRunwayRedirect() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const to = id ? buildRunwayDesignFocusHref(id, location.search, location.hash) : '/runway';
  return <Navigate to={to} state={location.state} replace />;
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: withRouteFallback(<ErrorPage />),
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: withRouteFallback(<Runway mode="designs" />, "runway") },
          { path: 'runway', element: withRouteFallback(<Runway mode="designs" />, "runway") },
          { path: 'market', element: withRouteFallback(<MarketHome />, "market") },
          { path: 'market-place', element: <Navigate to="/market" replace /> },
          { path: 'market/sections/:sectionKey', element: withRouteFallback(<MarketSectionPage />) },
          { path: 'search', element: withRouteFallback(<SearchResultsPage />) },
          { path: 'diagnostics', element: withRouteFallback(<DiagnosticsPage />) },
          { path: 'subscriptions', element: withRouteFallback(<SubscriptionBillingSettings />) },
          { path: 'history', element: withRouteFallback(<HistoryPlaceholder />) },
          { path: 'watch-later', element: withRouteFallback(<WatchLaterPlaceholder />) },
          { path: 'trending', element: withRouteFallback(<TrendingPlaceholder />) },
          { path: 'size-charts', element: withRouteFallback(<SizeChartsPage />, "size-charts") },
          { path: 'help', element: withRouteFallback(<HelpCenterPage />) },
          { path: 'help/verified-badge', element: <VerifiedBadgeMeaningPage /> },
          // The payment and copyright policies link to these addresses.
          { path: 'help/payments', element: withRouteFallback(<HelpCenterPage topic="payments" />) },
          { path: 'legal/copyright', element: <Navigate to="/copyright" replace /> },
          { path: 'legal', element: withRouteFallback(<LegalIndexPage />) },
          { path: 'legal/archive', element: withRouteFallback(<LegalArchivePage />) },
          { path: 'terms', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'privacy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'cookies', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'community-guidelines', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'seller-terms', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'buyer-policy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'payment-policy', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'copyright', element: withRouteFallback(<LegalDocumentPage />) },
          { path: 'account-deletion', element: withRouteFallback(<LegalDocumentPage />) },
          // Web deletion portal promised by the Account and Data Deletion Policy.
          { path: 'account/delete', element: withRouteFallback(<AccountDeletionPortalPage />) },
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
        element: <DesignRunwayRedirect />,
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
                {withStudioContentFallback(<StudioHome />)}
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
              <Suspense fallback={<Layout><AppRouteFallback /></Layout>}>
                <ProfileLayout />
              </Suspense>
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
        element: withRouteFallback(<BrandCanonicalPage />),
      },
      {
        path: '/verify-email',
        element: <EmailVerifyPage />,
      },
      {
        path: '/email/sign-in',
        element: <EmailVerificationSignInFallback />,
      },
      {
        path: '/email/verify',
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
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/email/reset', element: <ResetPasswordPage /> },
      {
        element: <GuestRoute />,
        children: [
          { path: '/signup', element: <SignupPage /> },
          { path: '/login', element: <LoginPage /> },
          { path: '/account-reactivation', element: <AccountReactivationRequestPage /> },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/bag', element: <Layout>{withRouteFallback(<BagPage />, "bag")}</Layout> },
          { path: '/checkout', element: <Layout>{withRouteFallback(<CheckoutPage />)}</Layout> },
          { path: '/bag/payment-return', element: <Layout><PaymentReturnPage /></Layout> },
          { path: '/bag/payment-history', element: <Layout><PaymentHistoryPage /></Layout> },
          { path: '/bag/confirmation', element: <Layout><OrderConfirmation /></Layout> },
          { path: '/orders', element: <Layout secondaryPageTitle="Orders"><MyOrders /></Layout> },
          { path: '/notifications', element: <Layout secondaryPageTitle="Notifications">{withRouteFallback(<NotificationsPage />)}</Layout> },
          { path: '/account/reviews', element: <Layout><MyReviewsPage /></Layout> },
          { path: '/messages', element: <Layout>{withRouteFallback(<MessagingManagementPage />, "messages")}</Layout> },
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
        path: '/store/essentials',
        element: <Navigate to="/studio/store/essentials" replace />,
      },
      {
        path: '/store/create',
        element: <Navigate to="/studio/store/setup" replace />,
      },
      {
        path: '/store/my',
        element: <Navigate to="/studio/store" replace />,
      },
      {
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
        path: '/admin/verify-email',
        element: <EmailVerifyPage adminBrowser />,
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
          { path: 'needs-attention', element: <RequireAdminPermission permission="DASHBOARD_READ">{withRouteFallback(<AdminNeedsAttentionPage />)}</RequireAdminPermission> },
          { path: 'custom-orders', element: <RequireAdminPermission permission="MODERATION_READ"><AdminCustomOrdersPage /></RequireAdminPermission> },
          { path: 'custom-orders/:orderId', element: <RequireAdminPermission permission="MODERATION_READ"><AdminCustomOrderDetailPage /></RequireAdminPermission> },
          { path: 'users', element: <RequireAdminPermission permission={['USERS_READ', 'BRANDS_READ', 'BRANDS_VERIFY']}><AdminUsersPage /></RequireAdminPermission> },
          { path: 'security/mfa-recovery', element: <RequireAdminPermission permission="USERS_MFA_RECOVER">{withRouteFallback(<AdminMfaRecoveryPage />)}</RequireAdminPermission> },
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
          { path: 'sponsored-placements', element: <RequireAdminPermission permission="sponsorship.read">{withRouteFallback(<AdminSponsoredPlacementsPage />)}</RequireAdminPermission> },
          { path: 'market-governance', element: <RequireAdminPermission permission="MARKET_GOVERNANCE_READ"><AdminMarketGovernancePage /></RequireAdminPermission> },
          { path: 'settings', element: <RequireAdminPermission superAdminOnly permission={['SYSTEM_SLA_READ', 'SYSTEM_FEATURE_FLAGS_WRITE', 'SYSTEM_SETTINGS_WRITE']}><AdminSettingsPage /></RequireAdminPermission> },
          { path: 'settings/sla', element: <RequireAdminPermission superAdminOnly permission={['SYSTEM_SLA_READ', 'SYSTEM_FEATURE_FLAGS_WRITE', 'SYSTEM_SETTINGS_WRITE']}><AdminSettingsPage /></RequireAdminPermission> },
        ],
      },
      {
        path: '*',
        element: withRouteFallback(<NotFound />),
      },
    ],
  },
]);

const HotRouteChunkPrefetch: React.FC = () => {
  useEffect(() => {
    let cancelled = false;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? '')) return;
    const routes = [
      loadSearchPage,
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
