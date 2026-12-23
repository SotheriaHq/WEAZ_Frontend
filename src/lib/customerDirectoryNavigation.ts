const CUSTOMER_SEARCH = 'customerSearch';
const CUSTOMER_PAGE = 'customerPage';

export const MAX_CUSTOMER_SEARCH_LENGTH = 100;

export function readCustomerDirectoryCriteria(params: URLSearchParams) {
  const search = (params.get(CUSTOMER_SEARCH) ?? '').slice(0, MAX_CUSTOMER_SEARCH_LENGTH);
  const raw = Number(params.get(CUSTOMER_PAGE));
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 10000 ? raw : 1;
  return { search, page };
}

export function withCustomerSearch(current: URLSearchParams, value: string) {
  const next = new URLSearchParams(current);
  const search = value.slice(0, MAX_CUSTOMER_SEARCH_LENGTH);
  if (search) next.set(CUSTOMER_SEARCH, search);
  else next.delete(CUSTOMER_SEARCH);
  next.delete(CUSTOMER_PAGE);
  return next;
}

export function withCustomerPage(current: URLSearchParams, page: number) {
  const next = new URLSearchParams(current);
  if (Number.isInteger(page) && page > 1 && page <= 10000) next.set(CUSTOMER_PAGE, String(page));
  else next.delete(CUSTOMER_PAGE);
  return next;
}

export function customerDirectoryReturnPath(current: URLSearchParams): string {
  const { search, page } = readCustomerDirectoryCriteria(current);
  const target = new URLSearchParams({ tab: 'customers' });
  if (search) target.set(CUSTOMER_SEARCH, search);
  if (page > 1) target.set(CUSTOMER_PAGE, String(page));
  return '/studio?' + target.toString();
}

export function resolveCustomerDirectoryReturn(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = (state as { customerDirectoryReturnTo?: unknown }).customerDirectoryReturnTo;
  if (typeof candidate !== 'string' || !candidate.startsWith('/studio?')) return null;
  const params = new URLSearchParams(candidate.slice('/studio?'.length));
  if (params.get('tab') !== 'customers') return null;
  return customerDirectoryReturnPath(params);
}
