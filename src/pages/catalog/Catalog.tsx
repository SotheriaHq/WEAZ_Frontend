import StoreStatusBadge, { capStoreAvailabilityForOrders, resolveStoreAvailabilityState, STORE_STATUS_DESCRIPTORS } from '@/components/brand/StoreStatusBadge';
import VisitorDesignsEmpty from '@/components/catalog/VisitorDesignsEmpty';
import { catalogTaskAliases, collectionListChanged, filterCatalogTaskPlaceholders, resolveCatalogTaskBucket } from '@/utils/catalogTaskStatus';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { signInReturnState } from '@/lib/signInReturn';
import { useProfileRouteId, useProfileRouteDefaultTab } from '@/context/ProfileRouteContext';
import { useOptionalReturnTo } from '@/hooks/useReturnTo';
import { useBrandProfile } from '../../hooks/UseBrandHook';
import { useDispatch, useSelector } from 'react-redux';
import { selectIsMobile } from '@/features/uiSlice';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import { toast } from 'sonner';
import ProfileHeader from '../../components/catalog/ProfileHeader';
import OwnerCatalogMediaHeader from '../../components/catalog/OwnerCatalogMediaHeader';
import Tabs from '../../components/Tabs';
import CollectionsGrid from '../../components/profile/CollectionsGrid';
import CollectionsSkeleton from '../../components/profile/CollectionsSkeleton';
import EmptyState from '../../components/EmptyState';
import AddCollectionDropdown from '../../components/profile/AddCollectionDropdown';
import ProfileHeaderSkeleton from '../../components/profile/ProfileHeaderSkeleton';
import ScrollAssist from '../../components/ui/ScrollAssist';
import ProfileImageModal from '../../components/profile/ProfileImageModal';
import ReviewsTab from '@/components/reviews/ReviewsTab';
import AboutTab from '../../components/profile/tabs/AboutTab';
import InlineCollectionViewer from '../../components/collections/InlineCollectionViewer';
import CatalogEntityCard from '../../components/profile/CatalogEntityCard';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { setUser } from '../../features/userSlice';
import { brandApi } from '../../api/BrandApi';
import { ProfilePhotoViewApi } from '@/api/ProfilePhotoViewApi';
import { useBrandPatchState } from '@/context/BrandPatchContext';
import { finalizeDesignUploads } from '@/api/DesignApi';
import {
  isDesignPublishJobRunning,
  runDesignPublishJob,
} from '@/features/designs/designPublishJob';
import { readDesignPublishRecovery } from '@/features/designs/designPublishRecovery';
import ProfileHeaderQuickEditModal from '../../components/profile/ProfileHeaderQuickEditModal';
import type { BrandProfileDto, CollectionDto } from '../../types/profile';
import { useSignedFileUrl as useSignedFileUrlHook } from '../../hooks/useSignedFileUrl';
import type { StoreStatusResponse } from '../../api/StoreApi';
import CatalogShopTab from '@/components/catalog/CatalogShopTab';
import BrandQrModal from '@/components/qr/BrandQrModal';
import { resolveBannerImageSource, resolveProfileImageSource } from '@/utils/profileImage';
import { buildProfileUrl } from '@/utils/publicLinks';
import { resolvePublicBrandIdentity } from '@/utils/brandPublicIdentity';
import { isRateLimited, TOO_MANY_REQUESTS_MESSAGE } from '@/utils/errorMessage';
import { patchToastMessage } from '@/lib/patchPresentation';
import {
  type PublishTask,
  type PublishTaskKind,
  readPublishTasks,
  subscribePublishTasks,
  prunePublishTasks,
  reconcilePublishTasksWithDraftIds,
  removePublishTask,
  updatePublishTask,
  getPublishTaskDesignId,
  getPublishTaskLegacyCollectionId,
  getCompactPublishTaskStatusLabel,
  getPublishTaskRuntimePreview,
  getLocalDesignCover,
  isLocalPublishTaskId,
  readPublishFailedDesignIds,
  clearPublishFailedDesignId,
} from '@/utils/publishTracker';
import { buildDesignRoute } from '@/utils/catalogRoutes';
import { getCatalogResumeKey, peekCatalogResume, rememberCatalogResume, consumeCatalogResume } from '@/lib/catalogRunwayResume';
import {
  resolveVisibilityFilterFromQuery,
  type CatalogVisibilityFilter,
} from '@/utils/catalogVisibilityQuery';
import { resolvePublicBrandContactEmail } from '@/utils/publicBrandContact';
import { canManageCatalog, getActiveBrandId } from '@/lib/brandAccess';
import {
  fetchBrandCollectionsQuery,
  fetchDesignDetailQuery,
  useBrandPrivateAccessStatesQuery,
  useBrandCollectionsQuery,
  useBrandProfileQuery,
  useMyDraftCollectionsQuery,
  useStoreStatusQuery,
  removeFromMyDraftsQueryData,
  refreshOwnerCatalogQueries,
} from '@/query/queries';
import { queryKeys } from '@/query/queryKeys';

import ComingSoon from '../placeholders/ComingSoon';

type TabType = 'Content' | 'Store' | 'Reviews' | 'Us' | 'Drafts';
type VisibilityFilter = CatalogVisibilityFilter;
const VISIBILITY_FILTERS: VisibilityFilter[] = ['Public', 'Private'];
const OWNER_VISIBILITY_FILTERS: VisibilityFilter[] = [
  'Public',
  'Private',
  'Drafts',
  'In Review',
  'Needs Attention',
  'Changes Requested',
  'Rejected',
  'Deleted',
];
const REVIEW_VISIBILITY_STATUS: Partial<Record<VisibilityFilter, string>> = {
  'In Review': 'IN_REVIEW',
  'Needs Attention': 'FAILED',
  'Changes Requested': 'CHANGES_REQUESTED',
  Rejected: 'REJECTED',
};

const VISIBILITY_SHORT_LABELS: Partial<Record<VisibilityFilter, string>> = {
  'In Review': 'Review',
  'Needs Attention': 'Needs Attention',
  'Changes Requested': 'Changes',
  Rejected: 'Rejected',
  Deleted: 'Deleted',
};

const VISIBILITY_ICONS: Partial<Record<VisibilityFilter, React.ReactNode>> = {
  Public: '🌍',
  Private: '🔒',
  Drafts: '📝',
  'Needs Attention': '🛠️',
  'In Review': <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-100 text-[10px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">R</span>,
  'Changes Requested': <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-orange-100 text-[10px] font-bold text-orange-800 dark:bg-orange-900/50 dark:text-orange-200">!</span>,
  Rejected: <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-rose-100 text-[10px] font-bold text-rose-800 dark:bg-rose-900/50 dark:text-rose-200">✕</span>,
  Deleted: '🗑️',
};

const INCOMPLETE_UPLOAD_REASON = 'UPLOAD_INCOMPLETE';

const MODERATION_RESOLVED_STATUSES = new Set([
  'PUBLISHED',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'REJECTED',
]);

type DesignPublishStatusDetail = {
  status?: string | null;
};

const resolveDesignPublishStatus = async (
  queryClient: QueryClient,
  task: PublishTask | null | undefined,
  fallbackId?: string | null,
  options?: { forceRefresh?: boolean },
): Promise<DesignPublishStatusDetail | null> => {
  const designLookupId = task
    ? getPublishTaskDesignId(task)
    : fallbackId;
  if (!designLookupId) return null;
  const detail = await fetchDesignDetailQuery(queryClient, designLookupId, options);
  return (detail ?? null) as DesignPublishStatusDetail | null;
};

type PrivateAccessState = {
  collectionId: string;
  title: string;
  coverUrl?: string | null;
  coverFileId?: string | null;
  itemCount?: number;
  state: 'APPROVED' | 'PENDING' | 'REVOKED' | 'NONE';
};

const arePrivateAccessStatesEqual = (left: PrivateAccessState[], right: PrivateAccessState[]) => {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const previous = left[index];
    const next = right[index];
    if (
      previous.collectionId !== next.collectionId ||
      previous.title !== next.title ||
      previous.coverUrl !== next.coverUrl ||
      previous.coverFileId !== next.coverFileId ||
      previous.itemCount !== next.itemCount ||
      previous.state !== next.state
    ) {
      return false;
    }
  }
  return true;
};

type CatalogTabNoticeProps = {
  title: string;
  description: string;
};

const CatalogTabNotice: React.FC<CatalogTabNoticeProps> = ({ title, description }) => (
  <div className="flex min-h-[400px] w-full items-center justify-center rounded-3xl bg-gray-50/50 px-8 py-16 text-center dark:bg-white/[0.03]">
    <div className="max-w-2xl space-y-4">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[24px] bg-white text-4xl shadow-sm dark:bg-white/5">
        💬
      </div>
      <div className="space-y-2">
        <h2 className="text-4xl font-black tracking-tight text-gray-900 dark:text-white">{title}</h2>
        <p className="text-base text-gray-500 dark:text-gray-400">{description}</p>
      </div>
    </div>
  </div>
);

