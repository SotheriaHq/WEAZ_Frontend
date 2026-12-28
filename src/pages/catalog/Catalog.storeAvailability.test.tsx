import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Catalog from './Catalog';

const mock = vi.hoisted(() => ({
  user: { id:'fixture-owner',type:'BRAND',brandDescription:'Synthetic fashion studio description',brandTags:['test'],brandCountry:'Nigeria' },
  mobile:false,
  storeStatus:undefined as undefined | {isStoreOpen:boolean;isSetupComplete:boolean},
  owner:true,
  signedIn:true,
  cards:[
    { id:'navy-design',entityType:'DESIGN',domain:'DESIGN',ownerId:'fixture-owner',title:'Navy Silver Long Complete Ceremony Garment',name:'Navy Silver',description:'Synthetic Navy Silver',visibility:'PUBLIC',isPublic:true,publicationStatus:'PUBLISHED',itemCount:4,minPrice:139000,brandName:'Synthetic Repeated Atelier',username:'fixture-repeat-brand',coverImage:'/fixture.svg',isThreaded:false,threadsCount:2,commentsCount:3,createdAt:'2026-01-01',updatedAt:'2026-01-01' },
    { id:'ivory-design',entityType:'DESIGN',domain:'DESIGN',ownerId:'fixture-owner',title:'Ivory ceremony',name:'Ivory',description:'Synthetic ivory',visibility:'PUBLIC',isPublic:true,publicationStatus:'PUBLISHED',itemCount:2,minPrice:90000,brandName:'Synthetic Repeated Atelier',username:'fixture-repeat-brand',coverImage:'/fixture.svg',isThreaded:false,threadsCount:0,commentsCount:0,createdAt:'2026-01-01',updatedAt:'2026-01-01' },
  ],
  guestProfile:{id:'fixture-owner',brandFullName:'Synthetic Visitor Brand',username:'fixture-repeat-brand',description:'Synthetic public description',storeStatus:undefined as string | undefined,storeAvailability:undefined as string | undefined,isStoreOpen:undefined as boolean | undefined,verificationStatus:undefined as string | undefined},
  ownerProfile:undefined as undefined | {storeAvailability:string;storeStatus:string;verificationStatus:string},
  idle:{}, reviewFlags:{readEnabled:false}, displayData:{brandName:'Test Studio',username:'test-studio'},
  dispatch:vi.fn(), fetchCollections:vi.fn(async()=>undefined),
  patch:{getPatched:()=>false,isLoading:()=>false,ensureStatus:vi.fn(),toggleStatus:vi.fn()},
  post:vi.fn(), get:vi.fn(), del:vi.fn(),
}));
vi.mock('react-redux',()=>({useDispatch:()=>mock.dispatch,useSelector:(fn:(state:any)=>unknown)=>fn({
  user:{isAuthenticated:mock.signedIn,profile:mock.owner?mock.user:mock.signedIn?{id:'fixture-shopper',type:'REGULAR'}:null},
  ui:{viewportWidth:mock.mobile?390:1440}, engagement:{items:{}}, notifications:{unreadCount:0},
})}));
vi.mock('@/hooks/UseBrandHook',()=>({useBrandProfile:()=>({
  user:mock.owner?mock.user:mock.signedIn?{id:'fixture-shopper',type:'REGULAR'}:null,
  brandProfile:mock.owner?mock.ownerProfile:undefined,
  collections:mock.owner?mock.cards:[],fetchCollections:mock.fetchCollections,reviewFlags:mock.reviewFlags,displayData:mock.displayData,
})}));
vi.mock('@/hooks/useSignedFileUrl',()=>({useSignedFileUrl:()=>({})}));
vi.mock('@/context/BrandPatchContext',()=>({useBrandPatchState:()=>mock.patch}));
vi.mock('@/lib/brandAccess',async(importOriginal)=>({...await importOriginal<typeof import('@/lib/brandAccess')>(),canManageCatalog:(u:{type?:string})=>u?.type==='BRAND'}));
vi.mock('@/query/queries',async(importOriginal)=>({...await importOriginal<typeof import('@/query/queries')>(),
  refreshOwnerCatalogQueries:vi.fn(),useStoreStatusQuery:()=>mock.storeStatus?{data:mock.storeStatus}:mock.idle,
  useBrandCollectionsQuery:(filters:{onlyDeleted?:boolean;ownerId?:string})=>!mock.owner&&!filters.onlyDeleted?{data:mock.cards}:mock.idle,
  useMyDraftCollectionsQuery:()=>mock.idle,useBrandPrivateAccessStatesQuery:()=>mock.idle,
  useBrandProfileQuery:()=>mock.owner?mock.idle:{data:mock.guestProfile},
  useSavedBatchStatusQuery:()=>mock.idle,useThreadedStatusQuery:()=>mock.idle,
}));
vi.mock('@/components/catalog/OwnerCatalogMediaHeader',()=>({default:()=> <h1>Owner catalog</h1>}));
vi.mock('@/components/catalog/ProfileHeader',()=>({default:()=> <h1>Visitor catalog</h1>}));
vi.mock('@/components/profile/ProfileHeaderQuickEditModal',()=>({default:()=>null}));
vi.mock('@/components/qr/BrandQrModal',()=>({default:()=>null}));
vi.mock('@/components/profile/ProfileImageModal',()=>({default:()=>null}));
vi.mock('@/components/profile/ManageAccessModal',()=>({default:()=>null}));
vi.mock('@/components/content-integrity/ContentReviewDecisionModal',()=>({default:()=>null}));
vi.mock('@/components/media/MediaRenderer',()=>({default:({src,alt,fit}:{src:string;alt:string;fit:string})=><img src={src} alt={alt} data-fit={fit}/>}));
vi.mock('@/components/ImageWithFallback',()=>({default:()=>null}));
vi.mock('@/components/ui/ThreadButton',()=>({default:({contentId,variant}:{contentId:string;variant:string})=><button type="button" data-thread-target={contentId} data-thread-variant={variant} onClick={e=>e.stopPropagation()}>Thread</button>}));
vi.mock('@/api/httpClient',async(importOriginal)=>({...await importOriginal<typeof import('@/api/httpClient')>(),apiClient:{post:mock.post,get:mock.get,delete:mock.del}}));
vi.mock('@/pages/placeholders/ComingSoon',()=>({default:({title}:{title:string})=><output>{title}</output>}));

