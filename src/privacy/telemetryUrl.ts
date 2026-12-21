
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPAQUE = /^(?:[A-Za-z0-9_]{24,}|[A-Za-z0-9_-]{40,})$/;
const NUMERIC = /^\d{6,}$/;

export const telemetryPath = (pathname: string): string =>
  pathname
    .split('/')
    .map((segment) => {
      if (!segment) return segment;
      let decoded = segment;
      try {
        decoded = decodeURIComponent(segment);
      } catch {
        return ':token';
      }
      if (UUID.test(decoded)) return ':id';
      if (NUMERIC.test(decoded)) return ':id';
      if (OPAQUE.test(decoded) || decoded.includes('@')) return ':token';
      return segment;
    })
    .join('/');

export const telemetryUrl = (href: string | undefined | null): string => {
  if (!href) return '';
  try {
    const url = new URL(href, typeof window === 'undefined' ? 'https://invalid.local' : window.location.origin);
    return `${url.origin}${telemetryPath(url.pathname)}`;
  } catch {
    return '';
  }
};
