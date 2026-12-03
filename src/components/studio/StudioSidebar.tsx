import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStoreSetupStatus } from '@/hooks/useStoreSetupStatus';
import IslandBottomNav from '@/components/navigation/IslandBottomNav';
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

/**
 * Dock order, lowest-frequency last.
 *
 * `ALL_ITEMS` drives two very different surfaces: a 220px vertical `<aside>`
 * with room for nine labelled rows, and the island dock — a single phone-width
 * strip. The dock used to WITHHOLD Reviews and Staff outright, because a strip
 * that cannot fit nine chips was going to hide something and those two are the
 * least reached-for one-handed. Withholding is no longer the only option: the
 * island measures its row and folds whatever does not fit into a More sheet,
 * so the answer is to rank rather than to drop. The brand keeps every section
 * on a phone; the ones they open from a desk are simply one tap further in.
 */
const DOCK_LAST_ITEM_KEYS = ['reviews', 'staff'];

export const StudioSidebar: React.FC<StudioSidebarProps> = ({ active, onSelect }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const storeSetupComplete = useStoreSetupStatus();
  /**
   * Being ON a setup route is proof that setup is unfinished, and it needs no
   * network to know it.
   *
   * `useStoreSetupStatus` is the right general signal but it cannot lock
   * anything while it is undecided: it returns `null` in flight and `true` on
   * error (deliberately — a failed /store/status must never strand a live
   * store). Both leave `=== false` unmet, so during the exact window a brand
   * is working through setup on a slow or flaky connection, every nav item
   * stayed clickable and they could wander out of the flow into sections that
   * have nothing to show yet.
   *
   * The route removes that window. `RequireStoreSetup` would only bounce them
   * back anyway; this stops the trip being offered.
   */
  const isOnSetupRoute = location.pathname.startsWith('/studio/store/setup')
    || location.pathname.startsWith('/studio/store/essentials');
  const isSetupLocked = storeSetupComplete === false || isOnSetupRoute;
  const groups = [{ title: 'Studio', items: ALL_ITEMS }];
  // Shared with the main SideBar so both badges move together — and so the
  // count also DROPS on `message.read`, which the local copy never listened for.
  const { unreadCount: unreadMessages } = useMessagingUnreadCount();

  const handleSelect = (key: string, path: string, options?: { replace?: boolean }) => {
    onSelect(key);
    navigate(path, options);
  };

  // Dock order. The aside above still renders `groups` in its own order.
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
                      >
                        <span className="inline-flex shrink-0 items-center leading-none">
                          <AruIconGlyph def={iconDef} size={18} active={isActive && !isLocked} />
                        </span>
                        <span className="flex-1 break-words">{label}</span>
                        {key === 'messages' && unreadMessages > 0 && (
                          <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
                            {unreadMessages > 99 ? '99+' : unreadMessages}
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
          };
        })}
        onSelect={(item) => {
          if (item.disabled) return;
          // Dock tab switches replace history — phone/tablet back should exit
          // quickly, not replay every tab hop.
          handleSelect(item.key, item.path, { replace: true });
        }}
      />
    </>
  );
};

export default StudioSidebar;
