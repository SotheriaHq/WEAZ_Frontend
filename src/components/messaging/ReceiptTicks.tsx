import React from 'react';

export type OutgoingReceiptStatus = 'SENT' | 'DELIVERED' | 'READ';

export const SingleTick: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 16 12" fill="none" className={className} width="16" height="12" aria-hidden="true">
    <path d="M1.5 6.5L5.5 10.5L14.5 1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DoubleTick: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 22 12" fill="none" className={className} width="20" height="12" aria-hidden="true">
    <path d="M1.5 6.5L5.5 10.5L14.5 1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7.5 6.5L11.5 10.5L20.5 1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const RECEIPT_LABEL: Record<OutgoingReceiptStatus, string> = {
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  READ: 'Read',
};

export const ConversationReceiptTick: React.FC<{ status: OutgoingReceiptStatus }> = ({ status }) => (
  <span
    className="inline-flex shrink-0 items-center"
    role="img"
    aria-label={RECEIPT_LABEL[status]}
    title={RECEIPT_LABEL[status]}
  >
    {status === 'SENT' ? (
      <SingleTick className="h-2.5 w-3.5 text-theme-secondary" />
    ) : (
      <DoubleTick
        className={`h-2.5 w-[18px] ${status === 'READ' ? 'text-sky-500 dark:text-sky-300' : 'text-theme-secondary'}`}
      />
    )}
  </span>
);
