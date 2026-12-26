import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreGeneralSettings from './StoreGeneralSettings';
import { queryKeys } from '@/query/queryKeys';

const mocks = vi.hoisted(() => ({
  actor: { id: 'fixture-owner', type: 'BRAND', storeId: 'fixture-brand' },
  load: vi.fn(), open: vi.fn(), close: vi.fn(), updatePolicies: vi.fn(), updateName: vi.fn(), updateProfile: vi.fn(),
}));
vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: mocks.actor } }),
}));
vi.mock('@/api/StoreApi', () => ({
  getStoreGeneralSettings: mocks.load, openStore: mocks.open, closeStore: mocks.close,
  updateStorePolicies: mocks.updatePolicies, updateStoreName: mocks.updateName, updateStoreProfile: mocks.updateProfile,
}));
vi.mock('@/api/LegalApi', () => ({
  getRequiredLegalAcceptances: vi.fn(), LEGAL_STORE_PUBLISH_DOCUMENT_KEYS: [],
}));
vi.mock('@/hooks/useStoreSetupStatus', () => ({ primeStoreSetupStatusCache: vi.fn() }));

const data = (isStoreOpen: boolean, brandId = 'fixture-brand') => ({
  brandId, storeName: 'Synthetic Store', slug: 'synthetic-store', tagline: 'Synthetic tagline',
  description: 'Synthetic description', logo: '', banner: '', tags: [],
  contactEmail: 'fixture@example.test', contactEmailPublic: false, isEmailVerified: true,
  isStoreOpen, isSetupComplete: true, missingFields: [], storeNameLastChangedAt: null,
  storeNameNextAllowedAt: null, responseTimeSla: 'same-day',
});
let client: QueryClient;
const view=()=> <QueryClientProvider client={client}><StoreGeneralSettings /></QueryClientProvider>;
beforeEach(()=>{
  vi.clearAllMocks(); localStorage.clear();
  Object.defineProperty(window,'matchMedia',{ configurable:true, writable:true, value:vi.fn((query:string)=>({matches:false,media:query,onchange:null,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn(),dispatchEvent:vi.fn()})) });
  mocks.actor = { id: 'fixture-owner', type: 'BRAND', storeId: 'fixture-brand' };
  client = new QueryClient({defaultOptions:{queries:{retry:false}}});
});
afterEach(()=>{cleanup();client.clear();});
describe('Store General Settings authoritative status',()=>{
  it.each([true,false])('shows unknown before confirmed store state %s and never invents response performance',async(isOpen)=>{
    let resolve!: (result: ReturnType<typeof data>) => void;
    mocks.load.mockImplementationOnce(()=>new Promise(callback=>{resolve=callback;}));
    render(view());
    expect(screen.getByRole('status')).toHaveTextContent('CHECKING STATUS');
    expect(screen.queryByText('PAUSED',{exact:true})).toBeNull();
    expect(screen.queryByText('LIVE',{exact:true})).toBeNull();
    expect(screen.queryByRole('link',{name:'View Store'})).toBeNull();
    expect(screen.queryByText('View status history')).toBeNull();
    expect(screen.getByRole('button',{name:'Checking status…'})).toBeDisabled();
    expect(screen.queryByText(/4\.2 hours/)).toBeNull();
    expect(screen.getByText('Not available yet')).toBeVisible();
    await act(async()=>resolve(data(isOpen)));
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent(isOpen?'LIVE':'PAUSED'));
    expect(screen.getByRole('button',{name:isOpen?'Go On Break':'Go Live'})).toBeEnabled();
    if(isOpen) expect(screen.getByRole('link',{name:'View Store'})).toHaveAttribute('href','/brand/synthetic-store');
    else expect(screen.queryByRole('link',{name:'View Store'})).toBeNull();
    expect(screen.getByText(isOpen?'Your store is currently visible to customers and accepting orders.':'Your store is paused and not accepting new orders.')).toBeVisible();
    expect(mocks.open).not.toHaveBeenCalled(); expect(mocks.close).not.toHaveBeenCalled();
  });
  it('does not advertise a paused store on fetch failure and disables writes',async()=>{
    mocks.load.mockRejectedValueOnce(new Error('Synthetic offline response'));
    render(view());
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your saved store settings');
    expect(screen.queryByText('PAUSED',{exact:true})).toBeNull();
    expect(screen.queryByText('LIVE',{exact:true})).toBeNull();
    expect(mocks.open).not.toHaveBeenCalled(); expect(mocks.close).not.toHaveBeenCalled();
  });
  it('updates status even while an independent unsaved settings draft is dirty',async()=>{
    mocks.load.mockResolvedValueOnce(data(true));
    render(view());
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('LIVE'));
    const tagline=screen.getByDisplayValue('Synthetic tagline');
    fireEvent.change(tagline,{target:{value:'Unsaved tagline'}});
    await act(async()=>{client.setQueryData(queryKeys.store.generalSettings('fixture-owner','fixture-brand'),data(false));});
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('PAUSED'));
    expect(tagline).toHaveValue('Unsaved tagline');
    expect(mocks.open).not.toHaveBeenCalled(); expect(mocks.close).not.toHaveBeenCalled();
  });
});
