import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { showNotice } from '@/components/ui/NoticeModal';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getActiveBrandId } from '@/lib/brandAccess';

import StoreSocialStep from '@/components/store/wizard/StoreSocialStep';
import StorePoliciesStep from '@/components/store/wizard/StorePoliciesStep';
import StoreHoursStep from '@/components/store/wizard/StoreHoursStep';
import StoreReviewStep from '@/components/store/wizard/StoreReviewStep';

import {
  getStoreStatus,
  updateStoreProfile,
  getStoreWizardPrefill,
  getStorePolicies,
  openStore,
  updateStorePolicies,
  type StoreProfileUpdateData,
  type StorePoliciesUpdateData,
} from '@/api/StoreApi';
import {
  getRequiredLegalAcceptances,
  LEGAL_STORE_PUBLISH_DOCUMENT_KEYS,
} from '@/api/LegalApi';

import type { StoreWizardData } from '@/types/storeWizard';
import { normalizeBrandSpecializations, restoreBrandSpecializations } from '@/data/brandTags';
import {
  clearStoreProgressLocally,
  markStoreOpenPending,
  readStoreProgressLocally,
  buildStoreLinkUpdates,
  STORE_SOCIAL_INPUT_MAX_LENGTH,
  type StoreLinkValues,
  saveStoreProgressLocally,
} from '@/utils/storeSetup';
import { primeStoreSetupStatusCache } from '@/hooks/useStoreSetupStatus';
import StoreSetupProgress from '@/components/store/StoreSetupProgress';
import { useSetupStepScrollReset } from '@/hooks/useSetupStepScrollReset';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';
import { invalidateRequireStoreSetupCache } from '@/components/store/RequireStoreSetup';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/query/queryKeys';
import type { StoreStatusResponse } from '@/api/StoreApi';
import {
  sanitizeCustomOrderLeadTime,
  sanitizeProcessingTime,
  sanitizeResponseTimeSla,
  sanitizeReturnWindow,
  sanitizeShippingRegions,
  withoutFreeThreshold,
} from '@/utils/storePolicyConstraints';

const initialData: StoreWizardData = {
  name: '',
  slug: '',
  categories: [],
  tagline: '',
  description: '',
  logoPreview: null,
  bannerPreview: null,
  
  instagram: '',
  tiktok: '',
  twitter: '',
  website: '',
  tags: [],
  domainVerificationStatus: 'optional',
  
  shippingRegions: [],
  processingTime: '',
  shippingMethods: [],
  freeShippingThreshold: null,
  shippingMethod: 'standard',
  shippingRates: [],
  orderProcessingMode: 'auto-confirm',
  orderCancellationWindow: '24h',
  allowOrderNotes: true,
  returnsAccepted: true,
  returnWindow: '14',
  returnConditions: [],
  refundMethod: 'original',
  sizeChartFile: null,
  sizeChartUrl: null,
  sizeChartPresetKey: null,
  sizeChartSystem: null,
  responseTimeSla: '24h',
  contactEmail: '',
  customOrdersEnabled: false,
  customOrderLeadTime: '2-4',
  customOrderRushSupported: false,

  products: [],
  collections: [],
  looks: [],
  catalogActiveTab: 'collections',

  mediaItems: [],
  
  termsAccepted: false,
};

type WizardStep =
  | 'social'
  | 'policies'
  | 'hours'
  | 'review';

const STEP_ORDER: WizardStep[] = [
  'social',
  'policies',
  'hours',
  'review',
];

type WizardSaveState = 'idle' | 'saving' | 'saved' | 'error';

const MAX_STORE_DESCRIPTION_LEN = 500;
const MAX_STORE_TAGLINE_LEN = 100;
const MAX_STORE_CONTACT_EMAIL_LEN = 254;
const MAX_STORE_SOCIAL_HANDLE_LEN = STORE_SOCIAL_INPUT_MAX_LENGTH;
const STORE_SETUP_WIZARD_VERSION = 2;

