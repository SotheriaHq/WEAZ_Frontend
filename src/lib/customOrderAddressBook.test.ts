import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDeliveryAddressBook, loadCustomOrderAddressBook, syncDeliveryAddressBook, upsertDeliveryAddress, upsertCustomOrderAddress } from './customOrderAddressBook';
const mocks=vi.hoisted(()=>({get:vi.fn(),put:vi.fn()}));
vi.mock('@/api/httpClient',()=>({apiClient:mocks}));
const user='fixture-user';
const key='wiez.deliveryAddresses:'+user;
const original={
  id:'canonical', firstName:'Synthetic', lastName:'Shopper', customerName:'Synthetic Shopper',
  contactEmail:'buyer@example.test', phone:'+2348030000000',street:'1 Synthetic Road',apartment:'Unit 4',
  city:'Ikeja',state:'Lagos',postalCode:'100001',country:'Nigeria',updatedAt:'2026-12-01T00:00:00Z'
};
describe('shared checkout address identity',()=>{
  beforeEach(()=>{localStorage.clear();vi.clearAllMocks();mocks.put.mockResolvedValue({});});
  it('seeds identical prior shipping snapshots once and assigns non-empty IDs',()=>{
    const {id:_,...snapshot}=original;
    const first=upsertDeliveryAddress(user,{...snapshot,id:''})[0];
    expect(first.id).toBeTruthy();
    for(let i=0;i<9;i++) expect(upsertDeliveryAddress(user,{...snapshot,street:'  1   synthetic road '})[0].id).toBe(first.id);
    expect(loadDeliveryAddressBook(user)).toHaveLength(1);
  });
  it('reads legacy duplicate IDs without mutating storage and preserves unit/contact differences',()=>{
    const items=[original,{...original,id:'duplicate'},{...original,id:'other-unit',apartment:'Unit 5'},{...original,id:'other-email',contactEmail:'other@example.test'}];
    localStorage.setItem(key,JSON.stringify(items));
    expect(loadDeliveryAddressBook(user).map(x=>x.id)).toEqual(['canonical','other-unit','other-email']);
    expect(loadCustomOrderAddressBook(user)).toHaveLength(3);
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual(items);
  });
  it('synchronizes equivalent local/server rows using the server ID without a spurious write',async()=>{
    localStorage.setItem(key,JSON.stringify([{...original,id:'local-only'}]));
    mocks.get.mockResolvedValue({data:{data:{items:[original,{...original,id:'remote-duplicate'}]}}});
    const result=await syncDeliveryAddressBook(user);
    expect(result.map(x=>x.id)).toEqual(['canonical']);
    expect(mocks.put).not.toHaveBeenCalled();
  });
  it('keeps apartment and postcode when custom request reuses an existing shipping address',()=>{
    localStorage.setItem(key,JSON.stringify([original]));
    const custom=loadCustomOrderAddressBook(user)[0];
    upsertCustomOrderAddress(user,custom);
    expect(loadDeliveryAddressBook(user)).toEqual([original]);
    expect(loadCustomOrderAddressBook(user)).toHaveLength(1);
  });
  it('retains different postcodes and an edited existing ID when address changes',()=>{
    upsertDeliveryAddress(user,original);
    upsertDeliveryAddress(user,{...original,id:'different',postalCode:'100002'});
    expect(loadDeliveryAddressBook(user)).toHaveLength(2);
    upsertDeliveryAddress(user,{...original,street:'2 Synthetic Road'});
    expect(loadDeliveryAddressBook(user)).toHaveLength(2);
    expect(loadDeliveryAddressBook(user)[0]).toMatchObject({id:original.id,street:'2 Synthetic Road'});
  });
});