const ProfilePage: React.FC = () => {
  const catalogReturnTarget = useOptionalReturnTo();
  const routeBrandId = useProfileRouteId();
  const defaultTab = useProfileRouteDefaultTab();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    brandProfile,
    brandProfileLoading,
    collections,
    collectionsLoading,
    collectionsError,
    displayData,
    fetchCollections,
    fetchBrandProfile,
    brandProfileError,
    deleteCollection: deleteOwnedCollection,
  } = useBrandProfile();
  
  const [drafts, setDrafts] = useState<CollectionDto[]>([]);
  const [draftsInitialized, setDraftsInitialized] = useState(false);
  const [isBrandQrOpen, setIsBrandQrOpen] = useState(false);
  const [publishingStates, setPublishingStates] = useState<Record<string, { status: 'publishing' | 'failed' | 'settling'; startedAt: number; attempts: number; progress?: number; message?: string; previewUrl?: string; taskId?: string; designId?: string; legacyCollectionId?: string; title?: string; visibility?: 'PUBLIC' | 'PRIVATE'; kind?: PublishTaskKind; reviewStatus?: string | null }>>({});
  const [publishTasks, setPublishTasks] = useState<PublishTask[]>([]);
  const [failedPublishDesignIds, setFailedPublishDesignIds] = useState<Set<string>>(new Set());
  const [highlightDesignId, setHighlightDesignId] = useState<string | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const normalizedRouteBrandId = routeBrandId ? decodeURIComponent(routeBrandId) : undefined;
  const activeBrandId = getActiveBrandId(user);
  const ownerBrandId = activeBrandId ?? user?.storeId ?? user?.id;
  const isOwner = Boolean(
    canManageCatalog(user) &&
    (!normalizedRouteBrandId ||
      normalizedRouteBrandId === ownerBrandId ||
      normalizedRouteBrandId === user?.id),
  );
  const isVisitorView = !isOwner && Boolean(normalizedRouteBrandId);
  
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const isMobile = useSelector(selectIsMobile);

  const catalogOrigin = location.pathname + location.search + location.hash;
  const catalogResumeKey = getCatalogResumeKey(user?.id ?? 'guest', catalogOrigin);
  const [searchQuery, setSearchQuery] = useState(() => peekCatalogResume(catalogResumeKey)?.query ?? '');
  
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);

  const resolveTabFromQuery = useCallback((params: URLSearchParams): TabType => {
    const tab = String(params.get('tab') ?? defaultTab ?? '').trim().toLowerCase();
    const tabAlias: Record<string, TabType> = {
      collections: 'Content',
      content: 'Content',
      shop: 'Store',
      store: 'Store',
      reviews: 'Reviews',
      us: 'Us',
    };
    return tabAlias[tab] ?? 'Content';
  }, [defaultTab]);

  const [activeTab, setActiveTab] = useState<TabType>(() => resolveTabFromQuery(searchParams));
  const allowedVisibilityFilters = isOwner ? OWNER_VISIBILITY_FILTERS : VISIBILITY_FILTERS;
  const [requestedVisibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>(() => {
    const fromQuery = resolveVisibilityFilterFromQuery(searchParams);
    return fromQuery && allowedVisibilityFilters.includes(fromQuery) ? fromQuery : 'Public';
  });
  const visibilityFilter = allowedVisibilityFilters.includes(requestedVisibilityFilter)
    ? requestedVisibilityFilter
    : 'Public';

  const handleVisibilityFilterChange = useCallback(
    (next: VisibilityFilter) => {
      setVisibilityFilter(next);
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('visibility', next);
          if (!params.get('tab')) {
            params.set('tab', 'Content');
          }
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const myDraftsQuery = useMyDraftCollectionsQuery(ownerBrandId, {
    enabled: Boolean(isOwner && ownerBrandId),
  });

  const deletedDesignsQuery = useBrandCollectionsQuery(
    { ownerId: ownerBrandId, scope: 'design', visibility: 'all', onlyDeleted: true },
    { enabled: Boolean(isOwner && ownerBrandId) },
  );

  useEffect(() => {
    const urlCollectionId = searchParams.get('collectionId');
    if (urlCollectionId) {
      setSelectedCollectionId(urlCollectionId);
    }
    const nextTab = resolveTabFromQuery(searchParams);
    setActiveTab((current) => (current === nextTab ? current : nextTab));
    const visibility = resolveVisibilityFilterFromQuery(searchParams);
    if (visibility && allowedVisibilityFilters.includes(visibility)) {
      setVisibilityFilter((current) => (current === visibility ? current : visibility));
    } else if (visibility) {
      setVisibilityFilter('Public');
    }
  }, [allowedVisibilityFilters, resolveTabFromQuery, searchParams]);

  const [pendingAccessConfirm, setPendingAccessConfirm] = useState<string | null>(null);
  const [collectionToDelete, setCollectionToDelete] = useState<string | null>(null);
  const [collectionToRestore, setCollectionToRestore] = useState<string | null>(null);
  const [collectionToPermanentDelete, setCollectionToPermanentDelete] = useState<string | null>(null);
  const [recentlyDeletedDesign, setRecentlyDeletedDesign] = useState<{ isDraft: boolean } | null>(null);
  const [locallyRemovedCollectionIds, setLocallyRemovedCollectionIds] = useState<Set<string>>(new Set());
  const [deletedDesigns, setDeletedDesigns] = useState<CollectionDto[]>([]);
  const [deletedDesignsInitialized, setDeletedDesignsInitialized] = useState(false);

  if (isOwner && myDraftsQuery.data) {
    const uniqueDrafts = myDraftsQuery.data.reduce((acc, draft) => {
      if (!acc.some((entry) => entry.id === draft.id)) {
        acc.push(draft);
      }
      return acc;
    }, [] as CollectionDto[]).filter((draft) => !locallyRemovedCollectionIds.has(draft.id));
    if (collectionListChanged(drafts, uniqueDrafts)) {
      setDrafts(uniqueDrafts);
    }
    if (!draftsInitialized) {
      setDraftsInitialized(true);
    }
  }

  if (isOwner && deletedDesignsQuery.data) {
    const visibleDeleted = deletedDesignsQuery.data.filter(
      (item) => !locallyRemovedCollectionIds.has(item.id),
    );
    if (collectionListChanged(deletedDesigns, visibleDeleted)) {
      setDeletedDesigns(visibleDeleted);
    }
    if (!deletedDesignsInitialized) {
      setDeletedDesignsInitialized(true);
    }
  }

  const draftsError = isOwner && myDraftsQuery.error && !myDraftsQuery.data && !draftsInitialized
    ? 'Unable to connect to server. Please check your connection.'
    : null;
  const deletedDesignsError = isOwner && deletedDesignsQuery.error && !deletedDesignsQuery.data && !deletedDesignsInitialized
    ? 'Unable to load deleted designs.'
    : null;

  const [storeStatus, setStoreStatus] = useState<StoreStatusResponse | null>(null);
  const [storeStatusLoading, setStoreStatusLoading] = useState(false);
  const [hasDismissedStoreSetup, setHasDismissedStoreSetup] = useState(false);
  const [isStoreSetupNavigating, setIsStoreSetupNavigating] = useState(false);
  const [isHeaderQuickEditOpen, setIsHeaderQuickEditOpen] = useState(false);
  const [isSavingHeader, setIsSavingHeader] = useState(false);
  const storeStatusQuery = useStoreStatusQuery({ enabled: isOwner });

  const publishTaskScope = useMemo(
    () => ({ ownerId: user?.id ?? undefined }),
    [user?.id],
  );

  useEffect(() => {
    prunePublishTasks();
    const sync = () => {
      setPublishTasks(readPublishTasks(publishTaskScope, 'design'));
      setFailedPublishDesignIds((prev) => {
        const next = readPublishFailedDesignIds(publishTaskScope);
        if (prev.size === next.size && [...next].every((id) => prev.has(id))) {
          return prev;
        }
        return next;
      });
    };
    sync();
    return subscribePublishTasks(sync);
  }, [publishTaskScope]);

  const catalogRouteKey = `${location.pathname}${location.search}`;
  useEffect(() => {
    if (!isOwner || !ownerBrandId) return;
    refreshOwnerCatalogQueries(queryClient, ownerBrandId);
  }, [isOwner, catalogRouteKey, ownerBrandId, queryClient]);

  useEffect(() => {
    if (!isOwner || !ownerBrandId) return;
    const onFocus = () => refreshOwnerCatalogQueries(queryClient, ownerBrandId);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isOwner, ownerBrandId, queryClient]);

  useEffect(() => {
    if (!isOwner || !user?.id) return;
    const onContentReviewUpdated = () => {
      void fetchCollections(user.id, { forceRefresh: true });
    };
    window.addEventListener('wiez:content-review-updated', onContentReviewUpdated);
    return () => window.removeEventListener('wiez:content-review-updated', onContentReviewUpdated);
  }, [fetchCollections, isOwner, user?.id]);


  useEffect(() => {
    const navState = (location.state as any) || {};
    const navToast = navState.toast as { type?: 'success' | 'info' | 'warning' | 'error'; message?: string } | undefined;
    if (navState.publishingTaskId) {
      const taskId = String(navState.publishingTaskId);
      const task = publishTasks.find((entry) => entry.id === taskId);
      const lookupId = taskId;
      const kind: PublishTaskKind = navState.publishingKind === 'draft' || task?.kind === 'draft' ? 'draft' : 'publish';
      const startedAt = typeof navState.publishingStartedAt === 'number' ? navState.publishingStartedAt : task?.startedAt ?? Date.now();
      setPublishingStates((prev) => ({
        ...prev,
        [lookupId]: {
          status: task?.status === 'failed' ? 'failed' : 'publishing',
          startedAt,
          attempts: 0,
          progress: task?.progress ?? prev[lookupId]?.progress ?? 0,
          previewUrl:
            task?.coverPreviewUrl ||
            getPublishTaskRuntimePreview(taskId) ||
            prev[lookupId]?.previewUrl ||
            undefined,
          taskId,
          designId: task ? getPublishTaskDesignId(task) : prev[lookupId]?.designId,
          legacyCollectionId: task ? getPublishTaskLegacyCollectionId(task) : prev[lookupId]?.legacyCollectionId,
          kind,
          title: task?.title || (typeof navState.publishingTitle === 'string' ? navState.publishingTitle : undefined),
          reviewStatus:
            typeof navState.publishingReviewStatus === 'string'
              ? String(navState.publishingReviewStatus).toUpperCase()
              : kind === 'publish'
                ? 'IN_REVIEW'
                : null,
          visibility:
            navState.publishingVisibility === 'PRIVATE'
              ? 'PRIVATE'
              : task?.visibility === 'PRIVATE'
                ? 'PRIVATE'
                : 'PUBLIC',
          message: task?.message || getCompactPublishTaskStatusLabel({
            status: 'uploading',
            kind,
            progress: task?.progress,
          }),
        },
      }));
      if (kind === 'draft') {
        setDraftsInitialized(true);
      }
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
      return;
    }

    if (navState.publishingCollectionId) {
      const id = String(navState.publishingCollectionId);
      const startedAt = typeof navState.publishingStartedAt === 'number' ? navState.publishingStartedAt : Date.now();
      setPublishingStates((prev) => ({
        ...prev,
        [id]: {
          status: 'publishing',
          startedAt,
          attempts: 0,
          progress: typeof navState.publishingProgress === 'number' ? navState.publishingProgress : undefined,
          visibility: navState.publishingVisibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
          kind: 'publish',
          message: getCompactPublishTaskStatusLabel({
            status: 'uploading',
            kind: 'publish',
            progress: typeof navState.publishingProgress === 'number' ? navState.publishingProgress : undefined,
          }),
        },
      }));
      navigate(`${location.pathname}${location.search}`, { replace: true });
      return;
    }

    if (navToast?.message) {
      const message = String(navToast.message);
      const type = navToast.type ?? 'info';
      if (type === 'success') toast.success(message);
      else if (type === 'warning') toast.warning(message);
      else if (type === 'error') toast.error(message);
      else toast.info(message);
      navigate(`${location.pathname}${location.search}`, { replace: true });
    }
  }, [fetchCollections, isOwner, location.pathname, location.search, location.state, navigate, publishTasks, user?.id]);

  const isEditModalOpen = searchParams.get('modal') === 'brand-setup';
  const getHasDismissedBrandSetup = useCallback(() => {
    const DISMISS_KEY = 'wiez.brandProfileSetup.dismissedUntil';
    if (typeof window === 'undefined') return false;
    const dismissedUntilRaw = window.localStorage.getItem(DISMISS_KEY);
    const dismissedUntil = dismissedUntilRaw ? Number(dismissedUntilRaw) : 0;
    return Boolean(dismissedUntil && dismissedUntil > Date.now());
  }, []);





  const requiresProfileSetup = useMemo(() => {
    if (!isOwner || !user) {
      return false;
    }
    const description = (
      brandProfile?.description?.trim() ||
      user.brandDescription ||
      ''
    ).trim();
    const profileTags = brandProfile?.tags?.length
      ? brandProfile.tags
      : brandProfile?.hashtags;
    const tags = profileTags?.length ? profileTags : (user.brandTags ?? []);
    const hasLocation =
      Boolean((brandProfile?.country?.trim() || user.brandCountry || '').trim()) ||
      Boolean((brandProfile?.state?.trim() || user.brandState || '').trim());

    const needsSetup = description.length < 20 || tags.length === 0 || !hasLocation;

    return needsSetup;
  }, [isOwner, user, brandProfile]);

  useEffect(() => {
    const PRIMARY_DISMISS_KEY = 'aru.storeSetup.dismissedUntil';
    const LEGACY_DISMISS_KEY = 'wiez.storeSetup.dismissedUntil';
    if (!isOwner) {
      setStoreStatus(null);
      setStoreStatusLoading(false);
      setHasDismissedStoreSetup(false);
      return;
    }

    const dismissedUntilRaw =
      localStorage.getItem(PRIMARY_DISMISS_KEY) ?? localStorage.getItem(LEGACY_DISMISS_KEY);
    const dismissedUntil = dismissedUntilRaw ? Number(dismissedUntilRaw) : 0;
    setHasDismissedStoreSetup(Boolean(dismissedUntil && dismissedUntil > Date.now()));
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) return;
    if (storeStatusQuery.data !== undefined) {
      setStoreStatus(storeStatusQuery.data);
    }
    if (storeStatusQuery.error) {
      setStoreStatus(null);
    }
    setStoreStatusLoading(storeStatusQuery.isLoading && !storeStatus);
  }, [isOwner, storeStatus, storeStatusQuery.data, storeStatusQuery.error, storeStatusQuery.isLoading]);

  const showStoreSetupNudge = useMemo(() => {
    if (!isOwner) return false;
    if (hasDismissedStoreSetup) return false;
    if (storeStatusLoading && !storeStatus) return true;
    if (!storeStatus) return true;
    return storeStatus.isSetupComplete === false;
  }, [hasDismissedStoreSetup, isOwner, storeStatus, storeStatusLoading]);

  const showStoreSetupChip = useMemo(() => {
    if (!isOwner) return false;
    if (!hasDismissedStoreSetup) return false;
    if (storeStatusLoading && !storeStatus) return true;
    if (!storeStatus) return true;
    return storeStatus.isSetupComplete === false;
  }, [hasDismissedStoreSetup, isOwner, storeStatus, storeStatusLoading]);

  const dismissStoreSetupNudge = useCallback(() => {
    const PRIMARY_DISMISS_KEY = 'aru.storeSetup.dismissedUntil';
    const LEGACY_DISMISS_KEY = 'wiez.storeSetup.dismissedUntil';
    const until = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
    localStorage.setItem(PRIMARY_DISMISS_KEY, String(until));
    try {
      localStorage.removeItem(LEGACY_DISMISS_KEY);
    } catch {
      // Best-effort cleanup of legacy key
    }
    setHasDismissedStoreSetup(true);
  }, []);

  const handleOpenStoreSetup = useCallback(() => {
    if (isStoreSetupNavigating) return;
    setIsStoreSetupNavigating(true);
    navigate('/studio/store/essentials');
  }, [isStoreSetupNavigating, navigate]);

  useEffect(() => {
    if (!isStoreSetupNavigating) return;
    const timer = window.setTimeout(() => {
      setIsStoreSetupNavigating(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [isStoreSetupNavigating]);

  const AUTO_PROMPT_SESSION_KEY = 'wiez.brandProfileSetup.promptedSession';
  const hasAutoPromptedSetupRef = useRef(false);
  useEffect(() => {
    if (hasAutoPromptedSetupRef.current) return;
    let promptedThisSession = false;
    try {
      promptedThisSession = sessionStorage.getItem(AUTO_PROMPT_SESSION_KEY) === '1';
    } catch {
      promptedThisSession = false;
    }
    if (promptedThisSession) {
      hasAutoPromptedSetupRef.current = true;
      return;
    }
    const hasDismissedSetup = getHasDismissedBrandSetup();
    if (
      isOwner &&
      !brandProfileLoading &&
      requiresProfileSetup &&
      !hasDismissedSetup &&
      !isEditModalOpen
    ) {
      hasAutoPromptedSetupRef.current = true;
      try {
        sessionStorage.setItem(AUTO_PROMPT_SESSION_KEY, '1');
      } catch {
        // Non-fatal: without sessionStorage the ref still guards this mount.
      }
      const next = new URLSearchParams(searchParams);
      next.set('modal', 'brand-setup');
      next.set('modalOrigin', 'prompt');
      setSearchParams(next, { replace: true });
    }
  }, [
    isOwner,
    brandProfileLoading,
    requiresProfileSetup,
    getHasDismissedBrandSetup,
    isEditModalOpen,
    searchParams,
    setSearchParams,
  ]);

  const handleOpenEditModal = (openedByPrompt = false) => {
    const next = new URLSearchParams(searchParams);
    next.set('modal', 'brand-setup');
    if (openedByPrompt) {
      next.set('modalOrigin', 'prompt');
    } else {
      next.delete('modalOrigin');
    }
    setSearchParams(next);
  };

  const ensureDescriptionFallback = (): string => {
    const existing =
      brandProfile?.description ??
      user?.brandDescription ??
      '';
    const trimmed = existing.trim();
    if (trimmed.length >= 20) return trimmed;
    return 'We are refreshing our brand story and will share more details with you shortly.';
  };

  const handleHeaderQuickSubmit = async (values: {
    brandFullName: string;
    brandCountry?: string | null;
    brandState?: string | null;
    brandCity?: string | null;
    brandTags: string[];
  }) => {
    if (!user) return;
    setIsSavingHeader(true);
    try {
      const payload = {
        brandFullName: values.brandFullName.trim(),
        ...(values.brandCountry !== undefined ? { brandCountry: values.brandCountry } : {}),
        ...(values.brandState !== undefined ? { brandState: values.brandState } : {}),
        ...(values.brandCity !== undefined ? { brandCity: values.brandCity } : {}),
        brandTags: values.brandTags,
        brandDescription: ensureDescriptionFallback(),
      };
      const updatedUser = await brandApi.updateBrandProfile(user.id, payload);
      if (!updatedUser) {
        throw new Error('No user returned');
      }
      dispatch(setUser(updatedUser));
      await fetchBrandProfile(user.id);
      toast.success('Profile details updated');
      setIsHeaderQuickEditOpen(false);
    } catch (error) {
      console.error('Failed to update profile header', error);
      toast.error('Could not update profile details. Please try again.');
    } finally {
      setIsSavingHeader(false);
    }
  };

  const [visitorProfile, setVisitorProfile] = useState<BrandProfileDto | null>(null);
  const [visitorCollections, setVisitorCollections] = useState<CollectionDto[]>([]);
  const [isVisitorAvatarModalOpen, setIsVisitorAvatarModalOpen] = useState(false);
  const visitorProfileQuery = useBrandProfileQuery(normalizedRouteBrandId, {
    enabled: Boolean(isVisitorView && normalizedRouteBrandId),
  });
  const visitorOwnerUserId =
    (typeof visitorProfileQuery.data?.id === 'string' && visitorProfileQuery.data.id.trim()) ||
    normalizedRouteBrandId;
  const reviewsBrandId = isOwner
    ? ownerBrandId ?? null
    : isVisitorView ? visitorProfileQuery.data?.id ?? null : null;

  const visitorCollectionsQuery = useBrandCollectionsQuery(
    { ownerId: visitorOwnerUserId, visibility: 'all', scope: 'design' },
    {
      enabled: Boolean(isVisitorView && visitorOwnerUserId),
    },
  );

  const [visitorBrandKey, setVisitorBrandKey] = useState(normalizedRouteBrandId);
  if (visitorBrandKey !== normalizedRouteBrandId) {
    setVisitorBrandKey(normalizedRouteBrandId);
    setVisitorProfile(null);
    setVisitorCollections([]);
  }

  if (isVisitorView) {
    const nextProfile = visitorProfileQuery.isError ? null : visitorProfileQuery.data ?? null;
    if ((visitorProfileQuery.isError || visitorProfileQuery.data !== undefined) && visitorProfile !== nextProfile) {
      setVisitorProfile(nextProfile);
    }
    if (visitorCollectionsQuery.data && visitorCollections !== visitorCollectionsQuery.data) {
      setVisitorCollections(visitorCollectionsQuery.data);
    }
  } else if (visitorProfile !== null || visitorCollections.length > 0) {
    setVisitorProfile(null);
    setVisitorCollections([]);
  }

  const visitorLoading =
    isVisitorView &&
    Boolean(normalizedRouteBrandId) &&
    !visitorProfile &&
    visitorProfileQuery.isPending;
  const visitorError =
    isVisitorView &&
    !visitorProfile &&
    !visitorLoading &&
    (visitorProfileQuery.isError || visitorProfileQuery.isFetched)
      ? 'Failed to load profile data'
      : null;
  const {
    getPatched,
    isLoading: isPatchLoading,
    ensureStatus,
    toggleStatus,
  } = useBrandPatchState();

  const showPatchAction = Boolean(isVisitorView && user?.type === 'REGULAR' && routeBrandId);
  const isPatched = showPatchAction ? getPatched(routeBrandId) : false;
  const patchLoading = showPatchAction ? isPatchLoading(routeBrandId) : false;

  useEffect(() => {
    if (!showPatchAction || !routeBrandId) return;
    void ensureStatus(routeBrandId);
  }, [ensureStatus, routeBrandId, showPatchAction]);

  const handleTogglePatch = useCallback(async () => {
    if (!routeBrandId) return;
    if (!user) {
      navigate('/login', { state: signInReturnState(location) });
      return;
    }
    try {
      const nextPatchedState = await toggleStatus(routeBrandId);
      toast.success(patchToastMessage(nextPatchedState));
    } catch (error) {
      toast.error(isRateLimited(error) ? TOO_MANY_REQUESTS_MESSAGE : 'We couldn’t change your patch. Please try again.');
    }
  }, [location, navigate, routeBrandId, toggleStatus, user]);

  const viewIsStoreOpen = useMemo(() => {
    if (isVisitorView) return Boolean(visitorProfile?.isStoreOpen);
    return Boolean(storeStatus?.isStoreOpen);
  }, [isVisitorView, visitorProfile?.isStoreOpen, storeStatus?.isStoreOpen]);
  const storeTabStatus = isOwner ? brandProfile?.storeStatus : visitorProfile?.storeStatus;
  const storeTabOpen = isOwner ? storeStatus?.isStoreOpen : visitorProfile?.isStoreOpen;
  const canonicalAvailability = isOwner ? brandProfile?.storeAvailability : visitorProfile?.storeAvailability;
  const canonicalRaw = typeof canonicalAvailability === 'string' ? canonicalAvailability.trim().toUpperCase() : '';
  const explicitAvailability = canonicalRaw === 'OPEN' || canonicalRaw === 'CLOSED' || canonicalRaw === 'LIMITED'
    ? canonicalRaw
    : null;
  const resolvedStoreTabAvailability = resolveStoreAvailabilityState({ storeStatus: storeTabStatus, isStoreOpen: storeTabOpen });
  const storeTabVerificationStatus = isOwner ? brandProfile?.verificationStatus : visitorProfile?.verificationStatus;
  // Prefer the additive canonical display state. Explicitly closed setup and
  // known non-approved verification cannot produce an Open badge.
  // If an older server omits it, preserve the previous legacy display rules.
  const storeTabAvailability = isOwner && storeStatus?.isSetupComplete === false
    ? 'CLOSED'
    : explicitAvailability !== null
      ? storeTabOpen === false
        ? 'CLOSED'
        : capStoreAvailabilityForOrders(explicitAvailability, storeTabVerificationStatus)
      : typeof storeTabStatus === 'string' && storeTabStatus.trim().toUpperCase() === 'UNKNOWN'
        ? 'UNKNOWN'
        : resolvedStoreTabAvailability === 'OPEN' && storeTabOpen === false
          ? 'CLOSED'
          : capStoreAvailabilityForOrders(resolvedStoreTabAvailability, storeTabVerificationStatus);

  const shopBrandId = routeBrandId ?? ownerBrandId ?? '';
  
  const ownerHasStoreProfile = useMemo(() => {
    if (!isOwner) return undefined;
    if (storeStatusLoading) return undefined;
    return Boolean(storeStatus?.profile);
  }, [isOwner, storeStatus?.profile, storeStatusLoading]);

  const [privateStates, setPrivateStates] = useState<PrivateAccessState[]>([]);
  const privateStatesQuery = useBrandPrivateAccessStatesQuery(routeBrandId, user?.id, {
    enabled: Boolean(isVisitorView && routeBrandId && user?.id),
  });
  useEffect(() => {
    if (!isVisitorView || !routeBrandId || !user?.id) {
      setPrivateStates((current) => (current.length === 0 ? current : []));
      return;
    }
    if (privateStatesQuery.data) {
      setPrivateStates((current) =>
        arePrivateAccessStatesEqual(current, privateStatesQuery.data) ? current : privateStatesQuery.data,
      );
    }
  }, [isVisitorView, privateStatesQuery.data, routeBrandId, user?.id]);

  // Private access remains available to visitors who actually have a discoverable
  // request/access state. A public visitor without one sees only Public; a failed
  // or still-loading request cannot imply the brand has no private content.
  const privateTabAvailable = Boolean(user?.id && privateStatesQuery.data?.length);
  useEffect(() => {
    if (isVisitorView && visibilityFilter === 'Private' && !privateTabAvailable) {
      setVisibilityFilter('Public');
    }
  }, [isVisitorView, visibilityFilter, privateTabAvailable]);

  const activeCollections = useMemo(
    () => (isVisitorView ? visitorCollections : collections) ?? [],
    [isVisitorView, visitorCollections, collections]
  );

  const serverKnownIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of activeCollections) if (entry?.id) ids.add(entry.id);
    for (const entry of drafts) if (entry?.id) ids.add(entry.id);
    return ids;
  }, [activeCollections, drafts]);

  useEffect(() => {
    if (publishTasks.length === 0) return;
    setPublishingStates((prev) => {
      let changed = false;
      const next = { ...prev };
      const liveTaskIds = new Set(publishTasks.map((task) => task.id));

      for (const key of Object.keys(next)) {
        const entry = next[key];
        if (!entry) continue;
        const taskId = entry.taskId ?? key;
        if (
          (entry.status === 'publishing' ||
            entry.status === 'failed' ||
            entry.status === 'settling') &&
          !liveTaskIds.has(taskId) &&
          isLocalPublishTaskId(taskId)
        ) {
          delete next[key];
          changed = true;
        }
      }

      publishTasks.forEach((task) => {
        const key = task.id;
        const nextDesignId = getPublishTaskDesignId(task);
        const nextLegacyId = getPublishTaskLegacyCollectionId(task);
        if (nextDesignId && next[nextDesignId] && nextDesignId !== key) {
          delete next[nextDesignId];
          changed = true;
        }
        if (task.status === 'published' || task.status === 'saved') {
          const serverRowReady = (!nextDesignId && !nextLegacyId) ||
            Boolean(nextDesignId && serverKnownIds.has(nextDesignId)) ||
            Boolean(nextLegacyId && serverKnownIds.has(nextLegacyId));
          if (next[key] && serverRowReady) {
            delete next[key];
            changed = true;
          } else if (next[key] && (next[key].status !== 'settling' || next[key].designId !== nextDesignId || next[key].legacyCollectionId !== nextLegacyId)) {
            next[key] = { ...next[key], status: 'settling', progress: 100, message: '', designId: nextDesignId, legacyCollectionId: nextLegacyId };
            changed = true;
          }
          return;
        }
        const current = next[key];
        const nextStatus = task.status === 'failed' ? 'failed' : 'publishing';
        const isDraftTask = task.kind === 'draft';
        const nextMessage =
          task.error ||
          task.message ||
          getCompactPublishTaskStatusLabel({
            status:
              task.status === 'failed'
                ? 'failed'
                : task.status === 'finalizing'
                  ? 'finalizing'
                  : 'uploading',
            kind: isDraftTask ? 'draft' : 'publish',
            progress: task.progress,
          });
        const nextPreviewUrl =
          task.coverPreviewUrl ||
          getPublishTaskRuntimePreview(task.id) ||
          current?.previewUrl;
        const nextReviewStatus =
          current?.reviewStatus ?? (!isDraftTask ? 'IN_REVIEW' : null);
        if (
          !current ||
          current.status !== nextStatus ||
          current.progress !== task.progress ||
          current.message !== nextMessage ||
          current.previewUrl !== nextPreviewUrl ||
          current.taskId !== task.id ||
          current.designId !== nextDesignId ||
          current.legacyCollectionId !== nextLegacyId ||
          current.title !== task.title ||
          current.kind !== task.kind ||
          current.reviewStatus !== nextReviewStatus
        ) {
          next[key] = {
            status: nextStatus,
            startedAt: task.startedAt,
            attempts: current?.attempts ?? 0,
            progress: task.progress,
            previewUrl: nextPreviewUrl,
            taskId: task.id,
            designId: nextDesignId,
            legacyCollectionId: nextLegacyId,
            title: task.title,
            visibility: task.visibility,
            kind: task.kind,
            reviewStatus: nextReviewStatus,
            message: nextMessage,
          };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    // serverKnownIds is a dependency on purpose: when the refetched list finally
    // contains the new row, this effect re-runs and retires the local card. That
    // is the swap, and it happens in the same commit as the row appearing.
  }, [publishTasks, serverKnownIds]);

  const cleanedCompletedTaskIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const completed = publishTasks.filter(
      (task) =>
        task.kind !== 'draft' &&
        (task.status === 'published' || task.status === 'saved') &&
        getPublishTaskDesignId(task) &&
        !cleanedCompletedTaskIdsRef.current.has(task.id),
    );
    if (completed.length === 0) return;

    let cancelled = false;
    const cleanup = async () => {
      for (const task of completed) {
        cleanedCompletedTaskIdsRef.current.add(task.id);
        try {
          if (!isVisitorView && user?.id) {
            await Promise.all([
              fetchCollections(user.id, { forceRefresh: true }),
              queryClient.invalidateQueries({ queryKey: queryKeys.brand.myDrafts(ownerBrandId) }),
            ]);
          }
        } catch {
          /* best-effort */
        }
        if (cancelled) return;
        removePublishTask(task.id, publishTaskScope);
        setPublishingStates((prev) => {
          const next = { ...prev };
          delete next[task.id];
          const designId = getPublishTaskDesignId(task);
          const legacyCollectionId = getPublishTaskLegacyCollectionId(task);
          if (designId) delete next[designId];
          if (legacyCollectionId) delete next[legacyCollectionId];
          return next;
        });
      }
    };
    void cleanup();
    return () => {
      cancelled = true;
    };
  }, [fetchCollections, isVisitorView, ownerBrandId, publishTaskScope, publishTasks, queryClient, user?.id]);

  useEffect(() => {
    if (!isOwner) return;
    const savedDraftTasks = publishTasks.filter((task) => task.kind === 'draft' && task.status === 'saved');
    if (savedDraftTasks.length === 0) return;

    let cancelled = false;
    const refreshDrafts = async () => {
      try {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.brand.myDrafts(ownerBrandId),
        });
        if (cancelled) return;
        setDraftsInitialized(true);
        savedDraftTasks.forEach((task) => removePublishTask(task.id, publishTaskScope));
        setPublishingStates((prev) => {
          const next = { ...prev };
          savedDraftTasks.forEach((task) => {
            delete next[task.id];
            const designId = getPublishTaskDesignId(task);
            const legacyCollectionId = getPublishTaskLegacyCollectionId(task);
            if (designId) delete next[designId];
            if (legacyCollectionId) delete next[legacyCollectionId];
          });
          return next;
        });
      } catch (error) {
        console.warn('Draft refresh after background save failed', error);
      }
    };

    void refreshDrafts();
    return () => {
      cancelled = true;
    };
  }, [isOwner, ownerBrandId, publishTaskScope, publishTasks, queryClient]);

  useEffect(() => {
    if (activeCollections.length === 0 || Object.keys(publishingStates).length === 0) return;
    const serverIds = new Set(activeCollections.map((c) => c.id));
    const staleFailed = Object.entries(publishingStates).filter(
      ([id, state]) => state.status === 'failed' && serverIds.has(id),
    );
    if (staleFailed.length === 0) return;
    setPublishingStates((prev) => {
      const next = { ...prev };
      for (const [id, state] of staleFailed) {
        delete next[id];
        if (state.taskId) removePublishTask(state.taskId, publishTaskScope);
      }
      return next;
    });
  }, [activeCollections, publishTaskScope, publishingStates]);

  useEffect(() => {
    if (drafts.length === 0) return;
    const draftIds = drafts.map((entry) => entry.id);
    const removed = reconcilePublishTasksWithDraftIds(draftIds, publishTaskScope);
    if (removed === 0) return;
    const draftIdSet = new Set(draftIds);
    setPublishingStates((prev) => {
      const next = { ...prev };
      for (const [key, state] of Object.entries(prev)) {
        const designId = state.designId ?? key;
        if (
          state.status === 'failed' &&
          draftIdSet.has(designId)
        ) {
          delete next[key];
          if (state.taskId) delete next[state.taskId];
        }
      }
      return next;
    });
  }, [drafts, publishTaskScope]);

  const refetchedFailedDesignIdsRef = useRef<Set<string>>(new Set());
  const refetchMyDrafts = myDraftsQuery.refetch;
  useEffect(() => {
    if (!isOwner || failedPublishDesignIds.size === 0) return;
    const draftIdSet = new Set(drafts.map((entry) => entry.id));
    let shouldRefetch = false;
    failedPublishDesignIds.forEach((id) => {
      if (draftIdSet.has(id)) {
        refetchedFailedDesignIdsRef.current.delete(id);
        return;
      }
      if (!refetchedFailedDesignIdsRef.current.has(id)) {
        refetchedFailedDesignIdsRef.current.add(id);
        shouldRefetch = true;
      }
    });
    if (shouldRefetch) {
      void refetchMyDrafts();
    }
  }, [failedPublishDesignIds, drafts, isOwner, refetchMyDrafts]);

  useEffect(() => {
    if (failedPublishDesignIds.size === 0) return;
    const progressedPastDraft = new Set(
      activeCollections
        .filter((c) => {
          const status = String(c.publicationStatus ?? c.status ?? '').toUpperCase();
          return status.length > 0 && status !== 'DRAFT';
        })
        .map((c) => c.id),
    );
    failedPublishDesignIds.forEach((id) => {
      if (progressedPastDraft.has(id)) {
        clearPublishFailedDesignId(id);
      }
    });
  }, [activeCollections, failedPublishDesignIds]);

  const appliedHighlightRef = useRef<string | null>(null);
  useEffect(() => {
    const hid = searchParams.get('highlightDesign');
    if (!hid || appliedHighlightRef.current === hid) return;
    appliedHighlightRef.current = hid;
    setHighlightDesignId(hid);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('highlightDesign');
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!highlightDesignId) return;
    const timer = window.setTimeout(() => setHighlightDesignId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [highlightDesignId]);

  const handleCollectionViewerBack = useCallback(() => {
    setSelectedCollectionId(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('collectionId');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const publishTaskById = useMemo(() => new Map(publishTasks.map(task => [task.id, task])), [publishTasks]);
  const publishingByDesignId = useMemo(() => {
    const byDesign = new Map<string, (typeof publishingStates)[string]>();
    for (const [key, state] of Object.entries(publishingStates)) {
      const task = publishTaskById.get(state.taskId ?? key) ?? publishTaskById.get(key);
      const effective = task?.status === 'saved' || task?.status === 'published'
        ? { ...state, status: 'settling' as const, progress: 100 }
        : state;
      for (const alias of catalogTaskAliases(key, state, task)) {
        const existing = byDesign.get(alias);
        if (!existing || existing.startedAt <= state.startedAt) byDesign.set(alias, effective);
      }
    }
    return byDesign;
  }, [publishingStates, publishTaskById]);

  const handleDismissFailedCard = useCallback((id: string) => {
    if (!id) return;
    const state = publishingStates[id] ?? publishingByDesignId.get(id);
    if (state?.taskId) {
      removePublishTask(state.taskId, publishTaskScope);
    }
    if (isLocalPublishTaskId(id)) {
      removePublishTask(id, publishTaskScope);
    } else if (
      failedPublishDesignIds.has(id) ||
      drafts.some((draft) => draft.id === id && draft.draftReason === INCOMPLETE_UPLOAD_REASON)
    ) {
      clearPublishFailedDesignId(id);
      setCollectionToDelete(id);
    }
    setPublishingStates((prev) => {
      const taskKey = state?.taskId;
      if (!prev[id] && !(taskKey && prev[taskKey])) return prev;
      const next = { ...prev };
      if (taskKey) {
        delete next[taskKey];
      }
      delete next[id];
      return next;
    });
  }, [drafts, publishTaskScope, publishingByDesignId, publishingStates, failedPublishDesignIds]);

  const removeCollectionFromView = useCallback((collectionId: string) => {
    if (!collectionId) return;

    clearPublishFailedDesignId(collectionId);
    setLocallyRemovedCollectionIds((prev) => {
      if (prev.has(collectionId)) return prev;
      const next = new Set(prev);
      next.add(collectionId);
      return next;
    });
    setDrafts((prev) => prev.filter((item) => item.id !== collectionId));
    setVisitorCollections((prev) => prev.filter((item) => item.id !== collectionId));
    setPublishingStates((prev) => {
      if (!prev[collectionId]) return prev;
      const next = { ...prev };
      delete next[collectionId];
      return next;
    });
    setSelectedCollectionId((prev) => (prev === collectionId ? null : prev));
    setSearchParams((prev) => {
      if (prev.get('collectionId') !== collectionId) return prev;
      const next = new URLSearchParams(prev);
      next.delete('collectionId');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const restoreCollectionInView = useCallback((
    collectionId: string,
    snapshot?: CollectionDto,
    restoreDraft = false,
  ) => {
    if (!collectionId) return;
    setLocallyRemovedCollectionIds((prev) => {
      if (!prev.has(collectionId)) return prev;
      const next = new Set(prev);
      next.delete(collectionId);
      return next;
    });
    if (restoreDraft && snapshot) {
      setDrafts((prev) => (
        prev.some((item) => item.id === snapshot.id) ? prev : [snapshot, ...prev]
      ));
    }
  }, []);

  const handleEditCollection = useCallback((id: string) => {
    if (isLocalPublishTaskId(id)) {
      toast.info('Upload session is still initializing. Use Retry status or remove the status card.');
      return;
    }
    navigate(buildDesignRoute({ designId: id, legacyCollectionId: id, mode: 'edit' }));
  }, [navigate]);

  const handleRequestCollectionDelete = useCallback((id: string) => {
    if (isLocalPublishTaskId(id)) {
      handleDismissFailedCard(id);
      toast.success('Removed upload status card.');
      return;
    }
    setCollectionToDelete(id);
  }, [handleDismissFailedCard]);

  const handleRequestCollectionRestore = useCallback((id: string) => {
    setCollectionToRestore(id);
  }, []);

  const handleRequestPermanentDelete = useCallback((id: string) => {
    setCollectionToPermanentDelete(id);
  }, []);

  const handleCollectionClick = useCallback((id: string) => {
    if (isLocalPublishTaskId(id)) {
      toast.info('Upload session is still initializing. Use Retry status to check it.');
      return;
    }
    if (visibilityFilter === 'Drafts') {
      handleEditCollection(id);
      return;
    }
    if (REVIEW_VISIBILITY_STATUS[visibilityFilter]) {
      handleEditCollection(id);
      return;
    }
    if (visibilityFilter === 'Deleted') return;
    if (isVisitorView && visibilityFilter === 'Public') {
      navigate(buildDesignRoute({ legacyCollectionId: id }), {
        state: { returnTo: location.pathname + location.search + location.hash },
      });
      return;
    }
    setSelectedCollectionId(id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('collectionId', id);
      return next;
    });
  }, [handleEditCollection, isVisitorView, location.pathname, location.search, location.hash, navigate, setSearchParams, visibilityFilter]);
  
  const openPublishedDesignInRunway = useCallback((id: string, comments = false) => {
    if (isLocalPublishTaskId(id) || visibilityFilter !== 'Public') return;
    rememberCatalogResume(catalogResumeKey, { y: window.scrollY, query: searchQuery, designId: id });
    navigate(`${buildDesignRoute({ legacyCollectionId: id })}${comments ? '?comments=1' : ''}`, {
      state: { returnTo: catalogOrigin, returnLabel: 'Back to content' },
    });
  }, [catalogOrigin, catalogResumeKey, navigate, searchQuery, visibilityFilter]);

  let displayCollections: CollectionDto[] = [];
  if (visibilityFilter === 'Drafts') {
    displayCollections = drafts;
  } else if (visibilityFilter === 'Deleted') {
    displayCollections = deletedDesigns;
  } else if (REVIEW_VISIBILITY_STATUS[visibilityFilter]) {
    const targetStatus = REVIEW_VISIBILITY_STATUS[visibilityFilter];
    displayCollections = activeCollections.filter((c) => {
      const status = String(c.publicationStatus ?? c.status ?? '').toUpperCase();
      return status === targetStatus;
    });
  } else {
    displayCollections = activeCollections.filter((c) => {
      const status = String(c.publicationStatus ?? c.status ?? '').toUpperCase();
      if (status !== 'PUBLISHED') return false;
      return visibilityFilter === 'Public'
        ? c.isPublic || c.visibility === 'PUBLIC'
        : !c.isPublic || c.visibility === 'PRIVATE';
    });
  }
  displayCollections = displayCollections.filter((collection) => !locallyRemovedCollectionIds.has(collection.id));

  const filteredDisplayCollections = displayCollections.filter((c) => {
    const title = String(c.name || c.title || '').trim();
    return !(c.isAvailableInStore && title === 'Store Products');
  });

  const searchAndVisibilityFiltered = filteredDisplayCollections.filter(c =>
    (c.name || c.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (c.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const decoratedCollections = useMemo(() => {
    if (!isOwner) return searchAndVisibilityFiltered;
    const decorated = searchAndVisibilityFiltered.map((c) => {
      const pub = publishingByDesignId.get(c.id);
      if (!pub) {
        const status = String(c.publicationStatus ?? c.status ?? '').toUpperCase();
        const isIncompleteUpload = c.draftReason === INCOMPLETE_UPLOAD_REASON;
        if (isIncompleteUpload || (failedPublishDesignIds.has(c.id) && status !== 'PUBLISHED')) {
          return {
            ...c,
            clientStatus: 'publish-failed',
            clientStatusMessage: isIncompleteUpload ? "Upload didn't finish" : "Publish didn't finish",
            clientStatusMeta: {
              startedAt: Date.now(),
              attempts: 0,
              offline: !navigator.onLine,
              kind: 'draft',
            },
          } as CollectionDto;
        }
        const localCover = getLocalDesignCover(c.id);
        return localCover
          ? ({ ...c, clientStatusMeta: { previewUrl: localCover } } as CollectionDto)
          : c;
      }
      if (pub.status === 'settling') {
        return { ...c, clientStatusMeta: { previewUrl: pub.previewUrl } } as CollectionDto;
      }
      if (pub.status === 'failed' && c.status && String(c.status).toUpperCase() === 'PUBLISHED') {
        return c;
      }
      return {
        ...c,
        clientStatus: pub.status === 'publishing' ? 'publishing' : 'publish-failed',
        clientStatusMessage: getCompactPublishTaskStatusLabel({
          status: pub.status === 'publishing' ? 'uploading' : 'failed',
          kind: pub.kind,
          progress: pub.progress,
        }),
        clientStatusMeta: {
          startedAt: pub.startedAt,
          attempts: pub.attempts,
          offline: !navigator.onLine,
          progress: pub.progress,
          previewUrl: pub.previewUrl,
          taskId: pub.taskId,
          kind: pub.kind,
        },
      } as CollectionDto;
    });

    if (visibilityFilter !== 'Public' && visibilityFilter !== 'Private' && visibilityFilter !== 'Drafts') {
      const targetReviewStatus = REVIEW_VISIBILITY_STATUS[visibilityFilter];
      if (!targetReviewStatus) return decorated;
      const decoratedIds = new Set(decorated.map((entry) => entry.id));
      const reviewPlaceholders: CollectionDto[] = filterCatalogTaskPlaceholders(
        Object.entries(publishingStates).filter(([, state]) => {
          const bucket = resolveCatalogTaskBucket({ status: state.status, action: state.kind ?? 'publish' });
          if (bucket === 'FAILED') return targetReviewStatus === 'FAILED';
          if (state.kind === 'draft') return false;
          if (
            state.status !== 'publishing' &&
            state.status !== 'failed' &&
            state.status !== 'settling'
          ) {
            return false;
          }
          const reviewStatus = String(
            state.reviewStatus ?? (state.kind === 'publish' ? 'IN_REVIEW' : ''),
          ).toUpperCase();
          const query = searchQuery.trim().toLowerCase();
          return reviewStatus === targetReviewStatus && (!query || `${state.title ?? ''} ${state.message ?? ''}`.toLowerCase().includes(query));
        }),
        decoratedIds,
        publishTaskById,
      ).map(([key, state]) => {
          const nowIso = new Date(state.startedAt || Date.now()).toISOString();
          const isSettling = state.status === 'settling';
          const compactMessage = isSettling
            ? ''
            : getCompactPublishTaskStatusLabel({
                status: state.status === 'failed' ? 'failed' : 'uploading',
                kind: state.kind,
                progress: state.progress,
              });
          return {
            id: key,
            status: targetReviewStatus,
            publicationStatus: targetReviewStatus,
            name: state.title || 'Design submitted for review',
            description: compactMessage,
            ownerId: user?.id || '',
            title: state.title || 'Design submitted for review',
            isPublic: state.visibility !== 'PRIVATE',
            visibility: state.visibility ?? 'PUBLIC',
            type: 'EVERYBODY',
            coverImage: state.previewUrl,
            createdAt: nowIso,
            updatedAt: nowIso,
            clientStatus: isSettling
              ? undefined
              : state.status === 'failed'
                ? 'publish-failed'
                : 'publishing',
            clientStatusMessage: isSettling ? undefined : compactMessage,
            clientStatusMeta: {
              startedAt: state.startedAt,
              attempts: state.attempts,
              offline: !navigator.onLine,
              progress: state.progress,
              previewUrl: state.previewUrl,
              taskId: state.taskId,
              kind: state.kind,
            },
          } as CollectionDto;
        });
      return [...reviewPlaceholders, ...decorated];
    }

    const decoratedIds = new Set(decorated.map((entry) => entry.id));
    const isDraftView = visibilityFilter === 'Drafts';
    const targetVisibility = visibilityFilter === 'Private' || isDraftView ? 'PRIVATE' : 'PUBLIC';
    const placeholders: CollectionDto[] = filterCatalogTaskPlaceholders(
      Object.entries(publishingStates).filter(([, state]) => {
        if (
          state.status !== 'publishing' &&
          state.status !== 'failed' &&
          state.status !== 'settling'
        ) {
          return false;
        }
        if (state.status === 'failed') return false;
        if (isDraftView) {
          if (state.kind !== 'draft') return false;
        } else if (state.kind === 'draft') {
          return false;
        }
        const reviewStatus = String(state.reviewStatus ?? '').toUpperCase();
        if (
          !isDraftView &&
          (reviewStatus === 'IN_REVIEW' ||
            reviewStatus === 'CHANGES_REQUESTED' ||
            reviewStatus === 'REJECTED')
        ) {
          return false;
        }
        if ((state.visibility ?? 'PUBLIC') !== targetVisibility) return false;
        const query = searchQuery.trim().toLowerCase();
        if (!query) return true;
        return `${state.title ?? ''} ${state.message ?? ''}`.toLowerCase().includes(query);
      }),
      decoratedIds,
      publishTaskById,
    ).map(([key, state]) => {
        const nowIso = new Date(state.startedAt || Date.now()).toISOString();
        const isFailed = state.status === 'failed';
        const isSettling = state.status === 'settling';
        const compactMessage = isSettling
          ? ''
          : getCompactPublishTaskStatusLabel({
              status: isFailed ? 'failed' : 'uploading',
              kind: state.kind,
              progress: state.progress,
            });
        const fallbackTitle = isFailed
          ? isDraftView
            ? 'Draft save failed'
            : 'Publish failed'
          : isDraftView
            ? 'Saving draft'
            : 'Publishing design';
        return {
          id: key,
          status: 'DRAFT',
          name: state.title || fallbackTitle,
          description: compactMessage,
          ownerId: user?.id || '',
          title: state.title || fallbackTitle,
          isPublic: targetVisibility !== 'PRIVATE',
          visibility: targetVisibility,
          type: 'EVERYBODY',
          coverImage: state.previewUrl,
          createdAt: nowIso,
          updatedAt: nowIso,
          clientStatus: isSettling ? undefined : isFailed ? 'publish-failed' : 'publishing',
          clientStatusMessage: isSettling ? undefined : compactMessage,
          clientStatusMeta: isSettling
            ? undefined
            : {
                startedAt: state.startedAt,
                attempts: state.attempts,
                offline: !navigator.onLine,
                progress: state.progress,
                previewUrl: state.previewUrl,
                taskId: state.taskId,
                kind: state.kind,
              },
        } as CollectionDto;
      });

    return [...placeholders, ...decorated];
  }, [isOwner, publishingStates, publishingByDesignId, publishTaskById, searchAndVisibilityFiltered, searchQuery, user?.id, visibilityFilter, failedPublishDesignIds]);

  const hasPendingDraftTask = useMemo(
    () => Object.values(publishingStates).some((state) => state.kind === 'draft' && (state.status === 'publishing' || state.status === 'failed')),
    [publishingStates],
  );
  const hasPendingLiveTask = useMemo(
    () => Object.values(publishingStates).some((state) => state.kind !== 'draft' && (state.status === 'publishing' || state.status === 'failed')),
    [publishingStates],
  );

  const ownerContentError =
    visibilityFilter === 'Drafts'
      ? draftsError
      : visibilityFilter === 'Deleted'
        ? deletedDesignsError
        : collectionsError;
  const ownerContentLoading =
    visibilityFilter === 'Drafts'
      ? myDraftsQuery.isLoading && !draftsInitialized && !hasPendingDraftTask
      : visibilityFilter === 'Deleted'
        ? deletedDesignsQuery.isLoading && !deletedDesignsInitialized
        : collectionsLoading && !hasPendingLiveTask;
  const catalogResume = peekCatalogResume(catalogResumeKey);
  useEffect(() => {
    if (!catalogResume || activeTab !== 'Content' || visibilityFilter !== 'Public') return;
    if (searchQuery !== catalogResume.query) {
      setSearchQuery(catalogResume.query);
      return;
    }
    if (isOwner ? ownerContentLoading : visitorLoading) return;
    if (!decoratedCollections.some(entry => entry.id === catalogResume.designId)) return;
    const frame = window.requestAnimationFrame(() => {
      if (!consumeCatalogResume(catalogResumeKey, catalogResume)) return;
      window.scrollTo(0, catalogResume.y);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, visibilityFilter, catalogResumeKey, catalogResume, searchQuery, isOwner, ownerContentLoading, visitorLoading, decoratedCollections]);
  const isDraftVisibility = visibilityFilter === 'Drafts';
  const isDeletedVisibility = visibilityFilter === 'Deleted';
  const isReviewVisibility = Boolean(REVIEW_VISIBILITY_STATUS[visibilityFilter]);

  const draftSearchHasNoMatches =
    isDraftVisibility && searchQuery.length > 0 && (drafts.length > 0 || hasPendingDraftTask);
  const ownerEmptyStateDescription = draftSearchHasNoMatches
    ? 'Try another title or description, or clear your search to see all drafts.'
    : isDraftVisibility
    ? "You don't have any unfinished designs."
    : isDeletedVisibility
      ? 'Deleted designs will appear here until permanently removed.'
      : isReviewVisibility
        ? `No designs are currently marked ${visibilityFilter.toLowerCase()}.`
      : requiresProfileSetup
        ? 'Complete your brand profile so buyers understand your story, then publish your first design.'
        : (showStoreSetupNudge || showStoreSetupChip)
          ? 'Your design feed is empty. Continue store setup so new designs are ready for storefront publishing.'
          : 'Create your first design to showcase your work.';

  const ownerEmptyStateCta = isDraftVisibility || isDeletedVisibility || isReviewVisibility
    ? null
    : requiresProfileSetup
      ? (
          <button
            type="button"
            onClick={() => handleOpenEditModal(true)}
            className="btn-frost-primary btn-tight-md max-w-full whitespace-normal"
          >
            Complete brand profile
          </button>
        )
      : (showStoreSetupNudge || showStoreSetupChip)
        ? (
            <button
              type="button"
              onClick={handleOpenStoreSetup}
              disabled={isStoreSetupNavigating}
              className="btn-frost-primary btn-tight-md max-w-full whitespace-normal disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isStoreSetupNavigating ? 'Opening setup...' : 'Continue store setup'}
            </button>
          )
        : (
            <button
              type="button"
              onClick={() => navigate(buildDesignRoute({ mode: 'create' }))}
              className="btn-frost-primary btn-tight-md max-w-full whitespace-normal"
            >
              Create first design
            </button>
          );

  const handleRetryPublishCheck = useCallback(async (collectionId: string) => {
    if (!collectionId) return;
    const state = publishingStates[collectionId];
    const linkedTask = state?.taskId
      ? publishTasks.find((entry) => entry.id === state.taskId)
      : publishTasks.find((entry) => entry.id === collectionId);
    const targetCollectionId = linkedTask
      ? getPublishTaskLegacyCollectionId(linkedTask)
      : (state?.taskId && state.taskId === collectionId ? null : collectionId);
    const recoveryTaskId = linkedTask?.id ?? state?.taskId ?? collectionId;

    if (!targetCollectionId) {
      const recoveredJob = await readDesignPublishRecovery(recoveryTaskId).catch(() => null);
      if (recoveredJob) {
        if (isDesignPublishJobRunning(recoveredJob.taskId)) {
          toast.info('Upload is already retrying.');
          return;
        }

        updatePublishTask(
          recoveredJob.taskId,
          {
            status: 'uploading',
            progress: 1,
            message: 'Retrying upload...',
            error: undefined,
          },
          publishTaskScope,
        );
        setPublishingStates((prev) => ({
          ...prev,
          [collectionId]: {
            status: 'publishing',
            startedAt: prev[collectionId]?.startedAt ?? Date.now(),
            attempts: (prev[collectionId]?.attempts ?? 0) + 1,
            progress: 1,
            previewUrl: prev[collectionId]?.previewUrl,
            taskId: recoveredJob.taskId,
            title: recoveredJob.title,
            visibility: recoveredJob.designMetadata.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
            kind: 'publish',
            reviewStatus: 'IN_REVIEW',
            message: 'Retrying upload...',
          },
        }));

        void runDesignPublishJob({
          ...recoveredJob,
          publishTaskScope,
          onComplete: () => {
            toast.success('Design submitted for review.');
            if (!isVisitorView && user?.id) {
              void fetchCollections(user.id, { forceRefresh: true });
            }
          },
          onError: (error) => {
            toast.error(error.message || 'Upload retry failed.');
          },
        });
        toast.info('Retrying upload from saved recovery data.');
        return;
      }

      if (linkedTask?.status === 'failed' || state?.status === 'failed') {
        toast.error(
          'This save never reached the server and no recovery data is available. Dismiss this card and create the design again.',
        );
        return;
      }
      setPublishingStates((prev) => ({
        ...prev,
        [collectionId]: {
          status: 'publishing',
          startedAt: prev[collectionId]?.startedAt ?? Date.now(),
          attempts: prev[collectionId]?.attempts ?? 0,
          progress: prev[collectionId]?.progress,
          previewUrl: prev[collectionId]?.previewUrl,
          taskId: prev[collectionId]?.taskId,
          visibility: prev[collectionId]?.visibility,
          message: 'Upload session is still initializing. Progress will continue automatically.',
        },
      }));
      toast.info('Upload session is still initializing. Retry in a few seconds.');
      return;
    }

    try {
      setPublishingStates((prev) => ({
        ...prev,
        [collectionId]: {
          status: 'publishing',
          startedAt: prev[collectionId]?.startedAt ?? Date.now(),
          attempts: (prev[collectionId]?.attempts ?? 0) + 1,
          progress: prev[collectionId]?.progress,
          previewUrl: prev[collectionId]?.previewUrl,
          taskId: prev[collectionId]?.taskId,
          visibility: prev[collectionId]?.visibility,
          message: 'Re-checking publish status...',
        },
      }));

      const current = await resolveDesignPublishStatus(
        queryClient,
        linkedTask,
        state?.designId ?? collectionId,
      );
      if (!MODERATION_RESOLVED_STATUSES.has(current?.status ?? '')) {
        const designId =
          (linkedTask ? getPublishTaskDesignId(linkedTask) : null) ??
          state?.designId ??
          collectionId;
        await finalizeDesignUploads(designId, [], true, { action: 'publish' });
      }

      const refreshedDetail = await resolveDesignPublishStatus(
        queryClient,
        linkedTask,
        state?.designId ?? collectionId,
        { forceRefresh: true },
      );
      if (!MODERATION_RESOLVED_STATUSES.has(refreshedDetail?.status ?? '')) {
        setPublishingStates((prev) => ({
          ...prev,
          [collectionId]: {
            status: 'publishing',
            startedAt: prev[collectionId]?.startedAt ?? Date.now(),
            attempts: (prev[collectionId]?.attempts ?? 0) + 1,
            progress: prev[collectionId]?.progress,
            previewUrl: prev[collectionId]?.previewUrl,
            taskId: prev[collectionId]?.taskId,
            visibility: prev[collectionId]?.visibility,
            message: 'Reprocessing started. We will keep checking in the background.',
          },
        }));
        toast.info('Reprocessing started. We will keep checking status.');
        return;
      }

      if (!isVisitorView && user?.id) {
        await fetchCollections(user.id, { forceRefresh: true });
      } else if (isVisitorView && routeBrandId) {
        const cols = await fetchBrandCollectionsQuery(
          queryClient,
          { ownerId: routeBrandId, visibility: 'all', scope: 'design' },
          { forceRefresh: true },
        );
        setVisitorCollections(cols ?? []);
      }

      setPublishingStates((prev) => {
        const next = { ...prev };
        delete next[collectionId];
        delete next[targetCollectionId];
        if (state?.taskId) {
          delete next[state.taskId];
        }
        return next;
      });

      if (state?.taskId) {
        removePublishTask(state.taskId, publishTaskScope);
      }

      toast.success('Design is live');
    } catch (error) {
      console.error('Publish status check failed', error);

      const rawMessage =
        (error as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message ??
        (error as Error)?.message ??
        'Publish is still processing. Try again shortly.';
      const nextMessage = Array.isArray(rawMessage)
        ? rawMessage[0] ?? 'Publish is still processing. Try again shortly.'
        : String(rawMessage);

      setPublishingStates((prev) => ({
        ...prev,
        [collectionId]: {
          status: 'failed',
          startedAt: prev[collectionId]?.startedAt ?? Date.now(),
          attempts: (prev[collectionId]?.attempts ?? 0) + 1,
          progress: prev[collectionId]?.progress,
          previewUrl: prev[collectionId]?.previewUrl,
          taskId: prev[collectionId]?.taskId,
          visibility: prev[collectionId]?.visibility,
          message: nextMessage,
        },
      }));
    }
  }, [fetchCollections, isVisitorView, publishTaskScope, publishTasks, publishingStates, queryClient, routeBrandId, user]);

  const publishingStatesRef = useRef(publishingStates);
  publishingStatesRef.current = publishingStates;
  const publishTasksRef = useRef(publishTasks);
  publishTasksRef.current = publishTasks;
  const pendingPublishPollKey = useMemo(() => {
    return Object.entries(publishingStates)
      .filter(([, state]) => state.status === 'publishing' && state.kind !== 'draft')
      .map(([id, state]) => `${id}:${state.designId ?? ''}`)
      .sort()
      .join('|');
  }, [publishingStates]);

  useEffect(() => {
    if (!pendingPublishPollKey) return;

    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      const snapshot = publishingStatesRef.current;
      const tasks = publishTasksRef.current;
      const pending = Object.entries(snapshot)
        .filter(([, state]) => state.status === 'publishing' && state.kind !== 'draft')
        .map(([id, state]) => {
          const task = state.taskId
            ? tasks.find((entry) => entry.id === state.taskId)
            : tasks.find((entry) => entry.id === id);
          const resolvedCollectionId =
            state.designId ||
            (task ? getPublishTaskLegacyCollectionId(task) : null) ||
            (state.taskId && state.taskId === id ? null : id);
          return { id, state, resolvedCollectionId, task };
        })
        // Wait for initialize to mint a real design id — no detail polling until then.
        .filter((entry) => entry.resolvedCollectionId && !isLocalPublishTaskId(entry.resolvedCollectionId));

      if (pending.length === 0) return;

      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (offline) return;

      await Promise.all(
        pending.map(async ({ id, state, resolvedCollectionId, task }) => {
          try {
            const detail = await resolveDesignPublishStatus(
              queryClient,
              task,
              state.designId ?? resolvedCollectionId,
              { forceRefresh: true },
            );
            if (cancelled) return;
            if (!MODERATION_RESOLVED_STATUSES.has(detail?.status ?? '')) {
              const tookTooLong = Date.now() - state.startedAt > 90_000;
              if (!tookTooLong) return;
              setPublishingStates((prev) => {
                const current = prev[id];
                if (!current || current.status !== 'publishing') return prev;
                return {
                  ...prev,
                  [id]: {
                    ...current,
                    status: 'failed',
                    message:
                      'Publishing is taking longer than usual. Retry to force another publish attempt.',
                  },
                };
              });
              return;
            }

            if (!isVisitorView && user?.id) {
              await fetchCollections(user.id, { forceRefresh: true });
            }

            if (cancelled) return;
            setPublishingStates((prev) => {
              const next = { ...prev };
              delete next[id];
              if (resolvedCollectionId) delete next[resolvedCollectionId];
              if (state.taskId) delete next[state.taskId];
              return next;
            });
            if (state.taskId) {
              removePublishTask(state.taskId, publishTaskScope);
            }
          } catch {
            // Transient errors: leave the progress card; next interval retries.
          }
        }),
      );
    };

    void poll();
    const interval = setInterval(() => {
      void poll();
    }, 8_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    fetchCollections,
    isVisitorView,
    pendingPublishPollKey,
    publishTaskScope,
    queryClient,
    user?.id,
  ]);

  const visitorBannerAsset = useMemo(
    () =>
      resolveBannerImageSource({
        bannerImage: visitorProfile?.bannerImage ?? null,
        bannerImageMeta: visitorProfile?.bannerImageMeta ?? null,
      }),
    [visitorProfile?.bannerImage, visitorProfile?.bannerImageMeta],
  );
  const visitorLogoAsset = useMemo(
    () =>
      resolveProfileImageSource({
        profileImage: visitorProfile?.logoImage ?? null,
        profileImageFile: visitorProfile?.logoImageMeta ?? null,
      }),
    [visitorProfile?.logoImage, visitorProfile?.logoImageMeta],
  );
  const visitorBannerInitial = visitorBannerAsset.src;
  const visitorLogoInitial = visitorLogoAsset.src;
  const { url: visitorBannerUrl } = useSignedFileUrlHook(visitorBannerAsset.fileId, visitorBannerInitial);
  const { url: visitorLogoUrl } = useSignedFileUrlHook(visitorLogoAsset.fileId, visitorLogoInitial);

  const viewDisplayData = useMemo(() => {
    if (isVisitorView && visitorProfile) {
      const identity = resolvePublicBrandIdentity(visitorProfile);
      return {
        brandName: identity.brandName,
        location: identity.location,
        username: identity.username,
        logoImage: visitorLogoUrl ?? undefined,
        bannerImage: visitorBannerUrl ?? undefined,
        hashtags: identity.tags,
        description: identity.description || visitorProfile.description || '',
        socialLinks: visitorProfile.socialLinks,
        contactInfo: visitorProfile.contactInfo,
        country: visitorProfile.country,
        state: visitorProfile.state,
        city: visitorProfile.city,
        verificationBadgeVisible: Boolean(visitorProfile.verificationBadgeVisible),
        isVerifiedBrand: Boolean(visitorProfile.verified),
        verifiedExplanationUrl:
          visitorProfile.verifiedExplanationUrl ?? '/help/verified-badge',
      };
    }
    if (isVisitorView) return {
      brandName: 'Brand', username: '', location: '', logoImage: undefined, bannerImage: undefined,
      hashtags: [], description: '', socialLinks: undefined, contactInfo: undefined,
      country: null, state: null, city: null, verificationBadgeVisible: false,
      isVerifiedBrand: false, verifiedExplanationUrl: '/help/verified-badge',
    };
    return displayData;
  }, [displayData, isVisitorView, visitorBannerUrl, visitorLogoUrl, visitorProfile]);

  const activeBrandProfile = isVisitorView ? visitorProfile : brandProfile;
  const fallbackProfileUrl = useMemo(() => {
    const profileId = isVisitorView
      ? visitorProfile?.id || routeBrandId
      : user?.id;
    if (!profileId) return null;

    return buildProfileUrl({
      id: profileId,
      username:
        viewDisplayData.username ||
        activeBrandProfile?.username ||
        undefined,
    });
  }, [
    activeBrandProfile?.username,
    isVisitorView,
    routeBrandId,
    user?.id,
    viewDisplayData.username,
    visitorProfile?.id,
  ]);
  const profileShareUrl =
    activeBrandProfile?.shareUrl ??
    activeBrandProfile?.publicProfileUrl ??
    activeBrandProfile?.qrTargetUrl ??
    fallbackProfileUrl;
  const profileQrTargetUrl =
    activeBrandProfile?.qrTargetUrl ??
    activeBrandProfile?.publicProfileUrl ??
    activeBrandProfile?.shareUrl ??
    fallbackProfileUrl;

  const handleViewVisitorAvatar = useCallback(() => {
    if (!visitorLogoUrl && !visitorLogoAsset.fileId) return;
    setIsVisitorAvatarModalOpen(true);

    const currentState = visitorProfile?.profilePhotoViewState;
    if (!routeBrandId || !user || !currentState?.canMarkViewed) return;

    void ProfilePhotoViewApi.markViewed(routeBrandId)
      .then((nextState) => {
        setVisitorProfile((current) =>
          current
            ? {
                ...current,
                profilePhotoUpdatedAt: nextState.profilePhotoUpdatedAt,
                profilePhotoViewState: nextState,
              }
            : current,
        );
        queryClient.setQueryData(
          queryKeys.brand.profile(routeBrandId),
          (current: BrandProfileDto | null | undefined) =>
            current
              ? {
                  ...current,
                  profilePhotoUpdatedAt: nextState.profilePhotoUpdatedAt,
                  profilePhotoViewState: nextState,
                }
              : current,
        );
        brandApi.invalidateBrandProfileCache(routeBrandId);
      })
      .catch((error) => {
        console.error('Failed to mark profile photo viewed', error);
      });
  }, [
    queryClient,
    routeBrandId,
    user,
    visitorLogoAsset.fileId,
    visitorLogoUrl,
    visitorProfile?.profilePhotoViewState,
  ]);

  const handleShareProfile = useCallback(async () => {
    const shareBrandName = viewDisplayData.brandName || 'ARU';
    const url = profileShareUrl;
    if (!url) {
      toast.error('Profile link is not available yet.');
      return;
    }
    const message = `Check out ${shareBrandName} on ARU: ${url}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: shareBrandName,
          text: message,
          url,
        });
      } else {
        await navigator.clipboard.writeText(message);
        toast.success('Profile link copied to clipboard');
      }
    } catch {
      // Silently ignore cancellation
    }
  }, [profileShareUrl, viewDisplayData.brandName]);

  const handleOpenHeaderQuickEdit = useCallback(() => {
    setIsHeaderQuickEditOpen(true);
  }, []);

  const ownerHeaderProfile = useMemo(
    () => ({
      id: user?.id ?? '',
      username: displayData.username ?? '',
      firstName: displayData.brandName ?? '',
      lastName: '',
      address: displayData.location ?? undefined,
      location: displayData.location ?? undefined,
      tags: displayData.hashtags ?? [],
      description: displayData.description ?? '',
      verificationBadgeVisible: Boolean(displayData.verificationBadgeVisible),
      isVerifiedBrand: Boolean(displayData.isVerifiedBrand),
      verifiedExplanationUrl:
        displayData.verifiedExplanationUrl ?? '/help/verified-badge',
      storeStatus: brandProfile?.storeStatus ?? null,
      isOwner: true as const,
      profileVisibility: 'UNLOCKED' as const,
      profilePhotoViewState: brandProfile?.profilePhotoViewState ?? null,
    }),
    [
      brandProfile?.profilePhotoViewState,
      brandProfile?.storeStatus,
      displayData.brandName,
      displayData.hashtags,
      displayData.description,
      displayData.isVerifiedBrand,
      displayData.location,
      displayData.username,
      displayData.verifiedExplanationUrl,
      displayData.verificationBadgeVisible,
      user?.id,
    ],
  );

  const visitorHeaderProfile = useMemo(
    () => ({
      id: routeBrandId ?? '',
      username: viewDisplayData.username ?? '',
      firstName: viewDisplayData.brandName ?? '',
      lastName: '',
      profileImage: viewDisplayData.logoImage ?? undefined,
      profileImageFileId: visitorLogoAsset.fileId,
      bannerImage: viewDisplayData.bannerImage ?? undefined,
      bannerImageFileId: visitorBannerAsset.fileId,
      address: viewDisplayData.location ?? undefined,
      location: viewDisplayData.location ?? undefined,
      tags: viewDisplayData.hashtags ?? [],
      description: viewDisplayData.description ?? '',
      verificationBadgeVisible: Boolean(viewDisplayData.verificationBadgeVisible),
      isVerifiedBrand: Boolean(viewDisplayData.isVerifiedBrand),
      verifiedExplanationUrl:
        viewDisplayData.verifiedExplanationUrl ?? '/help/verified-badge',
      storeStatus: visitorProfile?.storeStatus ?? null,
      isOwner: false,
      profileVisibility: 'UNLOCKED' as const,
      profilePhotoViewState: visitorProfile?.profilePhotoViewState ?? null,
    }),
    [
      routeBrandId,
      visitorProfile?.profilePhotoViewState,
      visitorProfile?.storeStatus,
      viewDisplayData.bannerImage,
      viewDisplayData.brandName,
      viewDisplayData.hashtags,
      viewDisplayData.description,
      viewDisplayData.isVerifiedBrand,
      viewDisplayData.location,
      viewDisplayData.logoImage,
      viewDisplayData.username,
      viewDisplayData.verifiedExplanationUrl,
      viewDisplayData.verificationBadgeVisible,
      visitorBannerAsset.fileId,
      visitorLogoAsset.fileId,
    ],
  );

  const brandData = {
    brandName: viewDisplayData.brandName,
    title: isOwner ? 'About My Content' : 'About',
    description: viewDisplayData.description || '',
    socialLinks: {
      instagram: viewDisplayData.socialLinks?.instagram || undefined,
      facebook: viewDisplayData.socialLinks?.facebook || undefined,
      twitter: viewDisplayData.socialLinks?.twitter || undefined,
      website: viewDisplayData.socialLinks?.website || undefined,
    },
    contactInfo: {
      email: resolvePublicBrandContactEmail(
        isVisitorView ? visitorProfile?.contactInfo : brandProfile?.contactInfo,
        !isVisitorView,
      ),
      phone: viewDisplayData.contactInfo?.phone ?? null,
    },
    tags: viewDisplayData.hashtags || [],
    businessType: viewDisplayData.contactInfo?.businessType || undefined,
    country: viewDisplayData.country,
    state: viewDisplayData.state,
    city: viewDisplayData.city,
    bannerImage: viewDisplayData.bannerImage,
    established: undefined,
  };

  if (!isOwner && isVisitorView && visitorLoading) {
    return (
      <div className="w-full">
        <div className="max-w-screen-xl mx-auto p-4 space-y-6">
          <ProfileHeaderSkeleton />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-3">
              <div className="h-64 w-full rounded-2xl bg-gray-100 dark:bg-gray-900/40 animate-pulse" />
            </div>
            <div className="lg:col-span-9">
              <CollectionsSkeleton />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isOwner && isVisitorView && !visitorProfile) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="text-4xl" aria-hidden="true">🧭</p>
        <h2 className="mt-4 text-xl font-bold text-gray-900 dark:text-white">
          {visitorError || 'Page not found'}
        </h2>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          This brand catalog could not be loaded. Check your connection and try again.
        </p>
        <button
          type="button"
          className="btn-frost-primary btn-tight-md mt-6"
          onClick={() => {
            void visitorProfileQuery.refetch();
            void visitorCollectionsQuery.refetch();
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!user && !isVisitorView) {
    return (
      <div className="w-full">
        <div className="max-w-screen-xl mx-auto p-4 space-y-6">
          <ProfileHeaderSkeleton />
          <div className="mt-6">
            <CollectionsSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Only when something sent the reader here — a bagged item's brand name
          in a notification, for instance. A catalogue reached directly gets no
          pointer back to a screen its visitor never came from. */}
      {catalogReturnTarget ? (
        <Link
          to={catalogReturnTarget.to}
          className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-black/5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
        >
          {catalogReturnTarget.label}
        </Link>
      ) : null}
      {/* Long catalogs (hundreds of designs) need one-tap escape hatches back
          to the profile metadata or down to the end of the feed. */}
      <ScrollAssist />
      {isOwner && user && (
        <ProfileHeaderQuickEditModal
          open={isHeaderQuickEditOpen}
          onClose={() => {
            if (!isSavingHeader) setIsHeaderQuickEditOpen(false);
          }}
          onSubmit={handleHeaderQuickSubmit}
          saving={isSavingHeader}
          initialValues={{
            brandFullName: displayData.brandName,
            brandCountry: displayData.country,
            brandState: displayData.state,
            brandCity: displayData.city,
            brandTags: displayData.hashtags || [],
            username: displayData.username,
          }}
          onOpenFullEditor={() => handleOpenEditModal(false)}
        />
      )}
      <BrandQrModal
        open={isBrandQrOpen}
        onClose={() => setIsBrandQrOpen(false)}
        brandName={viewDisplayData.brandName || 'ARU Brand'}
        qrTargetUrl={profileQrTargetUrl}
        shareUrl={profileShareUrl}
        logoUrl={viewDisplayData.logoImage ?? null}
        username={viewDisplayData.username ?? null}
      />
      <ProfileImageModal
        open={isVisitorAvatarModalOpen && Boolean(visitorLogoUrl ?? visitorLogoAsset.fileId)}
        src={visitorLogoUrl ?? undefined}
        fileId={visitorLogoAsset.fileId}
        alt={viewDisplayData.brandName || 'Brand profile photo'}
        onClose={() => setIsVisitorAvatarModalOpen(false)}
      />
      {showStoreSetupNudge ? (
        <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 sm:right-6 z-[60] w-[min(88vw,270px)]">
          <div className="glass-menu-soft px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                Finish setting up your store
              </p>
              <p className="mt-0.5 truncate text-[11px] text-gray-700/80 dark:text-white/70">
                Add your focus, tagline, and Instagram.
              </p>
            </div>
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={handleOpenStoreSetup}
                disabled={isStoreSetupNavigating}
                className="btn-frost-primary btn-tight-xs disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isStoreSetupNavigating ? 'Opening...' : 'Set up'}
              </button>
              <button
                type="button"
                onClick={dismissStoreSetupNudge}
                disabled={isStoreSetupNavigating}
                className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-gray-700 transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white/75 dark:hover:bg-white/10"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      ) : showStoreSetupChip ? (
        <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 sm:right-6 z-[60]">
          <button
            type="button"
            onClick={handleOpenStoreSetup}
            disabled={isStoreSetupNavigating}
            aria-busy={isStoreSetupNavigating}
            className="glass-chip chip-sm chip-purple inline-flex items-center gap-2 text-purple-700 dark:text-purple-300 bg-purple-100/80 dark:bg-purple-900/30 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-75"
            aria-label="Continue store setup"
          >
            <span className="font-semibold min-w-[9.5rem] text-center">
              {isStoreSetupNavigating ? 'Opening...' : 'Continue store setup'}
            </span>
          </button>
        </div>
      ) : null}

      {isOwner ? (
        <OwnerCatalogMediaHeader
          profile={ownerHeaderProfile}
          onEditProfile={handleOpenHeaderQuickEdit}
          onShareProfile={handleShareProfile}
          onShowQrCode={() => setIsBrandQrOpen(true)}
          showPatchAction={showPatchAction}
          isPatched={isPatched}
          patchLoading={patchLoading}
          onTogglePatch={handleTogglePatch}
        />
      ) : (
        <ProfileHeader
          profile={visitorHeaderProfile}
          compactMobile
          onViewAvatar={handleViewVisitorAvatar}
          onShareProfile={handleShareProfile}
          onShowQrCode={() => setIsBrandQrOpen(true)}
          showPatchAction={showPatchAction}
          isPatched={isPatched}
          patchLoading={patchLoading}
          onTogglePatch={handleTogglePatch}
        />
      )}

      <div className="w-full px-4 sm:px-6 pb-12">
        <div className="mt-6">
          <Tabs
            tabs={['Content', 'Store', 'Reviews', 'Us']}
            labels={{
              Content: isOwner ? 'My Content' : 'Content',
              Store: storeTabAvailability !== 'UNKNOWN' ? (
                <span className="inline-flex items-center gap-1.5">
                  Store
                  <span aria-hidden="true" className="inline-flex shrink-0">
                    <StoreStatusBadge storeStatus={storeTabAvailability} size={23} className="shrink-0" />
                  </span>
                  <span className="sr-only"> ({STORE_STATUS_DESCRIPTORS[storeTabAvailability].label})</span>
                </span>
              ) : 'Store',
            }}
            activeTab={activeTab}
            compact={isMobile}
            onTabChange={(tab) => {
                setActiveTab(tab as TabType);
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('tab', tab);
                  return next;
                });
            }}
          />

          <div className="mt-6 min-h-[420px] motion-safe:transition-opacity motion-safe:duration-200">
            {activeTab === 'Store' && shopBrandId ? (
              <CatalogShopTab
                brandId={shopBrandId}
                isStoreOpen={viewIsStoreOpen}
                isOwner={isOwner}
                ownerHasStoreProfile={ownerHasStoreProfile}
                compactMobile={isMobile}
              />
            ) : null}

            {activeTab === 'Content' && (
              <div>
                {selectedCollectionId ? (
                  <InlineCollectionViewer
                    collectionId={selectedCollectionId}
                    onBack={handleCollectionViewerBack}
                    brandName={displayData?.brandName || displayData?.username || 'Brand'}
                    onPriceUpdated={async () => {
                      if (isVisitorView && routeBrandId) {
                        const cols = await fetchBrandCollectionsQuery(
                          queryClient,
                          { ownerId: routeBrandId, visibility: 'all', scope: 'design' },
                          { forceRefresh: true },
                        );
                        setVisitorCollections(cols ?? []);
                      } else if (user) {
                        await fetchCollections(user.id, { forceRefresh: true });
                      }
                    }}
                  />
                ) : (
                  <>
                    <div className="flex flex-row items-center justify-between gap-3 mb-4">
                      <div className="min-w-0 flex-1">
                        <div className="relative w-full">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">🔎</span>
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filter designs by title or description..."
                            className="w-full rounded-xl border border-gray-200 bg-white/80 py-2 pl-10 pr-10 text-sm text-gray-900 outline-none backdrop-blur-sm transition-colors focus:ring-2 focus:ring-purple-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Clear design filter"
                              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-1.5 py-0.5 text-xs text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              &times;
                            </button>
                          )}
                        </div>
                      </div>
                      {/* Show create controls only for owner */}
                      {isOwner && (
                        <div className="flex flex-shrink-0 gap-2">
                          <AddCollectionDropdown />
                        </div>
                      )}
                    </div>

                    {/* Visibility filter tabs with sliding active indicator */}
                    <div className="mb-6">
                      <Tabs
                        tabs={isOwner ? OWNER_VISIBILITY_FILTERS : privateTabAvailable ? VISIBILITY_FILTERS : ['Public']}
                        activeTab={visibilityFilter}
                        compact={isMobile}
                        size="sm"
                        icons={VISIBILITY_ICONS}
                        labels={isMobile ? VISIBILITY_SHORT_LABELS : undefined}
                        onTabChange={(tab) => handleVisibilityFilterChange(tab as VisibilityFilter)}
                        ariaLabel="Visibility filter tabs"
                      />
                    </div>

                    {/* Collections Grid (Owner or Visitor/Public) */}
                    {isVisitorView && privateTabAvailable && visibilityFilter === 'Private' ? (
                      (() => {
                        const approvedCollections = privateStates.filter(s => s.state === 'APPROVED');
                        const hasUnapproved = privateStates.some(s => s.state !== 'APPROVED');
                        const hasPending = privateStates.some(s => s.state === 'PENDING');
                        const hasRevoked = privateStates.some(s => s.state === 'REVOKED');

                        if (approvedCollections.length > 0) {
                          const approvedCollectionData = visitorCollections.filter(c => 
                            approvedCollections.some(ac => ac.collectionId === c.id)
                          );
                          
                          return (
                            <div className="space-y-6">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                {approvedCollectionData.map((collection) => (
                                  <CatalogEntityCard
                                    key={collection.id}
                                    collection={collection}
                                    brandScopedCatalog
                                    onClick={() => {
                                      setSelectedCollectionId(collection.id);
                                      setSearchParams((prev) => {
                                        const next = new URLSearchParams(prev);
                                        next.set('collectionId', collection.id);
                                        return next;
                                      });
                                    }}
                                    showActions={false}
                                  />
                                ))}
                              </div>
                              
                              {/* Show request card for remaining collections */}
                              {hasUnapproved && (
                                <div className="mt-8 max-w-2xl mx-auto">
                                  <div className="glass-panel rounded-2xl p-6 border border-purple-200/50 dark:border-purple-500/20 bg-gradient-to-br from-white/80 via-purple-50/30 to-white/80 dark:from-purple-900/10 dark:via-purple-800/5 dark:to-gray-900/20 backdrop-blur-xl shadow-lg">
                                    <div className="text-center space-y-3">
                                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-900/40">
                                        <svg className="w-6 h-6 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                        </svg>
                                      </div>
                                      <p className="text-sm text-gray-700 dark:text-gray-300">
                                        {hasPending ? '✓ Access request pending for other designs' : hasRevoked ? 'Some requests were declined (wait 72h to re-request)' : 'Request access to view all private designs'}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (privateStates.length > 0) {
                          return (
                            <div className="max-w-2xl mx-auto py-8">
                              <div className="glass-panel rounded-2xl p-8 border border-purple-200/50 dark:border-purple-500/20 bg-gradient-to-br from-white/90 via-purple-50/50 to-white/90 dark:from-purple-900/20 dark:via-purple-800/10 dark:to-gray-900/40 backdrop-blur-xl shadow-xl">
                                <div className="flex flex-col items-center text-center space-y-4">
                                  {/* Icon */}
                                  <div className="relative">
                                    <div className="absolute inset-0 bg-purple-400/30 dark:bg-purple-500/20 blur-2xl rounded-full" />
                                    <div className="relative bg-gradient-to-br from-purple-100 to-purple-200 dark:from-purple-900/60 dark:to-purple-800/40 p-5 rounded-2xl border border-purple-300/50 dark:border-purple-500/30 shadow-lg">
                                      <svg className="w-10 h-10 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                      </svg>
                                    </div>
                                  </div>

                                  {/* Title & Message */}
                                  <div className="space-y-2">
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                                      Private Designs
                                    </h2>
                                    <p className="text-sm text-gray-600 dark:text-gray-300">
                                      You do not have permission to view private designs from this brand. Request access to view exclusive drops and content.
                                    </p>
                                  </div>

                                  {/* Collection Count */}
                                  <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/60 dark:bg-white/5 border border-gray-200 dark:border-gray-700">
                                    <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                    </svg>
                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{privateStates.length} private design{privateStates.length !== 1 ? 's' : ''}</span>
                                  </div>

                                  {/* Request State */}
                                  <div className="pt-2 w-full">
                                    {hasPending ? (
                                      <div className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/30">
                                        <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                                        <span className="text-sm font-medium text-amber-700 dark:text-amber-300">Access request pending</span>
                                      </div>
                                    ) : hasRevoked ? (
                                      <div className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700/30">
                                        <p className="text-sm font-medium text-red-700 dark:text-red-300">Access request was declined</p>
                                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">Wait 72 hours before requesting again</p>
                                      </div>
                                    ) : (
                                      <button
                                        className="w-full px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 text-white hover:opacity-90 transition-opacity font-medium active:scale-[0.985]"
                                        onClick={() => {
                                          if (!user) {
                                            const returnTo = `${window.location.pathname}${window.location.search}`;
                                            navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`);
                                            return;
                                          }
                                          if (privateStates[0]) {
                                            setPendingAccessConfirm(privateStates[0].collectionId);
                                          }
                                        }}
                                      >
                                        Request Access
                                      </button>
                                    )}
                                  </div>

                                  <p className="text-xs text-gray-500 dark:text-gray-400">
                                    One request gives you access to all private designs from this brand
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div className="text-center py-12">
                            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-800 mb-4">
                              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                              </svg>
                            </div>
                            <p className="text-gray-600 dark:text-gray-400 font-medium">No private designs available</p>
                            <p className="text-sm text-gray-500 dark:text-gray-500 mt-1">No private access is available to this account.</p>
                          </div>
                        );
                      })()
                    ) : (
                      (isOwner ? !!ownerContentError : !!visitorError) ? (
                        <div className="relative h-[60vh] min-h-[400px] w-full rounded-3xl overflow-hidden border border-gray-200 dark:border-gray-800">
                          <ComingSoon
                            title="Connection Issue"
                            description="We couldn't connect to the server to load your designs. Please check your internet connection."
                            emoji="🔌"
                            showNotify={false}
                            backPath="#"
                            variant="default"
                            minHeight="min-h-full"
                            className="bg-gray-50 dark:bg-[#0a0a0a]"
                          />
                        </div>
                      ) : (isOwner ? ownerContentLoading : visitorLoading) ? (
                        <CollectionsSkeleton />
                      ) : decoratedCollections.length > 0 ? (
                        <CollectionsGrid
                          collections={decoratedCollections}
                          compactCards={!isMobile}
                          ownerMobileTextBelow={isOwner}
                          brandScopedCatalog
                          onOpenPublishedDesign={(id) => openPublishedDesignInRunway(id)}
                          onOpenComments={(id) => openPublishedDesignInRunway(id, true)}
                          isDraft={isDraftVisibility}
                          isDeleted={isDeletedVisibility}
                          onEdit={isOwner ? handleEditCollection : undefined}
                          onDelete={isOwner ? handleRequestCollectionDelete : undefined}
                          onRestore={isOwner ? handleRequestCollectionRestore : undefined}
                          onPermanentDelete={isOwner ? handleRequestPermanentDelete : undefined}
                          onCollectionClick={handleCollectionClick}
                          onRetryPublish={handleRetryPublishCheck}
                          onDismiss={isOwner ? handleDismissFailedCard : undefined}
                          highlightId={highlightDesignId}
                          impliedStatus={REVIEW_VISIBILITY_STATUS[visibilityFilter] ?? null}
                          impliedEntityLabel="Design"
                        />
                      ) : (
                        isOwner ? (
                          <EmptyState
                            title={
                              draftSearchHasNoMatches
                                ? 'No matching drafts'
                                : isDraftVisibility
                                ? 'No drafts'
                                : isDeletedVisibility
                                  ? 'No deleted designs'
                                  : 'No designs yet'
                            }
                            description={ownerEmptyStateDescription}
                            cta={ownerEmptyStateCta}
                          />
                        ) : (
                          <VisitorDesignsEmpty
                            query={searchQuery}
                            onClear={() => setSearchQuery('')}
                          />
                        )
                      )
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'Reviews' && (
              isOwner && storeStatusQuery.isLoading && !storeStatusQuery.data ? (
                <p role="status" className="px-3 py-4 text-sm text-theme-secondary">Checking store review availability…</p>
              ) : isOwner && !storeStatusQuery.error && storeStatusQuery.data?.isStoreOpen === false ? (
                <section aria-label="Public review availability" className="mx-auto max-w-2xl space-y-2 px-4 py-6 text-center">
                  <h2 className="text-base font-bold text-theme">Reviews are not publicly visible</h2>
                  <p className="text-sm text-theme-secondary">Your store is closed. Public reviews are not available while the store is closed; this does not mean your review history is empty.</p>
                  {storeStatusQuery.data.isSetupComplete === true ? (
                    <button type="button" className="text-sm font-semibold text-primary underline underline-offset-4" onClick={()=>navigate('/studio?tab=reviews')}>Open Studio Reviews</button>
                  ) : <p className="text-xs text-theme-secondary">Complete store setup to access Studio Reviews.</p>}
                </section>
              ) : reviewsBrandId ? (
                <ReviewsTab brandId={reviewsBrandId} currentUserId={user?.id || null} />
              ) : isVisitorView && visitorProfileQuery.isPending ? (
                <p role="status" className="px-3 py-4 text-sm text-theme-secondary">Loading reviews…</p>
              ) : (
                <CatalogTabNotice title="Reviews unavailable" description="We couldn't confirm the brand for this profile." />
              )
            )}

            {activeTab === 'Us' && (
              brandProfileError ? (
                <div className="relative h-[60vh] min-h-[400px] w-full rounded-3xl overflow-hidden border border-gray-200 dark:border-gray-800">
                  <ComingSoon
                    title="Profile Unavailable"
                    description="We couldn't load the profile information."
                    emoji="📋"
                    showNotify={false}
                    backPath="#"
                    variant="default"
                    minHeight="min-h-full"
                    className="bg-gray-50 dark:bg-[#0a0a0a]"
                  />
                </div>
              ) : (
                <AboutTab brandData={brandData} compact={isMobile} />
              )
            )}
          </div>
        </div>
      </div>

      {/* Confirm access request dialog for visitor */}
      <ConfirmDialog
        open={Boolean(pendingAccessConfirm)}
        title="Request Private Access"
        message="Request access to this private design? If the brand rejects your request, you must wait 72 hours before trying again."
        confirmText="Request Access"
        cancelText="Cancel"
        onCancel={() => setPendingAccessConfirm(null)}
        onConfirm={async () => {
          const collectionId = pendingAccessConfirm;
          setPendingAccessConfirm(null);
          if (!collectionId || !user) return;
          const res = await brandApi.requestPrivateAccess(collectionId);
          if (res) {
            if ((res as any).cooldownActive) {
              const nextStr = (res as any).nextAllowedAt as string | undefined;
              let label = 'later';
              if (nextStr) {
                const next = new Date(nextStr);
                const now = new Date();
                const sameDay = next.toDateString() === now.toDateString();
                label = sameDay
                  ? next.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                  : next.toLocaleString([], { month: 'short', day: 'numeric', minute: '2-digit' });
              }
              toast.info(`Try again after ${label}`);
              return;
            }
            const applyAccessState = (current: PrivateAccessState[] = []) =>
              current.map((entry) => ({ ...entry, state: res.state }));
            setPrivateStates((prev) => applyAccessState(prev));
            queryClient.setQueryData<PrivateAccessState[]>(
              queryKeys.brandPrivateAccess.myStates(routeBrandId, user.id),
              (current) => applyAccessState(current ?? []),
            );
            if (res.state === 'PENDING') {
              toast.success('Access requested');
            }
          } else {
            toast.error('Failed to request access');
          }
        }}
      />

      {/* Confirm Delete Collection Dialog */}
      <ConfirmDialog
        open={Boolean(collectionToDelete)}
        title={drafts.some(d => d.id === collectionToDelete) ? "Delete Draft" : "Delete Design"}
        message={drafts.some(d => d.id === collectionToDelete) 
          ? "Are you sure you want to discard this draft? This action cannot be undone." 
          : "Are you sure you want to delete this design? This action cannot be undone."}
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive
        onCancel={() => setCollectionToDelete(null)}
        onConfirm={async () => {
          if (!collectionToDelete || !user) return;
          const id = collectionToDelete;
          if (isLocalPublishTaskId(id)) {
            setCollectionToDelete(null);
            handleDismissFailedCard(id);
            toast.success('Removed upload status card.');
            return;
          }
          const isDraft = drafts.some(d => d.id === id);
          const removedSnapshot = drafts.find((item) => item.id === id)
            ?? activeCollections.find((item) => item.id === id);
          setCollectionToDelete(null);
          removeCollectionFromView(id);
          if (isDraft) {
            removeFromMyDraftsQueryData(queryClient, ownerBrandId, id);
          }
          try {
            const success = isDraft
              ? await brandApi.deleteCollection(id)
              : await deleteOwnedCollection(id);
            if (success) {
              toast.success(isDraft ? 'Draft discarded' : 'Design deleted');
              setRecentlyDeletedDesign({ isDraft });
              refreshOwnerCatalogQueries(queryClient, ownerBrandId);
              if (!isDraft) {
                void brandApi
                  .getCollections(user.id, {
                    scope: 'design',
                    visibility: 'all',
                    onlyDeleted: true,
                  })
                  .then((items) => setDeletedDesigns(items))
                  .catch((err) => console.error(err));
              }
            } else {
              restoreCollectionInView(id, removedSnapshot, isDraft);
              if (isDraft && removedSnapshot) {
                queryClient.setQueryData<CollectionDto[]>(
                  queryKeys.brand.myDrafts(ownerBrandId),
                  (current) => {
                    const list = current ?? [];
                    return list.some((item) => item.id === removedSnapshot.id)
                      ? list
                      : [removedSnapshot, ...list];
                  },
                );
              }
              toast.error(isDraft ? 'Failed to discard draft' : 'Failed to delete design');
            }
          } catch (error) {
            restoreCollectionInView(id, removedSnapshot, isDraft);
            if (isDraft && removedSnapshot) {
              queryClient.setQueryData<CollectionDto[]>(
                queryKeys.brand.myDrafts(ownerBrandId),
                (current) => {
                  const list = current ?? [];
                  return list.some((item) => item.id === removedSnapshot.id)
                    ? list
                    : [removedSnapshot, ...list];
                },
              );
            }
            console.error('Error deleting collection:', error);
            toast.error('An error occurred');
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(collectionToRestore)}
        title="Restore Design"
        message="Restore this design back to your content feed?"
        confirmText="Restore"
        cancelText="Cancel"
        onCancel={() => setCollectionToRestore(null)}
        onConfirm={async () => {
          if (!collectionToRestore || !user?.id) return;
          const targetId = collectionToRestore;
          setCollectionToRestore(null);
          const success = await brandApi.restoreCollection(targetId, { scope: 'design' });
          if (!success) {
            toast.error('Failed to restore design');
            return;
          }
          toast.success('Design restored');
          setDeletedDesigns((prev) => prev.filter((item) => item.id !== targetId));
          restoreCollectionInView(targetId);
          void fetchCollections(user.id, { forceRefresh: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(collectionToPermanentDelete)}
        title="Delete Permanently"
        message="This permanently removes the design and cannot be undone."
        confirmText="Delete Permanently"
        cancelText="Cancel"
        isDestructive
        onCancel={() => setCollectionToPermanentDelete(null)}
        onConfirm={async () => {
          if (!collectionToPermanentDelete) return;
          const targetId = collectionToPermanentDelete;
          setCollectionToPermanentDelete(null);
          const success = await brandApi.permanentlyDeleteCollection(targetId, {
            scope: 'design',
          });
          if (!success) {
            toast.error('Failed to permanently delete design');
            return;
          }
          toast.success('Design permanently deleted');
          setDeletedDesigns((prev) => prev.filter((item) => item.id !== targetId));
        }}
      />

      <ConfirmDialog
        open={Boolean(recentlyDeletedDesign)}
        title={recentlyDeletedDesign?.isDraft ? 'Draft Deleted' : 'Design Deleted'}
        message="Where do you want to go next?"
        confirmText="Create New Design"
        cancelText="Go To My Content"
        onCancel={() => {
          const nextVisibility = recentlyDeletedDesign?.isDraft ? 'Drafts' : 'Public';
          setRecentlyDeletedDesign(null);
          navigate(`/profile?tab=Content&visibility=${nextVisibility}`);
        }}
        onConfirm={() => {
          setRecentlyDeletedDesign(null);
          navigate(buildDesignRoute({ mode: 'create' }));
        }}
      />

    </div>
  );
};

export default ProfilePage;
