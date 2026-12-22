import { apiClient } from '@/api/httpClient';
import type { ShippingAddress } from '@/api/StoreApi';
import { isValidPhone, normalizePhoneToE164 } from '@/utils/phoneNumber';

export interface SavedDeliveryAddress {
  id: string;
  firstName: string;
  lastName: string;
  customerName: string;
  contactEmail: string;
  phone: string;
  street: string;
  apartment: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  updatedAt: string;
}

export interface CustomOrderSavedAddress {
  id: string;
  customerName: string;
  contactEmail: string;
  contactPhone: string;
  street: string;
  city: string;
  state: string;
  country: string;
  updatedAt: string;
}

const DELIVERY_ADDRESS_BOOK_PREFIX = 'wiez.deliveryAddresses';
const LEGACY_CUSTOM_ORDER_PREFIX = 'wiez.customOrderAddresses';

const getStorageKey = (prefix: string, userId?: string | null) =>
  `${prefix}:${userId && userId.trim() ? userId.trim() : 'guest'}`;

const safeWindow = () =>
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const createDeliveryAddressId = () => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `addr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const splitName = (fullName: string) => {
  const tokens = fullName.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { firstName: '', lastName: '' };
  }
  if (tokens.length === 1) {
    return { firstName: tokens[0], lastName: '' };
  }

  return {
    firstName: tokens[0],
    lastName: tokens.slice(1).join(' '),
  };
};

const normalizeDeliveryAddress = (
  raw: Partial<SavedDeliveryAddress> & {
    contactPhone?: string | null;
  },
): SavedDeliveryAddress | null => {
  const explicitCustomerName = String(raw.customerName ?? '').trim();
  const nameParts = splitName(explicitCustomerName);
  const rawFirstName = String(raw.firstName ?? '').trim();
  const rawLastName = String(raw.lastName ?? '').trim();
  const hasSplitName = Boolean(rawFirstName || rawLastName);
  const firstName = hasSplitName ? rawFirstName : nameParts.firstName;
  const lastName = hasSplitName ? rawLastName : nameParts.lastName;
  const customerName = explicitCustomerName || [firstName, lastName].filter(Boolean).join(' ').trim();
  const contactEmail = String(raw.contactEmail ?? '').trim();
  const rawPhone = String(raw.phone ?? raw.contactPhone ?? '').trim();
  const phone = normalizePhoneToE164(rawPhone) ?? '';
  const street = String(raw.street ?? '').trim();
  const apartment = String(raw.apartment ?? '').trim();
  const city = String(raw.city ?? '').trim();
  const state = String(raw.state ?? '').trim();
  const postalCode = String(raw.postalCode ?? '').trim();
  const country = String(raw.country ?? 'Nigeria').trim() || 'Nigeria';

  if (!customerName || !street || !city || !state || !phone || !isValidPhone(phone)) {
    return null;
  }

  return {
    id: String(raw.id ?? '').trim() || createDeliveryAddressId(),
    firstName,
    lastName,
    customerName,
    contactEmail,
    phone,
    street,
    apartment,
    city,
    state,
    postalCode,
    country,
    updatedAt: new Date(Number.isFinite(Date.parse(String(raw.updatedAt ?? ''))) ? Date.parse(String(raw.updatedAt)) : 0).toISOString(),
  };
};

export const deliveryAddressIdentity = (
  address: Pick<SavedDeliveryAddress, 'firstName' | 'lastName' | 'customerName' | 'contactEmail' | 'phone' | 'street' | 'apartment' | 'city' | 'state' | 'postalCode' | 'country'>,
): string => {
  const normalize = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  return JSON.stringify([
    address.firstName, address.lastName, address.customerName, address.contactEmail,
    normalizePhoneToE164(address.phone) ?? address.phone, address.street, address.apartment,
    address.city, address.state, address.postalCode, address.country,
  ].map(normalize));
};

export const findSavedDeliveryAddress = (
  addresses: SavedDeliveryAddress[],
  draft: SavedDeliveryAddress,
): SavedDeliveryAddress | undefined =>
  addresses.find(entry => entry.id === draft.id && deliveryAddressIdentity(entry) === deliveryAddressIdentity(draft))
  ?? addresses.find(entry => deliveryAddressIdentity(entry) === deliveryAddressIdentity(draft));

const canonicalAddressList = (
  local: SavedDeliveryAddress[],
  server: SavedDeliveryAddress[] = [],
): SavedDeliveryAddress[] => {
  const byId = new Map<string, SavedDeliveryAddress>();
  for (const entry of [...local, ...server]) {
    const previous = byId.get(entry.id);
    if (!previous || entry.updatedAt >= previous.updatedAt) byId.set(entry.id, entry);
  }
  const remoteIds = new Map<string, string>();
  for (const entry of [...server].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const identity = deliveryAddressIdentity(entry);
    const effective = byId.get(entry.id);
    if (effective && deliveryAddressIdentity(effective) === identity && !remoteIds.has(identity)) remoteIds.set(identity, entry.id);
  }
  const identities = new Set<string>();
  const ids = new Set<string>();
  const result: SavedDeliveryAddress[] = [];
  for (const entry of [...byId.values()].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const identity = deliveryAddressIdentity(entry);
    const id = remoteIds.get(identity) ?? entry.id;
    if (identities.has(identity) || ids.has(id)) continue;
    identities.add(identity);
    ids.add(id);
    result.push({ ...entry, id });
    if (result.length >= 10) break;
  }
  return result;
};

const readStorage = (storageKey: string) => {
  if (!safeWindow()) return [] as SavedDeliveryAddress[];

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const normalized = canonicalAddressList(parsed
      .map((entry) =>
        normalizeDeliveryAddress(
          (entry && typeof entry === 'object' ? entry : {}) as Partial<SavedDeliveryAddress> & { contactPhone?: string | null },
        ),
      )
      .filter((entry): entry is SavedDeliveryAddress => Boolean(entry)));
    // Persist repaired legacy IDs once instead of generating a fresh ID at each read.
    if (JSON.stringify(parsed) !== JSON.stringify(normalized)) {
      try { window.localStorage.setItem(storageKey, JSON.stringify(normalized)); } catch { /* read remains usable */ }
    }
    return normalized;
  } catch {
    return [];
  }
};

const ensureMigrated = (userId?: string | null) => {
  if (!safeWindow()) return [] as SavedDeliveryAddress[];

  const deliveryKey = getStorageKey(DELIVERY_ADDRESS_BOOK_PREFIX, userId);
  const current = readStorage(deliveryKey);
  if (current.length > 0) return current;

  const legacyKey = getStorageKey(LEGACY_CUSTOM_ORDER_PREFIX, userId);
  const legacyEntries = readStorage(legacyKey);
  if (legacyEntries.length === 0) return [];

  window.localStorage.setItem(deliveryKey, JSON.stringify(legacyEntries));
  return legacyEntries;
};

const normalizeAddressList = (addresses: SavedDeliveryAddress[]) => canonicalAddressList(addresses.map(normalizeDeliveryAddress).filter((entry): entry is SavedDeliveryAddress => Boolean(entry)));

const saveRecords = (
  userId: string | null | undefined,
  addresses: SavedDeliveryAddress[],
) => {
  if (!safeWindow()) return;
  window.localStorage.setItem(
    getStorageKey(DELIVERY_ADDRESS_BOOK_PREFIX, userId),
    JSON.stringify(normalizeAddressList(addresses)),
  );
};

export const loadDeliveryAddressBook = (userId?: string | null) => {
  const migrated = ensureMigrated(userId);
  if (migrated.length > 0) return migrated;
  return readStorage(getStorageKey(DELIVERY_ADDRESS_BOOK_PREFIX, userId));
};

export const saveDeliveryAddressBook = (
  userId: string | null | undefined,
  addresses: SavedDeliveryAddress[],
) => {
  saveRecords(userId, addresses);
};

export const upsertDeliveryAddress = (
  userId: string | null | undefined,
  address: Partial<SavedDeliveryAddress> & { contactPhone?: string | null },
) => {
  const normalized = normalizeDeliveryAddress({ ...address, updatedAt: address.updatedAt ?? new Date().toISOString() });
  if (!normalized) {
    return loadDeliveryAddressBook(userId);
  }

  const existing = loadDeliveryAddressBook(userId);
  const exact = existing.find(entry => deliveryAddressIdentity(entry) === deliveryAddressIdentity(normalized));
  const editing = existing.find(entry => entry.id === normalized.id);
  const id = editing?.id ?? exact?.id ?? normalized.id;
  const updatedAt = exact && exact.updatedAt > normalized.updatedAt ? exact.updatedAt : normalized.updatedAt;
  const next = canonicalAddressList([{ ...normalized, id, updatedAt }, ...existing.filter(entry =>
    entry.id !== id && deliveryAddressIdentity(entry) !== deliveryAddressIdentity(normalized),
  )]);
  saveRecords(userId, next);
  return next;
};

export const removeDeliveryAddress = (
  userId: string | null | undefined,
  addressId: string,
) => {
  const next = loadDeliveryAddressBook(userId).filter((entry) => entry.id !== addressId);
  saveRecords(userId, next);
  return next;
};

export const syncDeliveryAddressBook = async (
  userId?: string | null,
): Promise<SavedDeliveryAddress[]> => {
  const local = loadDeliveryAddressBook(userId);
  if (!userId) return local;

  try {
    const res = await apiClient.get('/users/me/delivery-addresses');
    const rawItems = res.data?.data?.items;
    const serverItems = (Array.isArray(rawItems) ? rawItems : [])
      .map((entry) =>
        normalizeDeliveryAddress(entry as Partial<SavedDeliveryAddress> & { contactPhone?: string | null }),
      )
      .filter((entry): entry is SavedDeliveryAddress => Boolean(entry));

    const merged = canonicalAddressList(loadDeliveryAddressBook(userId), serverItems);
    saveRecords(userId, merged);

    const serverById = new Map(serverItems.map((entry) => [entry.id, entry]));
    const serverMissesLocal = merged.some((entry) => {
      const remote = serverById.get(entry.id);
      return !remote || deliveryAddressIdentity(remote) !== deliveryAddressIdentity(entry) || entry.updatedAt > remote.updatedAt;
    });
    if (serverMissesLocal) {
      try {
        const saved = await apiClient.put('/users/me/delivery-addresses', { items: merged });
        const items = saved.data?.data?.items;
        if (Array.isArray(items)) {
          const canonical = canonicalAddressList(items
            .map(entry => normalizeDeliveryAddress((entry && typeof entry === 'object' ? entry : {}) as Partial<SavedDeliveryAddress>))
            .filter((entry): entry is SavedDeliveryAddress => Boolean(entry)));
          const current = loadDeliveryAddressBook(userId);
          if (JSON.stringify(current) !== JSON.stringify(merged)) return current;
          saveRecords(userId, canonical);
          return canonical;
        }
      } catch {
        return merged;
      }
    }
    return merged;
  } catch {
    return local;
  }
};

export const pushDeliveryAddressBook = (
  userId: string | null | undefined,
  addresses: SavedDeliveryAddress[],
) => {
  if (!userId) return;
  void apiClient.put('/users/me/delivery-addresses', { items: normalizeAddressList(addresses) }).catch(() => undefined);
};

export const toShippingAddress = (address: SavedDeliveryAddress): ShippingAddress => ({
  firstName: address.firstName || address.customerName,
  lastName: address.lastName,
  street: address.street,
  apartment: address.apartment,
  city: address.city,
  state: address.state,
  postalCode: address.postalCode,
  country: address.country,
  phone: address.phone,
});

export const loadCustomOrderAddressBook = (userId?: string | null) =>
  loadDeliveryAddressBook(userId)
    .filter((entry) => Boolean(entry.contactEmail.trim()))
    .map<CustomOrderSavedAddress>((entry) => ({
      id: entry.id,
      customerName: entry.customerName,
      contactEmail: entry.contactEmail,
      contactPhone: entry.phone,
      street: entry.street,
      city: entry.city,
      state: entry.state,
      country: entry.country,
      updatedAt: entry.updatedAt,
    }));

export const upsertCustomOrderAddress = (
  userId: string | null | undefined,
  address: Partial<CustomOrderSavedAddress>,
) => {
  const selected = loadDeliveryAddressBook(userId).find(entry => entry.id === address.id);
  const sameDestination = selected && [selected.street, selected.city, selected.state, selected.country]
    .every((value, index) => value.trim().toLowerCase() === String([address.street, address.city, address.state, address.country][index] ?? '').trim().toLowerCase());
  const sameName = selected?.customerName.trim().toLowerCase() === address.customerName?.trim().toLowerCase();
  return upsertDeliveryAddress(userId, {
    id: address.id,
    customerName: address.customerName,
    firstName: sameName ? selected?.firstName : undefined,
    lastName: sameName ? selected?.lastName : undefined,
    contactEmail: address.contactEmail,
    phone: address.contactPhone,
    street: address.street,
    apartment: sameDestination ? selected?.apartment : undefined,
    city: address.city,
    state: address.state,
    postalCode: sameDestination ? selected?.postalCode : undefined,
    country: address.country,
    updatedAt: address.updatedAt,
  }).map<CustomOrderSavedAddress>((entry) => ({
    id: entry.id,
    customerName: entry.customerName,
    contactEmail: entry.contactEmail,
    contactPhone: entry.phone,
    street: entry.street,
    city: entry.city,
    state: entry.state,
    country: entry.country,
    updatedAt: entry.updatedAt,
  }));
};

export const removeCustomOrderAddress = (
  userId: string | null | undefined,
  addressId: string,
) =>
  removeDeliveryAddress(userId, addressId)
    .filter((entry) => Boolean(entry.contactEmail.trim()))
    .map<CustomOrderSavedAddress>((entry) => ({
      id: entry.id,
      customerName: entry.customerName,
      contactEmail: entry.contactEmail,
      contactPhone: entry.phone,
      street: entry.street,
      city: entry.city,
      state: entry.state,
      country: entry.country,
      updatedAt: entry.updatedAt,
    }));
