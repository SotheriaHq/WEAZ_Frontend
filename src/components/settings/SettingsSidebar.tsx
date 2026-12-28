import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { isBrandAccount } from '@/lib/brandAccess';
import { useStoreSetupStatus } from '@/hooks/useStoreSetupStatus';
import type { StoreStatusResponse } from '@/api/StoreApi';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { meIconDef } from '@/components/icons/definitions/me';
import { protectionIconDef } from '@/components/icons/definitions/protection';
import { inboxIconDef } from '@/components/icons/definitions/inbox';
import { locationIconDef } from '@/components/icons/definitions/location';
import { chartsIconDef } from '@/components/icons/definitions/charts';
import { bankPayoutIconDef } from '@/components/icons/definitions/bank-payout';
import { customersStaffIconDef } from '@/components/icons/definitions/customers-staff';
import { settingsIconDef } from '@/components/icons/definitions/settings';

interface SidebarItem {
  key: string;
  label: string;
  path: string;
  icon: React.ReactNode;
  danger?: boolean;
  description?: string;
  requiresStoreSetup?: boolean;
  nonAdmin?: boolean;
  brandOnly?: boolean;
  endUserOnly?: boolean; // hidden for brand accounts (shopper-only settings)
  unfinished?: boolean; // kept out of the menu until the page works
}

interface SidebarGroup {
  id: string;
  label: string;
  collapsible?: boolean;
  brandOnly?: boolean;
  items: SidebarItem[];
}

const sidebarGroups: SidebarGroup[] = [
  {
    id: 'privacy-security',
    label: 'Privacy & Security',
    items: [
      {
        key: 'account-security',
        label: 'Account Security',
        path: '/settings?tab=account-security',
        icon: <AruIconGlyph def={meIconDef} size={18} />,
        description: 'Email, password, devices',
      },
      {
        key: 'privacy',
        label: 'Privacy Controls',
        path: '/settings?tab=privacy',
        icon: <AruIconGlyph def={protectionIconDef} size={18} />,
        description: 'Data & visibility',
      },
    ],
  },
  {
    id: 'personal',
    label: 'Personal',
    items: [
      {
        key: 'notifications',
        label: 'Notifications',
        path: '/settings?tab=notifications',
        icon: '🔔',
        description: 'Email & push alerts',
      },
      {
        key: 'email-preferences',
        label: 'Email Preferences',
        path: '/settings?tab=email-preferences',
        icon: <AruIconGlyph def={inboxIconDef} size={18} />,
        description: 'Scenario-level email delivery',
      },
      {
        key: 'profile-visibility',
        label: 'Profile Visibility',
        path: '/settings?tab=profile-visibility',
        icon: '👁️',
        description: 'Who can see your profile',
        nonAdmin: true,
      },
      {
        key: 'location',
        label: 'Location',
        path: '/settings?tab=location',
        icon: <AruIconGlyph def={locationIconDef} size={18} />,
        description: 'Share location access',
      },
      {
        key: 'currency',
        label: 'Currency',
        path: '/settings?tab=currency',
        icon: '💱',
        description: 'Prices in your currency',
      },
      {
        key: 'size-fits',
        label: 'Size & Fittings',
        path: '/settings?tab=size-fits',
        icon: <AruIconGlyph def={chartsIconDef} size={18} />,
        description: 'Body measurements',
        nonAdmin: true,
      },
      {
        key: 'market-preferences',
        label: 'Market & Feed',
        path: '/settings?tab=market-preferences',
        icon: '🧵',
        description: 'Hidden content and reset',
      },
      {
        key: 'upload-preferences',
        label: 'Upload Preferences',
        path: '/settings?tab=upload-preferences',
        icon: '⬆️',
        description: 'Quality limits and data usage',
        unfinished: true,
      },
      {
        key: 'billing',
        label: 'Accounts',
        path: '/settings?tab=billing',
        icon: <AruIconGlyph def={bankPayoutIconDef} size={18} />,
        description: 'Wallet, payout account, and payout history',
        requiresStoreSetup: true,
        // Only brands have a wallet here; a shopper would see a coming-soon page.
        brandOnly: true,
      },
    ],
  },
  {
    id: 'brand',
    label: 'Brand',
    collapsible: true,
    items: [
      {
        key: 'patches',
        label: 'Brand Patches',
        path: '/settings?tab=patches',
        icon: '✅',
        description: 'Manage brand patches',
      },
      {
        key: 'subscriptions',
        label: 'Brand subscribers',
        path: '/settings?tab=subscriptions',
        icon: <AruIconGlyph def={customersStaffIconDef} size={18} />,
        description: 'Your subscribers',
        brandOnly: true,
      },
    ],
  },
  {
    id: 'studio',
    label: 'Business',
    collapsible: true,
    brandOnly: true,
    items: [
      { key: 'store-category-requests', label: 'Category requests', path: '/settings?tab=store-category-requests', icon: '📝', description: 'Request and track category approval', requiresStoreSetup: true },
      {
        key: 'store-customers', label: 'Customers', path: '/settings?tab=store-customers',
        icon: <AruIconGlyph def={customersStaffIconDef} size={18} />, description: 'Customer purchase threshold · paid plans', requiresStoreSetup: true,
      },
      {
        key: 'subscription-billing',
        label: 'Billing & subscriptions',
        path: '/settings?tab=subscription-billing',
        icon: '🧵',
        description: 'Plans, renewals, history and payment methods',
      },
      {
        key: 'store-general',
        label: 'General',
        path: '/settings?tab=store-general',
        icon: <AruIconGlyph def={settingsIconDef} size={18} />,
        description: 'Store name, bio, logo',
        requiresStoreSetup: true,
      },
      {
        key: 'store-hours',
        label: 'Working Hours',
        path: '/settings?tab=store-hours',
        icon: '🕒',
        description: 'Days & hours you operate',
        requiresStoreSetup: true,
      },
      {
        key: 'store-social',
        label: 'Social & Links',
        path: '/settings?tab=store-social',
        icon: '🔗',
        description: 'Social links, verification',
        requiresStoreSetup: true,
      },
      {
        key: 'store-policies',
        label: 'Policies',
        path: '/settings?tab=store-policies',
        icon: '📄',
        description: 'Return, shipping, terms',
        requiresStoreSetup: true,
      },
      {
        key: 'store-team',
        label: 'Team Members',
        path: '/settings?tab=store-team',
        icon: <AruIconGlyph def={customersStaffIconDef} size={18} />,
        description: 'Manage access',
        requiresStoreSetup: true,
      },
      {
        key: 'store-notifications',
        label: 'Store Notifications',
        path: '/settings?tab=store-notifications',
        icon: '🔔',
        description: 'Order & store alerts',
        requiresStoreSetup: true,
      },
      {
        key: 'store-danger',
        label: 'Danger Zone',
        path: '/settings?tab=store-danger',
        icon: '⚠️',
        danger: true,
        description: 'Close or delete store',
        requiresStoreSetup: true,
      },
    ],
  },
];

