import type { Order } from '@/api/StoreApi';

export const COMPLETED_STANDARD_ORDERS_ROUTE = '/profile?tab=orders&kind=standard&status=completed';

export const isConfirmedStandardDelivery = (
  order: Pick<Order, 'status' | 'buyerConfirmedDeliveryAt'> | null | undefined,
) => order?.status === 'DELIVERED' && Boolean(order.buyerConfirmedDeliveryAt);

export const isMatchingStandardDeliveryConfirmation = (
  orderId: string,
  updated: Pick<Order, 'id' | 'status' | 'buyerConfirmedDeliveryAt'> | null | undefined,
) => updated?.id === orderId && isConfirmedStandardDelivery(updated);
