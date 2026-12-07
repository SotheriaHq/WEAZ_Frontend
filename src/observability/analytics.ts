import { analyticsPermitted } from '@/privacy/consent';
import { telemetryUrl } from '@/privacy/telemetryUrl';

let lastPageLocation = '';

export function trackPageView(path: string): void {
  const measurementId = String(import.meta.env.VITE_GA_MEASUREMENT_ID ?? '').trim();
  if (!measurementId || !analyticsPermitted() || typeof window.gtag !== 'function') {
    return;
  }

  const pageLocation = telemetryUrl(path);
  if (pageLocation === lastPageLocation) return;
  lastPageLocation = pageLocation;

  window.gtag('event', 'page_view', {
    page_location: pageLocation,
    page_title: document.title,
  });
}
