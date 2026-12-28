import type { CustomOrderStatus } from '@/api/CustomOrderApi';
import { DISPUTE_DEADLINE_NOTE } from '@/lib/customOrderDisputeNote';

/** `refundBoxShown`: the queue box at the top of the page already says where the refund stands. */
export const buyerLifecyclePresentation = (status?: CustomOrderStatus | null, refundBoxShown = false) => {
  if (status === 'REFUND_IN_PROGRESS' && refundBoxShown) {
    return { label: 'Cancelled', headline: 'This custom order was cancelled', description: 'Where your refund stands is at the top of this page.' };
  }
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

/** Presentation only. Recorded promises and progress events remain available,
 * but an ended order or one under issue review does not have a current
 * production step or a live visual countdown. This does not change deadlines
 * on the server, queue eligibility, dispute rights or settlement. */
export const buyerInactiveProductionPresentation = (
  status?: CustomOrderStatus | null,
  canResubmit = false,
): { label: string; deadlineNote: string } | null => {
  const lifecycle = buyerLifecyclePresentation(status);
  if (!lifecycle) return canResubmit ? { label: 'Cancelled', deadlineNote: 'Recorded promise; no active countdown.' } : null;
  switch (status) {
    case 'DISPUTED':
      return { label: lifecycle.label, deadlineNote: DISPUTE_DEADLINE_NOTE };
    case 'DELIVERY_ISSUE_REPORTED':
      return { label: lifecycle.label, deadlineNote: 'Issue under review. Recorded promise dates are unchanged.' };
    case 'COMPLETED':
    case 'CLOSED':
    case 'REFUND_IN_PROGRESS':
    case 'REJECTED_BY_BRAND':
    case 'CANCELLED_BY_BUYER_PRE_ACCEPTANCE':
      return { label: lifecycle.label, deadlineNote: 'Recorded promise; no active countdown.' };
    default:
      return null;
  }
};
