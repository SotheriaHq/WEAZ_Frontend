import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStoreSetupStatus } from '@/hooks/useStoreSetupStatus';
import IslandBottomNav from '@/components/navigation/IslandBottomNav';
import CountBadge from '@/components/navigation/CountBadge';
import { useMessagingUnreadCount } from '@/hooks/useMessagingUnreadCount';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { dashboardIconDef } from '@/components/icons/definitions/dashboard';
import { marketIconDef } from '@/components/icons/definitions/market';
import { reviewsIconDef } from '@/components/icons/definitions/reviews';
import { ordersIconDef } from '@/components/icons/definitions/orders';
import { commentsChatIconDef } from '@/components/icons/definitions/comments-chat';
import { customersStaffIconDef } from '@/components/icons/definitions/customers-staff';
import { analyticsIconDef } from '@/components/icons/definitions/analytics';
import { financeIconDef } from '@/components/icons/definitions/finance';

interface StudioSidebarProps {
  active: string;
  onSelect: (key: string) => void;
}

const ALL_ITEMS = [
  { key: 'overview', label: 'Dashboard', path: '/studio', iconDef: dashboardIconDef, requiresSetup: true },
  { key: 'store', label: 'Store', path: '/studio/store', iconDef: marketIconDef, requiresSetup: false },
  { key: 'reviews', label: 'Reviews', path: '/studio?tab=reviews', iconDef: reviewsIconDef, requiresSetup: true },
  { key: 'orders', label: 'Orders', path: '/studio?tab=orders', iconDef: ordersIconDef, requiresSetup: true },
  { key: 'messages', label: 'Messages', path: '/studio/messages', iconDef: commentsChatIconDef, requiresSetup: true },
  { key: 'staff', label: 'Staff', path: '/studio/staff', iconDef: customersStaffIconDef, requiresSetup: true },
  { key: 'customers', label: 'Customers', path: '/studio?tab=customers', iconDef: customersStaffIconDef, requiresSetup: true },
  { key: 'analytics', label: 'Analytics', path: '/studio?tab=analytics', iconDef: analyticsIconDef, requiresSetup: true },
  { key: 'finance', label: 'Finance', path: '/studio?tab=finance', iconDef: financeIconDef, requiresSetup: true },
];

const DOCK_LAST_ITEM_KEYS = ['reviews', 'staff'];

export const StudioSidebar: React.FC<StudioSidebarProps> = ({ active, onSelect }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const storeSetupComplete = useStoreSetupStatus();
  const isOnSetupRoute = location.pathname.startsWith('/studio/store/setup')
    || location.pathname.startsWith('/studio/store/essentials');
  const isSetupLocked = storeSetupComplete === false || isOnSetupRoute;
  const groups = [{ title: 'Studio', items: ALL_ITEMS }];
  const { unreadCount: unreadMessages } = useMessagingUnreadCount();

  const handleSelect = (key: string, path: string) => {
    onSelect(key);
    navigate(path, { replace: `${location.pathname}${location.search}` === path });
  };

  const flatItems = groups
    .flatMap((group) => group.items)
    .slice()
    .sort(
      (a, b) =>
        DOCK_LAST_ITEM_KEYS.indexOf(a.key) - DOCK_LAST_ITEM_KEYS.indexOf(b.key),
    );

  return (
    <>
      <aside className="hidden lg:block fixed left-0 top-20 z-20 h-[calc(100vh-5rem)] w-[220px] overflow-y-auto scrollbar-hide border-r border-purple-200/20 dark:border-white/10 bg-[color:var(--surface-primary)]">
        <div className="py-4">
          <div className="px-4 mb-4">
            <h2 className="text-sm font-bold text-black dark:text-white uppercase tracking-wider">Studio</h2>
          </div>

          <nav className="space-y-1 px-3">
            {groups.map((group) => (
              <div key={group.title}>
                <div className="space-y-1">
                  {group.items.map(({ key, label, path, iconDef, requiresSetup }) => {
                    const isActive = active === key;
                    const isLocked = isSetupLocked && requiresSetup;

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={Boolean(isLocked)}
                        onClick={() => {
                          if (!isLocked) {
                            handleSelect(key, path);
                          }
                        }}
                        className={`group flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm transition-all duration-200 ${
                          isLocked
                            ? 'cursor-not-allowed opacity-50'
                            : isActive
                              ? 'bg-gradient-to-r from-purple-500/18 via-purple-500/10 to-transparent font-semibold text-purple-700 dark:text-purple-300 shadow-[0_4px_16px_rgba(168,85,247,0.18)] dark:shadow-[0_4px_20px_rgba(168,85,247,0.25)]'
                              : 'text-gray-700 hover:bg-purple-500/[0.06] hover:text-black dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-white'
                        }`}
                        title={isLocked ? 'Complete store setup to unlock this section' : label}
                        aria-label={key === 'messages' && unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : undefined}
                      >
                        <span className="inline-flex shrink-0 items-center leading-none">
                          <AruIconGlyph def={iconDef} size={18} active={isActive && !isLocked} />
                        </span>
                        <span className="flex-1 break-words">{label}</span>
                        {key === 'messages' && (
                          <span className="ml-auto flex w-8 shrink-0 items-center justify-center leading-none" aria-hidden="true">
                            <CountBadge count={unreadMessages} placement="inline" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <IslandBottomNav
        ariaLabel="Studio navigation"
        maxWidthClassName="max-w-[560px]"
        items={flatItems.map(({ key, label, path, iconDef, requiresSetup }) => {
          const isLocked = Boolean(isSetupLocked && requiresSetup);
          const isActive = active === key && !isLocked;
          return {
            key,
            label,
            path,
            icon: <AruIconGlyph def={iconDef} size={20} active={isActive} />,
            active: active === key,
            disabled: isLocked,
            badge: key === 'messages' ? unreadMessages : undefined,
            badgePresentation: key === 'messages' ? 'count' as const : undefined,
          };
        })}
        onSelect={(item) => {
          if (item.disabled) return;
          handleSelect(item.key, item.path);
        }}
      />
    </>
  );
};

export default StudioSidebar;
