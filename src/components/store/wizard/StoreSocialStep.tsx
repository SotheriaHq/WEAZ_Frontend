import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  Info,
  X,
} from 'lucide-react';
import type { StoreWizardData } from '@/types/storeWizard';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { normalizeStoreLink, STORE_SOCIAL_INPUT_MAX_LENGTH, STORE_WEBSITE_MAX_LENGTH, type StoreLinkFields, type StoreLinkValues, type StoreSocialLinkField } from '@/utils/storeSetup';

const SOCIAL_FIELD_IDS = ['instagram', 'tiktok', 'twitter'] as const;

interface StoreSocialStepProps {
  data: StoreWizardData;
  onChange: (updates: Partial<StoreWizardData>) => void;
  onBack: () => void;
  onSkip: () => void;
  onContinue: () => void;
  isSaving?: boolean;
  savedLinks?: StoreLinkValues;
}

const SOCIAL_PLATFORMS = [
  {
    id: 'instagram',
    name: 'Instagram',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    ),
    gradient: 'bg-gradient-to-tr from-yellow-500 via-red-500 to-purple-500',
    placeholder: '@username or profile link',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
      </svg>
    ),
    gradient: 'bg-black border border-gray-700',
    placeholder: '@username or profile link',
  },
  {
    id: 'twitter',
    name: 'Twitter / X',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
    gradient: 'bg-black border border-gray-700',
    placeholder: '@username or profile link',
  },
] as const;

