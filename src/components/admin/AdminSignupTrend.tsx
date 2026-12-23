import { adminVerificationRequirement, retryAdminVerification } from '@/auth/adminVerificationRequirement';
import { isAxiosError } from 'axios';
import { useId } from 'react';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { adminDashboardApi } from '@/api/AdminApi';
import type { RootState } from '@/store';
import { unwrapApiResponse } from '@/types/auth';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;
const TREND_REFRESH_MS = 5 * 60_000;

interface SignupTrendPoint {
  date: string;
  count: number;
}

interface SignupTrend {
  timezone: 'UTC';
  startDate: string;
  endDateExclusive: string;
  points: SignupTrendPoint[];
  source: 'raw' | 'rollup';
  asOf: string;
}

function parseDay(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : NaN;
}

function parseSignupTrend(data: unknown): SignupTrend {
  if (typeof data !== 'object' || data === null) throw new Error('Signup trend is incomplete.');
  const payload = data as Partial<SignupTrend>;
  const start = parseDay(payload.startDate);
  const end = parseDay(payload.endDateExclusive);
  if (
    payload.timezone !== 'UTC' ||
    end - start !== WINDOW_DAYS * DAY_MS ||
    (payload.source !== 'raw' && payload.source !== 'rollup') ||
    typeof payload.asOf !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(payload.asOf) ||
    !Number.isFinite(Date.parse(payload.asOf)) ||
    !Array.isArray(payload.points) ||
    payload.points.length !== WINDOW_DAYS
  ) throw new Error('Signup trend is incomplete.');

  let total = 0;
  for (const [index, point] of payload.points.entries()) {
    if (!point || parseDay(point.date) !== start + index * DAY_MS ||
      !Number.isSafeInteger(point.count) || point.count < 0) {
      throw new Error('Signup trend is incomplete.');
    }
    total += point.count;
  }
  if (!Number.isSafeInteger(total)) throw new Error('Signup trend is incomplete.');
  return payload as SignupTrend;
}

function getHttpStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

const dayLabel = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const monthDayLabel = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', timeZone: 'UTC',
});
const timestampLabel = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
});
const numberLabel = new Intl.NumberFormat();

export function AdminSignupTrend() {
  const adminId = useSelector((state: RootState) => state.user.profile?.id);
  const headingId = useId();
  const summaryId = useId();
  const { data, isPending, error, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'dashboard', 'signup-trend', adminId],
    enabled: Boolean(adminId),
    queryFn: async ({ signal }) => {
      const response = await adminDashboardApi.getSignupTrend(signal);
      return parseSignupTrend(unwrapApiResponse<unknown>(response.data));
    },
    staleTime: TREND_REFRESH_MS,
    refetchInterval: TREND_REFRESH_MS,
    refetchIntervalInBackground: false,
    retry: (count, err) => {
      const status = getHttpStatus(err);
      return count < 1 && isAxiosError(err) && (status == null || status >= 500);
    },
  });

  if (!adminId) return null;

  const verification = adminVerificationRequirement(error);
  const notAvailable = getHttpStatus(error) === 404;
  const retry = (
    <button
      type="button"
      onClick={() => { if (verification) retryAdminVerification(refetch); else void refetch(); }}
      disabled={isFetching}
      className="text-sm font-semibold text-purple-700 underline-offset-4 hover:underline focus-visible:underline disabled:opacity-60 dark:text-purple-300"
    >
      {verification ? 'Continue security verification' : 'Retry signup trend'}
    </button>
  );

  const total = data?.points.reduce((sum, point) => sum + point.count, 0) ?? 0;
  const max = data ? Math.max(1, ...data.points.map((point) => point.count)) : 1;

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-2xl border border-purple-200/30 bg-gradient-to-br from-white/90 to-purple-50/40 p-5 shadow-sm shadow-purple-500/10 dark:border-white/10 dark:from-white/[0.05] dark:to-purple-900/10"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={headingId} className="text-base font-bold text-gray-900 dark:text-white">Daily signups</h3>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">Last 30 completed days · UTC</p>
        </div>
        {data?.source === 'rollup' ? (
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Published snapshot as of <time dateTime={data.asOf}>{timestampLabel.format(new Date(data.asOf))} UTC</time>
          </p>
        ) : null}
      </div>

      {verification ? <div className="mt-3 space-y-2"><p role="status">{verification}</p>{retry}</div> : data ? (
        <>
          {error ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p role="status" className="text-sm text-amber-800 dark:text-amber-300">
                Could not refresh signup history. Showing the previous result.
              </p>
              {!notAvailable ? retry : null}
            </div>
          ) : null}
          <p id={summaryId} className="mt-3 text-sm text-gray-700 dark:text-gray-300">
            <strong className="text-gray-900 dark:text-white">{numberLabel.format(total)}</strong>{' '}
            {total === 1 ? 'signup' : 'signups'} from{' '}
            {dayLabel.format(parseDay(data.startDate))} to{' '}
            {dayLabel.format(parseDay(data.endDateExclusive) - DAY_MS)}
          </p>
          {total === 0 ? (
            <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">No signups in this period.</p>
          ) : (
            <figure aria-labelledby={headingId} aria-describedby={summaryId} className="mt-4">
              <div
                aria-hidden="true"
                className="grid h-24 grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-0.5 border-b border-purple-200/70 sm:gap-1 dark:border-white/15"
              >
                {data.points.map((point) => (
                  <div
                    key={point.date}
                    title={`${dayLabel.format(parseDay(point.date))}: ${numberLabel.format(point.count)}`}
                    className="rounded-t-sm bg-purple-600/80 dark:bg-purple-400/85"
                    style={{ height: `${(point.count / max) * 100}%`, minHeight: point.count ? 2 : 0 }}
                  />
                ))}
              </div>
              <div aria-hidden="true" className="mt-2 flex justify-between text-[10px] text-gray-600 dark:text-gray-400">
                <span>{monthDayLabel.format(parseDay(data.startDate))}</span>
                <span>{monthDayLabel.format(parseDay(data.endDateExclusive) - DAY_MS)}</span>
              </div>
            </figure>
          )}
          <details className="mt-4 text-sm">
            <summary className="w-fit cursor-pointer font-semibold text-purple-700 dark:text-purple-300">View daily signup counts</summary>
            <table className="mt-3 w-full max-w-sm text-left text-xs text-gray-700 dark:text-gray-300">
              <caption className="sr-only">Daily signup counts, UTC</caption>
              <thead>
                <tr><th scope="col" className="py-1">Date</th><th scope="col" className="py-1 text-right">Signups</th></tr>
              </thead>
              <tbody>
                {data.points.map((point) => (
                  <tr key={point.date} className="border-t border-purple-200/40 dark:border-white/10">
                    <th scope="row" className="py-1 font-normal">
                      <time dateTime={point.date}>{dayLabel.format(parseDay(point.date))}</time>
                    </th>
                    <td className="py-1 text-right tabular-nums">{numberLabel.format(point.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : isPending ? (
        <p role="status" className="mt-3 text-sm text-gray-600 dark:text-gray-400">Loading signup history…</p>
      ) : notAvailable ? (
        <p role="status" className="mt-3 text-sm text-gray-600 dark:text-gray-400">
          Signup history is not available on this deployment yet.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-gray-600 dark:text-gray-400">Could not load signup history.</p>
          {retry}
        </div>
      )}
    </section>
  );
}
