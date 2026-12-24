import CountBadge from './CountBadge';

export default function NotificationUnreadGlyph({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap leading-none">
      <span className="text-xl leading-none">🔔</span>
      <CountBadge count={count} placement="inline" />
    </span>
  );
}
