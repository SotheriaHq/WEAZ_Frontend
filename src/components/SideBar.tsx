import { useFocusTrap } from '@/hooks/useFocusTrap';
import { isOwnProfilePath } from '@/lib/navigation';
import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { closeSidebar, toggleSidebar, MOBILE_BREAKPOINT } from '../features/uiSlice';
import { useStoreSetupStatus } from '@/hooks/useStoreSetupStatus';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import BrandWordmark from '@/components/brand/BrandWordmark';
import NotificationUnreadGlyph from '@/components/navigation/NotificationUnreadGlyph';
import IslandBottomNav, { ISLAND_BOTTOM_NAV_BREAKPOINT_PX } from '@/components/navigation/IslandBottomNav';
import { useMessagingUnreadCount } from '@/hooks/useMessagingUnreadCount';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { runwayIconDef } from '@/components/icons/definitions/runway';
import { marketIconDef } from '@/components/icons/definitions/market';
import { bagIconDef } from '@/components/icons/definitions/bag';
import { selectCartCombinedQuantity } from '@/features/cartSlice';
import { commentsChatIconDef } from '@/components/icons/definitions/comments-chat';
import { chartsIconDef } from '@/components/icons/definitions/charts';
import { analyticsIconDef } from '@/components/icons/definitions/analytics';
import { protectionIconDef } from '@/components/icons/definitions/protection';
import { meIconDef } from '@/components/icons/definitions/me';
import { settingsIconDef } from '@/components/icons/definitions/settings';
import { menuIconDef } from '@/components/icons/definitions/menu';
import type { AruIconDefinition } from '@/components/icons/aruIconTypes';

interface SidebarLinkProps {
  emoji: React.ReactNode;
  iconDef?: AruIconDefinition;
  label: string;
  active?: boolean;
  onClick?: () => void;
  isRail?: boolean;
  disabled?: boolean;
  badge?: number;
  notificationCount?: number;
}

const formatBadge = (count: number) => (count > 99 ? '99+' : String(count));

interface SidebarProps {
  overlayOnly?: boolean;
  settingsOverlay?: boolean;
}

