import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Catalog from './Catalog';

const mock = vi.hoisted(() => ({
  user: { id:'fixture-owner',type:'BRAND',brandDescription:'Synthetic fashion studio description',brandTags:['test'],brandCountry:'Nigeria' },
  mobile:false,
  storeStatus:undefined as undefined | {isStoreOpen:boolean;isSetupComplete:boolean},
  owner:true,
  cards:[
    { id:'navy-design',entityType:'DESIGN',domain:'DESIGN',ownerId:'fixture-owner',title:'Navy Silver Long Complete Ceremony Garment',name:'Navy Silver',description:'Synthetic Navy Silver',visibility:'PUBLIC',isPublic:true,publicationStatus:'PUBLISHED',itemCount:4,minPrice:139000,brandName:'Synthetic Repeated Atelier',username:'fixture-repeat-brand',coverImage:'/fixture.svg',isThreaded:false,threadsCount:2,commentsCount:3,createdAt:'2026-01-01',updatedAt:'2026-01-01' },
    { id:'ivory-design',entityType:'DESIGN',domain:'DESIGN',ownerId:'fixture-owner',title:'Ivory ceremony',name:'Ivory',description:'Synthetic ivory',visibility:'PUBLIC',isPublic:true,publicationStatus:'PUBLISHED',itemCount:2,minPrice:90000,brandName:'Synthetic Repeated Atelier',username:'fixture-repeat-brand',coverImage:'/fixture.svg',isThreaded:false,threadsCount:0,commentsCount:0,createdAt:'2026-01-01',updatedAt:'2026-01-01' },
  ],
  guestProfile:{id:'fixture-owner',brandFullName:'Synthetic Visitor Brand',username:'fixture-repeat-brand',description:'Synthetic public description'},
  idle:{}, reviewFlags:{readEnabled:false}, displayData:{brandName:'Test Studio',username:'test-studio'},
  dispatch:vi.fn(), fetchCollections:vi.fn(async()=>undefined),
  patch:{getPatched:()=>false,isLoading:()=>false,ensureStatus:vi.fn(),toggleStatus:vi.fn()},
  post:vi.fn(), get:vi.fn(), del:vi.fn(),
}));
vi.mock('react-redux',()=>({useDispatch:()=>mock.dispatch,useSelector:(fn:(state:any)=>unknown)=>fn({
  user:{isAuthenticated:true,profile:mock.owner?mock.user:{id:'fixture-shopper',type:'REGULAR'}},
  ui:{viewportWidth:mock.mobile?390:1440}, engagement:{items:{}}, notifications:{unreadCount:0},
})}));
vi.mock('@/hooks/UseBrandHook',()=>({useBrandProfile:()=>({
  user:mock.owner?mock.user:{id:'fixture-shopper',type:'REGULAR'},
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
const FocusRoute=()=>{
  const location=useLocation(); const navigate=useNavigate();
  return <><p data-testid="focus-route">{location.pathname+location.search}</p><button type="button" onClick={()=>navigate(location.state.returnTo,{replace:true})}>Back to content</button></>;
};
describe('mounted brand content cards',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();mock.storeStatus=undefined;mock.get.mockResolvedValue({data:{}});mock.post.mockResolvedValue({data:{}});
    vi.stubGlobal('matchMedia',vi.fn((media:string)=>({matches:false,media,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})));
    Object.defineProperty(window,'scrollY',{configurable:true,value:420});
    window.scrollTo=vi.fn();
  });
  it.each([[true,false],[true,true],[false,false],[false,true]])('renders compact %s owner %s mobile and restores origin after comments',async(owner,mobile)=>{
    mock.owner=owner;mock.mobile=mobile;
    Object.defineProperty(window,'innerWidth',{configurable:true,value:mobile?390:1440});
    const origin=owner?'/profile?tab=Content&visibility=Public':'/profile/fixture-owner?tab=Content&visibility=Public';
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[origin]}><Routes>
      <Route path="/profile" element={<Catalog/>}/><Route path="/profile/:id" element={<Catalog/>}/>
      <Route path="/designs/:id" element={<FocusRoute/>}/>
    </Routes></MemoryRouter></QueryClientProvider>);
    const filter=await screen.findByPlaceholderText('Filter designs by title or description...');
    fireEvent.change(filter,{target:{value:'Navy Silver'}});
    const card=await screen.findByText('Navy Silver Long Complete Ceremony Garment');
    const root=card.closest('[data-compact-brand-design="true"]') as HTMLElement;
    expect(root).toBeTruthy();
    expect(within(root).queryByText('Synthetic Repeated Atelier')).not.toBeInTheDocument();
    expect(within(root).queryByText('@fixture-repeat-brand')).not.toBeInTheDocument();
    expect(within(root).getByText('4 media',{exact:false})).toBeVisible();
    const media=root.querySelector('[data-card-media]')!;
    expect(media.querySelector('[data-fit="contain"]')).toBeTruthy();
    expect(media.querySelector('[data-thread-target="navy-design"]')).toBeTruthy();
    const actions=within(root).getByRole('group',{name:'Design interactions'});
    expect(media.contains(actions)).toBe(false);
    expect(actions.querySelector('[data-thread-target]')).toBeNull();
    const rail=within(root).getByRole('group',{name:'Thread and Clip'});
    expect(rail.querySelector('[data-thread-target="navy-design"]')).toBeTruthy();
    expect(within(rail).getByText('Clip')).toBeVisible();
    expect(within(actions).getByText('3 Comments')).toBeVisible();
    expect(within(actions).getByText('Share')).toBeVisible();
    fireEvent.click(actions);
    expect(screen.queryByTestId('focus-route')).not.toBeInTheDocument();
    const clip=within(root).getByRole('button',{name:owner?/Clip unavailable/:/Clip/i});
    expect(owner?clip.hasAttribute('disabled'):!clip.hasAttribute('disabled')).toBe(true);
    expect(within(root).getByRole('button',{name:/View design: Navy Silver/})).toBeVisible();
    expect(screen.queryByText('Ivory ceremony')).not.toBeInTheDocument();
    fireEvent.click(within(root).getByRole('button',{name:/Open comments .*Navy Silver/}));
    expect(await screen.findByTestId('focus-route')).toHaveTextContent('/designs/navy-design?comments=1');
    fireEvent.click(screen.getByRole('button',{name:'Back to content'}));
    await waitFor(()=>expect(screen.getByPlaceholderText('Filter designs by title or description...')).toHaveValue('Navy Silver'));
    await waitFor(()=>expect(window.scrollTo).toHaveBeenCalledWith(0,420));
    expect(screen.queryByText('Ivory ceremony')).not.toBeInTheDocument();
    expect(mock.post).not.toHaveBeenCalled();
  });
  it.each([false,true])('does not call public Reviews for a definitively closed own store (setup complete %s)',async(isSetupComplete)=>{
    mock.owner=true;mock.mobile=false;mock.storeStatus={isStoreOpen:false,isSetupComplete};
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/profile?tab=Reviews']}><Routes>
      <Route path="/profile" element={<Catalog/>}/><Route path="/studio" element={<FocusRoute/>}/>
    </Routes></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('Reviews are not publicly visible')).toBeVisible();
    expect(screen.queryByText('No verified reviews yet.')).not.toBeInTheDocument();
    expect(mock.get.mock.calls.some(([path])=>typeof path==='string' && path.startsWith('/reviews/brand/'))).toBe(false);
    if(isSetupComplete){
      fireEvent.click(screen.getByRole('button',{name:'Open Studio Reviews'}));
      expect(await screen.findByTestId('focus-route')).toHaveTextContent('/studio?tab=reviews');
    }else expect(screen.getByText('Complete store setup to access Studio Reviews.')).toBeVisible();
  });

});
