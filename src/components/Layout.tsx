import React, { useEffect, useMemo } from 'react';
import { Sidebar } from './SideBar';
import { Navbar } from './Navbar';
import { Outlet, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState, AppDispatch } from '@/store';
import { setSidebarMode, closeSidebar, selectIsMobile } from '@/features/uiSlice';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import {
  ISLAND_BOTTOM_NAV_CLEARANCE_CLASS,
  useShellViewportLocked,
} from '@/components/navigation/IslandBottomNav';
import { isRunwayStagePath } from '@/components/navigation/navbarChrome';

interface LayoutProps {
  children?: React.ReactNode;
  secondaryPageTitle?: string;
}

const computeSidebarMode = (pathname: string, isMobile: boolean) => {
  if (isMobile) return 'HIDDEN' as const;
  
  if (pathname.startsWith('/settings')) return 'HIDDEN' as const;
  
  if (pathname.startsWith('/studio')) return 'HIDDEN' as const;
  
  return 'RAIL' as const;
};

export const Layout: React.FC<LayoutProps> = ({ children, secondaryPageTitle }) => {
  const dispatch = useDispatch<AppDispatch>();
  const location = useLocation();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';
  
  const { sidebarMode, isSidebarOpen } = useSelector((state: RootState) => state.ui);
  const isMobile = useSelector(selectIsMobile);
  const viewportLocked = useShellViewportLocked();


  const computedSidebarMode = useMemo(
    () => computeSidebarMode(location.pathname, isMobile),
    [location.pathname, isMobile]
  );
  const isRouteSidebarHidden = location.pathname.startsWith('/studio') || isEmbeddedMobile;

  const isImmersiveNav = false;

  const hidesNavbarForRunwayStage = isMobile && isRunwayStagePath(location.pathname);

  const navbarSpacingClass = hidesNavbarForRunwayStage ? 'pt-0' : 'pt-16';

  useEffect(() => {
    if (computedSidebarMode !== sidebarMode) {
      dispatch(setSidebarMode(computedSidebarMode));
    }
  }, [computedSidebarMode, sidebarMode, dispatch]);

  useEffect(() => {
    dispatch(closeSidebar());
  }, [dispatch, location.pathname]);

  const mainMarginLeft = !isEmbeddedMobile && computedSidebarMode === 'RAIL' ? '72px' : '0px';

  return (
    <div className="min-h-screen wiez-shell-bg text-gray-900 dark:text-white">
        
      {/* Navbar */}
      {!isEmbeddedMobile && !hidesNavbarForRunwayStage ? (
        <Navbar immersive={isImmersiveNav} secondaryPageTitle={secondaryPageTitle} />
      ) : null}

      {/* Sidebar */}
      {!isRouteSidebarHidden && (computedSidebarMode !== 'HIDDEN' || isSidebarOpen || isMobile) && <Sidebar />}
       
      {/* Main Content Area */}
      <main
        className={`transition-[margin] duration-300 ease-out ${
          isEmbeddedMobile
            ? 'min-h-screen pb-4 pt-0'
            : viewportLocked
              ? navbarSpacingClass
              : `min-h-screen ${ISLAND_BOTTOM_NAV_CLEARANCE_CLASS} ${navbarSpacingClass}`
        }`}
        style={{ marginLeft: mainMarginLeft }}
      >
        {/* will-change removed from main — it was promoting the entire page to
            its own GPU layer permanently, holding significant memory even when
            not animating. The transition-[margin] is infrequent enough that
            the browser handles it fine without a persistent compositing layer. */}
        <div className="px-0 sm:px-2">
          {children || <Outlet />}
        </div>
      </main>

    </div>
  );
};

