import type { CustomOrderStatus } from '@/api/CustomOrderApi';

export const buyerLifecyclePresentation = (status?: CustomOrderStatus | null) => {
  switch (status) {
    case 'READY_FOR_DISPATCH':
      return { label: 'Ready for dispatch', headline: 'Your custom order is ready for dispatch', description: 'The brand has finished production and is preparing the delivery handoff.' };
    case 'IN_TRANSIT':
      return { label: 'In transit', headline: 'Your custom order is on its way', description: 'The brand has handed the order to delivery.' };
    case 'DELIVERED_PENDING_BUYER_CONFIRMATION':
      return { label: 'Delivered — awaiting confirmation', headline: 'The brand marked your custom order delivered', description: 'Confirm delivery only after you receive your order.' };
    case 'COMPLETED':
      return { label: 'Completed', headline: 'Your custom order is complete', description: 'You can view the order details and payment records below.' };
    case 'CLOSED':
      return { label: 'Closed', headline: 'This custom order is closed', description: 'You can view the order details and payment records below.' };
    case 'REFUND_IN_PROGRESS':
      return { label: 'Refund in progress', headline: 'A refund is in progress', description: 'Follow the refund status below. This does not mean the refund has reached your account.' };
    case 'DISPUTED':
    case 'DELIVERY_ISSUE_REPORTED':
      return { label: 'Issue under review', headline: 'An issue with your custom order is under review', description: 'Follow the current issue and any available actions below.' };
    case 'REJECTED_BY_BRAND':
    case 'CANCELLED_BY_BUYER_PRE_ACCEPTANCE':
      return { label: 'Cancelled', headline: 'This custom order was cancelled', description: 'Follow any refund status and order records below.' };
    default:
      return null;
  }
};
