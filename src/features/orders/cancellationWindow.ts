/** How long a shopper can cancel a ready-made order, as the brand chose in its store setup. */
export type OrderCancellationWindow = 'none' | '1h' | '6h' | '24h';

const WINDOW_WORDS: Record<Exclude<OrderCancellationWindow, 'none'>, string> = {
  '1h': '1 hour',
  '6h': '6 hours',
  '24h': '24 hours',
};

/** The line a shopper reads before paying. Null while the server hasn't said. */
export const describeCancellationWindow = (window: string | null | undefined): string | null => {
  if (window === 'none') return "This brand doesn't take cancellations after you order.";
  const words = WINDOW_WORDS[window as keyof typeof WINDOW_WORDS];
  return words ? `You can cancel within ${words} of ordering, as long as it hasn't been sent.` : null;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "5 hours 12 minutes left", or null once the time is up. */
export const cancellationTimeLeft = (
  cancellableUntil: string | null | undefined,
  now: number = Date.now(),
): string | null => {
  if (!cancellableUntil) return null;
  const until = new Date(cancellableUntil).getTime();
  if (Number.isNaN(until) || until <= now) return null;
  const minutes = Math.floor((until - now) / 60_000);
  if (minutes < 1) return 'less than a minute left';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${[hours ? plural(hours, 'hour') : '', rest ? plural(rest, 'minute') : ''].filter(Boolean).join(' ')} left`;
};