interface SettingsSidebarProps {
  active: string;
  onSelect?: (key: string) => void;
  onNavigate?: (path: string) => void;
}

export function getGroupForKey(key: string): SidebarGroup | undefined {
  return sidebarGroups.find((group) =>
    group.items.some((item) => item.key === key),
  );
}

export function getItemForKey(key: string): SidebarItem | undefined {
  for (const group of sidebarGroups) {
    const item = group.items.find((candidate) => candidate.key === key);
    if (item) return item;
  }
  return undefined;
}

export function getVisibleSettingsGroups({
  isBrandUser,
  isAdmin,
  storeSetupComplete,
}: {
  isBrandUser: boolean;
  isAdmin: boolean;
  storeSetupComplete: boolean | null;
}): SidebarGroup[] {
  return sidebarGroups
    .filter((group) => !group.brandOnly || isBrandUser)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !item.unfinished &&
          (!isAdmin || !item.nonAdmin) &&
          (!isBrandUser || !item.endUserOnly) &&
          (isBrandUser || !item.brandOnly) &&
          (!item.requiresStoreSetup || !isBrandUser || storeSetupComplete === true),
      ),
    }));
}

export function resolveSettingsTab(
  active: string,
  isBrandUser: boolean,
  storeStatus: StoreStatusResponse | null,
): string {
  const normalizedAccountTab =
    active === 'account' || active === 'security' ? 'account-security' : active;
  const normalizedActive =
    isBrandUser && normalizedAccountTab === 'store-payments'
      ? 'billing'
      : normalizedAccountTab;

  if (
    !isBrandUser &&
    (normalizedActive.startsWith('store-') || normalizedActive === 'subscription-billing')
  ) {
    return 'account-security';
  }

  const needsPublishedStoreHours =
    normalizedActive === 'store-hours' &&
    storeStatus?.isPublished === true &&
    storeStatus.workingHoursRequired === true &&
    storeStatus.businessHoursConfigured === false;
  const item = getItemForKey(normalizedActive);
  if (
    isBrandUser &&
    item?.requiresStoreSetup &&
    storeStatus?.isSetupComplete !== true &&
    !needsPublishedStoreHours
  ) {
    return 'account-security';
  }

  return normalizedActive;
}

