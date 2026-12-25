import React from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getActiveBrandMembership } from '@/lib/brandAccess';
import { useSearchParams } from 'react-router-dom';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import StudioScaffold from '@/components/studio/StudioScaffold';
import DashboardHome from '@/pages/dashboard/DashboardHome';
import UnifiedOrdersPage from '@/pages/studio/UnifiedOrdersPage';
import AnalyticsPage from '@/pages/dashboard/AnalyticsPage';
import FinancePage from '@/pages/dashboard/FinancePage';
import CustomersPage from '@/pages/dashboard/CustomersPage';
import StoreManagement from '@/pages/studio/store/StoreManagement';
import MessagingManagementPage from '@/pages/messages/MessagingManagementPage';
import BrandReviewsDashboardPage from '@/pages/studio/BrandReviewsDashboardPage';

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

const StudioWorkspace: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const embedded = useEmbeddedSurface() === 'mobile-app';
  const raw = searchParams.get('tab') || 'overview';
  const active = raw === 'shop' || raw === 'products' ? 'store' : raw;

  const setActive = (key: string) => {
    if (key === active) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', key);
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
          {sections[key]}
        </div>
      ))}
    </StudioScaffold>
  );
};

export default StudioHome;
