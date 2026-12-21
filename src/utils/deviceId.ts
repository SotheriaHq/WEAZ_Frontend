import { analyticsPermitted } from '@/privacy/consent';

export const WEB_DEVICE_ID_STORAGE_KEY = 'wiez.market.anonymousSessionId.v1';

export const ARU_DEVICE_ID_HEADER = 'x-aru-device-id';
export const WIEZ_DEVICE_ID_HEADER = 'x-wiez-device-id';
export const DEVICE_ID_HEADER = ARU_DEVICE_ID_HEADER;

const createId = () => {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `anon_${random}`;
};

export const getWebDeviceId = (): string | null => {
  if (typeof window === 'undefined' || !analyticsPermitted()) return null;
  try {
    const existing = window.localStorage.getItem(WEB_DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = createId();
    window.localStorage.setItem(WEB_DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
};