const StoreSocialStep: React.FC<StoreSocialStepProps> = ({ data, onChange, onBack, onSkip, onContinue, isSaving = false, savedLinks = {} }) => {
  const fields = [...SOCIAL_FIELD_IDS,'website'] as const;
  const firstExisting = SOCIAL_PLATFORMS.find(platform=>Boolean(data[platform.id]));
  const unchangedHistorical = (field:StoreLinkFields) => Boolean(data[field]) && data[field]===savedLinks[field];
  const normalized = (field:StoreLinkFields) => normalizeStoreLink(field,data[field]??'');
  const valid = (field:StoreLinkFields) => normalized(field)!==null || unchangedHistorical(field);
  const canContinue = !isSaving && fields.every(valid);
  const websiteIsValid=valid('website');
  const websiteAdded=Boolean(normalized('website'));
  const finish = (skip:boolean) => {
    if(isSaving || (!skip && !canContinue))return;
    const updates:Partial<StoreWizardData>={};
    for(const field of fields){
      if(unchangedHistorical(field))continue;
      const value=normalized(field);
      const next=value===null?(savedLinks[field]??''):value;
      if(next!==data[field])updates[field]=next;
    }
    if(Object.keys(updates).length)onChange(updates);
    if(skip)onSkip();else onContinue();
  };
  const handleContinue=()=>finish(false);
  const handleSkip=()=>finish(true);
  const change=(field:StoreSocialLinkField,value:string)=>onChange({[field]:value});
  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)]">
      <div className="flex-1 flex items-start justify-center p-3 sm:p-6 lg:p-12 overflow-y-auto">
        <div className="w-full max-w-[720px]">
          <div className="rounded-2xl overflow-hidden bg-white/80 dark:bg-white/[0.03] backdrop-blur-xl border border-[color:var(--border-default)]/50 dark:border-purple-500/10 shadow-xl">
            <div className="space-y-4 p-4 sm:space-y-6 sm:p-8">
              <div className="text-center space-y-1">
                <h1 className="text-xl md:text-2xl font-bold text-theme tracking-tight">Add your social links</h1>
                <p className="text-theme-secondary text-sm">Add one social profile or your website. This step is optional.</p>
              </div>
              <div className="space-y-3">
                {SOCIAL_PLATFORMS.map(platform=>{
                  const field=platform.id; const value=data[field]??''; const link=normalized(field);
                  const blocked=Boolean(firstExisting && firstExisting.id!==field && !value);
                  const isValid=valid(field); const errorId=`store-${field}-error`;
                  return <div key={field} className={`flex flex-wrap items-center gap-2 border-b border-theme py-3 ${blocked?'opacity-60':''}`}>
                    <div className="flex min-w-[115px] items-center gap-2">
                      <span className={`w-9 h-9 rounded-lg ${platform.gradient} flex items-center justify-center text-white`}>{platform.icon}</span>
                      <div><label htmlFor={`store-${field}`} className="block text-sm font-semibold text-theme">{platform.name}</label>
                        {link ? <span className="text-[11px] text-theme-secondary">Link format valid</span> : unchangedHistorical(field) ? <span className="text-[11px] text-theme-secondary">Existing link retained</span> : null}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <input id={`store-${field}`} type="text" value={value} maxLength={STORE_SOCIAL_INPUT_MAX_LENGTH} disabled={blocked} aria-label={`${platform.name} handle or profile link`} aria-invalid={!isValid} aria-describedby={!isValid?errorId:undefined} onChange={event=>change(field,event.target.value)} placeholder={platform.placeholder} className="min-w-0 w-full rounded-lg bg-[color:var(--surface-secondary)] px-3 py-2 text-sm text-theme outline-none focus-visible:ring-0 focus-visible:border-b focus-visible:border-primary" />
                      {value ? <button type="button" aria-label={`Remove ${platform.name} link`} onClick={()=>change(field,'')} className="shrink-0 p-2 text-theme-secondary"><X className="w-4 h-4"/></button> : null}
                    </div>
                    {blocked ? <p className="w-full text-xs text-theme-secondary">Remove the other social link before adding this one.</p> : null}
                    {!isValid ? <p id={errorId} role="alert" className="w-full text-xs text-red-500">Enter a valid {platform.name} handle or profile link, not a post or share link.</p> : null}
                  </div>;
                })}
                <div className="flex flex-wrap items-center gap-2 border-b border-theme py-3">
                  <div className="flex min-w-[115px] items-center gap-2">
                    <span className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white"><Globe className="w-5 h-5"/></span>
                    <div><label htmlFor="store-website" className="block text-sm font-semibold text-theme">Website</label>{websiteAdded?<span className="text-[11px] text-theme-secondary">Website Added</span>:unchangedHistorical('website')?<span className="text-[11px] text-theme-secondary">Existing link retained</span>:<span className="text-[11px] text-theme-secondary">Website not added</span>}</div>
                  </div>
                  <div className="min-w-0 flex-1 flex items-center gap-2">
                    <input id="store-website" type="url" aria-label="Website" aria-invalid={!websiteIsValid} aria-describedby={!websiteIsValid?'store-website-error':undefined} maxLength={STORE_WEBSITE_MAX_LENGTH} value={data.website||''} onChange={event=>onChange({website:event.target.value})} placeholder="https://yourstore.com" className="min-w-0 w-full rounded-lg bg-[color:var(--surface-secondary)] px-3 py-2 text-sm text-theme outline-none focus-visible:ring-0 focus-visible:border-b focus-visible:border-primary"/>
                    {data.website?<button type="button" aria-label="Remove website" onClick={()=>onChange({website:''})} className="shrink-0 p-2 text-theme-secondary"><X className="w-4 h-4"/></button>:null}
                  </div>
                  {!websiteIsValid?<p id="store-website-error" role="alert" className="w-full text-xs text-red-500">Enter a valid HTTPS website, such as https://yourstore.com, remove it, or Skip.</p>:null}
                </div>
              </div>
              <div className="flex gap-2 items-start text-xs text-theme-secondary"><Info className="w-4 h-4 shrink-0"/><p>ARU checks link format only. We do not contact the platform or verify that you own the account or website. Existing saved links are retained unless you edit or remove them.</p></div>
            </div>
            <div className="flex flex-row items-center justify-between gap-2 border-t border-[color:var(--border-default)]/50 bg-[color:var(--surface-secondary)]/50 p-4 dark:border-white/5 dark:bg-black/20 sm:gap-4 sm:p-6">
              <button
                type="button"
                onClick={handleSkip}
                disabled={isSaving}
                className="shrink-0 px-2 py-2 text-xs font-medium text-[color:var(--text-secondary)] transition-colors hover:text-gray-900 disabled:opacity-50 dark:hover:text-white sm:px-4 sm:text-sm"
              >
                Skip
              </button>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  disabled={isSaving}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--border-default)] px-3 py-2 text-xs font-medium text-[color:var(--text-primary)] transition-colors hover:bg-gray-100 disabled:opacity-50 dark:border-white/10 dark:text-white dark:hover:bg-white/5 sm:gap-2 sm:px-6 sm:py-2.5 sm:text-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleContinue}
                  disabled={!canContinue}
                  className="inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-purple-500/20 transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-8 sm:py-2.5 sm:text-sm"
                >
                  {isSaving ? <MuseLoader size={16} /> : null}
                  {isSaving ? 'Saving...' : 'Continue'}
                  {!isSaving ? <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : null}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StoreSocialStep;
