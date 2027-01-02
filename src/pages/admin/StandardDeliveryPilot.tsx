import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';
import type { AdminUser, AdminBrand, AdminProduct } from '@/types/admin';
import type { ProductDto, ProductVariant } from '@/api/ProductApi';
import Button from '@/components/ui/Button';

const ROOT = '/admin/finance/standard-delivery-pilot';
const uuid = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const label = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const date = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const pilotPreviewError = (failure: unknown): string => {
  const fallback = 'The exact selected test scope is not available. No pilot was issued.';
  if (!failure || typeof failure !== 'object') return fallback;
  const response = (failure as { response?: {status?: unknown; data?: {message?: unknown}} }).response;
  return response?.status === 409 &&
    response.data?.message === 'Selected seller cancellation or return policy is unsupported by this exact standard delivery test pilot'
    ? 'The seller’s current cancellation or return policy does not support this exact test pilot. No pilot was issued.'
    : fallback;
};
type Scope = { shopperId: string; sellerId: string; variantId: string; destinationId: 'ng-la' };
type PermitCapability = { id: string; expiresAt: string; reference: string | null };
type ActivePermit = PermitCapability & { quoteId: string | null; checkoutSessionId: string | null };
type Preview = Scope & {
  sellerOwnerId: string; merchant: string; ttlSeconds: 7200;
  shopperLabel: string; sellerLabel: string; productLabel: string; variantLabel: string;
  activePermit: ActivePermit | null; anotherPilotActive: boolean;
};
type Option = { id: string; label: string };
const rows = <T,>(payload: T[] | { items?: T[] }): T[] => Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
const variantLabel = (v: ProductVariant) => [v.size, v.color, v.sku].filter(label).join(' · ');
function validCapabilityPermit(p:PermitCapability|null): p is PermitCapability {
  return !!p&&uuid(p.id)&&date(p.expiresAt)&&(p.reference===null||label(p.reference));
}
function validPermit(p: ActivePermit | null): p is ActivePermit {
  return validCapabilityPermit(p) && [p.quoteId,p.checkoutSessionId].every(v => v === null || label(v));
}
function exactPreview(p: Preview, scope: Scope): boolean {
  return !!p && p.shopperId === scope.shopperId && p.sellerId === scope.sellerId &&
    p.variantId === scope.variantId && p.destinationId === scope.destinationId && uuid(p.sellerOwnerId) &&
    p.sellerOwnerId !== scope.shopperId && p.ttlSeconds === 7200 && label(p.merchant) &&
    [p.shopperLabel,p.sellerLabel,p.productLabel,p.variantLabel].every(label) &&
    typeof p.anotherPilotActive === 'boolean' && (p.activePermit === null || validPermit(p.activePermit));
}

/** Backend capability is authoritative. No privileged test controls are rendered on missing/false/error. */
export default function StandardDeliveryPilot() {
  const identity = useSyncExternalStore(subscribeAccessToken, getApiSecurityIdentity, () => null);
  return identity ? <PilotCapability key={identity} /> : null;
}

function PilotCapability() {
  const [capability, setCapability] = useState<{activePermit:PermitCapability|null}|null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const session = getApiSessionScope();
    const identity = getApiSecurityIdentity();
    void apiClient.get(ROOT + '/capability', { signal: controller.signal })
      .then(response => {
        if (!controller.signal.aborted && session === getApiSessionScope() && identity === getApiSecurityIdentity())
          {
            const data=unwrapApiResponse<{standardDeliveryPilotAvailable:boolean;activePermit:PermitCapability|null}>(response.data);
            setCapability(data?.standardDeliveryPilotAvailable===true&&(data.activePermit===null||validCapabilityPermit(data.activePermit))?{activePermit:data.activePermit}:null);
          }
      }).catch(() => { if (!controller.signal.aborted) setCapability(null); });
    return () => controller.abort();
  }, []);
  return capability ? <PilotWorkspace initialPermit={capability.activePermit} /> : null;
}