const sanitizeWizardData = (data: StoreWizardData): StoreWizardData => {
  const safeString = (value: unknown, maxLen: number): string => {
    if (typeof value !== 'string') return '';
    return value.slice(0, maxLen);
  };

  const safeCategories = normalizeBrandSpecializations(data.categories);

  return {
    ...data,
    description: safeString(data.description, MAX_STORE_DESCRIPTION_LEN),
    tagline: safeString(data.tagline, MAX_STORE_TAGLINE_LEN),
    contactEmail: safeString(data.contactEmail, MAX_STORE_CONTACT_EMAIL_LEN),
    instagram: safeString(data.instagram, MAX_STORE_SOCIAL_HANDLE_LEN),
    twitter: safeString(data.twitter, MAX_STORE_SOCIAL_HANDLE_LEN),
    tiktok: safeString(data.tiktok, MAX_STORE_SOCIAL_HANDLE_LEN),
    website: typeof data.website === 'string' ? data.website : '',
    categories: safeCategories,
    tags: safeCategories,
  };
};

const stepToNumber = (step: WizardStep): number => {
  return STEP_ORDER.indexOf(step) + 1;
};

const restoreWizardStep = (localDraft: Record<string, unknown> | null): WizardStep => {
  if (!localDraft) return 'social';

  const rawStep = Number(localDraft.step);
  const hasNumericStep = Number.isFinite(rawStep);
  if (!hasNumericStep) {
    return 'social';
  }

  if (localDraft.setupWizardVersion !== STORE_SETUP_WIZARD_VERSION) {
    return 'social';
  }

  const stepIndex = Math.min(Math.max(rawStep - 1, 0), STEP_ORDER.length - 1);
  return STEP_ORDER[stepIndex] ?? 'social';
};

