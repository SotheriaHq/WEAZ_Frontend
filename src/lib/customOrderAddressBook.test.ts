import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deliveryAddressIdentity, findSavedDeliveryAddress, loadDeliveryAddressBook,
  syncDeliveryAddressBook, upsertCustomOrderAddress, upsertDeliveryAddress,
} from './customOrderAddressBook';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: api }));
const owner = 'address-book-fixture';
const key = `wiez.deliveryAddresses:${owner}`;
const address = {
  id:'', firstName:'Ada', lastName:'Test', customerName:'Ada Test',
  contactEmail:'ada@example.test', phone:'+2348030000000',
  street:'1 Allen Avenue', apartment:'Flat 2', city:'Ikeja', state:'Lagos',
  postalCode:'100001', country:'Nigeria', updatedAt:'2026-12-22T10:00:00.000Z',
};
const response = (items: unknown[]) => ({ data: { data: { items } } });

describe('saved delivery address canonical identity', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
  });

  it('repairs blank legacy IDs once and never duplicates repeated order-history seeds', () => {
    localStorage.setItem(key, JSON.stringify(Array.from({length:8}, () => address)));
    const first = loadDeliveryAddressBook(owner);
    expect(first).toHaveLength(1);
    expect(first[0].id.trim()).not.toBe('');
    expect(loadDeliveryAddressBook(owner)).toEqual(first);
    const repeated = upsertDeliveryAddress(owner, {...address,id:'  ',street:'1  ALLEN Avenue'});
    expect(repeated).toHaveLength(1);
    expect(repeated[0].id).toBe(first[0].id);
    expect(loadDeliveryAddressBook(owner)).toEqual(repeated);
  });

  it('merges a client alias into the canonical server ID and repeated sync does not PUT identical address data', async () => {
    localStorage.setItem(key, JSON.stringify([{...address,id:'local-id'}]));
    api.get.mockResolvedValue(response([{...address,id:'server-id'}]));
    const first = await syncDeliveryAddressBook(owner);
    expect(first.map(entry=>entry.id)).toEqual(['server-id']);
    expect(await syncDeliveryAddressBook(owner)).toEqual(first);
    expect(api.put).not.toHaveBeenCalled();
  });

  it('adopts canonical IDs returned by PUT, and finds the selected saved address even when not first', async () => {
    const newer = {...address,id:'newer-id',updatedAt:'2026-12-22T11:00:00.000Z',apartment:'Flat 3'};
    const selected = {...address,id:'selected-local'};
    localStorage.setItem(key,JSON.stringify([newer,selected]));
    api.get.mockResolvedValue(response([newer]));
    api.put.mockResolvedValue(response([newer,{...selected,id:'selected-server'}]));
    const synced = await syncDeliveryAddressBook(owner);
    expect(synced.map(item=>item.id)).toEqual(['newer-id','selected-server']);
    expect(findSavedDeliveryAddress(synced,selected)?.id).toBe('selected-server');
    expect(loadDeliveryAddressBook(owner)).toEqual(synced);
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('retains distinct apartments, postcodes, contact details and edits selected addresses by ID', () => {
    const records = [
      {...address,id:'one'}, {...address,id:'two',apartment:'Flat 3'},
      {...address,id:'three',postalCode:'100002'},
      {...address,id:'four',contactEmail:'other@example.test'},
      {...address,id:'five',phone:'+2348030000001'},
    ];
    records.forEach(item=>upsertDeliveryAddress(owner,item));
    expect(loadDeliveryAddressBook(owner)).toHaveLength(5);
    const changed = upsertDeliveryAddress(owner, {...records[1],apartment:'Flat 7',updatedAt:'2026-12-22T11:00:00Z'});
    expect(changed).toHaveLength(5);
    expect(changed.find(entry=>entry.id==='two')?.apartment).toBe('Flat 7');
    expect(new Set(changed.map(deliveryAddressIdentity)).size).toBe(5);
  });

  it('retains apartment/postcode when editing a selected custom-order address with the same destination', () => {
    upsertDeliveryAddress(owner,{...address,id:'selected'});
    upsertCustomOrderAddress(owner,{id:'selected',customerName:'Ada Test',contactEmail:'new@example.test',
      contactPhone:address.phone,street:address.street,city:address.city,state:address.state,country:address.country});
    expect(loadDeliveryAddressBook(owner)).toMatchObject([{id:'selected',apartment:'Flat 2',postalCode:'100001',contactEmail:'new@example.test'}]);
  });
});
