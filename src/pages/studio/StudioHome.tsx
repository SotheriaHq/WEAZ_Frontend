import React, { lazy, Suspense } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getActiveBrandMembership } from '@/lib/brandAccess';
import { useSearchParams } from 'react-router-dom';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import StudioScaffold from '@/components/studio/StudioScaffold';
import StudioLoadingScreen from '@/components/studio/StudioLoadingScreen';

// The real workspace shell mounts once. Route bodies load within it, never
// behind a second interactive copy of Studio navigation.
const DashboardHome = lazy(() => import('@/pages/dashboard/DashboardHome'));
const UnifiedOrdersPage = lazy(() => import('@/pages/studio/UnifiedOrdersPage'));
const AnalyticsPage = lazy(() => import('@/pages/dashboard/AnalyticsPage'));
const FinancePage = lazy(() => import('@/pages/dashboard/FinancePage'));
const CustomersPage = lazy(() => import('@/pages/dashboard/CustomersPage'));
const StoreManagement = lazy(() => import('@/pages/studio/store/StoreManagement'));
const MessagingManagementPage = lazy(() => import('@/pages/messages/MessagingManagementPage'));
const BrandReviewsDashboardPage = lazy(() => import('@/pages/studio/BrandReviewsDashboardPage'));

const sections: Record<string, React.ReactNode> = {
  overview: <DashboardHome />,
  store: <StoreManagement />,
  orders: <UnifiedOrdersPage />,
  messages: <MessagingManagementPage />,
  reviews: <BrandReviewsDashboardPage />,
  customers: <CustomersPage />,
  analytics: <AnalyticsPage />,
  finance: <FinancePage />,
};

const MAX_LIVE_SECTIONS = 4;

const StudioHome: React.FC = () => {
  const actor = useSelector((state: RootState) => state.user.profile);
  const brand = getActiveBrandMembership(actor)?.brandId;
  return <StudioWorkspace key={JSON.stringify([actor?.id ?? null, brand ?? null])}/>;
};

export const STUDIO_ORDER_PARAMS = ['orderId', 'openChat', 'messageId', 'thread'] as const;

const StudioWorkspace: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const embedded = useEmbeddedSurface() === 'mobile-app';
  const raw = searchParams.get('tab') || 'overview';
  const active = raw === 'shop' || raw === 'products' ? 'store' : raw;

  const setActive = (key: string) => {
    if (key === active) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', key);
    // An open order (with the customer's details) belongs to the Orders
    // section only. Leaving it drops the order from the address so the
    // panel does not follow the brand into another section.
    if (key !== 'orders') {
      STUDIO_ORDER_PARAMS.forEach((param) => next.delete(param));
    }
    setSearchParams(next, { replace: !embedded });
  };

  const activeKey = sections[active] ? active : 'overview';

  const [visited, setVisited] = React.useState<string[]>(() => [activeKey]);
  if (visited[visited.length - 1] !== activeKey) {
    setVisited(
      [...visited.filter((key) => key !== activeKey), activeKey].slice(
        -MAX_LIVE_SECTIONS,
      ),
    );
  }

  return (
    <StudioScaffold active={active} onSelect={setActive}>
      {visited.map((key) => (
        <div
          key={key}
          style={key === activeKey ? undefined : { display: 'none' }}
          aria-hidden={key !== activeKey}
        >
          <Suspense fallback={key === activeKey ? <StudioLoadingScreen /> : null}>
            {sections[key]}
          </Suspense>
        </div>
      ))}
    </StudioScaffold>
  );
};

export default StudioHome;