export const SettingsSidebar: React.FC<SettingsSidebarProps> = ({
  active,
  onSelect,
  onNavigate,
}) => {
  const navigate = useNavigate();
  const me = useSelector((state: RootState) => state.user.profile);
  const isBrandUser = isBrandAccount(me);
  const isAdmin = me?.role === 'SuperAdmin' || me?.role === 'Admin';
  const storeSetupComplete = useStoreSetupStatus();
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const group of sidebarGroups) {
      if (group.collapsible) {
        initial[group.id] = group.items.some((item) => item.key === active);
      }
    }
    return initial;
  });

  useEffect(() => {
    const group = getGroupForKey(active);
    if (group?.collapsible) {
      setExpanded((previous) => previous[group.id] ? previous : { ...previous, [group.id]: true });
    }
  }, [active]);

  const toggleGroup = (id: string) => {
    setExpanded((previous) => ({ ...previous, [id]: !previous[id] }));
  };

  const handleSelect = (key: string, path: string) => {
    if (!path.startsWith('/settings?') || active !== key) {
      if (onNavigate) onNavigate(path);
      else navigate(path);
    }
    onSelect?.(key);
  };

  const visibleGroups = getVisibleSettingsGroups({
    isBrandUser,
    isAdmin,
    storeSetupComplete,
  });

  const renderGroup = (group: SidebarGroup) => {
    const isGroupActive = group.items.some((item) => item.key === active);
    const isExpanded = group.collapsible ? expanded[group.id] : true;

    return (
      <div key={group.id} className="space-y-0.5">
        {group.collapsible ? (
          <button
            type="button"
            onClick={() => toggleGroup(group.id)}
            aria-expanded={isExpanded}
            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider transition-colors rounded-lg ${
              isGroupActive
                ? 'text-primary font-bold'
                : 'text-theme-muted hover:bg-white/[0.08] dark:hover:bg-white/5 hover:text-theme'
            }`}
          >
            <span>{group.label}</span>
            <span aria-hidden="true">{isExpanded ? '▾' : '▸'}</span>
          </button>
        ) : (
          <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-theme-muted">
            {group.label}
          </div>
        )}

        {isExpanded ? (
          <div
            className={
              group.collapsible
                ? 'ml-2 space-y-0.5 border-l border-[color:var(--border-default)]/30 pl-1'
                : 'space-y-0.5'
            }
          >
            {group.items.map(({ key, label, path, icon, danger }) => {
              const isActive = active === key;
              return (
                <button
                  type="button"
                  key={key}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelect(key, path)}
                  className={`flex w-full items-center gap-2.5 rounded-xl py-2 text-left text-[11px] leading-snug transition-all duration-150 md:text-sm ${
                    group.collapsible
                      ? 'pl-2.5 pr-2 md:pl-4 md:pr-3'
                      : 'px-2.5 md:px-3.5'
                  } ${
                    isActive
                      ? 'aru-selected'
                      : danger
                        ? 'text-red-500 hover:bg-red-500/10 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300'
                        : 'text-theme-secondary hover:bg-white/[0.08] dark:hover:bg-white/5 hover:text-theme'
                  }`}
                >
                  <span
                    className="shrink-0 text-sm md:text-base"
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                  <span className="min-w-0 break-words text-sm font-medium leading-snug">{label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <nav aria-label="Settings sections" className="space-y-1 p-2">
      {visibleGroups.filter((group) => group.items.length > 0).map((group, index) => (
        <React.Fragment key={group.id}>
          {index > 0 ? <div className="mx-3 my-2.5 border-t border-[color:var(--border-default)]/40" /> : null}
          {renderGroup(group)}
        </React.Fragment>
      ))}
    </nav>
  );
};

export default SettingsSidebar;