const SidebarLink: React.FC<SidebarLinkProps> = ({
  emoji,
  iconDef,
  label,
  active = false,
  onClick,
  isRail = false,
  disabled = false,
  badge = 0,
  notificationCount,
}) => {
  const isSelected = active && !disabled;
  const showBadge = badge > 0 && !disabled;
  const notificationsLabel = notificationCount === undefined
    ? undefined
    : notificationCount > 0 ? `${label}, ${notificationCount} unread` : label;
  const glyph = notificationCount !== undefined ? <NotificationUnreadGlyph count={notificationCount} /> : iconDef ? <AruIconGlyph def={iconDef} size={20} active={isSelected} /> : emoji;

  if (isRail) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={disabled ? undefined : onClick}
        className={`w-full py-3 flex flex-col items-center justify-center gap-1 rounded-lg transition-colors ${
          disabled
            ? 'cursor-not-allowed opacity-50'
            : isSelected
            ? 'wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-brand-soft aru-selected'
            : 'hover:bg-white/[0.28] dark:hover:bg-white/[0.06]'
        }`}
        aria-label={notificationsLabel}
        title={
          disabled
            ? `${label} (locked until store setup is complete)`
            : showBadge
              ? `${label} (${badge} unread)`
              : label
        }
      >
        <span className="relative inline-flex items-center justify-center text-xl leading-none">
          {glyph}
          {showBadge && (
            <span
              aria-hidden="true"
              className="absolute -right-2.5 -top-1 min-w-[16px] rounded-full bg-fuchsia-600 px-1 text-[9px] font-bold leading-4 text-white"
            >
              {formatBadge(badge)}
            </span>
          )}
        </span>
        <span
          className={`text-[10px] ${notificationCount === undefined ? "truncate" : "break-words"} w-full text-center ${
            disabled
              ? 'text-gray-500 dark:text-gray-500'
              : isSelected
                ? 'text-primary font-medium'
                : 'text-gray-600 dark:text-gray-400'
          }`}
        >
          {label}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all duration-200 ${
        disabled
          ? 'cursor-not-allowed opacity-50'
          : isSelected
          ? 'wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-brand-soft aru-selected font-semibold'
          : 'text-gray-700 dark:text-gray-300 hover:bg-white/[0.28] dark:hover:bg-white/5'
      }`}
      aria-label={notificationsLabel}
      title={disabled ? `${label} (locked until store setup is complete)` : isRail ? label : undefined}
    >
      <span className={`inline-flex ${notificationCount === undefined ? 'w-6' : 'min-w-6'} shrink-0 items-center justify-center text-center text-xl`}>{glyph}</span>
      <span className={`flex-1 min-w-0 ${notificationCount === undefined ? "truncate" : "break-words"} text-[17px] font-medium`}>{label}</span>
      {showBadge && (
        <span className="ml-auto min-w-[20px] rounded-full bg-fuchsia-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
          {formatBadge(badge)}
        </span>
      )}
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({ overlayOnly = false, settingsOverlay = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();

  const { isSidebarOpen, viewportWidth } = useSelector((state: RootState) => state.ui);
  const { profile: user } = useSelector((state: RootState) => state.user);

  const liveViewportWidth =
    typeof window !== 'undefined' && Number.isFinite(window.innerWidth)
      ? window.innerWidth
      : viewportWidth;
  // Messages uses the same tablet breakpoint as its single-pane thread
  // layout. Keep the shell margin and rail decision on the same viewport
  // state so the fixed thread cannot run underneath a desktop rail.
  const isMobile = location.pathname === '/messages'
    ? viewportWidth < ISLAND_BOTTOM_NAV_BREAKPOINT_PX
    : liveViewportWidth < MOBILE_BREAKPOINT;
  const isProfileRoute = isOwnProfilePath(location.pathname, user?.id);
  const isAdminConsoleUser = user?.role === 'SuperAdmin' || user?.role === 'Admin';
  const storeSetupComplete = useStoreSetupStatus();
  const { unreadCount: unreadMessages } = useMessagingUnreadCount();
  const bagQuantity = useSelector(selectCartCombinedQuantity);
  const notificationsUnread = useSelector(
    (state: RootState) => state.notifications.unreadCount,
  );

  const settingsPanelRef = React.useRef<HTMLDivElement>(null);
  // The open menu is a modal drawer at every width it appears: keep focus
  // inside it, close on Escape and return focus to the menu button.
  useFocusTrap({ active: isSidebarOpen, containerRef: settingsPanelRef, onEscape: () => dispatch(closeSidebar()), preventFocusScroll: true });

  if (overlayOnly && !isSidebarOpen) {
    return null;
  }

  const handleLinkClick = (path: string) => {
    navigate(path);
    if (isSidebarOpen) dispatch(closeSidebar());
  };

  const hasBrandAccess = hasActiveBrandMembership(user);
  const isBrandWithIncompleteSetup = hasBrandAccess && storeSetupComplete === false;
  const studioFeaturesLocked = Boolean(isBrandWithIncompleteSetup);

  const mainLinks = [
    {
      emoji: '👗',
      iconDef: runwayIconDef,
      label: 'Runway',
      path: '/runway',
      active: location.pathname === '/' || location.pathname === '/runway',
    },
    {
      emoji: '🛍️',
      iconDef: marketIconDef,
      label: 'Market',
      path: '/market',
      active:
        location.pathname === '/market' ||
        location.pathname === '/market' ||
        location.pathname.startsWith('/market/sections'),
    },
    ...(isMobile && user && !hasBrandAccess && !isAdminConsoleUser ? [{
      emoji: '🛍️',
      iconDef: bagIconDef,
      label: 'Bag',
      path: '/bag',
      active: location.pathname === '/bag',
      badge: bagQuantity,
    }] : []),
    ...(user
      ? [
          {
            emoji: '💬',
            iconDef: commentsChatIconDef,
            label: 'Messages',
            path: '/messages',
            active: location.pathname === '/messages' || location.pathname.startsWith('/studio/messages'),
            disabled: hasBrandAccess ? studioFeaturesLocked : false,
            badge: unreadMessages,
          },
        ]
      : []),
    {
      emoji: '📏',
      iconDef: chartsIconDef,
      label: 'Size Charts',
      path: '/size-charts',
      active: location.pathname === '/size-charts',
    },
  ];

  const youLinks = [
    {
      emoji: '🔔',
      label: 'Notifications',
      path: '/notifications',
      active: location.pathname === '/notifications',
      notificationCount: notificationsUnread,
    },
    { emoji: '🕒', label: 'History', path: '/history', active: location.pathname === '/history' },
    { emoji: '⏰', label: 'Watch Later', path: '/watch-later', active: location.pathname === '/watch-later' },
  ];

  const exploreLinks = [
    { emoji: '📈', iconDef: analyticsIconDef, label: 'Trending', path: '/trending', active: location.pathname === '/trending' },
  ];

  const mobileDockLinks = [
    ...mainLinks,
    {
      emoji: isAdminConsoleUser ? '🛡️' : '👤',
      iconDef: isAdminConsoleUser ? protectionIconDef : meIconDef,
      label: isAdminConsoleUser ? 'Admin' : 'Profile',
      path: isAdminConsoleUser ? '/admin' : '/profile',
      active: isAdminConsoleUser ? location.pathname.startsWith('/admin') : isProfileRoute,
    },
  ];

  if (isMobile && !isSidebarOpen) {
    return (
      <IslandBottomNav
        selectionFollowsRoute
        items={mobileDockLinks.map((link) => ({
          key: link.path,
          label: link.label,
          path: link.path,
          icon: <AruIconGlyph def={link.iconDef} size={20} active={Boolean(link.active && !link.disabled)} />,
          active: link.active,
          disabled: link.disabled,
          badge: (link as { badge?: number }).badge,
          badgeKind: link.path === '/bag' ? 'items' : 'unread',
        }))}
        onSelect={(item) =>
          navigate(item.path, { replace: `${location.pathname}${location.search}` === item.path, flushSync: true })
        }
      />
    );
  }

  const renderSidebarContent = (isRailMode: boolean) => (
    <div className={`flex-1 overflow-y-auto scrollbar-hide [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${isRailMode ? 'px-1' : 'px-3'} py-2`}>
      <div className="space-y-1 mb-3">
        {mainLinks.map((link) => (
          <SidebarLink
            key={link.path}
            emoji={link.emoji}
            iconDef={link.iconDef}
            label={link.label}
            active={link.active}
            disabled={link.disabled}
            badge={(link as { badge?: number }).badge}
            onClick={() => handleLinkClick(link.path)}
            isRail={isRailMode}
          />
        ))}
      </div>

      {!isRailMode && (
        <>
          <div className="border-t border-gray-200/50 dark:border-white/10 my-3 mx-2" />

          <div className="px-3 mb-2">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center">
              You <span className="ml-1 text-xs">{'>'}</span>
            </h3>
          </div>
          <div className="space-y-1 mb-3">
            {youLinks.map((link) => (
              <SidebarLink
                key={link.path}
                emoji={link.emoji}
                label={link.label}
                notificationCount={link.notificationCount}
                active={link.active}
                onClick={() => handleLinkClick(link.path)}
                isRail={isRailMode}
              />
            ))}
          </div>

          <div className="border-t border-gray-200/50 dark:border-white/10 my-3 mx-2" />

          <div className="px-3 mb-2">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Explore</h3>
          </div>
          <div className="space-y-1 mb-3">
            {exploreLinks.map((link) => (
              <SidebarLink
                key={link.path}
                emoji={link.emoji}
                iconDef={link.iconDef}
                label={link.label}
                active={link.active}
                onClick={() => handleLinkClick(link.path)}
                isRail={isRailMode}
              />
            ))}
          </div>

          <div className="border-t border-gray-200/50 dark:border-white/10 my-3 mx-2" />

          {user && (
            <div className="space-y-1 mb-3">
              <SidebarLink
                emoji="⚙️"
                iconDef={settingsIconDef}
                label="Settings"
                active={location.pathname.startsWith('/settings')}
                onClick={() => handleLinkClick('/settings')}
                isRail={isRailMode}
              />
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-layer-sidebar bg-black/40 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          isSidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => dispatch(closeSidebar())}
        aria-hidden
      />

      {/* OVERLAY SIDEBAR (Always rendered but translated when closed) */}
      <div
        ref={settingsPanelRef}
        role="dialog"
        aria-modal={isSidebarOpen ? true : undefined}
        aria-hidden={isSidebarOpen ? undefined : true}
        inert={isSidebarOpen ? undefined : true}
        aria-label="Main navigation"
        data-settings-overlay={settingsOverlay ? "" : undefined}
        className={`fixed left-0 top-0 h-full z-layer-sidebar shadow-xl w-[240px] wiez-chrome-surface rounded-r-lg flex flex-col overflow-hidden transform transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${
          isSidebarOpen ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="h-16 shrink-0 px-4 sm:px-5 flex items-center justify-start">
          <button
            onClick={() => dispatch(toggleSidebar())}
            aria-label="Close sidebar"
            className="inline-flex h-9 w-9 items-center justify-center mr-1 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 transition-colors"
          >
            <AruIconGlyph def={menuIconDef} size={20} active={isSidebarOpen} />
          </button>
          <div className="flex items-center cursor-pointer" onClick={() => handleLinkClick('/')}>
            <BrandWordmark
              logoSize={32}
              
            />
          </div>
        </div>

        {renderSidebarContent(false)}
      </div>

      {/* RAIL SIDEBAR */}
      {!overlayOnly && !isMobile && (
        <div className="fixed left-0 top-[var(--app-header-height)] h-[calc(100vh-var(--app-header-height))] z-30 w-[76px] bg-transparent flex flex-col overflow-hidden">
          {renderSidebarContent(true)}
        </div>
      )}
    </>
  );
};

export default Sidebar;
