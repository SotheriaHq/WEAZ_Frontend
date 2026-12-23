import type { ReactNode } from 'react';

export default function NotificationInfo({ label, children }: { label: string; children: ReactNode }) {
  return <details className="min-w-0 rounded-lg text-xs text-gray-600 dark:text-gray-300">
    <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1.5 rounded py-1.5 font-semibold text-primary focus-visible:outline focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true">ⓘ</span>{label}
    </summary>
    <div className="break-words border-l border-theme py-1 pl-3 text-xs leading-relaxed">{children}</div>
  </details>;
}
