import { useSearchParams } from 'react-router-dom';
import OrderManagement from '@/pages/dashboard/OrderManagement';
import CustomOrdersPage from '@/pages/studio/CustomOrdersPage';
import StudioOrdersHeader from '@/components/studio/StudioOrdersHeader';

export default function UnifiedOrdersPage() {
  const [searchParams] = useSearchParams();
  const active = searchParams.get('orderTab') === 'custom' ? 'custom' : 'standard';
  const href = (kind: 'standard' | 'custom') => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'orders');
    if (kind !== active) {
      ['orderId', 'openChat', 'messageId', 'thread'].forEach((key) => params.delete(key));
    }
    if (kind === 'custom') params.set('orderTab', 'custom');
    else params.delete('orderTab');
    return `?${params.toString()}`;
  };
  return (
    <div className="min-w-0 space-y-3">
      <StudioOrdersHeader key={active} kind={active} standardHref={href('standard')} customHref={href('custom')} />
      {active === 'standard' ? <OrderManagement /> : <CustomOrdersPage embedded />}
    </div>
  );
}
