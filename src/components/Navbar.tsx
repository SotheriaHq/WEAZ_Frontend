import { isSettingsRoute, settingsEntryState } from '@/lib/settingsNavigation';
import { useQuery } from '@tanstack/react-query';
import { brandApi } from '@/api/BrandApi';
import { verificationStatusLabel } from '@/components/studio/verification/verificationShared';
import { preloadSearchPage } from '@/lib/preloadSearch';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { headerSession } from './navigation/headerSession';
import { useSelector, useDispatch } from 'react-redux';
import { closeSidebar, selectIsMobile, toggleSidebar } from '../features/uiSlice';
import {
  openCartDrawer,
  closeCartDrawer,
  selectCartCombinedQuantity,
  selectCartIsDrawerOpen,
  fetchCart,
  fetchCustomBagCount,
} from '../features/cartSlice';
import {
  openWishlistDrawer,
  closeWishlistDrawer,
  fetchWishlist,
  selectWishlistTotal,
  selectWishlistIsDrawerOpen,
} from '../features/wishlistSlice';
import type { RootState, AppDispatch } from '../store';
import '../styles/scrollbar-hide.css';
import { useCommittedSearch } from '@/features/search/useCommittedSearch';
import SearchBarWithSuggestions from '@/components/search/SearchBarWithSuggestions';
import getProfileOrHomeUrl from '../lib/navigation';
import { useEffect, useState } from 'react';
import { useSyncedThemePreference } from '@/hooks/useSyncedThemePreference';
import React from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { toInternalPath } from '@/utils/internalPath';
import { toast } from 'sonner';
import ImageWithFallback from './ImageWithFallback';
import FrostedButton from './ui/FrostedButton';
import { generateUserUid } from '@/utils/userUid';
import { resolveProfileImageSource } from '@/utils/profileImage';
import BrandWordmark from '@/components/brand/BrandWordmark';
import { PRODUCT_NAME } from '@/brand/identity';
import { getActiveBrandMembership, hasActiveBrandMembership, resolveAccountDisplayName } from '@/lib/brandAccess';
import { useStoreSetupStatus } from '@/hooks/useStoreSetupStatus';
import { DeferredOverlay } from '@/components/ui/DeferredOverlay';
const NotificationsDropdown = React.lazy(() => import('@/components/notifications/NotificationsDropdown'));
import NotificationUnreadGlyph, { NotificationAvatarBadge, NotificationCountSlot, notificationUnreadLabel } from '@/components/navigation/NotificationUnreadGlyph';
import CountBadge from '@/components/navigation/CountBadge';
import { StudioCustomerSearch, type StudioCustomerSearchProps } from '@/components/studio/StudioCustomerSearch';
import StudioQuickMenuItems from '@/components/studio/StudioQuickMenuItems';
import LazyEntityQrModal from '@/components/qr/LazyEntityQrModal';
import { buildStorefrontUrl } from '@/utils/publicLinks';
import { useImmersiveNavHidden } from '@/components/navigation/navbarChrome';
import { MY_BAG_LABEL } from '@/constants/bagging';
import { AruIcon, AruIconGlyph } from '@/components/icons/AruIcon';
import { dashboardIconDef } from '@/components/icons/definitions/dashboard';
import { meIconDef } from '@/components/icons/definitions/me';
import { settingsIconDef } from '@/components/icons/definitions/settings';
import { ordersIconDef } from '@/components/icons/definitions/orders';
import { reviewsIconDef } from '@/components/icons/definitions/reviews';
import { menuIconDef } from '@/components/icons/definitions/menu';
import { searchIconDef } from '@/components/icons/definitions/search';
import { bagIconDef } from '@/components/icons/definitions/bag';
import {
  Dropdown as SharedDropdown,
  DropdownDivider,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from '@/components/ui/Dropdown';

interface NavbarProps {
  minimal?: boolean;
  immersive?: boolean;
  secondaryPageTitle?: string;
  secondaryPageLogo?: boolean;
  collapseNotificationsIntoProfile?: boolean;
  profileMenuContext?: 'default' | 'studio';
  studioHeaderActions?: React.ReactNode;
  studioCustomerHeader?: { title: string; search: StudioCustomerSearchProps; settingsHref?: string };
}

const THEME_MENU_OPTIONS = [
  { value: 'light' as const, label: 'Light', icon: '☀️' },
  { value: 'dark' as const, label: 'Dark', icon: '🌙' },
  { value: 'system' as const, label: 'System', icon: '💻' },
];

// Only known public browsing routes are eligible. Do not carry a reset,
// confirmation, invite or other account-action URL into login history.
const GUEST_BROWSING_ROUTES = [
  '/runway', '/market', '/market/sections/:sectionKey', '/search',
  '/designs/:id', '/products/:id', '/p/:slug', '/collections/:id',
  '/profile/:id', '/u/:username', '/brand/:slug', '/store/:brandId',
];

// React Router ranks literal routes above dynamic IDs. These real App route
// entries must never be mistaken for public designs/products/stores/profiles.
const GUEST_BROWSING_EXCLUDED_ROUTES = [
  '/designs/create', '/products/create', '/collections/create', '/brand/reviews',
  '/store/payouts', '/store/essentials', '/store/create', '/store/my', '/store/dashboard',
  '/profile/settings', '/profile/collections', '/profile/success',
];

function guestSignInState({ pathname, search, hash }: Pick<ReturnType<typeof useLocation>, 'pathname' | 'search' | 'hash'>) {
  const current = `${pathname}${search}${hash}`;
  if (toInternalPath(current) !== current) return undefined;
  // The router decodes path segments before matching. Match that behavior for
  // encoded literal aliases, without admitting encoded path separators.
  let routePath: string;
  try {
    const segments = pathname.split('/').map((part) => decodeURIComponent(part));
    if (segments.some((part) => part.includes('/') || part.includes('\\'))) return undefined;
    routePath = segments.join('/');
  } catch {
    return undefined;
  }
  const matches = (path: string) => matchPath({ path, end: true, caseSensitive: false }, routePath);
  if (GUEST_BROWSING_EXCLUDED_ROUTES.some(matches) || !GUEST_BROWSING_ROUTES.some(matches)) return undefined;
  // The existing Login and GuestRoute handlers both understand this state.
  // Keep the original query/fragment out of the login URL itself.
  return { from: { pathname, search, hash } };
}

export const Navbar: React.FC<NavbarProps> = ({ minimal = false, immersive = false, secondaryPageTitle, secondaryPageLogo = false, collapseNotificationsIntoProfile = false, profileMenuContext = 'default', studioCustomerHeader, studioHeaderActions }) => {
  const { logout, loading: sessionLoading, restoring: sessionRestoring, sessionUnconfirmed, retrySession } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLanguageDropdown, setShowLanguageDropdown] = useState(false);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showStoreQr, setShowStoreQr] = useState(false);
  const navHidden = useImmersiveNavHidden();
  const notificationsButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const { themePreference, setThemePreference } = useSyncedThemePreference();
  const { setLanguage, translate } = useLanguage();
  const { profile: userProfile, isAuthenticated } = useSelector((state: RootState) => state.user);
  const isSidebarOpen = useSelector((state: RootState) => state.ui.isSidebarOpen);
  const { unreadCount } = useSelector((state: RootState) => state.notifications);
  const cartQuantity = useSelector(selectCartCombinedQuantity);
  const isCartOpen = useSelector(selectCartIsDrawerOpen);
  const wishlistTotal = useSelector(selectWishlistTotal);
  const isWishlistOpen = useSelector(selectWishlistIsDrawerOpen);
  const user = isAuthenticated ? userProfile : null;
  // A returning person whose sign-in is still being confirmed is neither a guest
  // nor signed in yet, so the header shows neither one's buttons.
  const session = headerSession({ hasUser: Boolean(user), loading: sessionLoading, restoring: sessionRestoring, sessionUnconfirmed });
  const sessionPending = session === 'checking' || session === 'unconfirmed';
  const userAvatar = React.useMemo(
    () => resolveProfileImageSource(user),
    [user],
  );
  const storeSetupComplete = useStoreSetupStatus();
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const location = useLocation();
  const isSearchRoute = location.pathname === '/search';
  const isNotificationsPage = location.pathname === '/notifications';
  const isSettingsPage = isSettingsRoute(location.pathname);
  const isMarketHome = location.pathname === '/market';
  const compactStoreHeader = profileMenuContext === 'studio' && (location.pathname === '/studio/store' || (location.pathname === '/studio' && ['store','shop','products'].includes(new URLSearchParams(location.search).get('tab') ?? '')));
  const storeBrandName = getActiveBrandMembership(user)?.brandName || user?.brandFullName || resolveAccountDisplayName(user) || 'Store';
  const { data: storeVerification } = useQuery({
    queryKey: ['store', 'management', 'verification', user?.id ?? 'anon'],
    queryFn: ({ signal }) => brandApi.getVerificationStatus(user!.id, { signal, force: true }),
    enabled: false,
  });
  const storeVerificationStatus = storeVerification?.verificationStatus;
  const storeVerificationLabel = storeVerificationStatus ? `Verification: ${verificationStatusLabel(storeVerificationStatus)}` : 'View verification';
  const committedSearch = useCommittedSearch();
  const isMobileViewport = useSelector(selectIsMobile);
  const isStudioProfileMenu = profileMenuContext === 'studio';
  const hideStandaloneNotifications = isSettingsPage || (collapseNotificationsIntoProfile && isMobileViewport) || isStudioProfileMenu;
  const notificationsInProfile = hideStandaloneNotifications || Boolean(secondaryPageTitle) || compactStoreHeader;

  const goToNotifications = React.useCallback(() => {
    if (location.pathname === '/notifications') return;
    navigate('/notifications', {
      state: {
        notificationsReturnTo:
          location.key === 'default'
            ? null
            : `${location.pathname}${location.search}${location.hash}`,
      },
    });
  }, [location.hash, location.key, location.pathname, location.search, navigate]);
  const userUid = user ? generateUserUid(user.id, user.firstName) : null;
  const accountDisplayName = resolveAccountDisplayName(user);

  const isAdmin = user?.role === 'SuperAdmin' || user?.role === 'Admin';
  const hasBrandAccess = hasActiveBrandMembership(user);

  React.useEffect(() => {
    if (isAuthenticated && !isAdmin && !hasBrandAccess) {
      dispatch(fetchCart());
      dispatch(fetchCustomBagCount());
      dispatch(fetchWishlist({ page: 1, limit: 200 }));
    }
  }, [dispatch, isAuthenticated, isAdmin, hasBrandAccess]);


  useEffect(() => {
    if (!user) {
      setShowProfileMenu(false);
      setShowLanguageDropdown(false);
    }
  }, [user]);

  useEffect(() => {
    if (!showProfileMenu) {
      setShowLanguageDropdown(false);
    }
  }, [showProfileMenu]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleHelpComingSoon = () => {
    navigate('/help');
  };
  const profileHomeRoute = user ? getProfileOrHomeUrl(user) : '/profile';
  const savedRoute = hasBrandAccess ? '/profile?tab=Content' : profileHomeRoute;
  const showStudioMenuEntry =
    !isStudioProfileMenu && hasBrandAccess && storeSetupComplete === true;

  const renderProfileMenu = () => {
    if (!user) return null;

    return (
      <SharedDropdown
        open={showProfileMenu}
        onOpenChange={(nextOpen) => {
          setShowProfileMenu(nextOpen);
          if (!nextOpen) {
            setShowLanguageDropdown(false);
          }
        }}
        placement="bottom-end"
        offset={1}
        className="relative"
      >
          <DropdownTrigger
            type="button"
            className={`relative flex h-10 w-10 !border-0 !bg-transparent !p-0 items-center justify-center overflow-visible rounded-xl !shadow-none !ring-0 transition-colors hover:!ring-0 focus:!ring-0 focus-visible:!ring-0`}
            aria-label={notificationsInProfile && unreadCount > 0 ? `Profile menu, ${unreadCount} unread notifications` : "Profile menu"}
          >
            <span className="block h-10 w-10 shrink-0 overflow-hidden rounded-xl">
              <ImageWithFallback
                src={userAvatar.src}
                fileId={userAvatar.fileId}
                alt={accountDisplayName}
                fallbackName={accountDisplayName}
                fit="cover"
                className="h-full w-full object-cover"
                containerClassName="h-full w-full"
                rounded="xl"
                keepPreviousOnReload
                waitForDecode
                fallbackWhileLoading
              />
            </span>
            {notificationsInProfile && <NotificationAvatarBadge count={unreadCount} />}
        </DropdownTrigger>

        <DropdownMenu
          maxHeight="min(80dvh, 30rem)"
          className={`${compactStoreHeader ? "w-[min(clamp(180px,46vw,196px),calc(100vw-1rem))] lg:w-[19rem]" : "w-[min(17rem,calc(100vw-1rem))] sm:w-[19rem]"} !ring-0 outline-none`}
        >
          <div className="flex items-center gap-3 px-3.5 pb-3 pt-3.5">
            <div className="h-14 w-14 overflow-hidden rounded-xl border border-theme">
              <ImageWithFallback
                src={userAvatar.src}
                fileId={userAvatar.fileId}
                alt={accountDisplayName}
                fallbackName={accountDisplayName}
                fit="cover"
                className="h-full w-full object-cover"
                containerClassName="h-full w-full"
                rounded="xl"
                keepPreviousOnReload
                waitForDecode
                fallbackWhileLoading
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere] text-base font-semibold text-[color:var(--text-primary)]">
                  {accountDisplayName}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void navigator.clipboard.writeText(user.email);
                  toast.success('Email copied to clipboard!');
                }}
                title="Tap to copy email"
                className="mt-0.5 flex w-full items-center gap-1 overflow-visible text-left text-[11px] font-semibold leading-4 text-[color:var(--text-primary)] transition-colors hover:text-purple-600"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{user.email}</span>
                <span aria-hidden="true" className="shrink-0">📋</span>
              </button>
              {userUid && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void navigator.clipboard.writeText(userUid);
                    toast.success('UID copied to clipboard!');
                  }}
                  title="Tap to copy UID"
                  className="flex w-full items-center gap-1 overflow-visible whitespace-nowrap text-left text-[11px] font-semibold leading-4 text-[color:var(--text-primary)] transition-colors hover:text-purple-600"
                >
                  <span>UID: <span className="font-mono">{userUid}</span></span>
                  <span aria-hidden="true" className="shrink-0">📋</span>
                </button>
              )}
              <div className="mt-2 flex items-center gap-1 rounded-xl surface-control p-1">
                {THEME_MENU_OPTIONS.map((option) => {
                  const active = themePreference === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void setThemePreference(option.value);
                      }}
                      className={`inline-flex h-7 flex-1 items-center justify-center rounded-lg text-sm transition-colors ${
                        active
                          ? 'surface-card shadow-sm'
                          : 'surface-interactive-hover'
                      }`}
                      aria-label={`Use ${option.label.toLowerCase()} theme`}
                      aria-pressed={active}
                      title={`${option.label} theme`}
                    >
                      <span aria-hidden="true">{option.icon}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <DropdownDivider />

          {isStudioProfileMenu && hasBrandAccess ? (
            <StudioQuickMenuItems
              onClose={() => setShowProfileMenu(false)}
              onOpenStoreQr={() => setShowStoreQr(true)}
              hideGlobalSearch={Boolean(studioCustomerHeader)}
            />
          ) : null}

          {studioCustomerHeader?.settingsHref ? <DropdownItem leftIcon="⚙️" onClick={() => {
            navigate(studioCustomerHeader.settingsHref!);
            setShowProfileMenu(false);
          }}>Customer settings</DropdownItem> : null}

          {showStudioMenuEntry ? (
            <DropdownItem
              leftIcon={<AruIconGlyph def={dashboardIconDef} size={18} />}
              onClick={() => {
                navigate('/studio');
                setShowProfileMenu(false);
              }}
            >
              Studio
            </DropdownItem>
          ) : null}

          <DropdownItem
            leftIcon="🔔"
            aria-label={notificationUnreadLabel("Notifications", unreadCount)}
            onClick={() => {
              goToNotifications();
              setShowProfileMenu(false);
            }}
          >
            <span className="inline-flex flex-wrap items-center gap-1">
              Notifications <NotificationCountSlot count={unreadCount} />
            </span>
          </DropdownItem>

          <DropdownItem
            leftIcon={<AruIconGlyph def={meIconDef} size={18} />}
            onClick={() => {
              navigate(profileHomeRoute);
              setShowProfileMenu(false);
            }}
          >
            {translate('profile')}
          </DropdownItem>

          <DropdownItem
            leftIcon={<AruIconGlyph def={settingsIconDef} size={18} />}
            onClick={() => {
              if (!isSettingsPage) {
                navigate('/settings', { state: settingsEntryState(`${location.pathname}${location.search}${location.hash}`) });
              }
              setShowProfileMenu(false);
            }}
          >
            Settings
          </DropdownItem>


          {!isStudioProfileMenu ? (
            <>
              <DropdownItem
                leftIcon="🌍"
                rightIcon={<span aria-hidden="true" className={`transition-transform duration-200 ${showLanguageDropdown ? 'rotate-180' : ''}`}>⌄</span>}
                onClick={() => {
                  setShowLanguageDropdown((prev) => !prev);
                }}
              >
                {translate('language')}
              </DropdownItem>

              {showLanguageDropdown ? (
                <div className="space-y-1 px-1 pt-1">
                  <button onClick={() => { setLanguage('en'); setShowProfileMenu(false); }} className="w-full rounded-xl px-4 py-2 text-left text-sm text-[color:var(--text-primary)] surface-interactive-hover">English</button>
                  <button onClick={() => { setLanguage('zh'); setShowProfileMenu(false); }} className="w-full rounded-xl px-4 py-2 text-left text-sm text-[color:var(--text-primary)] surface-interactive-hover">Chinese</button>
                  <button onClick={() => { setLanguage('ar'); setShowProfileMenu(false); }} className="w-full rounded-xl px-4 py-2 text-left text-sm text-[color:var(--text-primary)] surface-interactive-hover">Arabic</button>
                  <button onClick={() => { setLanguage('hi'); setShowProfileMenu(false); }} className="w-full rounded-xl px-4 py-2 text-left text-sm text-[color:var(--text-primary)] surface-interactive-hover">Hindi</button>
                </div>
              ) : null}
            </>
          ) : null}

          <DropdownItem
            leftIcon="🆘"
            onClick={() => {
              handleHelpComingSoon();
              setShowProfileMenu(false);
            }}
          >
            Help
          </DropdownItem>

          <DropdownDivider />

          {!hasBrandAccess && !isStudioProfileMenu ? (
            <DropdownItem
              leftIcon={<AruIconGlyph def={ordersIconDef} size={18} />}
              onClick={() => {
                navigate('/profile?tab=orders');
                setShowProfileMenu(false);
              }}
            >
              My Orders
            </DropdownItem>
          ) : null}

          <DropdownItem
            leftIcon={<AruIconGlyph def={reviewsIconDef} size={18} />}
            onClick={() => {
              navigate('/account/reviews');
              setShowProfileMenu(false);
            }}
          >
            My Reviews
          </DropdownItem>

          {!isStudioProfileMenu ? (
            <DropdownItem
              leftIcon="🤍"
              onClick={() => {
                navigate(savedRoute);
                setShowProfileMenu(false);
              }}
            >
              Saved
            </DropdownItem>
          ) : null}

          <DropdownDivider />

          <DropdownItem
            leftIcon="↩️"
            tone="danger"
            onClick={() => {
              logout();
              setShowProfileMenu(false);
              navigate('/', { replace: true });
            }}
          >
            {translate('signOut')}
          </DropdownItem>
        </DropdownMenu>
      </SharedDropdown>
    );
  };

  return (
    <nav
      className={`top-0 left-0 z-layer-nav w-full px-4 ${compactStoreHeader ? "sticky min-h-16 lg:fixed lg:h-16" : "fixed h-16"} transition-all duration-200 ease-out sm:px-5 ${
        immersive && navHidden ? '-translate-y-full pointer-events-none' : 'translate-y-0'
      } ${
        immersive
          ? 'border-b-0 bg-transparent'
          : minimal
            ? 'border-b border-transparent bg-transparent'
            : isScrolled
              ? `wiez-nav-surface${isStudioProfileMenu ? ' wiez-studio-nav-surface' : ''}`
              : 'wiez-nav-surface-top'
      }`}
    >
      {/* Readability scrim: over edge-filled media the bar has no surface of
          its own, so the controls need this to stay legible. Extends past the
          bar's own height so it fades out rather than ending on a hard edge. */}
      {immersive ? (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 via-black/35 to-transparent"
          aria-hidden
        />
      ) : null}

      <div className={`relative flex min-h-16 h-full items-center justify-between ${isSettingsPage ? "gap-1.5" : studioCustomerHeader ? "gap-1 sm:gap-4" : (compactStoreHeader || secondaryPageTitle) ? "gap-1 sm:gap-2 lg:gap-4" : "gap-4"} ${immersive ? 'text-white [&_.text-theme]:text-white [&_.text-theme-secondary]:text-white/80' : ''}`}>
        <div className={compactStoreHeader || secondaryPageTitle ? "flex min-w-0 flex-1 items-center lg:flex-none" : "flex shrink-0 items-center"}>
          {!minimal ? (
            <button
              type="button"
              onClick={() => dispatch(toggleSidebar())}
              className="mr-1 inline-flex h-10 w-10 items-center justify-center rounded-xl surface-interactive-hover focus-visible:outline-none active:bg-[color:var(--surface-muted)]"
              aria-label="Toggle sidebar"
              aria-expanded={isSidebarOpen}
            >
              <AruIconGlyph def={menuIconDef} size={20} active={isSidebarOpen} />
            </button>
          ) : null}

          {isSettingsPage ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <BrandWordmark logoSize={26} className="hidden sm:inline-flex" />
              <BrandWordmark logoSize={26} showName={false} className="sm:hidden" />
              <span className="font-extrabold text-theme sm:text-xl">Settings</span>
            </div>
          ) : studioCustomerHeader ? (
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" aria-label="ARU home" onClick={() => { dispatch(closeSidebar()); navigate('/'); }} className="shrink-0">
                <BrandWordmark logoSize={30} showName={false}/>
              </button>
              <h1 className="whitespace-nowrap text-base font-extrabold text-theme sm:text-xl">{studioCustomerHeader.title}</h1>
            </div>
          ) : secondaryPageTitle ? (
            <div className="flex min-w-0 items-center gap-2">
              {secondaryPageLogo ? (
                <button
                  type="button"
                  aria-label={`${PRODUCT_NAME} home`}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2"
                  onClick={() => { dispatch(closeSidebar()); navigate('/'); }}
                >
                  <BrandWordmark logoSize={27} showName={false} />
                </button>
              ) : null}
              <span aria-hidden={secondaryPageLogo || undefined} className="min-w-0 break-words text-base font-extrabold leading-tight text-theme sm:text-xl">{secondaryPageTitle}</span>
            </div>
          ) : isMarketHome ? (
            <h1 className="whitespace-nowrap text-lg font-extrabold text-theme sm:text-xl">Market</h1>
          ) : compactStoreHeader ? (
            <>
              <div className="flex min-w-0 flex-1 items-center gap-1 lg:hidden">
                <span className="min-w-0 py-1 text-sm font-bold leading-tight [overflow-wrap:anywhere] text-theme sm:text-base">{storeBrandName}</span>
                <button type="button" onClick={() => navigate('/studio/verification')} aria-label={storeVerificationLabel} title={storeVerificationLabel}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-purple-700 focus-visible:outline focus-visible:outline-2 dark:text-purple-300">
                  <AruIcon name="verification-seal" size={17} active={storeVerificationStatus === 'APPROVED'} />
                </button>
              </div>
              {!isSidebarOpen ? <button type="button" onClick={() => navigate('/')} className="hidden lg:block" aria-label="ARU home"><BrandWordmark logoSize={32} /></button> : null}
            </>
          ) : !isSidebarOpen && (
            <div
              className="flex cursor-pointer items-center"
              onClick={() => {
                dispatch(closeSidebar());
                navigate('/');
              }}
            >
              <BrandWordmark
                logoSize={32}
                
              />
              <span className="sr-only">{PRODUCT_NAME}</span>
            </div>
          )}
        </div>

        {!minimal && !isNotificationsPage && !studioCustomerHeader && !isSettingsPage ? (
          <div className={`hidden flex-1 justify-center px-6 ${isStudioProfileMenu ? 'xl:flex' : 'sm:flex'}`}>
            <div className="flex w-full items-center gap-2">
              <SearchBarWithSuggestions
                placeholder={translate('searchPlaceholder') || 'Search products, brands, styles...'}
                className="!flex-1"
                initialValue={isSearchRoute ? committedSearch.query : undefined}
                onSubmitQuery={isSearchRoute ? committedSearch.submitQuery : undefined}
                onClearQuery={isSearchRoute ? committedSearch.clearQuery : undefined}
              />
            </div>
          </div>
        ) : null}

        <div className={`flex shrink-0 items-center justify-end ${studioCustomerHeader || studioHeaderActions ? "gap-1 sm:gap-2" : `space-x-2 sm:space-x-3 ${compactStoreHeader || secondaryPageTitle ? "" : "min-w-[100px]"}`}`}>
          {/* Not on the search screen itself: a control whose only job is to
              take you where you already are is a dead tap target, and it sat
              directly above the page's own search field. */}
          {studioHeaderActions}
          {studioCustomerHeader ? <StudioCustomerSearch {...studioCustomerHeader.search}/> : null}
          {!minimal && !isSearchRoute && !isStudioProfileMenu && !isNotificationsPage && !isSettingsPage ? (
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl surface-interactive-hover focus-visible:outline-none active:bg-[color:var(--surface-muted)] sm:hidden"
              aria-label="Open search"
              onClick={() => navigate(isMarketHome ? '/search?type=product' : '/search')}
              onPointerDown={preloadSearchPage}
              onPointerEnter={preloadSearchPage}
              onFocus={preloadSearchPage}
            >
              <span aria-hidden="true" className="inline-flex items-center text-theme-secondary">
                <AruIconGlyph def={searchIconDef} size={19} />
              </span>
            </button>
          ) : null}

          {/* Brands sell; they do not shop. Wishlist and Bag are buyer state, and
              leaving them here gave a seller a route into their own checkout and
              from there into the buyer orders view — which is not their orders. */}
          {user && !isAdmin && !hasBrandAccess && !isSettingsPage ? (
            <button
              type="button"
              onClick={() => dispatch(isWishlistOpen ? closeWishlistDrawer() : openWishlistDrawer())}
              className="relative hidden h-10 w-10 items-center justify-center rounded-xl text-xl surface-interactive-hover focus-visible:outline-none active:bg-[color:var(--surface-muted)] sm:flex"
              aria-label="Wishlist"
            >
              <span aria-hidden="true" className="text-xl">🤍</span>
              <CountBadge count={wishlistTotal} />
            </button>
          ) : null}

          {!isAdmin && !hasBrandAccess && !sessionPending && !isMobileViewport && !isSettingsPage ? (
            <button
              type="button"
              onClick={() => {if (location.pathname !== '/bag') dispatch(isCartOpen ? closeCartDrawer() : openCartDrawer());}}
              className="relative hidden h-10 w-10 items-center justify-center rounded-xl text-xl surface-interactive-hover focus-visible:outline-none active:bg-[color:var(--surface-muted)] sm:flex"
              aria-label={MY_BAG_LABEL}
              aria-current={location.pathname === '/bag' ? 'page' : undefined}
            >
              <span aria-hidden="true" className="inline-flex items-center">
                <AruIconGlyph def={bagIconDef} size={20} active={isCartOpen || location.pathname === '/bag'} />
              </span>
              {cartQuantity > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-xs font-bold text-[color:var(--brand-primary)]">
                  {cartQuantity > 99 ? '99+' : cartQuantity}
                </span>
              ) : null}
            </button>
          ) : null}

          {user && !secondaryPageTitle && !hideStandaloneNotifications && !compactStoreHeader ? (
            <div className="relative">
              <button
                ref={notificationsButtonRef}
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  setShowLanguageDropdown(false);
                  if (isMobileViewport) {
                    goToNotifications();
                    return;
                  }
                  setShowNotificationsDropdown((value) => !value);
                }}
                className="relative flex h-10 w-[54px] shrink-0 items-center justify-center rounded-xl text-xl surface-interactive-hover focus-visible:outline-none active:bg-[color:var(--surface-muted)]"
                aria-label={
                  unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
                }
                aria-expanded={isMobileViewport ? undefined : showNotificationsDropdown}
              >
                <NotificationUnreadGlyph count={unreadCount} />
              </button>
              {isMobileViewport ? null : (
                <DeferredOverlay open={showNotificationsDropdown}>
                  <NotificationsDropdown
                    open={showNotificationsDropdown}
                    onClose={() => setShowNotificationsDropdown(false)}
                    anchorRef={notificationsButtonRef}
                  />
                </DeferredOverlay>
              )}
            </div>
          ) : null}

          {sessionPending ? (
            session === 'unconfirmed' ? (
              <button type="button" onClick={retrySession} className="btn-tight-xs hidden h-10 flex-none items-center rounded-xl px-3 text-sm text-theme-secondary surface-interactive-hover sm:flex">
                Reconnect
              </button>
            ) : (
              <span role="status" aria-label="Checking your sign-in" className="hidden h-10 w-10 flex-none rounded-full bg-[color:var(--surface-muted)] sm:block" />
            )
          ) : null}

          {session === 'guest' ? (
            <FrostedButton variant="outline" className="btn-frost-outline btn-tight-xs hidden flex-none sm:flex" onClick={() => navigate('/login', { state: guestSignInState(location) })}>
              Sign In
            </FrostedButton>
          ) : null}

          {(location.pathname === '/' || location.pathname.replace(/\/$/, '') === '/runway') && !isMobileViewport ? <button type="button"
            className="shrink-0 whitespace-nowrap rounded-full border border-theme px-3 py-1.5 text-xs font-semibold"
            onClick={() => {
              const params = new URLSearchParams(location.search);
              if (params.get('runwayView') === 'gallery') params.delete('runwayView'); else params.set('runwayView','gallery');
              navigate({pathname: location.pathname, search: params.toString(), hash: location.hash}, {state: location.state});
            }}>{new URLSearchParams(location.search).get('runwayView') === 'gallery' ? 'Stage view' : 'Gallery view'}</button> : null}
          {isSettingsPage ? <div id="settings-navbar-controls" className="flex shrink-0 items-center" /> : null}
          {user ? renderProfileMenu() : null}
        </div>
      </div>
      {isStudioProfileMenu && user && showStoreQr ? (
        <LazyEntityQrModal
          open={showStoreQr}
          onClose={() => setShowStoreQr(false)}
          title="Storefront QR Code"
          subtitle="Scan to open this storefront."
          url={buildStorefrontUrl({ ownerId: user.id, slug: user.username, username: user.username })}
          downloadFileName="storefront-qr.png"
          logoUrl={userAvatar.src}
          logoFileId={userAvatar.fileId}
          username={user.username}
        />
      ) : null}
    </nav>
  );
};