function showCatalog(owner: boolean) {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[owner ? '/profile?tab=Content' : '/profile/fixture-owner?tab=Content']}><Routes>
    <Route path="/profile" element={<Catalog/>}/>
    <Route path="/profile/:id" element={<Catalog/>}/>
  </Routes></MemoryRouter></QueryClientProvider>);
}

describe('Store tab availability badge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.storeStatus=undefined;
    mock.guestProfile.storeStatus=undefined;
    mock.guestProfile.storeAvailability=undefined;
    mock.ownerProfile=undefined;
    mock.guestProfile.verificationStatus=undefined;
    mock.guestProfile.isStoreOpen=undefined;
    mock.get.mockResolvedValue({data:{}});
    mock.post.mockResolvedValue({data:{}});
    vi.stubGlobal('matchMedia',vi.fn((media:string)=>({matches:false,media,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})));
    window.scrollTo=vi.fn();
  });

  it.each([
    ['OPEN', true, 'Open', 'store-open'],
    ['OPEN', false, 'Closed', 'store-closed'],
    ['CLOSED', false, 'Closed', 'store-closed'],
    ['PENDING_VERIFICATION', false, 'Limited', 'store-limited'],
    ['CUSTOM_ONLY', false, 'Limited', 'store-limited'],
    ['UNAVAILABLE', false, 'Limited', 'store-limited'],
  ] as const)('displays a legible public %s (%s) glyph with the actual status and no inventory count', async (status, open, label, icon) => {
    mock.owner=false; mock.signedIn=false; mock.mobile=true;
    mock.guestProfile.storeStatus=status; mock.guestProfile.isStoreOpen=open;
    showCatalog(false);
    const tab=await screen.findByRole('tab',{name:`Store (${label})`});
    const badge=tab.querySelector('[data-store-status]')!;
    expect(badge).toBeVisible();
    expect(within(badge as HTMLElement).queryByText(label,{exact:true})).not.toBeInTheDocument();
    expect(badge.className).not.toMatch(/bg-|rounded-full/);
    expect(badge.querySelector(`svg[data-aru-icon="${icon}"]`)).toHaveAttribute('width','23');
    expect(tab).not.toHaveTextContent(/\d/);
    if (label==='Open') expect(badge).toHaveAttribute('title','Store open — store setup complete');
  });

  it.each([
    ['NOT_SUBMITTED', 'Limited', 'store-limited'],
    ['PHYSICAL_PENDING', 'Limited', 'store-limited'],
    ['APPROVED', 'Open', 'store-open'],
  ] as const)('does not call an open store Open while its brand is %s and cannot take orders', async (verification, label, icon) => {
    mock.owner=false; mock.signedIn=false; mock.mobile=true;
    mock.guestProfile.storeStatus='OPEN'; mock.guestProfile.isStoreOpen=true; mock.guestProfile.verificationStatus=verification;
    showCatalog(false);
    const tab=await screen.findByRole('tab',{name:`Store (${label})`});
    expect(tab.querySelector(`svg[data-aru-icon="${icon}"]`)).toBeInTheDocument();
  });

  it.each([
    ['LIMITED', 'OPEN', true, undefined, 'Limited', 'store-limited'],
    ['LIMITED', 'OPEN', true, 'APPROVED', 'Limited', 'store-limited'],
    ['CLOSED', 'PENDING_VERIFICATION', false, 'PENDING', 'Closed', 'store-closed'],
    ['CLOSED', 'OPEN', true, 'APPROVED', 'Closed', 'store-closed'],
    ['OPEN', 'OPEN', false, 'APPROVED', 'Closed', 'store-closed'],
    ['OPEN', 'OPEN', true, 'NOT_SUBMITTED', 'Limited', 'store-limited'],
    ['OPEN', 'PENDING_VERIFICATION', true, 'APPROVED', 'Open', 'store-open'],
    ['unexpected', 'OPEN', true, 'APPROVED', 'Open', 'store-open'],
  ] as const)('prefers valid canonical %s over legacy %s with open=%s and verification=%s', async (availability, legacy, open, verification, label, icon) => {
    mock.owner=false; mock.signedIn=false; mock.mobile=true;
    mock.guestProfile.storeAvailability=availability;
    mock.guestProfile.storeStatus=legacy;
    mock.guestProfile.isStoreOpen=open;
    mock.guestProfile.verificationStatus=verification;
    showCatalog(false);
    const tab=await screen.findByRole('tab',{name:`Store (${label})`});
    expect(tab.querySelector('[data-store-status]')).toHaveAttribute('data-store-status',label.toUpperCase());
    expect(tab.querySelector(`svg[data-aru-icon="${icon}"]`)).toHaveAttribute('width','23');
  });

  it('does not advertise a closed owner store against a stale canonical Open profile', async()=>{
    mock.owner=true;mock.signedIn=true;mock.mobile=false;
    mock.ownerProfile={storeAvailability:'OPEN',storeStatus:'OPEN',verificationStatus:'APPROVED'};
    mock.storeStatus={isStoreOpen:false,isSetupComplete:true};
    showCatalog(true);
    const tab=await screen.findByRole('tab',{name:'Store (Closed)'});
    expect(tab.querySelector('svg[data-aru-icon="store-closed"]')).toBeVisible();
    expect(tab.querySelector('svg[data-aru-icon="store-open"]')).toBeNull();
  });

  it.each([true,false])('shows the owning brand’s real store boolean (%s)', async open => {
    mock.owner=true;mock.signedIn=true;mock.mobile=false;
    mock.storeStatus={isStoreOpen:open,isSetupComplete:true};
    showCatalog(true);
    const label=open?'Open':'Closed';
    const tab=await screen.findByRole('tab',{name:`Store (${label})`});
    expect(tab.querySelector('[data-store-status]')).toHaveAttribute('data-store-status', label.toUpperCase());
  });

  it('does not advertise an incomplete owner store as Open even if its open boolean is stale', async()=>{
    mock.owner=true;mock.signedIn=true;mock.mobile=true;
    mock.storeStatus={isStoreOpen:true,isSetupComplete:false};
    showCatalog(true);
    const tab=await screen.findByRole('tab',{name:'Store (Closed)'});
    expect(tab.querySelector('svg[data-aru-icon="store-closed"]')).toBeVisible();
    expect(tab.querySelector('svg[data-aru-icon="store-open"]')).toBeNull();
  });

  it('does not invent an open glyph when the visitor status is unavailable or explicitly unknown', async()=>{
    mock.owner=false;mock.signedIn=false;mock.mobile=true;
    mock.guestProfile.storeStatus='UNKNOWN';mock.guestProfile.isStoreOpen=true;
    showCatalog(false);
    const tab=await screen.findByRole('tab',{name:'Store'});
    expect(tab.querySelector('[data-store-status]')).toBeNull();
  });

  it('does not invent a badge for unknown status', async ()=>{
    mock.owner=false;mock.signedIn=false;mock.mobile=false;
    showCatalog(false);
    const tab=await screen.findByRole('tab',{name:'Store'});
    expect(tab.querySelector('[data-store-status]')).toBeNull();
  });
});