const StoreCreationWizard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state: RootState) => state.user.profile);
  const activeBrandId = getActiveBrandId(user);
  
  const [currentStep, setCurrentStep] = useState<WizardStep>('social');
  const [wizardData, setWizardData] = useState<StoreWizardData>(initialData);
  const [hasLiveStore, setHasLiveStore] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<WizardSaveState>('idle');
  const queryClient = useQueryClient();
  const [isLoadingDraft, setIsLoadingDraft] = useState(true);
  
  const savedSocialLinksRef = useRef<StoreLinkValues>({});
  const lastSavedPayloadRef = useRef<string>('');
  const lastSavedPolicyRef = useRef<string>('');
  const saveTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const saveToLocalStorage = useCallback(() => {
    try {
      const localData = {
        ...wizardData,
        step: stepToNumber(currentStep),
        setupWizardVersion: STORE_SETUP_WIZARD_VERSION,
        savedAt: Date.now(),
        ownerUserId: user?.id ?? null,
      };
      saveStoreProgressLocally(localData, user?.id);
    } catch (error) {
      console.error('Failed to save to localStorage', error);
    }
  }, [wizardData, currentStep, user?.id]);

  useEffect(() => {
    if (!isLoadingDraft) {
      saveToLocalStorage();
    }
  }, [wizardData, currentStep, isLoadingDraft, saveToLocalStorage]);

  const buildSavePayload = useCallback(() => {
    const resolvedTags = normalizeBrandSpecializations(wizardData.categories);
    const payload: StoreProfileUpdateData = {
      tagline: wizardData.tagline,
      description: wizardData.description,
      // Only a completed/explicitly skipped social step can persist syntax-valid changes.
      // Unchanged historical links are omitted; local input stays a draft until then.
      ...(currentStep === 'social' ? {} : buildStoreLinkUpdates(wizardData, savedSocialLinksRef.current)),
      contactEmail: wizardData.contactEmail,
      tags: resolvedTags,
    };
    return payload;
  }, [wizardData, currentStep]);

  const buildPolicyPayload = useCallback(() => {
    const hasSizeChart = Boolean(wizardData.sizeChartUrl || wizardData.sizeChartPresetKey);
    const sizeChart = hasSizeChart
      ? {
          url: wizardData.sizeChartUrl,
          presetKey: wizardData.sizeChartPresetKey,
          system: wizardData.sizeChartSystem,
        }
      : null;

    const hasShippingRules = Boolean(
      (wizardData.shippingRates && wizardData.shippingRates.length > 0) ||
        wizardData.shippingMethod
    );
    const shippingRules = hasShippingRules
      ? {
          shippingRates: wizardData.shippingRates,
          shippingMethod: wizardData.shippingMethod,
          orderSettings: {
            orderProcessingMode: wizardData.orderProcessingMode,
            orderCancellationWindow: wizardData.orderCancellationWindow,
            allowOrderNotes: wizardData.allowOrderNotes,
          },
          customOrderSettings: {
            customOrdersEnabled: wizardData.customOrdersEnabled,
            leadTime: wizardData.customOrderLeadTime,
            rushSupported: wizardData.customOrderRushSupported,
          },
        }
      : null;

    const payload: StorePoliciesUpdateData = {
      shippingRegions: wizardData.shippingRegions,
      processingTime: wizardData.processingTime,
      shippingMethods: withoutFreeThreshold(wizardData.shippingMethods),
      returnsAccepted: wizardData.returnsAccepted,
      returnWindow: wizardData.returnWindow,
      returnConditions: wizardData.returnConditions,
      refundMethod: wizardData.refundMethod,
      responseTimeSla: wizardData.responseTimeSla,
      sizeChart,
      shippingRules,
    };

    return payload;
  }, [wizardData]);

  const persistProgress = useCallback(
    async (reason?: string) => {
      if (isLoadingDraft) return;
      const payload = buildSavePayload();
      const policyPayload = buildPolicyPayload();
      const serialized = JSON.stringify(payload);
      const policySerialized = JSON.stringify(policyPayload);

      const profileDirty = serialized !== lastSavedPayloadRef.current;
      const policyDirty = policySerialized !== lastSavedPolicyRef.current;
      if (!profileDirty && !policyDirty) return;

      setSaveState('saving');
      try {
        const ops: Promise<unknown>[] = [];
        if (profileDirty) ops.push(updateStoreProfile(payload));
        if (policyDirty) ops.push(updateStorePolicies(policyPayload));
        await Promise.all(ops);
        if (profileDirty) lastSavedPayloadRef.current = serialized;
        if (policyDirty) lastSavedPolicyRef.current = policySerialized;
        setSaveState('saved');
      } catch (error) {
        console.error('Failed to save store progress', { reason, error });
        setSaveState('error');
      }
    },
    [buildSavePayload, buildPolicyPayload, isLoadingDraft]
  );

  useEffect(() => {
    let isCancelled = false;
    const hydrateDraft = async () => {
      setIsLoadingDraft(true);
      
      const localDraft = readStoreProgressLocally<Record<string, unknown>>(
        user?.id,
      );
      const localDraftForMerge = localDraft ? { ...localDraft } : null;
      if (
        localDraftForMerge &&
        localDraftForMerge.setupWizardVersion !== STORE_SETUP_WIZARD_VERSION
      ) {
        delete localDraftForMerge.categories;
        delete localDraftForMerge.tags;
      }

      let serverEssentialsComplete = false;
      let savedSocialLinks:StoreLinkValues = {};
      let nextData: StoreWizardData = localDraftForMerge
        ? { ...initialData, ...(localDraftForMerge as Partial<StoreWizardData>) }
        : initialData;

      try {
        const response = await getStoreStatus({ expectedBrandId: activeBrandId });
        if (!isCancelled) {
          setHasLiveStore(Boolean(response?.isSetupComplete));
        }

        if (response?.profile) {
          savedSocialLinks = {instagram:response.profile.socialInstagram??'',tiktok:response.profile.socialTiktok??'',twitter:response.profile.socialTwitter??'',website:response.profile.socialWebsite??''};
          serverEssentialsComplete = Boolean(response.profile.description && response.profile.tags?.length);
          nextData = {
            ...nextData, // Keep local draft data for policies, products, collections
            name: response.profile.name || nextData.name,
            description: response.profile.description || nextData.description,
            tagline: response.profile.tagline || nextData.tagline,
            tags: response.profile.tags?.length ? response.profile.tags : nextData.tags,
            contactEmail: response.profile.contactEmail || nextData.contactEmail,
            instagram: response.profile.socialInstagram || nextData.instagram,
            twitter: response.profile.socialTwitter || nextData.twitter,
            tiktok: response.profile.socialTiktok || nextData.tiktok,
            website: typeof localDraftForMerge?.website === 'string'
              ? localDraftForMerge.website
              : (response.profile.socialWebsite || nextData.website),
            responseTimeSla: response.profile.responseTimeSla || nextData.responseTimeSla,
          };
        }
      } catch (error) {
        console.error('Failed to load store status from server', error);
        // Local draft is already applied above
      }

      try {
        const prefill = await getStoreWizardPrefill();
        if (!isCancelled && prefill) {
          serverEssentialsComplete = Boolean(prefill.flags?.essentialsComplete);
          nextData = {
            ...nextData,
            name: prefill.brand.storeName || nextData.name,
            slug: prefill.brand.slug || nextData.slug,
            contactEmail: nextData.contactEmail || prefill.brand.contactEmail || '',
            description: nextData.description || prefill.brand.description || '',
            instagram: nextData.instagram || prefill.brand.instagram || '',
            twitter: nextData.twitter || prefill.brand.twitter || '',
            website: typeof localDraftForMerge?.website === 'string'
              ? localDraftForMerge.website
              : (nextData.website || prefill.brand.website || ''),
            tagline: nextData.tagline || prefill.brand.tagline || '',
            tags: nextData.tags?.length ? nextData.tags : (prefill.brand.tags ?? []),
            responseTimeSla: nextData.responseTimeSla || prefill.brand.responseTimeSla || '24h',
          };
        }
      } catch (error) {
        console.error('Failed to prefill wizard data', error);
      }

      try {
        const policy = await getStorePolicies();
        if (!isCancelled && policy) {
          nextData = {
            ...nextData,
            shippingRegions: policy.shippingRegions?.length
              ? sanitizeShippingRegions(policy.shippingRegions)
              : nextData.shippingRegions,
            processingTime: sanitizeProcessingTime(policy.processingTime || nextData.processingTime),
            shippingMethods: policy.shippingMethods?.length ? policy.shippingMethods : nextData.shippingMethods,
            freeShippingThreshold:
              policy.freeShippingThreshold !== null && policy.freeShippingThreshold !== undefined
                ? policy.freeShippingThreshold
                : nextData.freeShippingThreshold,
            returnsAccepted:
              typeof policy.returnsAccepted === 'boolean'
                ? policy.returnsAccepted
                : nextData.returnsAccepted,
            returnWindow: sanitizeReturnWindow(policy.returnWindow || nextData.returnWindow),
            returnConditions: policy.returnConditions?.length ? policy.returnConditions : nextData.returnConditions,
            refundMethod: policy.refundMethod || nextData.refundMethod,
            responseTimeSla: sanitizeResponseTimeSla(policy.responseTimeSla || nextData.responseTimeSla),
            sizeChartUrl: policy.sizeChart?.url ?? nextData.sizeChartUrl,
            sizeChartPresetKey: policy.sizeChart?.presetKey ?? nextData.sizeChartPresetKey,
            sizeChartSystem: policy.sizeChart?.system ?? nextData.sizeChartSystem,
            shippingRates: Array.isArray(policy.shippingRules?.shippingRates)
              ? policy.shippingRules?.shippingRates
              : nextData.shippingRates,
            shippingMethod: policy.shippingRules?.shippingMethod || nextData.shippingMethod,
            orderProcessingMode:
              policy.shippingRules?.orderSettings?.orderProcessingMode || nextData.orderProcessingMode,
            orderCancellationWindow:
              policy.shippingRules?.orderSettings?.orderCancellationWindow || nextData.orderCancellationWindow,
            allowOrderNotes:
              typeof policy.shippingRules?.orderSettings?.allowOrderNotes === 'boolean'
                ? policy.shippingRules.orderSettings.allowOrderNotes
                : nextData.allowOrderNotes,
            customOrdersEnabled:
              typeof policy.shippingRules?.customOrderSettings?.customOrdersEnabled === 'boolean'
                ? policy.shippingRules.customOrderSettings.customOrdersEnabled
                : nextData.customOrdersEnabled,
            customOrderLeadTime: sanitizeCustomOrderLeadTime(
              policy.shippingRules?.customOrderSettings?.leadTime || nextData.customOrderLeadTime,
            ),
            customOrderRushSupported:
              typeof policy.shippingRules?.customOrderSettings?.rushSupported === 'boolean'
                ? policy.shippingRules.customOrderSettings.rushSupported
                : nextData.customOrderRushSupported,
          };
        }
      } catch (error) {
        console.error('Failed to load store policies', error);
      }

      if (user) {
        const fallbackName =
          (user.brandFullName ?? '').trim() ||
          `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() ||
          user.username ||
          '';
        const fallbackSlug = user.username || '';
        nextData = {
          ...nextData,
          name: nextData.name || fallbackName,
          slug: nextData.slug || fallbackSlug,
          contactEmail: nextData.contactEmail || user.email || '',
        };
      }

      if (!isCancelled) {
        const restoredCategories = restoreBrandSpecializations(
          localDraftForMerge?.categories,
          localDraftForMerge?.tags ?? (serverEssentialsComplete ? nextData.tags : undefined),
          serverEssentialsComplete ? nextData.tags : [],
        );
        const sanitized = sanitizeWizardData({
          ...nextData,
          categories: restoredCategories,
          shippingRegions: sanitizeShippingRegions(nextData.shippingRegions),
          returnWindow: sanitizeReturnWindow(nextData.returnWindow),
          responseTimeSla: sanitizeResponseTimeSla(nextData.responseTimeSla),
          customOrderLeadTime: sanitizeCustomOrderLeadTime(nextData.customOrderLeadTime),
        });
        // A pre-existing value can be longer than current input limits; never truncate it into an accidental PATCH.
        for (const field of ['instagram','tiktok','twitter','website'] as const) {
          if (savedSocialLinks[field] !== undefined && nextData[field] === savedSocialLinks[field]) sanitized[field] = nextData[field];
        }
        savedSocialLinksRef.current = savedSocialLinks;
        setWizardData(sanitized);
        setCurrentStep(restoreWizardStep(localDraft));
        setIsLoadingDraft(false);
      }
    };

    hydrateDraft();
    return () => {
      isCancelled = true;
    };
  }, [user, activeBrandId]);

  useEffect(() => {
    if (hasLiveStore) {
      navigate('/studio/store', { replace: true });
    }
  }, [hasLiveStore, navigate]);

  useEffect(() => {
    if (isLoadingDraft) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void persistProgress('debounced');
    }, 900);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [wizardData, currentStep, isLoadingDraft, persistProgress]);

  useEffect(() => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    intervalRef.current = window.setInterval(() => {
      void persistProgress('interval');
    }, 30_000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [persistProgress]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void persistProgress('visibility-hidden');
      }
    };
    window.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistProgress]);

  const handleDataChange = useCallback((updates: Partial<StoreWizardData>) => {
    setWizardData(prev => ({ ...prev, ...updates }));
  }, []);

  const { wizardRootRef, queueStepScrollReset } = useSetupStepScrollReset(currentStep, Boolean(location.state?.fromEssentials));

  const goToStep = useCallback((step: WizardStep) => {
    if (step === currentStep) return;
    queueStepScrollReset();
    setCurrentStep(step);
  }, [currentStep, queueStepScrollReset]);

  const goToNextStep = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(currentStep);
    if (currentIndex < STEP_ORDER.length - 1) {
      goToStep(STEP_ORDER[currentIndex + 1]);
    }
  }, [currentStep, goToStep]);

  const goToPrevStep = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(currentStep);
    if (currentIndex > 0) {
      goToStep(STEP_ORDER[currentIndex - 1]);
    } else {
      navigate('/studio/store/essentials', { state: { fromWizard: true } });
    }
  }, [currentStep, goToStep, navigate]);

  const handlePublishStore = useCallback(async () => {
    setSaveState('saving');
    try {
      await persistProgress('publish');
      
      const legalAcceptances = await getRequiredLegalAcceptances(
        LEGAL_STORE_PUBLISH_DOCUMENT_KEYS,
      );
      await openStore({ legalAcceptances });

      if (user?.id) primeStoreSetupStatusCache(true, user.id, activeBrandId);
      invalidateRequireStoreSetupCache();
      queryClient.setQueryData<StoreStatusResponse | undefined>(
        queryKeys.store.status(user?.id, activeBrandId),
        (previous) =>
          previous
            ? {
                ...previous,
                isSetupComplete: true,
                isPublished: true,
                isStoreOpen: true,
                missingFields: [],
              }
            : previous,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.store.status() });

      postStudioNativeEvent({ type: 'ACTION_COMPLETE', action: 'STORE_SETUP_COMPLETE' });

      markStoreOpenPending(user?.id);
      
      clearStoreProgressLocally(user?.id);
      
      showNotice({
        tone: 'success',
        title: 'Your store is live',
        message:
          'Buyers can find and browse your store now. Finish brand verification to start taking orders — only verified brands can receive them.',
        action: {
          label: 'Open verification',
          onSelect: () => navigate('/studio/verification'),
        },
      });
      navigate('/studio');
    } catch (error) {
      console.error('Failed to publish store', error);
      const missingFields: string[] | undefined =
        (error as any)?.response?.data?.missingFields ??
        (error as any)?.response?.data?.data?.missingFields;

      if (Array.isArray(missingFields) && missingFields.length > 0) {
        toast.error(`Store setup incomplete: ${missingFields.join(', ')}`);
        if (missingFields.every((field) => field === 'businessHours')) {
          goToStep('hours');
        } else {
          navigate('/studio/store/essentials', { replace: true });
        }
      } else {
        toast.error('Failed to publish store. Please try again.');
      }
      setSaveState('error');
    }
  }, [persistProgress, navigate, user, activeBrandId, queryClient, goToStep]);

  return (
    <div ref={wizardRootRef} className="transition-colors">
      {/* Numbered across BOTH setup pages — see StoreSetupProgress. */}
      <StoreSetupProgress current={currentStep} className="mb-6" />

      {/* Social & Verification */}
      {currentStep === 'social' && (
        <StoreSocialStep
          data={wizardData}
          savedLinks={savedSocialLinksRef.current}
          onChange={handleDataChange}
          onBack={goToPrevStep}
          onSkip={goToNextStep}
          onContinue={goToNextStep}
          isSaving={saveState === 'saving'}
        />
      )}

      {/* Policies */}
      {currentStep === 'policies' && (
        <StorePoliciesStep
          data={wizardData}
          onChange={handleDataChange}
          onBack={goToPrevStep}
          onContinue={goToNextStep}
          isSaving={saveState === 'saving'}
        />
      )}

      {/* Working hours (required) */}
      {currentStep === 'hours' && (
        <StoreHoursStep
          onBack={goToPrevStep}
          onContinue={goToNextStep}
          isSaving={saveState === 'saving'}
        />
      )}

      {/* Review & Publish */}
      {currentStep === 'review' && (
        <StoreReviewStep
          data={wizardData}
          onChange={handleDataChange}
          onBack={goToPrevStep}
          onSubmit={handlePublishStore}
          onGoToStep={goToStep}
          isSaving={saveState === 'saving'}
        />
      )}
    </div>
  );
};

export default StoreCreationWizard;
