import React, { useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '@/store';
import { closeSidebar } from '@/features/uiSlice';
import IslandBottomNav from '@/components/navigation/IslandBottomNav';
import {
  ADMIN_NAV_ITEMS,
  canAccessAdminPath,
  type AdminNavItem,
} from '@/components/admin/adminNavigation';
import { AruIconGlyph } from '@/components/icons/AruIcon';

const AdminSidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission, isSuperAdmin } = useAdminPermissions();
  const dispatch = useDispatch<AppDispatch>();

  const access = useMemo(
    () => ({ hasPermission, isSuperAdmin }),
    [hasPermission, isSuperAdmin],
  );

  const visibleItems = useMemo(
    () => ADMIN_NAV_ITEMS.filter((item) => canAccessAdminPath(item.path, access)),
    [access],
  );

  const getIsActive = (item: AdminNavItem) => {
    const path = item.path.split('?')[0];
    if (item.path === '/admin') {
      return location.pathname === '/admin';
    }
    return location.pathname.startsWith(path);
  };

  const handleNavigate = (path: string, options?: { replace?: boolean }) => {
    navigate(path, options);
    dispatch(closeSidebar());
  };

  return (
    <>
      <aside className="fixed left-0 top-16 z-20 hidden h-[calc(100vh-64px)] w-[200px] overflow-y-auto bg-transparent scrollbar-hide [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:block">
        <div className="relative z-10 px-2 py-4">
          <div className="mb-4 px-3">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
              Admin
            </h2>
          </div>

          <nav className="space-y-0.5">
            {visibleItems.map((item) => {
              const isActive = getIsActive(item);
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(item.path)}
                  className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-all duration-150 ${
                    isActive
                      ? 'bg-selected font-semibold text-selected-text shadow-sm'
                      : 'text-gray-700 hover:bg-calm-tint dark:text-gray-300 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="inline-flex items-center text-base">
                    {item.iconDef ? <AruIconGlyph def={item.iconDef} size={18} active={isActive} /> : item.emoji}
                  </span>
                  <span className="text-[13px]">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      <IslandBottomNav
        ariaLabel="Admin navigation"
        maxWidthClassName="max-w-[560px]"
        items={visibleItems.map((item) => {
          const isActive = getIsActive(item);
          return {
            key: item.key,
            label: item.label,
            path: item.path,
            icon: item.iconDef ? <AruIconGlyph def={item.iconDef} size={20} active={isActive} /> : undefined,
            emoji: item.iconDef ? undefined : item.emoji,
            active: isActive,
          };
        })}
        onSelect={(item) => handleNavigate(item.path, { replace: location.pathname === item.path })}
      />
    </>
  );
};

export default AdminSidebar;