function PilotWorkspace({initialPermit}:{initialPermit:PermitCapability|null}) {
  const [currentPermit,setCurrentPermit]=useState<PermitCapability|null>(initialPermit);
  const [shopperQuery,setShopperQuery] = useState('');
  const [sellerQuery,setSellerQuery] = useState('');
  const [productQuery,setProductQuery] = useState('');
  const [shopperOptions,setShopperOptions] = useState<Option[]>([]);
  const [sellerOptions,setSellerOptions] = useState<Option[]>([]);
  const [productOptions,setProductOptions] = useState<Option[]>([]);
  const [variantOptions,setVariantOptions] = useState<Option[]>([]);
  const [shopperId,setShopperId] = useState('');
  const [sellerId,setSellerId] = useState('');
  const [productId,setProductId] = useState('');
  const [variantId,setVariantId] = useState('');
  const [preview,setPreview] = useState<Preview | null>(null);
  const [reason,setReason] = useState('');
  const [approved,setApproved] = useState(false);
  const [revokeApproved,setRevokeApproved] = useState(false);
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [now,setNow] = useState(Date.now());
  const request = useRef<AbortController | null>(null);
  const session = useRef({ scope: getApiSessionScope(), identity: getApiSecurityIdentity() });
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!preview?.activePermit&&!currentPermit) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [preview?.activePermit,currentPermit]);
  const isCurrent = () => session.current.scope === getApiSessionScope() && session.current.identity === getApiSecurityIdentity();
  const scope: Scope = { shopperId,sellerId,variantId,destinationId:'ng-la' };
  const ready = uuid(shopperId) && uuid(sellerId) && uuid(variantId);
  const exact = preview && exactPreview(preview, scope);
  const active = exact && preview.activePermit && Date.parse(preview.activePermit.expiresAt) > now ? preview.activePermit : null;
  const fallbackActive=!active&&currentPermit&&Date.parse(currentPermit.expiresAt)>now?currentPermit:null;
  const clearPreview = () => { setPreview(null); setApproved(false); setRevokeApproved(false); setReason(''); setFeedback(''); };
  const run = async (action: (signal: AbortSignal, current: () => boolean) => Promise<void>, error: string | ((failure: unknown) => string) = 'Could not complete this read. Try again.', onFailure?:()=>void) => {
    if (request.current || !isCurrent()) return;
    const ctl = new AbortController(); request.current = ctl;
    const current = () => !ctl.signal.aborted && isCurrent();
    setBusy(true); setFeedback('');
    try { await action(ctl.signal,current); }
    catch (failure) { if (current()) { setApproved(false); setRevokeApproved(false); setFeedback(typeof error === 'function' ? error(failure) : error); onFailure?.(); } }
    finally { if (request.current === ctl) request.current = null; if(current())setBusy(false); }
  };
  const lookupShopper = () => { clearPreview(); setShopperId(''); setShopperOptions([]); void run(async (signal,current) => {
    const r = await apiClient.get('/admin/users', { params:{q:shopperQuery.trim(),role:'User',type:'REGULAR',status:'ACTIVE',limit:'25'},signal });
    const data = rows(unwrapApiResponse<AdminUser[] | {items:AdminUser[]}>(r.data));
    if(current())setShopperOptions(data.filter(u=>uuid(u.id)&&u.role==='User'&&u.type==='REGULAR'&&u.status==='ACTIVE'&&label(u.username)).map(u=>({id:u.id,label:'@'+u.username})));
  }); };
  const lookupSeller = () => { clearPreview(); setSellerId(''); setSellerOptions([]); setProductId('');setProductOptions([]);setVariantId('');setVariantOptions([]); void run(async(signal,current)=>{
    const r = await apiClient.get('/admin/brands',{params:{q:sellerQuery.trim(),isStoreOpen:'true',limit:'25'},signal});
    const data=rows(unwrapApiResponse<AdminBrand[]|{items:AdminBrand[]}>(r.data));
    if(current())setSellerOptions(data.filter(b=>uuid(b.id)&&label(b.name)&&b.isStoreOpen===true&&b.verificationStatus==='APPROVED').map(b=>({id:b.id,label:b.name!})));
  }); };
  const lookupProduct = () => { clearPreview();setProductId('');setProductOptions([]);setVariantId('');setVariantOptions([]);void run(async(signal,current)=>{
    const r=await apiClient.get('/admin/products',{params:{q:productQuery.trim(),isActive:'true',limit:'25'},signal});
    const data=rows(unwrapApiResponse<AdminProduct[]|{items:AdminProduct[]}>(r.data));
    if(current())setProductOptions(data.filter(p=>uuid(p.id)&&p.brandId===sellerId&&p.isActive===true&&p.publicationStatus==='PUBLISHED'&&label(p.name)).map(p=>({id:p.id,label:p.name})));
  }); };
  const loadVariants = (id:string) => { clearPreview();setProductId(id);setVariantId('');setVariantOptions([]);if(!uuid(id))return;void run(async(signal,current)=>{
    const r=await apiClient.get('/products/'+encodeURIComponent(id),{signal});
    const p=unwrapApiResponse<ProductDto>(r.data);
    if(p.id!==id||p.brandId!==sellerId||p.publicationStatus!=='PUBLISHED'||p.trackInventory!==true||!Array.isArray(p.variants))throw Error('Product mismatch');
    if(current())setVariantOptions(p.variants.filter(v=>uuid(v.id)&&Number.isSafeInteger(v.stock)&&v.stock>0&&label(variantLabel(v))).map(v=>({id:v.id!,label:variantLabel(v)+' · '+v.stock+' in stock'})));
  }); };
  const readPreview = () => { if(!ready)return;clearPreview();void run(async(signal,current)=>{
    const r=await apiClient.get(ROOT,{params:scope,signal});
    const p=unwrapApiResponse<Preview>(r.data); if(!exactPreview(p,scope))throw Error('Scope mismatch');
    if(current()){setPreview(p);if(p.activePermit)setCurrentPermit(p.activePermit);setNow(Date.now());}
  },pilotPreviewError); };
  const issue = () => { if(!exact||active||fallbackActive||preview.anotherPilotActive||!approved||reason.trim().length<8||reason.length>500)return;
    setApproved(false);void run(async(signal,current)=>{
      const r=await apiClient.post(ROOT,{...scope,approved:true,reason:reason.trim()},{signal});
      const p=unwrapApiResponse<ActivePermit & Scope & {sellerOwnerId:string;merchant:string;revokedAt:string|null;issuedAt:string;destinationCatalog:Array<{id:string;countryCode:string;subdivisionCode:string;timeZones:string[]}>}>(r.data);
      if(!validPermit(p)||p.shopperId!==scope.shopperId||p.sellerId!==scope.sellerId||p.variantId!==scope.variantId||p.sellerOwnerId!==preview.sellerOwnerId||p.merchant!==preview.merchant||p.revokedAt!==null||p.quoteId!==null||p.checkoutSessionId!==null||p.reference!==null||!date(p.issuedAt)||Date.parse(p.expiresAt)-Date.parse(p.issuedAt)!==7200000||Date.parse(p.expiresAt)<=Date.now()||!Array.isArray(p.destinationCatalog)||p.destinationCatalog.length!==1||p.destinationCatalog[0]?.id!=='ng-la'||p.destinationCatalog[0]?.countryCode!=='NG'||p.destinationCatalog[0]?.subdivisionCode!=='LA'||!p.destinationCatalog[0]?.timeZones?.includes('Africa/Lagos'))throw Error('Unconfirmed issuance');
      if(current()){setPreview({...preview,activePermit:p});setCurrentPermit(p);setNow(Date.now());setReason('');setFeedback('Pilot issued. This does not authorize or initiate payment.');}
    },'Pilot issuance was not confirmed. Read the exact scope again before trying. No payment was requested.',()=>{setPreview(null);setReason('');});
  };
  const revoke = () => { const permit=active??fallbackActive;if(!permit||!revokeApproved)return;setRevokeApproved(false);void run(async(signal,current)=>{
    const r=await apiClient.post(ROOT+'/'+encodeURIComponent(permit.id)+'/revoke',undefined,{signal});
    const p=unwrapApiResponse<{id:string;revokedAt:string}>(r.data);
    if(p.id!==permit.id||!date(p.revokedAt))throw Error('Unconfirmed revoke');
    if(current()){setPreview(null);setCurrentPermit(null);setFeedback('Pilot revoked. No refund or order cancellation was requested.');}
  },'Revocation was not confirmed. Read the exact scope again or refresh the page before trying.',()=>{setPreview(null);setCurrentPermit(null);}); };
  const search = (name:string,value:string,setValue:(v:string)=>void,lookup:()=>void,disabled=false) => (
    <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-sm font-semibold">{name}
      <input className="mt-1 block w-full rounded-xl border border-[var(--border-default)] bg-transparent p-2" value={value} disabled={busy||disabled} onChange={e=>setValue(e.target.value)} /></label>
      <Button type="button" variant="secondary" disabled={busy||disabled||!value.trim()} onClick={lookup}>Search {name.toLowerCase()}</Button></div>
  );
  const select=(name:string,value:string,options:Option[],change:(v:string)=>void)=>(
    <label className="block text-sm font-semibold">{name}<select className="mt-1 block w-full rounded-xl border border-[var(--border-default)] bg-transparent p-2" value={value} disabled={busy||!options.length} onChange={e=>change(e.target.value)}>
      <option value="">Select {name.toLowerCase()}</option>{options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
  );
  return <details className="rounded-2xl border border-[var(--border-default)] p-4">
    <summary className="cursor-pointer font-semibold">Standard delivery recovery pilot (SIT only)</summary>
    <div className="mt-3 space-y-3">
      <p className="text-sm">Review one existing sandbox shopper, seller and stocked variant for a two-hour pilot. Global settings remain unchanged. This does not authorize an additional charge.</p>
      {fallbackActive && <section className="space-y-2 rounded-xl bg-surface-container-low p-3" aria-label="Current active test pilot">
        <p>The sole active pilot expires {new Date(fallbackActive.expiresAt).toLocaleString()}. {fallbackActive.reference ? 'Bound payment reference: '+fallbackActive.reference : 'Not yet bound to checkout.'}</p>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={revokeApproved} disabled={busy} onChange={e=>setRevokeApproved(e.target.checked)} />I approve revoking this sole active pilot; it will not issue a refund or cancel an order.</label>
        <Button type="button" variant="secondary" disabled={busy||!revokeApproved} onClick={revoke}>Revoke active pilot</Button>
      </section>}
      {search('Shopper',shopperQuery,setShopperQuery,lookupShopper)}
      {select('Shopper',shopperId,shopperOptions,v=>{clearPreview();setShopperId(v);})}
      {search('Seller',sellerQuery,setSellerQuery,lookupSeller)}
      {select('Seller',sellerId,sellerOptions,v=>{clearPreview();setSellerId(v);setProductId('');setProductOptions([]);setVariantId('');setVariantOptions([]);})}
      {search('Product',productQuery,setProductQuery,lookupProduct,!sellerId)}
      {select('Product',productId,productOptions,loadVariants)}
      {select('Tracked variant',variantId,variantOptions,v=>{clearPreview();setVariantId(v);})}
      <p className="text-sm">Destination: Lagos, Nigeria · Africa/Lagos</p>
      <Button type="button" disabled={busy||!ready} loading={busy} onClick={readPreview}>Read exact test scope</Button>
      {exact && <section className="space-y-3 rounded-xl bg-surface-container-low p-3" aria-label="Verified pilot scope">
        <dl className="grid gap-2 sm:grid-cols-2 text-sm">
          {([['Shopper',preview.shopperLabel],['Seller',preview.sellerLabel],['Product',preview.productLabel],['Variant',preview.variantLabel],['Destination','Lagos, Nigeria'],['Duration','2 hours · Paystack TEST']] as const).map(([k,v])=><div key={k}><dt>{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}
        </dl>
        {active ? <>
          <p role="status">Pilot active until {new Date(active.expiresAt).toLocaleString()}. {active.reference ? 'One checkout already bound: '+active.reference : 'No checkout bound.'}</p>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={revokeApproved} disabled={busy} onChange={e=>setRevokeApproved(e.target.checked)} />I approve revoking this exact pilot; it will not issue a refund or cancel an order.</label>
          <Button type="button" variant="secondary" disabled={busy||!revokeApproved} onClick={revoke}>Revoke exact pilot</Button>
        </> : (fallbackActive||preview.anotherPilotActive) ? <p role="alert">Another pilot is active. No new pilot can be issued.</p> : <>
          <label className="block text-sm font-semibold">Approval reason<textarea className="mt-1 block w-full rounded-xl border border-[var(--border-default)] bg-transparent p-2" value={reason} maxLength={500} disabled={busy} onChange={e=>{setReason(e.target.value);setApproved(false);}} /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)} />I have reviewed and explicitly approve this exact test-only scope. One payment requires separate approval.</label>
          <Button type="button" disabled={busy||!approved||reason.trim().length<8} onClick={issue}>Issue exact test pilot (MFA required)</Button>
        </>}
      </section>}
      {feedback && <p role="status" className="text-sm break-words">{feedback}</p>}
    </div>
  </details>;
}
