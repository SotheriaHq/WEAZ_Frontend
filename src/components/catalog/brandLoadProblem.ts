import { isAxiosError } from 'axios';
import { isRateLimited, TOO_MANY_REQUESTS_MESSAGE } from '@/utils/errorMessage';

/** Why a brand's page didn't load, in the shopper's words, from what the server answered. */
export function brandLoadProblem(errors: unknown[], timedOut: boolean): { title: string; reason: string } {
  const failed = errors.filter(Boolean);
  const status = (error: unknown) => (error as { response?: { status?: number } }).response?.status;
  if (failed.some(isRateLimited)) return { title: 'Too many page loads', reason: TOO_MANY_REQUESTS_MESSAGE };
  if (timedOut || failed.some((error) => isAxiosError(error) && !error.response)) {
    return { title: 'This page is taking too long', reason: 'We couldn’t load this brand in time. Check your connection, then try again.' };
  }
  if (failed.some((error) => Number(status(error)) >= 500)) {
    return { title: 'Brand page unavailable', reason: 'Something went wrong on our side. Please try again in a moment.' };
  }
  return { title: 'Brand page unavailable', reason: 'We couldn’t find this brand. The link may be old.' };
}
