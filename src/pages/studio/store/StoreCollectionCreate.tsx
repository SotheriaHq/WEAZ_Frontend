import { collectionProductBlocker, effectiveCollectionEditorStatus } from "@/utils/storeCollectionPublication";
import { readCollectionProductHandoff, resolveCollectionHandoff, restoreCollectionProductProvenance } from "@/utils/collectionProductProvenance";
import StudioCollectionBack from "@/components/studio/store/StudioCollectionBack";
import { planCollectionMembership, STUDIO_COLLECTIONS_URL } from "@/utils/studioCollectionLifecycle";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appendCollectionProductIds, canRestoreCollectionDraft, isCollectionSnapshotStale, nextCollectionEditorIdentity, getApprovedCollectionTags, readPersistedCollectionClassification, reconcileCollectionGarmentType, applyInferredCollectionTags, normalizeFilterSelectionFromDetail, collectionDraftFilterMetadata, verifyCollectionDraftFilters, hasCollectionFilterReadback, readCollectionMembership, readCollectionMembershipLedger, verifyCollectionMembership, verifyCollectionMetadata } from "@/utils/collectionBuilderDraft";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Eye, Info, Pencil, Search, Shirt, Star, X } from "lucide-react";
import { MuseLoader } from '@/components/loaders/MuseLoader';
import type { RootState } from "@/store";
import { brandApi } from "@/api/BrandApi";
import { apiClient } from "@/api/httpClient";
import { productApi } from "@/api/ProductApi";
import {
  getBrandProductsForOwner,
  type Product as StoreProduct,
} from "@/api/StoreApi";
import { unwrapApiResponse } from "@/types/auth";
import {
  addProductsToCollection,
  finalizeStoreCollection,
  initializeStoreCollection,
  removeProductsFromCollection,
  reorderCollectionProducts,
  StoreCollectionMembershipUnconfirmed,
  type CollectionType,
  type CollectionVisibility,
} from "@/api/storeCollections";
import ImageWithFallback from "@/components/ImageWithFallback";
import SearchField from "@/components/SearchField";
import BrandWordmark from "@/components/brand/BrandWordmark";
import { useEmbeddedSurface } from "@/hooks/useEmbeddedSurface";
import Select from "@/components/ui/Select";
import { OverlayPortal } from "@/components/ui/OverlayPortal";
import Tag from "@/components/ui/Tag";
import InfoTooltip from "@/components/ui/InfoTooltip";
import { getTagColor } from "@/utils/tagColors";
import {
  needsResubmission,
  normalizeContentReviewStatus,
  primaryActionLabel,
  primaryActionPendingLabel,
  reviewStateHint,
} from "@/utils/contentReviewActions";
import {
  getCollectionProductQueueItems,
  removeCollectionProductQueueItem,
  subscribeToCollectionProductQueue,
  type CollectionProductQueueItem,
} from "@/utils/collectionProductQueue";
import FilterSelector, {
  type FilterSelection,
} from "@/components/categories/FilterSelector";
import {
  CREATOR_AUDIENCE_OPTIONS,
  CREATOR_METADATA_HELP,
  mapCreatorMetadataError,
  normalizeHashtagLabel,
} from "@/utils/creatorMetadata";
import useCachedResource from "@/hooks/useCachedResource";

const MAX_PRODUCTS = 5;
const MAX_TAGS = 20;
const TAG_CHAR_LIMIT = 50;
type CollectionProductStatus = "uploading" | "processing" | "ready" | "failed";
type CollectionProductType = "draft" | "existing";
type CollectionProductEntry = {
  id: string;
  type: CollectionProductType;
  status: CollectionProductStatus;
  product: StoreProduct | null;
  queueItem: CollectionProductQueueItem | null;
};
type CategoryTypeOption = { id: string; name: string };
type CategoryOption = {
  id: string;
  name: string;
  types: CategoryTypeOption[];
};

const extractStoreProducts = (res: unknown): StoreProduct[] => {
  const payload = res as any;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

const mergeStoreProducts = (
  current: StoreProduct[],
  incoming: StoreProduct[],
): StoreProduct[] => {
  const merged = new Map(current.map((product) => [product.id, product]));
  incoming.forEach((product) => {
    merged.set(product.id, product);
  });
  return Array.from(merged.values());
};

const FILTER_SELECTION_STORAGE_PREFIX = "storeCollectionFilterSelection:";
const COLLECTION_DRAFT_STORAGE_PREFIX = "storeCollectionDraftSnapshot:";
const COLLECTION_DRAFT_ACTIVE_STORAGE_PREFIX =
  "storeCollectionDraftActiveSession:";

type CollectionDraftSnapshot = {
  sessionId: string;
  workspaceKey: string;
  productProvenanceVersion?: 1;
  ownsDraftCleanup?: boolean;
  creationMode: "existing" | "new";
  title: string;
  description: string;
  visibility: CollectionVisibility;
  type: CollectionType;
  categoryId: string;
  categoryTypeId: string;
  tags: string[];
  filterSelection: FilterSelection;
  selectedProductIds: string[];
  primaryProductId: string | null;
  sessionDraftProductIds: string[];
  sessionFlowProductIds: string[];
  existingLinkedProductIds: string[];
  hasManualFilterEdits: boolean;
  hasManualTagEdits: boolean;
  hasManualCategoryEdit: boolean;
  hasManualSubCategoryEdit: boolean;
  hasManualAudienceEdit: boolean;
  updatedAt: number;
};

const getCollectionDraftStorageKey = (sessionId: string, workspaceKey: string) =>
  `${COLLECTION_DRAFT_STORAGE_PREFIX}${workspaceKey}:${sessionId}`;

const getActiveCollectionDraftKey = (workspaceKey?: string | null) =>
  `${COLLECTION_DRAFT_ACTIVE_STORAGE_PREFIX}${workspaceKey ?? "anonymous"}`;

const areFilterSelectionsEqual = (
  a: FilterSelection,
  b: FilterSelection,
): boolean => {
  const aKeys = Object.keys(a).sort();
  const bKeys = Object.keys(b).sort();
  if (aKeys.length !== bKeys.length) return false;

  for (let index = 0; index < aKeys.length; index += 1) {
    const key = aKeys[index];
    if (key !== bKeys[index]) return false;
    const aValues = Array.isArray(a[key]) ? [...a[key]].sort() : [];
    const bValues = Array.isArray(b[key]) ? [...b[key]].sort() : [];
    if (aValues.length !== bValues.length) return false;
    for (let valueIndex = 0; valueIndex < aValues.length; valueIndex += 1) {
      if (aValues[valueIndex] !== bValues[valueIndex]) return false;
    }
  }

  return true;
};

const normalizeFilterSelectionFromProduct = (raw: any): FilterSelection => {
  if (!raw || typeof raw !== "object") return {};

  const mapSelection = (input: unknown): FilterSelection => {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return {};
    }
    const next: FilterSelection = {};
    Object.entries(input as Record<string, unknown>).forEach(
      ([dimensionId, value]) => {
        if (!dimensionId) return;
        const values = Array.isArray(value)
          ? value.filter((item): item is string => typeof item === "string")
          : [];
        if (values.length > 0) {
          next[dimensionId] = Array.from(new Set(values));
        }
      },
    );
    return next;
  };

  const directSelection = mapSelection((raw as any).filterSelection);
  if (Object.keys(directSelection).length > 0) {
    return directSelection;
  }

  const rows = Array.isArray((raw as any).filters)
    ? ((raw as any).filters as any[])
    : [];
  if (rows.length === 0) {
    return {};
  }

  const next: FilterSelection = {};
  rows.forEach((row) => {
    const dimensionId =
      (typeof row?.dimensionId === "string" && row.dimensionId) ||
      (typeof row?.dimension?.id === "string" && row.dimension.id) ||
      (typeof row?.filterValue?.dimensionId === "string" &&
        row.filterValue.dimensionId) ||
      "";
    const valueId =
      (typeof row?.valueId === "string" && row.valueId) ||
      (typeof row?.filterValueId === "string" && row.filterValueId) ||
      (typeof row?.filterValue?.id === "string" && row.filterValue.id) ||
      "";
    if (!dimensionId || !valueId) return;
    const current = next[dimensionId] ?? [];
    if (!current.includes(valueId)) {
      next[dimensionId] = [...current, valueId];
    }
  });

  return next;
};

const normalizeLinkedProduct = (raw: any): StoreProduct | null => {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id : "";
  if (!id) return null;
  const normalizedFilterSelection = normalizeFilterSelectionFromProduct(raw);
  const normalizedFilters = Array.isArray(raw.filters)
    ? raw.filters.filter((row: unknown) => {
        if (!row || typeof row !== "object") return false;
        const item = row as {
          dimensionId?: unknown;
          valueId?: unknown;
        };
        return (
          typeof item.dimensionId === "string" &&
          item.dimensionId.length > 0 &&
          typeof item.valueId === "string" &&
          item.valueId.length > 0
        );
      })
    : [];
  const normalizedFilterValueIds = Array.isArray(raw.filterValueIds)
    ? raw.filterValueIds.filter(
        (value: unknown): value is string =>
          typeof value === "string" && value.length > 0,
      )
    : [];
  return {
    id,
    collectionId: typeof raw.collectionId === "string" ? raw.collectionId : "",
    brandId: typeof raw.brandId === "string" ? raw.brandId : "",
    name:
      typeof raw.name === "string" && raw.name.trim().length > 0
        ? raw.name
        : "Untitled product",
    description: typeof raw.description === "string" ? raw.description : "",
    price: typeof raw.price === "number" ? raw.price : 0,
    salePrice: typeof raw.salePrice === "number" ? raw.salePrice : undefined,
    saleStartAt:
      typeof raw.saleStartAt === "string" ? raw.saleStartAt : undefined,
    saleEndAt: typeof raw.saleEndAt === "string" ? raw.saleEndAt : undefined,
    sizes: Array.isArray(raw.sizes)
      ? raw.sizes.filter((v: unknown) => typeof v === "string")
      : [],
    sizeStock:
      raw.sizeStock && typeof raw.sizeStock === "object"
        ? raw.sizeStock
        : undefined,
    colors: Array.isArray(raw.colors)
      ? raw.colors.filter((v: unknown) => typeof v === "string")
      : [],
    colorImages:
      raw.colorImages && typeof raw.colorImages === "object"
        ? raw.colorImages
        : undefined,
    images: Array.isArray(raw.images)
      ? raw.images.filter((v: unknown) => typeof v === "string")
      : [],
    thumbnail: typeof raw.thumbnail === "string" ? raw.thumbnail : undefined,
    totalStock: typeof raw.totalStock === "number" ? raw.totalStock : 0,
    lowStockThreshold:
      typeof raw.lowStockThreshold === "number" ? raw.lowStockThreshold : 5,
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((v: unknown) => typeof v === "string")
      : [],
    filterSelection: normalizedFilterSelection,
    filters: normalizedFilters as StoreProduct["filters"],
    filterValueIds: normalizedFilterValueIds,
    gender:
      raw.gender === "MALE" ||
      raw.gender === "FEMALE" ||
      raw.gender === "EVERYBODY"
        ? raw.gender
        : "EVERYBODY",
    categoryId:
      typeof raw.categoryId === "string" && raw.categoryId
        ? raw.categoryId
        : undefined,
    categoryTypeId:
      typeof raw.categoryTypeId === "string" && raw.categoryTypeId
        ? raw.categoryTypeId
        : typeof raw.subCategoryId === "string" && raw.subCategoryId
          ? raw.subCategoryId
          : undefined,
    subCategoryId:
      typeof raw.subCategoryId === "string" && raw.subCategoryId
        ? raw.subCategoryId
        : typeof raw.categoryTypeId === "string" && raw.categoryTypeId
          ? raw.categoryTypeId
          : undefined,
    categoryType:
      raw.categoryType && typeof raw.categoryType === "object"
        ? {
            id:
              typeof raw.categoryType.id === "string"
                ? raw.categoryType.id
                : "",
            categoryId:
              typeof raw.categoryType.categoryId === "string"
                ? raw.categoryType.categoryId
                : "",
            slug:
              typeof raw.categoryType.slug === "string"
                ? raw.categoryType.slug
                : "",
            name:
              typeof raw.categoryType.name === "string"
                ? raw.categoryType.name
                : "",
          }
        : undefined,
    isActive: raw.isActive !== false,
    publicationStatus: typeof raw.publicationStatus === 'string' ? raw.publicationStatus : null,
    archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
    isFeatured: Boolean(raw.isFeatured),
    viewsCount: typeof raw.viewsCount === "number" ? raw.viewsCount : 0,
    threadsCount: typeof raw.threadsCount === "number" ? raw.threadsCount : 0,
    createdAt:
      typeof raw.createdAt === "string"
        ? raw.createdAt
        : new Date(0).toISOString(),
    updatedAt:
      typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : new Date(0).toISOString(),
    collection: raw.collection,
    brand: raw.brand,
    ...(Array.isArray(raw.media) ? { media: raw.media } : {}),
    ...(Array.isArray(raw.mediaIds) ? { mediaIds: raw.mediaIds } : {}),
    ...(typeof raw.coverImage === "string" ? { coverImage: raw.coverImage } : {}),
    ...(typeof raw.coverUrl === "string" ? { coverUrl: raw.coverUrl } : {}),
  };
};

const StoreCollectionCreate: React.FC<{ workspaceKey: string | null; authorizeSessionSync: (id: string) => void }> = ({ workspaceKey, authorizeSessionSync }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useSelector((state: RootState) => state.user.profile);
  const queryClient = useQueryClient();
  const storeCollectionProductsQueryKey = useMemo(
    () => ['store-collection-create', 'products', workspaceKey ?? 'anon', 200] as const,
    [workspaceKey],
  );
  const cachedStoreProducts = user?.id
    ? queryClient.getQueryData<StoreProduct[]>(storeCollectionProductsQueryKey)
    : undefined;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<CollectionVisibility>("PUBLIC");
  const [type, setType] = useState<CollectionType>("EVERYBODY");
  const [categoryId, setCategoryId] = useState("");
  const [categoryTypeId, setCategoryTypeId] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [filterSelection, setFilterSelection] = useState<FilterSelection>({});
  const [hasManualFilterEdits, setHasManualFilterEdits] = useState(false);
  const [hasManualTagEdits, setHasManualTagEditsState] = useState(false);
  const manualTagEditsRef = useRef(false);
  const setHasManualTagEdits = useCallback((manual: boolean) => {
    manualTagEditsRef.current = manual;
    setHasManualTagEditsState(manual);
  }, []);
  const [hasManualCategoryEdit, setHasManualCategoryEdit] = useState(false);
  const [hasManualSubCategoryEdit, setHasManualSubCategoryEdit] = useState(false);
  const [hasManualAudienceEdit, setHasManualAudienceEdit] = useState(false);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);

  const [products, setProducts] = useState<StoreProduct[]>(
    () => cachedStoreProducts ?? [],
  );
  const [productsLoading, setProductsLoading] = useState(
    () => Boolean(user?.id) && cachedStoreProducts === undefined,
  );
  const [productsError, setProductsError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showProductSearch, setShowProductSearch] = useState(false);
  const isEmbeddedMobile = useEmbeddedSurface() === "mobile-app";
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const focused = document.activeElement;
      const textEntry = focused instanceof HTMLElement && focused.matches('input:not([readonly]), textarea:not([readonly]), [contenteditable="true"]');
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setKeyboardInset(textEntry && viewport.scale === 1 && inset > 80 ? Math.round(inset) : 0);
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  const [creationMode, setCreationMode] = useState<"existing" | "new">(
    () => searchParams.get("mode") === "new" ? "new" : "existing",
  );

  const [mobileStep, setMobileStep] = useState<"products" | "details">(
    "products",
  );

  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [primaryProductId, setPrimaryProductId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitAction, setSubmitAction] = useState<"draft" | "publish" | null>(
    null,
  );
  const [previewProduct, setPreviewProduct] = useState<StoreProduct | null>(
    null,
  );
  const [previewImageIndex, setPreviewImageIndex] = useState(0);

  const freshStart = searchParams.get("fresh") === "1";
  const preselectProductId = searchParams.get("productId");
  const returnedCreatedProductId = searchParams.get("createdProductId");
  const prefillCollectionId = searchParams.get("collectionId");
  const returnMode = searchParams.get("mode");
  const [collectionSessionId, setCollectionSessionId] = useState<string | null>(
    null,
  );
  const [openingProductEditor, setOpeningProductEditor] = useState(false);
  const [collectionLoadError, setCollectionLoadError] = useState<string | null>(null);
  const [collectionLoadAttempt, setCollectionLoadAttempt] = useState(0);
  const [sessionDraftProductIds, setSessionDraftProductIds] = useState<
    string[]
  >([]);
  const [sessionFlowProductIds, setSessionFlowProductIds] = useState<string[]>(
    [],
  );
  const [existingCollectionStatus, setExistingCollectionStatus] = useState<
    | "DRAFT"
    | "PUBLISHED"
    | "ARCHIVED"
    | "IN_REVIEW"
    | "CHANGES_REQUESTED"
    | "REJECTED"
    | null
  >(null);
  const [existingLinkedProductIds, setExistingLinkedProductIds] = useState<
    string[]
  >([]);
  const [queuedDraftProducts, setQueuedDraftProducts] = useState<
    CollectionProductQueueItem[]
  >([]);
  const hydratedSessionRef = useRef<string | null>(null);
  const editorMountedRef = useRef(false);
  useEffect(() => {
    editorMountedRef.current = true;
    return () => { editorMountedRef.current = false; };
  }, []);
  const submitLockRef = useRef(false);
  const hydratedSelectionMetaRef = useRef<Set<string>>(new Set());
  const ensureSessionPromiseRef = useRef<Promise<string> | null>(null);
  const autoCleanupSessionRef = useRef(false);
  const restoredDraftSnapshotRef = useRef(false);
  const restoredSnapshotUpdatedAtRef = useRef<number | null>(null);
  // Set once a save or publish is confirmed: no later re-render may write a
  // fresh local draft snapshot over the server's authoritative copy.
  const draftPersistenceClosedRef = useRef(false);
  const restoredNoticeShownRef = useRef(false);
  const { data: cachedCategories = [], loading: loadingCategories } =
    useCachedResource<CategoryOption[]>({
      queryKey: ['store-collection-create', 'categories-with-subcategories'],
      queryFn: async () => {
        try {
          const cats = await brandApi.getCategoriesWithSubCategories(true);
          if (!Array.isArray(cats)) return [];
          return cats.map((c) => ({
            id: c.id,
            name: c.name,
            types: Array.isArray(c.types)
              ? c.types.map((t) => ({ id: t.id, name: t.name }))
              : [],
          }));
        } catch {
          return [];
        }
      },
      staleTime: 30 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
    });

  const clearSessionFilterCache = useCallback((sessionId?: string | null) => {
    if (!sessionId) return;
    try {
      localStorage.removeItem(`${FILTER_SELECTION_STORAGE_PREFIX}${sessionId}`);
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const clearCollectionDraftSnapshot = useCallback(
    (sessionId?: string | null) => {
      if (!sessionId || !workspaceKey) return;
      try {
        localStorage.removeItem(getCollectionDraftStorageKey(sessionId, workspaceKey));
      } catch {
        // Ignore localStorage errors
      }

      try {
        const activeSessionId = localStorage.getItem(
          getActiveCollectionDraftKey(workspaceKey),
        );
        if (activeSessionId === sessionId) {
          localStorage.removeItem(getActiveCollectionDraftKey(workspaceKey));
        }
      } catch {
        // Ignore localStorage errors
      }
    },
    [workspaceKey],
  );

  const navigateAway = useCallback(
    async (target: string | number) => {
      if (typeof target === "number") {
        navigate(target);
        return;
      }
      navigate(target);
    },
    [
      navigate,
    ],
  );


  useEffect(() => {
    setCategories(cachedCategories);
    if (!cachedCategories.length) return;
    setCategoryId((prev) => prev || cachedCategories[0].id);
    setCategoryTypeId((prev) => {
      if (
        prev &&
        cachedCategories.some((category) =>
          category.types.some((categoryType) => categoryType.id === prev),
        )
      ) {
        return prev;
      }
      return cachedCategories[0].types[0]?.id ?? "";
    });
  }, [cachedCategories]);

  useEffect(() => {
    if (!prefillCollectionId) return;
    setCollectionSessionId((prev) => prev ?? prefillCollectionId);
  }, [prefillCollectionId]);

  useEffect(() => {
    if (
      freshStart ||
      !prefillCollectionId ||
      collectionSessionId ||
      !workspaceKey ||
      restoredDraftSnapshotRef.current
    ) {
      return;
    }

    let snapshot: CollectionDraftSnapshot | null = null;
    try {
      const activeSessionId = prefillCollectionId;

      const raw = localStorage.getItem(
        getCollectionDraftStorageKey(activeSessionId, workspaceKey),
      );
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<CollectionDraftSnapshot>;
      if (!parsed || typeof parsed !== "object") return;
      if (!canRestoreCollectionDraft(parsed, workspaceKey, activeSessionId, prefillCollectionId)) return;

      const provenance = restoreCollectionProductProvenance(parsed);
      snapshot = {
        sessionId: activeSessionId,
        workspaceKey,
        productProvenanceVersion: 1,
        ownsDraftCleanup: provenance.ownsDraftCleanup,
        creationMode: returnMode === "new" || (returnMode !== "existing" && provenance.trusted && parsed.creationMode === "new") ? "new" : "existing",
        title: typeof parsed.title === "string" ? parsed.title : "",
        description:
          typeof parsed.description === "string" ? parsed.description : "",
        visibility:
          parsed.visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC",
        type:
          parsed.type === "MALE" ||
          parsed.type === "FEMALE" ||
          parsed.type === "EVERYBODY"
            ? parsed.type
            : "EVERYBODY",
        categoryId:
          typeof parsed.categoryId === "string" ? parsed.categoryId : "",
        categoryTypeId:
          typeof parsed.categoryTypeId === "string" ? parsed.categoryTypeId : "",
        tags: Array.isArray(parsed.tags)
          ? parsed.tags.filter((tag): tag is string => typeof tag === "string")
          : [],
        filterSelection:
          parsed.filterSelection && typeof parsed.filterSelection === "object"
            ? parsed.filterSelection
            : {},
        selectedProductIds: Array.isArray(parsed.selectedProductIds)
          ? parsed.selectedProductIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            )
          : [],
        primaryProductId:
          typeof parsed.primaryProductId === "string"
            ? parsed.primaryProductId
            : null,
        sessionDraftProductIds: provenance.draftIds,
        sessionFlowProductIds: provenance.createdIds,
        existingLinkedProductIds: Array.isArray(parsed.existingLinkedProductIds)
          ? parsed.existingLinkedProductIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            )
          : [],
        hasManualFilterEdits: parsed.hasManualFilterEdits === true,
        hasManualTagEdits: parsed.hasManualTagEdits === true,
        hasManualCategoryEdit: parsed.hasManualCategoryEdit === true,
        hasManualSubCategoryEdit: parsed.hasManualSubCategoryEdit === true,
        hasManualAudienceEdit: parsed.hasManualAudienceEdit === true,
        updatedAt:
          typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return;
    }

    if (!snapshot) return;

    restoredDraftSnapshotRef.current = true;
    restoredSnapshotUpdatedAtRef.current = snapshot.updatedAt;
    if (snapshot.ownsDraftCleanup && returnMode !== "edit") autoCleanupSessionRef.current = true;

    setCollectionSessionId(snapshot.sessionId);
    setCreationMode(snapshot.creationMode);
    setTitle(snapshot.title);
    setDescription(snapshot.description);
    setVisibility(snapshot.visibility);
    setType(snapshot.type);
    setCategoryId(snapshot.categoryId);
    setCategoryTypeId(snapshot.categoryTypeId);
    setTags(snapshot.tags);
    setFilterSelection(snapshot.filterSelection);
    setSelectedProductIds(snapshot.selectedProductIds);
    setPrimaryProductId(snapshot.primaryProductId);
    setSessionDraftProductIds(snapshot.sessionDraftProductIds);
    setSessionFlowProductIds(snapshot.sessionFlowProductIds);
    setExistingLinkedProductIds(snapshot.existingLinkedProductIds);
    setHasManualFilterEdits(snapshot.hasManualFilterEdits);
    setHasManualTagEdits(snapshot.hasManualTagEdits);
    setHasManualCategoryEdit(snapshot.hasManualCategoryEdit);
    setHasManualSubCategoryEdit(snapshot.hasManualSubCategoryEdit);
    setHasManualAudienceEdit(snapshot.hasManualAudienceEdit);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("collectionId", snapshot.sessionId);
    nextParams.set("mode", returnMode === "edit" ? "edit" : snapshot.creationMode);
    nextParams.delete("autoclean");
    if (nextParams.toString() !== searchParams.toString()) setSearchParams(nextParams, { replace: true });

    // The restored notice waits for the server read, which may find this
    // snapshot older than the saved collection and discard it.
  }, [
    collectionSessionId,
    freshStart,
    prefillCollectionId,
    returnMode,
    searchParams,
    setSearchParams,
    setHasManualTagEdits,
    workspaceKey,
  ]);

  useEffect(() => {
    if (!collectionSessionId) return;

    const expectedMode = returnMode === "edit" ? "edit" : creationMode === "new" ? "new" : "existing";
    const currentCollectionId = searchParams.get("collectionId");
    const currentMode = searchParams.get("mode");
    const currentAutoclean = searchParams.get("autoclean");

    const isCollectionSynced = currentCollectionId === collectionSessionId;
    const isModeSynced = currentMode === expectedMode;
    const isAutocleanSynced = currentAutoclean === null;

    if (isCollectionSynced && isModeSynced && isAutocleanSynced) {
      return;
    }

    const nextParams = new URLSearchParams(searchParams);
    if (!currentCollectionId) authorizeSessionSync(collectionSessionId);
    nextParams.set("collectionId", collectionSessionId);
    nextParams.set("mode", expectedMode);
    nextParams.delete("autoclean");
    setSearchParams(nextParams, { replace: true });
  }, [
    collectionSessionId,
    creationMode,
    returnMode,
    searchParams,
    setSearchParams,
    authorizeSessionSync,
  ]);

  useEffect(() => {
    if (!collectionSessionId) {
      hydratedSessionRef.current = null;
      return;
    }
    if (hydratedSessionRef.current === collectionSessionId) return;
    hydratedSessionRef.current = null;
  }, [collectionSessionId]);

  useEffect(() => {
    if (!collectionSessionId) {
      setQueuedDraftProducts([]);
      return;
    }

    setQueuedDraftProducts(getCollectionProductQueueItems(collectionSessionId));
    return subscribeToCollectionProductQueue(collectionSessionId, (items) => {
      setQueuedDraftProducts(items);
    });
  }, [collectionSessionId]);

  useEffect(() => {
    let mounted = true;
    const loadDraftDetails = async () => {
      if (!collectionSessionId) return;
      if (hydratedSessionRef.current === collectionSessionId) return;
      // This editor just initialized this empty session itself. Its current
      // title, selected products and filter choices are newer than the empty
      // server snapshot; the first authoritative read follows finalization.
      if (autoCleanupSessionRef.current && !prefillCollectionId && !restoredDraftSnapshotRef.current) {
        hydratedSessionRef.current = collectionSessionId;
        return;
      }
      setCollectionLoadError(null);
      let detail: any = null;
      try {
        detail = await brandApi.getCollectionDetail(collectionSessionId, {
          scope: "store",
          forceRefresh: true,
        });
      } catch (error: any) {
        if (!mounted) return;
        const statusCode = Number(error?.response?.status);
        setCollectionLoadError(statusCode === 404 || statusCode === 410
          ? "This collection is no longer available."
          : "Couldn’t load the collection. Try again.");
        return;
      }
      if (!mounted) return;
      if (!detail || (detail.id && detail.id !== collectionSessionId) || !["DRAFT", "PUBLISHED", "ARCHIVED", "IN_REVIEW", "CHANGES_REQUESTED", "REJECTED"].includes(detail.status)) {
        setCollectionLoadError("Couldn’t load the collection. Try again.");
        return;
      }
      if (returnMode === 'edit' && !hasCollectionFilterReadback(detail)) {
        setCollectionLoadError('Couldn’t confirm the saved style details. Try again.');
        return;
      }
      if (
        restoredDraftSnapshotRef.current &&
        isCollectionSnapshotStale(restoredSnapshotUpdatedAtRef.current, detail.updatedAt)
      ) {
        // The server was written after this snapshot: use the saved copy.
        restoredDraftSnapshotRef.current = false;
        restoredSnapshotUpdatedAtRef.current = null;
        clearCollectionDraftSnapshot(collectionSessionId);
      } else if (restoredDraftSnapshotRef.current && prefillCollectionId && !restoredNoticeShownRef.current) {
        restoredNoticeShownRef.current = true;
        toast.info("Restored your in-progress collection draft.");
      }
      hydratedSessionRef.current = collectionSessionId;
      const storedStatus = detail.storedStatus ?? detail.status;
      setExistingCollectionStatus(
        storedStatus === "DRAFT" ||
          storedStatus === "PUBLISHED" ||
          storedStatus === "ARCHIVED" ||
          storedStatus === "IN_REVIEW" ||
          storedStatus === "CHANGES_REQUESTED" ||
          storedStatus === "REJECTED"
          ? storedStatus
          : null,
      );

      const links = Array.isArray(detail.products) ? detail.products : [];
      const eligibleLinks = links.filter((link: any) =>
        link?.product && typeof link.product === 'object' && !link.product.deletedAt,
      );
      const orderedLinks = [...eligibleLinks].sort((a: any, b: any) => {
        const aOrder =
          typeof a?.orderIndex === "number" ? a.orderIndex : Number.MAX_SAFE_INTEGER;
        const bOrder =
          typeof b?.orderIndex === "number" ? b.orderIndex : Number.MAX_SAFE_INTEGER;
        return aOrder - bOrder;
      });
      const primaryLink = orderedLinks[0] ?? null;
      const linkedIds = orderedLinks
        .map((link: any) =>
          String(link?.product?.id || link?.productId || link?.id || ""),
        )
        .filter(Boolean);
      const linkedProducts = eligibleLinks
        .map((link: any) => normalizeLinkedProduct(link?.product))
        .filter(Boolean) as StoreProduct[];
      setExistingLinkedProductIds(linkedIds);
      if (linkedProducts.length > 0) {
        setProducts((prev) => {
          const merged = new Map(prev.map((product) => [product.id, product]));
          linkedProducts.forEach((product) => {
            const existing = merged.get(product.id);
            if (!existing) {
              merged.set(product.id, product);
              return;
            }
            const metadataScore = (candidate: StoreProduct) => {
              const filterCount = Object.values(candidate.filterSelection ?? {}).reduce(
                (sum, values) =>
                  sum +
                  (Array.isArray(values)
                    ? values.filter((value) => typeof value === "string").length
                    : 0),
                0,
              );
              const hasCategory =
                typeof candidate.categoryId === "string" && candidate.categoryId.length > 0
                  ? 1
                  : 0;
              const hasSubCategory =
                (typeof candidate.subCategoryId === "string" && candidate.subCategoryId.length > 0) ||
                (typeof candidate.categoryTypeId === "string" && candidate.categoryTypeId.length > 0)
                  ? 1
                  : 0;
              const hasTags = Array.isArray(candidate.tags) && candidate.tags.length > 0 ? 1 : 0;
              return filterCount + hasCategory + hasSubCategory + hasTags;
            };

            merged.set(product.id, {
              ...existing,
              ...(metadataScore(product) > metadataScore(existing) ? product : {}),
              publicationStatus: product.publicationStatus ?? existing.publicationStatus,
              archivedAt: product.archivedAt,
              deletedAt: product.deletedAt,
              isActive: product.isActive,
            });
          });
          return Array.from(merged.values());
        });
      }

      if (linkedIds.length > 0) {
        setSelectedProductIds((prev) =>
          appendCollectionProductIds(prev, linkedIds, MAX_PRODUCTS),
        );
        const nextPrimaryId =
          primaryLink?.product?.id || primaryLink?.productId || null;
        if (nextPrimaryId) {
          setPrimaryProductId((prev) => prev ?? String(nextPrimaryId));
        }
      }
      if (!preselectProductId && !restoredDraftSnapshotRef.current) {
        setTitle(typeof detail.title === "string" ? detail.title : "");
        setDescription(
          typeof detail.description === "string" ? detail.description : "",
        );
        const classification = readPersistedCollectionClassification(detail);
        if (classification.categoryId) {
          setCategoryId(classification.categoryId);
          setHasManualCategoryEdit(true);
        }
        if (classification.categoryTypeId) {
          setCategoryTypeId(classification.categoryTypeId);
          setHasManualSubCategoryEdit(true);
        }
        if (detail.visibility) setVisibility(detail.visibility);
        if (classification.type) {
          setType(classification.type);
          setHasManualAudienceEdit(true);
        }
        const savedTags = Array.isArray(detail.tags)
          ? detail.tags.filter((tag: any) => typeof tag === "string")
          : [];
        setTags(savedTags);
        if (savedTags.length > 0) setHasManualTagEdits(true);

        const detailFilterSelection = normalizeFilterSelectionFromDetail(detail);
        if (Object.keys(detailFilterSelection).length > 0 || returnMode === 'edit') {
          setHasManualFilterEdits(true);
          setFilterSelection(detailFilterSelection);
          try {
            localStorage.setItem(
              `${FILTER_SELECTION_STORAGE_PREFIX}${collectionSessionId}`,
              JSON.stringify(detailFilterSelection),
            );
          } catch {
            // Ignore localStorage errors
          }
        } else if (returnMode !== 'edit') {
          try {
            const raw = localStorage.getItem(
              `${FILTER_SELECTION_STORAGE_PREFIX}${collectionSessionId}`,
            );
            if (raw) {
              const parsed = JSON.parse(raw) as FilterSelection;
              if (parsed && typeof parsed === "object") {
                setFilterSelection(parsed);
              }
            }
          } catch {
            // Ignore localStorage errors
          }
        }
      }
    };

    void loadDraftDetails();
    return () => {
      mounted = false;
    };
  }, [
    clearCollectionDraftSnapshot,
    collectionLoadAttempt,
    collectionSessionId,
    navigate,
    prefillCollectionId,
    preselectProductId,
    returnMode,
    setHasManualTagEdits,
  ]);

  useEffect(() => {
    if (!collectionSessionId) return;
    try {
      localStorage.setItem(
        `${FILTER_SELECTION_STORAGE_PREFIX}${collectionSessionId}`,
        JSON.stringify(filterSelection),
      );
    } catch {
      // Ignore localStorage errors
    }
  }, [collectionSessionId, filterSelection]);

  const loadProducts = useCallback(async (options?: { forceRefresh?: boolean }) => {
    if (!user?.id) {
      setProducts([]);
      setProductsLoading(false);
      return;
    }
    const cached = queryClient.getQueryData<StoreProduct[]>(storeCollectionProductsQueryKey);
    if (cached) {
      setProducts((prev) => mergeStoreProducts(prev, cached));
      setProductsLoading(false);
    } else {
      setProductsLoading(true);
    }
    setProductsError(null);
    try {
      if (options?.forceRefresh) {
        await queryClient.invalidateQueries({
          queryKey: storeCollectionProductsQueryKey,
        });
      }
      const items = await queryClient.fetchQuery({
        queryKey: storeCollectionProductsQueryKey,
        queryFn: async () => extractStoreProducts(await getBrandProductsForOwner(user.id, 200)),
        staleTime: options?.forceRefresh ? 0 : 3 * 60 * 1000,
      });
      setProducts((prev) => mergeStoreProducts(prev, items));
    } catch (error: any) {
      setProductsError(
        error?.response?.data?.message ?? "Failed to load products.",
      );
    } finally {
      setProductsLoading(false);
    }
  }, [queryClient, storeCollectionProductsQueryKey, user?.id]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!preselectProductId) return;
    void loadProducts({ forceRefresh: true });
    const handoff = resolveCollectionHandoff(preselectProductId, returnedCreatedProductId, readCollectionProductHandoff(collectionSessionId, preselectProductId));
    const { createdId, draftId } = handoff;
    if (createdId) {
      setSessionFlowProductIds((prev) => Array.from(new Set([...prev, createdId])));
      setCreationMode("new");
    }
    if (draftId) {
      setSessionDraftProductIds((prev) => Array.from(new Set([...prev, draftId])));
    }
    setSelectedProductIds((prev) => appendCollectionProductIds(prev, [preselectProductId], MAX_PRODUCTS));

    // Returning from a child editor only selects the product here. Any link
    // already committed by the child remains authoritative; explicit Save
    // reconciles missing links. Never race it with an unawaited eager attach.
  }, [preselectProductId, returnedCreatedProductId, loadProducts, collectionSessionId]);

  useEffect(() => {
    if (returnMode === "new") {
      setCreationMode("new");
    }
  }, [returnMode]);

  const persistCollectionDraft = useCallback((sessionId: string) => {
    if (!workspaceKey || draftPersistenceClosedRef.current) return;

    const snapshot: CollectionDraftSnapshot = {
      sessionId,
      workspaceKey,
      productProvenanceVersion: 1,
      ownsDraftCleanup: autoCleanupSessionRef.current,
      creationMode,
      title,
      description,
      visibility,
      type,
      categoryId,
      categoryTypeId,
      tags,
      filterSelection,
      selectedProductIds,
      primaryProductId,
      sessionDraftProductIds,
      sessionFlowProductIds,
      existingLinkedProductIds,
      hasManualFilterEdits,
      hasManualTagEdits,
      hasManualCategoryEdit,
      hasManualSubCategoryEdit,
      hasManualAudienceEdit,
      updatedAt: Date.now(),
    };

    try {
      localStorage.setItem(
        getCollectionDraftStorageKey(sessionId, workspaceKey),
        JSON.stringify(snapshot),
      );
      localStorage.setItem(
        getActiveCollectionDraftKey(workspaceKey),
        sessionId,
      );
    } catch {
      // Ignore localStorage errors
    }
  }, [
    categoryId,
    categoryTypeId,
    creationMode,
    description,
    existingLinkedProductIds,
    filterSelection,
    hasManualAudienceEdit,
    hasManualCategoryEdit,
    hasManualFilterEdits,
    hasManualSubCategoryEdit,
    hasManualTagEdits,
    primaryProductId,
    selectedProductIds,
    sessionDraftProductIds,
    sessionFlowProductIds,
    tags,
    title,
    type,
    workspaceKey,
    visibility,
  ]);

  useEffect(() => {
    if (collectionSessionId && hydratedSessionRef.current === collectionSessionId) persistCollectionDraft(collectionSessionId);
  }, [collectionSessionId, persistCollectionDraft, existingCollectionStatus]);

  useEffect(() => {
    const next = reconcileCollectionGarmentType(categoryId, categoryTypeId, categories);
    if (next !== categoryTypeId) setCategoryTypeId(next);
  }, [categories, categoryId, categoryTypeId]);

  const normalizedTags = useMemo(() => {
    const seen = new Set<string>();
    const cleaned = tags
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => tag.slice(0, TAG_CHAR_LIMIT))
      .filter((tag) => {
        const key = tag.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    return cleaned.slice(0, MAX_TAGS);
  }, [tags]);

  const selectedFilterValueIds = useMemo(
    () =>
      Array.from(
        new Set(
          Object.values(filterSelection)
            .flatMap((values) =>
              Array.isArray(values)
                ? values.filter((value): value is string => typeof value === "string")
                : [],
            )
            .filter((value) => value.trim().length > 0),
        ),
      ),
    [filterSelection],
  );

  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === categoryId),
    [categories, categoryId],
  );
  const categoryTypeOptions = selectedCategory?.types ?? [];

  const handleAddTag = useCallback(() => {
    const raw = tagInput.trim();
    if (!raw) return;
    const cleaned = raw.replace(/#/g, "").trim().slice(0, TAG_CHAR_LIMIT);
    if (!cleaned) return;
    setHasManualTagEdits(true);
    setTags((prev) => {
      if (prev.length >= MAX_TAGS) {
        toast.error(`You can add up to ${MAX_TAGS} tags.`);
        return prev;
      }
      if (prev.some((t) => t.toLowerCase() === cleaned.toLowerCase()))
        return prev;
      return [...prev, cleaned];
    });
    setTagInput("");
  }, [tagInput, setHasManualTagEdits]);

  const handleTagKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleAddTag();
      }
    },
    [handleAddTag],
  );

  const handleRemoveTag = useCallback((tagToRemove: string) => {
    setHasManualTagEdits(true);
    setTags((prev) => prev.filter((tag) => tag !== tagToRemove));
  }, [setHasManualTagEdits]);

  const handleFilterSelectionChange = useCallback((next: FilterSelection) => {
    setHasManualFilterEdits(true);
    setFilterSelection(next);
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name?.toLowerCase().includes(q));
  }, [products, search]);

  const sessionProducts = useMemo(
    () => products.filter((p) => sessionFlowProductIds.includes(p.id)),
    [products, sessionFlowProductIds],
  );

  const queuedSessionProducts = useMemo(
    () =>
      queuedDraftProducts.filter(
        (item) => !item.productId || sessionFlowProductIds.includes(item.productId),
      ),
    [queuedDraftProducts, sessionFlowProductIds],
  );

  const queuedSessionProductsVisible = useMemo(
    () =>
      queuedSessionProducts.filter((item) => {
        if (!item.productId) return true;
        if (item.status !== "ready") return true;
        return !sessionProducts.some((product) => product.id === item.productId);
      }),
    [queuedSessionProducts, sessionProducts],
  );

  const visibleProducts = useMemo(() => {
    if (creationMode === "new") {
      return sessionProducts;
    }
    return filteredProducts.filter(
      (p) => (p.isActive !== false || (existingCollectionStatus === "DRAFT" && existingLinkedProductIds.includes(p.id))) && !sessionFlowProductIds.includes(p.id),
    );
  }, [creationMode, existingCollectionStatus, existingLinkedProductIds, filteredProducts, sessionFlowProductIds, sessionProducts]);

  const displayedProducts = useMemo(() => {
    const linkedSet = new Set(existingLinkedProductIds);
    return [...visibleProducts].sort((a, b) => {
      const aLinked = linkedSet.has(a.id);
      const bLinked = linkedSet.has(b.id);
      if (aLinked !== bLinked) return aLinked ? -1 : 1;
      return 0;
    });
  }, [existingLinkedProductIds, visibleProducts]);

  const queuedDraftProductsByTempId = useMemo(
    () => new Map(queuedDraftProducts.map((item) => [item.tempId, item])),
    [queuedDraftProducts],
  );

  const queuedDraftProductsByProductId = useMemo(() => {
    const byProductId = new Map<string, CollectionProductQueueItem>();
    queuedDraftProducts.forEach((item) => {
      if (item.productId) {
        byProductId.set(item.productId, item);
      }
    });
    return byProductId;
  }, [queuedDraftProducts]);

  useEffect(() => {
    if (!collectionSessionId || queuedDraftProducts.length === 0) return;

    const pendingTempIds = queuedDraftProducts
      .filter((item) => !item.productId || item.status !== "ready")
      .map((item) => item.tempId);

    if (pendingTempIds.length > 0) {
      setSelectedProductIds((prev) =>
        Array.from(new Set([...prev, ...pendingTempIds])),
      );
    }

    const readyItems = queuedDraftProducts.filter(
      (item) => item.status === "ready" && typeof item.productId === "string",
    );
    if (readyItems.length === 0) return;

    let replacedTempIds = false;
    setSelectedProductIds((prev) => {
      let next = [...prev];
      readyItems.forEach((item) => {
        if (!item.productId) return;
        if (next.includes(item.tempId)) {
          replacedTempIds = true;
        }
        next = next.map((id) => (id === item.tempId ? item.productId! : id));
      });
      return Array.from(new Set(next));
    });

    setSessionFlowProductIds((prev) => {
      let next = [...prev];
      readyItems.forEach((item) => {
        if (!item.productId) return;
        next = next.filter((id) => id !== item.tempId);
        if (!next.includes(item.productId)) {
          next.push(item.productId);
        }
      });
      return next;
    });

    setSessionDraftProductIds((prev) => {
      let next = [...prev];
      readyItems.forEach((item) => {
        if (!item.productId) return;
        next = next.filter((id) => id !== item.tempId);
        if (!next.includes(item.productId)) {
          next.push(item.productId);
        }
      });
      return next;
    });

    if (replacedTempIds) {
      void loadProducts({ forceRefresh: true });
    }

    readyItems.forEach((item) => {
      removeCollectionProductQueueItem(collectionSessionId, item.tempId);
    });
  }, [collectionSessionId, loadProducts, queuedDraftProducts]);

  const collectionProducts = useMemo(
    () =>
      selectedProductIds.map((selectedId): CollectionProductEntry => {
        const product = products.find((candidate) => candidate.id === selectedId) ?? null;
        const queuedByTempId = queuedDraftProductsByTempId.get(selectedId) ?? null;
        const queuedByProductId = queuedDraftProductsByProductId.get(selectedId) ?? null;
        const queueItem = queuedByTempId ?? queuedByProductId;

        if (queueItem) {
          return {
            id: selectedId,
            type: queueItem.type,
            status: queueItem.status,
            product,
            queueItem,
          };
        }

        return {
          id: selectedId,
          type: sessionDraftProductIds.includes(selectedId) ? "draft" : "existing",
          status: product ? "ready" : "processing",
          product,
          queueItem: null,
        };
      }),
    [
      products,
      queuedDraftProductsByProductId,
      queuedDraftProductsByTempId,
      selectedProductIds,
      sessionDraftProductIds,
    ],
  );

  const selectedProducts = useMemo(
    () =>
      collectionProducts
        .map((entry) => entry.product)
        .filter((product): product is StoreProduct => product !== null),
    [collectionProducts],
  );

  const nonReadyCollectionProducts = useMemo(
    () => collectionProducts.filter((entry) => entry.status !== "ready"),
    [collectionProducts],
  );

  const readySelectedProductIds = useMemo(
    () =>
      collectionProducts
        .filter((entry) => entry.status === "ready" && entry.product)
        .map((entry) => entry.product!.id),
    [collectionProducts],
  );

  useEffect(() => {
    const selectedProductMap = new Map(products.map((product) => [product.id, product]));
    const hasRenderableMedia = (product: StoreProduct) => {
      if (typeof (product as any)?.coverImage === "string" && (product as any).coverImage.trim()) {
        return true;
      }
      if (typeof (product as any)?.coverUrl === "string" && (product as any).coverUrl.trim()) {
        return true;
      }
      if (typeof product.thumbnail === "string" && product.thumbnail.trim()) {
        return true;
      }
      if (Array.isArray(product.images) && product.images.some((value) => typeof value === "string" && value.trim().length > 0)) {
        return true;
      }
      const media = (product as any)?.media;
      if (
        Array.isArray(media) &&
        media.some(
          (item: any) =>
            (typeof item?.url === "string" && item.url.trim().length > 0) ||
            (typeof item?.id === "string" && item.id.trim().length > 0),
        )
      ) {
        return true;
      }
      const mediaIds = (product as any)?.mediaIds;
      return (
        Array.isArray(mediaIds) &&
        mediaIds.some((value: unknown) => typeof value === "string" && value.trim().length > 0)
      );
    };

    const missingMetadataIds = selectedProductIds.filter((productId) => {
      if (hydratedSelectionMetaRef.current.has(productId)) return false;
      if (queuedDraftProductsByTempId.has(productId)) return false;
      const queuedProduct = queuedDraftProductsByProductId.get(productId);
      if (queuedProduct && queuedProduct.status !== "ready") return false;
      const product = selectedProductMap.get(productId);
      if (!product) return true;
      const filterSelection = normalizeFilterSelectionFromProduct(product);
      const hasFilterSelection = Object.keys(filterSelection).length > 0;
      const hasFilterRows = Array.isArray(product.filters) && product.filters.length > 0;
      const hasFilterValueIds =
        Array.isArray(product.filterValueIds) && product.filterValueIds.length > 0;
      const hasHydratedMedia = hasRenderableMedia(product);
      return !(hasFilterSelection || hasFilterRows || hasFilterValueIds) || !hasHydratedMedia;
    });

    if (missingMetadataIds.length === 0) return;

    missingMetadataIds.forEach(id => hydratedSelectionMetaRef.current.add(id));
    const hydrateMissingMetadata = async () => {
      const results = await Promise.all(missingMetadataIds.map(async productId => {
        try {
          return normalizeLinkedProduct(await productApi.getProduct(productId));
        } catch {
          // A failed detail request must not masquerade as an empty filter set.
          // The authoritative collection save still derives inherited filters.
          return null;
        }
      }));
      const hydrated = results.filter((product): product is StoreProduct => product !== null);

      // Product and linked-detail requests can settle in either order. Keep
      // the original owner-scoped request alive across ordinary product-list
      // updates; only an actual editor unmount invalidates its result.
      if (!editorMountedRef.current || hydrated.length === 0) return;

      setProducts((prev) => {
        const byId = new Map(prev.map((product) => [product.id, product]));
        hydrated.forEach((product) => {
          const existing = byId.get(product.id);
          const existingSelection = normalizeFilterSelectionFromProduct(existing);
          byId.set(product.id, existing ? {
            ...product, ...existing,
            ...(Object.keys(existingSelection).length === 0 ? {
              filterSelection: product.filterSelection,
              filters: product.filters,
              filterValueIds: product.filterValueIds,
            } : {}),
            ...(!hasRenderableMedia(existing) ? {
              thumbnail: product.thumbnail,
              images: product.images,
              ...((product as any).media ? { media: (product as any).media } : {}),
              ...((product as any).mediaIds ? { mediaIds: (product as any).mediaIds } : {}),
            } : {}),
          } : product);
        });
        return Array.from(byId.values());
      });
    };

    void hydrateMissingMetadata();
  }, [
    products,
    queuedDraftProductsByProductId,
    queuedDraftProductsByTempId,
    selectedProductIds,
  ]);

  useEffect(() => {
    if (selectedProducts.length === 0) {
      if (!hasManualFilterEdits) {
        setFilterSelection((prev) =>
          Object.keys(prev).length === 0 ? prev : {},
        );
      }
      return;
    }

    if (!hasManualFilterEdits) {
      const inferredSelection: FilterSelection = {};
      selectedProducts.forEach((product) => {
        const fromProduct = normalizeFilterSelectionFromProduct(product as any);
        console.debug(
          "[FilterDerivation] product", product.id,
          "| filterSelection:", (product as any).filterSelection,
          "| filters:", (product as any).filters,
          "| filterValueIds:", (product as any).filterValueIds,
          "| normalized:", fromProduct,
        );
        Object.entries(fromProduct).forEach(([dimensionId, valueIds]) => {
          const current = inferredSelection[dimensionId] ?? [];
          inferredSelection[dimensionId] = Array.from(
            new Set([...current, ...valueIds]),
          );
        });
      });
      console.debug(
        "[FilterDerivation] inferred:", inferredSelection,
        "| selectedProducts.length:", selectedProducts.length,
        "| hasManualFilterEdits:", hasManualFilterEdits,
      );
      setFilterSelection((prev) => {
        const equal = areFilterSelectionsEqual(prev, inferredSelection);
        console.debug(
          "[FilterDerivation] prev:", prev,
          "| equal:", equal,
          "| will update:", !equal,
        );
        if (equal) return prev;
        return inferredSelection;
      });
    }

    if (!hasManualCategoryEdit) {
      const categoryCounts = new Map<string, number>();
      selectedProducts.forEach((product) => {
        const catId =
          (typeof product.categoryId === "string" && product.categoryId) ||
          (typeof product.categoryType?.categoryId === "string" &&
            product.categoryType.categoryId) ||
          "";
        if (catId) {
          categoryCounts.set(catId, (categoryCounts.get(catId) ?? 0) + 1);
        }
      });
      if (categoryCounts.size > 0) {
        const bestCategory = [...categoryCounts.entries()].sort(
          (a, b) => b[1] - a[1],
        )[0][0];
        setCategoryId((prev) => (prev === bestCategory ? prev : bestCategory));
      }
    }

    if (!hasManualSubCategoryEdit) {
      const subCategoryCounts = new Map<string, number>();
      selectedProducts.forEach((product) => {
        const subCatId =
          (typeof product.subCategoryId === "string" && product.subCategoryId) ||
          (typeof product.categoryTypeId === "string" && product.categoryTypeId) ||
          "";
        if (subCatId) {
          subCategoryCounts.set(
            subCatId,
            (subCategoryCounts.get(subCatId) ?? 0) + 1,
          );
        }
      });
      if (subCategoryCounts.size > 0) {
        const bestSubCategory = [...subCategoryCounts.entries()].sort(
          (a, b) => b[1] - a[1],
        )[0][0];
        setCategoryTypeId((prev) =>
          prev === bestSubCategory ? prev : bestSubCategory,
        );
      }
    }

    const genderCounts = new Map<string, number>();
    selectedProducts.forEach((product) => {
      const g = product.gender;
      if (g) genderCounts.set(g, (genderCounts.get(g) ?? 0) + 1);
    });
    if (!hasManualAudienceEdit && genderCounts.size > 0) {
      const uniqueGenders = [...genderCounts.keys()];
      const inferredType =
        uniqueGenders.length === 1
          ? (uniqueGenders[0] === "MALE"
              ? "MALE"
              : uniqueGenders[0] === "FEMALE"
                ? "FEMALE"
                : "EVERYBODY")
          : "EVERYBODY";
      if (inferredType !== "EVERYBODY") {
        setType((prev) =>
          prev === "EVERYBODY" ? (inferredType as CollectionType) : prev,
        );
      }
    }
  }, [selectedProducts, hasManualFilterEdits, hasManualCategoryEdit, hasManualSubCategoryEdit, hasManualAudienceEdit]);

  const inferredTagCandidates = useMemo(
    () => selectedProducts.flatMap((product) => Array.isArray(product.tags) ? product.tags : []),
    [selectedProducts],
  );

  const loadApprovedTags = useCallback((names: string[], signal?: AbortSignal) =>
    getApprovedCollectionTags(names, MAX_TAGS, async (canonicalNames) => {
      const response = await apiClient.get("/tags/approved-reuse", {
        params: { names: canonicalNames.join(",") },
        signal,
      });
      const { items } = unwrapApiResponse<{ items: string[] }>(response.data);
      return items;
    }),
  []);

  useEffect(() => {
    if (hasManualTagEdits) return;
    const controller = new AbortController();
    void applyInferredCollectionTags(
      () => loadApprovedTags(inferredTagCandidates, controller.signal),
      () => !controller.signal.aborted && !manualTagEditsRef.current,
      setTags,
    );
    return () => controller.abort();
  }, [hasManualTagEdits, inferredTagCandidates, loadApprovedTags]);

  const orderedSelectedProductIds = useMemo(() => {
    if (
      !primaryProductId ||
      !readySelectedProductIds.includes(primaryProductId)
    ) {
      return readySelectedProductIds;
    }
    return [
      primaryProductId,
      ...readySelectedProductIds.filter((id) => id !== primaryProductId),
    ];
  }, [primaryProductId, readySelectedProductIds]);

  const hasPrimarySelection = Boolean(
    primaryProductId && readySelectedProductIds.includes(primaryProductId),
  );

  const hasPendingSelectedProducts = nonReadyCollectionProducts.length > 0;
  const collectionBlockers = collectionProducts.flatMap((entry) => {
    const reason = collectionProductBlocker(entry.product, entry.status === 'ready');
    return reason ? [{ id: entry.id, name: entry.product?.name ?? entry.queueItem?.name ?? 'Selected product', reason }] : [];
  });
  const effectiveEditorStatus = effectiveCollectionEditorStatus(existingCollectionStatus, collectionBlockers.map(({ reason }) => reason), selectedProductIds.length);
  const publishBlockedByProducts = collectionBlockers.length > 0 || selectedProductIds.length === 0;

  const isExistingCollectionEditMode = useMemo(
    () =>
      Boolean(
        prefillCollectionId &&
        existingCollectionStatus &&
        existingCollectionStatus !== "DRAFT",
      ),
    [existingCollectionStatus, prefillCollectionId],
  );
  const collectionReviewStatus = useMemo(
    () => normalizeContentReviewStatus(existingCollectionStatus),
    [existingCollectionStatus],
  );
  const collectionNeedsResubmission = needsResubmission(collectionReviewStatus);
  const collectionReviewHint = useMemo(
    () => reviewStateHint(collectionReviewStatus),
    [collectionReviewStatus],
  );
  const isDraftCollectionEditMode = useMemo(
    () => Boolean(prefillCollectionId && existingCollectionStatus === "DRAFT"),
    [existingCollectionStatus, prefillCollectionId],
  );

  const hasAnyMedia = useMemo(
    () =>
      selectedProducts.some((p) => {
        const images = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
        return Boolean(p.thumbnail) || images.length > 0;
      }),
    [selectedProducts],
  );

  const toggleProduct = useCallback((productId: string) => {
    setSelectedProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= MAX_PRODUCTS) {
        toast.error(
          `Collections can contain a maximum of ${MAX_PRODUCTS} products.`,
        );
        return prev;
      }
      return [...prev, productId];
    });
  }, []);

  const handleSetPrimary = useCallback(
    (productId: string) => {
      if (!readySelectedProductIds.includes(productId)) {
        toast.error("Select this product first before setting it as primary.");
        return;
      }
      setPrimaryProductId(productId);
    },
    [readySelectedProductIds],
  );

  useEffect(() => {
    if (primaryProductId && !selectedProductIds.includes(primaryProductId)) setPrimaryProductId(null);
  }, [primaryProductId, selectedProductIds]);

  const ensureCollectionSession = useCallback(async () => {
    if (!editorMountedRef.current) throw new Error('Collection editor changed.');
    if (prefillCollectionId && (collectionSessionId !== prefillCollectionId || hydratedSessionRef.current !== prefillCollectionId)) {
      throw new Error("Wait for this collection to finish loading.");
    }
    if (collectionSessionId) {
      return collectionSessionId;
    }

    if (!ensureSessionPromiseRef.current) {
      ensureSessionPromiseRef.current = (async () => {
        const init = await initializeStoreCollection({
          mode: creationMode === "new" ? "new-individual" : "existing",
          title: title.trim() || undefined,
          description: description.trim() || undefined,
          visibility,
          categoryId: categoryId || undefined,
          categoryTypeId: categoryTypeId || undefined,
          type,
          isAvailableInStore: true,
          subCategoryId: categoryTypeId || undefined,
        });
        if (!editorMountedRef.current) throw new Error('Collection editor changed.');
        // A successful initialization creates this editor's empty DRAFT shell.
        // Adopt its identity/status together before syncing its URL, without
        // replacing the user's unsaved fields with the empty shell snapshot.
        // Save still performs a fresh authoritative membership/status read.
        hydratedSessionRef.current = init.sessionId;
        setExistingCollectionStatus("DRAFT");
        autoCleanupSessionRef.current = true;
        setCollectionSessionId(init.sessionId);
        return init.sessionId;
      })();
    }

    try {
      return await ensureSessionPromiseRef.current;
    } finally {
      ensureSessionPromiseRef.current = null;
    }
  }, [
    categoryId,
    categoryTypeId,
    collectionSessionId,
    prefillCollectionId,
    creationMode,
    description,
    title,
    type,
    visibility,
  ]);

  useEffect(() => {
    if (creationMode !== "new" || collectionSessionId) {
      return;
    }

    void ensureCollectionSession().catch(() => {
      // Ignore warm-up errors; explicit button click still surfaces failures.
    });
  }, [collectionSessionId, creationMode, ensureCollectionSession]);

  const openCollectionProductEditor = async (productId?: string) => {
    if (!productId && selectedProductIds.length >= MAX_PRODUCTS) {
      toast.error(`Collections can contain a maximum of ${MAX_PRODUCTS} products.`);
      return;
    }
    setOpeningProductEditor(true);
    try {
      const sessionId = await ensureCollectionSession();
      if (!editorMountedRef.current) return;
      persistCollectionDraft(sessionId);
      const mode = returnMode === "edit" ? "edit" : creationMode === "new" ? "new" : "existing";
      const returnPath = `/studio/store/collections/new?collectionId=${sessionId}&mode=${mode}`;
      const basePath = productId
        ? `/studio/store/products/${productId}/edit`
        : "/studio/store/products/new";
      navigate(
        `${basePath}?returnTo=${encodeURIComponent(returnPath)}&returnContext=collection&collectionId=${sessionId}`,
      );
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ??
          "Failed to start product flow for this collection.",
      );
    } finally {
      setOpeningProductEditor(false);
    }
  };

  const handleSubmit = async (action: "publish" | "draft") => {
    if (submitLockRef.current || submitting || !editorMountedRef.current) return;
    if (prefillCollectionId && (collectionSessionId !== prefillCollectionId || hydratedSessionRef.current !== prefillCollectionId)) {
      toast.error('Wait for this collection to finish loading.');
      return;
    }

    if (!title.trim()) {
      toast.error("Please enter a collection title.");
      return;
    }

    if (selectedProductIds.length > MAX_PRODUCTS) {
      toast.error(
        `Collections can contain a maximum of ${MAX_PRODUCTS} products.`,
      );
      return;
    }

    if (hasPendingSelectedProducts) {
      toast.error(
        "Wait for all selected products to finish processing before continuing.",
      );
      return;
    }

    if (readySelectedProductIds.length > 0 && !hasPrimarySelection) {
      toast.error("Please choose a primary product before continuing.");
      return;
    }

    if (action === "publish") {
      if (publishBlockedByProducts) {
        toast.error(selectedProductIds.length === 0 ? "Select at least one product to go live." : "Only published products can go live in this collection.");
        return;
      }
      if (!categoryId) {
        toast.error("Choose what this item is.");
        return;
      }
      if (!categoryTypeId) {
        toast.error("Choose a garment type.");
        return;
      }
      if (!type) {
        toast.error("Choose who this item is for.");
        return;
      }
      if (selectedFilterValueIds.length === 0) {
        toast.error("Add at least one style detail.");
        return;
      }
      if (readySelectedProductIds.length === 0) {
        toast.error("Select at least one product to go live.");
        return;
      }
      if (!hasAnyMedia) {
        toast.error("At least one selected product needs an image to go live.");
        return;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitAction(action);
    try {
      const tagsToSave = hasManualTagEdits ? normalizedTags : await loadApprovedTags(inferredTagCandidates);
      if (action === "publish" && tagsToSave.length === 0) {
        toast.error("Add at least one hashtag.");
        return;
      }
      const sessionId = await ensureCollectionSession();
      if (!editorMountedRef.current) return;
      try {
        localStorage.setItem(
          `${FILTER_SELECTION_STORAGE_PREFIX}${sessionId}`,
          JSON.stringify(filterSelection),
        );
      } catch {
        // Ignore localStorage errors
      }
      const metadataPayload = {
        title: title.trim(),
        description: description.trim() || undefined,
        visibility,
        type,
        categoryId: categoryId || undefined,
        categoryTypeId: categoryTypeId || undefined,
        tags: tagsToSave,
        ...collectionDraftFilterMetadata(selectedFilterValueIds, hasManualFilterEdits),
        isAvailableInStore: true,
        subCategoryId: categoryTypeId || undefined,
      };

      const nextIds = orderedSelectedProductIds;
      const readFreshDetail = () => brandApi.getCollectionDetail(sessionId, { scope: 'store', forceRefresh: true });
      const expectedStoredStatus = isExistingCollectionEditMode ? existingCollectionStatus : 'DRAFT';
      const before = await readFreshDetail();
      if (!editorMountedRef.current) return;
      const ledger = readCollectionMembershipLedger(before, sessionId);
      if (ledger?.hiddenIds.length) {
        toast.error('This collection has hidden or archived linked products. Review those links before saving.');
        return;
      }
      const authoritativeMembership = readCollectionMembership(before, sessionId);
      if (!authoritativeMembership || (before?.storedStatus ?? before?.status) !== expectedStoredStatus) {
        throw new StoreCollectionMembershipUnconfirmed();
      }
      // Refresh before every explicit attempt. Intent/local autosave is not a
      // list of server links, especially after an interrupted prior attempt.
      setExistingLinkedProductIds(authoritativeMembership.productIds);
      const membership = planCollectionMembership(authoritativeMembership.productIds, nextIds);

      if (isExistingCollectionEditMode) {
        const updatedResponse = await apiClient.patch(`/store-collections/${sessionId}`, metadataPayload);
        const updated = unwrapApiResponse<any>(updatedResponse.data);
        if (!updated) {
          toast.error("Failed to update collection metadata.");
          return;
        }
        if (!editorMountedRef.current) return;
      }

      // Deliberate metadata (including an explicit empty filter selection)
      // must survive the server's optional membership-derived classification.
      const preserveClassification = hasManualFilterEdits || hasManualCategoryEdit || hasManualSubCategoryEdit || hasManualAudienceEdit || hasManualTagEdits;
      if (membership.remove.length) await removeProductsFromCollection(sessionId, membership.remove, preserveClassification);
      if (!editorMountedRef.current) return;
      if (membership.add.length) await addProductsToCollection(sessionId, membership.add, preserveClassification);
      if (!editorMountedRef.current) return;
      // Reorder is not attachment. Verify the exact member set first, even
      // when an HTTP response claims success, before ordering or finalizing.
      let linked = membership.remove.length || membership.add.length ? await readFreshDetail() : before;
      if (!editorMountedRef.current) return;
      if (!verifyCollectionMembership(linked, sessionId, nextIds, false)) throw new StoreCollectionMembershipUnconfirmed();
      if (membership.positions.length && !verifyCollectionMembership(linked, sessionId, nextIds)) {
        await reorderCollectionProducts(sessionId, membership.positions);
        if (!editorMountedRef.current) return;
        linked = await readFreshDetail();
      }
      if (!editorMountedRef.current) return;
      if (!verifyCollectionMembership(linked, sessionId, nextIds)) throw new StoreCollectionMembershipUnconfirmed();
      setExistingLinkedProductIds(readCollectionMembership(linked, sessionId)!.productIds);

      if (!isExistingCollectionEditMode) {
        await finalizeStoreCollection(sessionId, { action, collectionMetadata: metadataPayload });
        if (!editorMountedRef.current) return;
      }
      const detail = await readFreshDetail();
      if (!editorMountedRef.current) return;
      if (!verifyCollectionMembership(detail, sessionId, nextIds)) {
        if (!isExistingCollectionEditMode && action === 'publish') {
          toast.error('Collection publication could not be confirmed. Review this collection before retrying.');
          return;
        }
        throw new StoreCollectionMembershipUnconfirmed();
      }
      const expectedFilterIds = hasManualFilterEdits || selectedFilterValueIds.length > 0 ? selectedFilterValueIds : undefined;
      if (!isExistingCollectionEditMode && action === 'draft' && !verifyCollectionDraftFilters(detail, sessionId, expectedFilterIds)) {
        toast.error('Draft style details could not be confirmed. Keep this editor open and retry saving.');
        return;
      }
      if (!verifyCollectionMetadata(detail, sessionId, {
        title: metadataPayload.title, description: metadataPayload.description,
        visibility, type, categoryId, categoryTypeId, tags: tagsToSave,
        filterValueIds: expectedFilterIds,
        storedStatus: isExistingCollectionEditMode ? expectedStoredStatus! : action === 'publish' ? 'PUBLISHED' : 'DRAFT',
        requireEffectivePublished: !isExistingCollectionEditMode && action === 'publish',
      })) {
        toast.error('Collection details could not be confirmed. Keep this editor open and review the saved collection before retrying.');
        return;
      }
      setExistingLinkedProductIds(readCollectionMembership(detail, sessionId)!.productIds);

      if (isExistingCollectionEditMode) {
        autoCleanupSessionRef.current = false;
        draftPersistenceClosedRef.current = true;
        clearSessionFilterCache(sessionId);
        clearCollectionDraftSnapshot(sessionId);
        toast.success("Collection updated.");
        await queryClient.invalidateQueries({ queryKey: ["store", "panel", "collections"] });
        await queryClient.invalidateQueries({ queryKey: ["store", "panel", "collectionProducts"] });
        if (editorMountedRef.current) navigate(STUDIO_COLLECTIONS_URL, { replace: true });
        return;
      }

      const selectedSet = new Set(orderedSelectedProductIds);
      const orphanedDraftIds = sessionDraftProductIds.filter(
        (id) => !selectedSet.has(id),
      );
      if (autoCleanupSessionRef.current && returnMode !== 'edit' && orphanedDraftIds.length > 0) {
        await Promise.allSettled(
          orphanedDraftIds.map((id) => productApi.deleteProduct(id)),
        );
      }

      autoCleanupSessionRef.current = false;
      draftPersistenceClosedRef.current = true;
      clearSessionFilterCache(sessionId);
      clearCollectionDraftSnapshot(sessionId);
      toast.success(
        action !== "publish"
          ? "Draft saved."
          : visibility === "PRIVATE"
            ? "Private collection published. It is not visible to shoppers."
            : "Collection published. Only eligible products appear in the shop.",
      );
      await queryClient.invalidateQueries({ queryKey: ["store", "panel", "collections"] });
      await queryClient.invalidateQueries({ queryKey: ["store", "panel", "collectionProducts"] });
      if (editorMountedRef.current) navigate(STUDIO_COLLECTIONS_URL, { replace: true });
    } catch (error: any) {
      if (error instanceof StoreCollectionMembershipUnconfirmed) {
        if (editorMountedRef.current) toast.error(error.message);
        return;
      }
      const rawMessage = error?.response?.data?.message;
      if (rawMessage && typeof rawMessage === "object") {
        const code = rawMessage?.code;
        const message = rawMessage?.message;
        if (code === "STORE_COLLECTION_PRODUCTS_NOT_PUBLISHED") {
          toast.error(typeof message === "string" ? message : "Publish or remove all unpublished products before going live.");
          return;
        }
        if (code === "COLLECTION_MAX_MEMBERSHIP") {
          toast.error("One or more products already belong to 3 collections.");
          setSubmitting(false);
          return;
        }
        if (typeof message === "string" && message.length) {
          toast.error(message);
          setSubmitting(false);
          return;
        }
      }
      toast.error(
        mapCreatorMetadataError(
          error?.response?.data?.message,
          isExistingCollectionEditMode
            ? "Failed to update collection."
            : action === "publish"
              ? "Failed to go live with collection."
              : "Failed to save draft.",
        ),
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
      setSubmitAction(null);
    }
  };

  const formatCurrency = (price?: number | null) => {
    if (!price && price !== 0) return "-";
    try {
      return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
      }).format(price);
    } catch {
      return `NGN ${price}`;
    }
  };

  const isLikelyFileId = useCallback((value?: string | null) =>
    Boolean(value) &&
    !value!.includes("://") &&
    !value!.startsWith("http") &&
    !value!.startsWith("/") &&
    !value!.includes("/"), []);

  const resolveImageCandidate = useCallback((value?: string | null) => {
    if (typeof value !== "string") {
      return { src: null as string | null, fileId: null as string | null };
    }
    const normalized = value.trim();
    if (!normalized) {
      return { src: null as string | null, fileId: null as string | null };
    }
    if (isLikelyFileId(normalized)) {
      return { src: null as string | null, fileId: normalized };
    }
    return { src: normalized, fileId: null as string | null };
  }, [isLikelyFileId]);

  const getProductImage = (product: StoreProduct) => {
    const cover =
      typeof (product as any)?.coverImage === "string"
        ? ((product as any).coverImage as string)
        : typeof (product as any)?.coverUrl === "string"
          ? ((product as any).coverUrl as string)
          : null;
    if (cover) return cover;
    if (product.thumbnail) return product.thumbnail;
    if (Array.isArray(product.images)) {
      const img = product.images.find(Boolean);
      if (img) return img;
    }
    return undefined;
  };

  const getProductImageSource = (product: StoreProduct) => {
    const media = (product as any)?.media as
      | Array<{ id?: string; url?: string; type?: string; isPrimary?: boolean }>
      | undefined;
    const primaryMedia = media?.find((m) => m.isPrimary) ?? media?.[0];
    const fallbackImage = getProductImage(product);
    const resolvedImage = resolveImageCandidate(
      primaryMedia?.url ?? fallbackImage ?? null,
    );

    const mediaIds = Array.isArray((product as any)?.mediaIds)
      ? ((product as any).mediaIds as string[])
      : [];

    const primaryId =
      typeof primaryMedia?.id === "string" && isLikelyFileId(primaryMedia.id)
        ? primaryMedia.id
        : null;
    const fallbackId = mediaIds.find((id) => isLikelyFileId(id)) ?? null;
    const resolvedFileId = primaryId ?? fallbackId ?? null;

    if (resolvedImage.src) {
      return {
        src: resolvedImage.src,
        fileId: null,
      };
    }

    return {
      src: null,
      fileId: resolvedImage.fileId ?? resolvedFileId,
    };
  };

  const getProductPreviewSources = useCallback((product: StoreProduct) => {
    const media = (product as any)?.media as
      | Array<{ id?: string; url?: string; isPrimary?: boolean }>
      | undefined;
    const mediaIds = Array.isArray((product as any)?.mediaIds)
      ? ((product as any).mediaIds as string[])
      : [];
    const cover =
      typeof (product as any)?.coverImage === "string"
        ? ((product as any).coverImage as string)
        : typeof (product as any)?.coverUrl === "string"
          ? ((product as any).coverUrl as string)
          : null;
    const imageValues = [
      cover,
      product.thumbnail,
      ...(Array.isArray(product.images) ? product.images : []),
    ].filter(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    );

    const entries: Array<{
      src: string | null;
      fileId: string | null;
      key: string;
    }> = [];
    const seen = new Set<string>();
    const pushEntry = (
      src: string | null,
      fileId: string | null,
      keyPrefix: string,
    ) => {
      if (!src && !fileId) return;
      const dedupeKey = `${src ?? ""}|${fileId ?? ""}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      entries.push({ src, fileId, key: `${keyPrefix}-${dedupeKey}` });
    };

    const orderedMedia = Array.isArray(media)
      ? [...media].sort(
          (a, b) =>
            Number(Boolean(b?.isPrimary)) - Number(Boolean(a?.isPrimary)),
        )
      : [];

    orderedMedia.forEach((item, index) => {
      const rawUrl = typeof item?.url === "string" ? item.url : null;
      const mediaId =
        typeof item?.id === "string" && isLikelyFileId(item.id)
          ? item.id
          : null;
      if (rawUrl) {
        const resolved = resolveImageCandidate(rawUrl);
        pushEntry(
          resolved.src,
          resolved.src ? null : (resolved.fileId ?? mediaId),
          `media-${index}`,
        );
        return;
      }
      pushEntry(null, mediaId, `media-${index}`);
    });

    if (entries.length === 0) {
      imageValues.forEach((value, index) => {
        const resolved = resolveImageCandidate(value);
        pushEntry(
          resolved.src,
          resolved.fileId,
          `fallback-${index}`,
        );
      });

      mediaIds.forEach((id, index) => {
        if (!isLikelyFileId(id)) return;
        pushEntry(null, id, `media-id-${index}`);
      });
    }

    return entries;
  }, [isLikelyFileId, resolveImageCandidate]);

  const previewImages = useMemo(
    () => (previewProduct ? getProductPreviewSources(previewProduct) : []),
    [getProductPreviewSources, previewProduct],
  );

  useEffect(() => {
    setPreviewImageIndex(0);
  }, [previewProduct?.id]);

  useEffect(() => {
    if (previewImageIndex < previewImages.length) return;
    setPreviewImageIndex(0);
  }, [previewImageIndex, previewImages.length]);

  const activePreviewImage = previewImages[previewImageIndex] ?? null;

  const renderProductSelectionCard = (
    product: StoreProduct,
    options?: {
      showLinkedBadge?: boolean;
      showSessionBadge?: boolean;
    },
  ) => {
    const image = getProductImageSource(product);
    const selected = selectedProductIds.includes(product.id);
    const isPrimary = primaryProductId === product.id;
    const isSession = sessionFlowProductIds.includes(product.id);
    const isLinked = existingLinkedProductIds.includes(product.id);

    const showLinkedBadge = options?.showLinkedBadge ?? isLinked;
    const showSessionBadge = options?.showSessionBadge ?? isSession;

    const actionButtonBase =
      "inline-flex min-h-11 w-full items-center md:min-h-9 justify-center gap-1.5 rounded-lg px-1.5 text-[11px] font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
    const linkedContext = showSessionBadge && isSession ? "New product" : showLinkedBadge ? "Already in collection" : null;

    return (
      <article
        key={product.id}
        className="grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)] overflow-hidden rounded-xl bg-[var(--surface-card)] md:grid-cols-1 shadow-[0_2px_7px_rgba(15,23,42,0.06)] transition-shadow hover:shadow-[0_3px_10px_rgba(15,23,42,0.10)] dark:shadow-[0_2px_7px_rgba(0,0,0,0.20)] dark:hover:shadow-[0_3px_10px_rgba(0,0,0,0.30)] motion-reduce:transition-none"
      >
        <div className="relative min-h-16 w-full overflow-hidden bg-theme-muted md:aspect-[7/4]">
          {selected && (
            <span className="absolute left-1 top-1 z-10 inline-flex items-center gap-1 rounded-full bg-[color:var(--text-primary)] text-[color:var(--surface-primary)] px-2 py-0.5 text-[10px] font-semibold">
              <Check size={11} aria-hidden="true" /> Selected
            </span>
          )}
          {linkedContext && (
            <span className="absolute bottom-1.5 left-1 right-1 z-10 break-words rounded-md bg-black/75 px-2 py-0.5 text-[9px] font-medium text-white">
              {linkedContext}
            </span>
          )}
          {image.src || image.fileId ? (
            <ImageWithFallback
              src={image.src}
              fileId={image.fileId}
              alt={product.name}
              fit="cover"
              className="h-full w-full object-cover"
              containerClassName="h-full w-full"
              rounded="none"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-theme-secondary">
              <Shirt size={26} aria-label="No product image" role="img" />
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-1 p-2">
          <div className="min-w-0">
            <p className="break-words text-xs font-semibold text-theme" title={product.name}>
              {product.name}
            </p>
            <div className="mt-1 flex min-w-0 items-center justify-between gap-1 flex-wrap text-[10px] tabular-nums">
              <p className="break-words font-bold aru-price-current" title={formatCurrency(product.price)}>
                {formatCurrency(product.price)}
              </p>
              <p className="shrink-0 text-theme-secondary">
                Stock: {typeof product.totalStock === "number" ? product.totalStock : "-"}
              </p>
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => toggleProduct(product.id)}
              aria-label={`Select ${product.name}`}
              aria-pressed={selected}
              className={`${actionButtonBase} ${
                selected ? "bg-[color:var(--text-primary)] text-[color:var(--surface-primary)] hover:opacity-80" : "surface-control surface-interactive-hover"
              }`}
            >
              {selected && <Check size={13} aria-hidden="true" />}
              {selected ? "Selected" : "Select"}
            </button>
            <button
              type="button"
              onClick={() => handleSetPrimary(product.id)}
              aria-label={`Set ${product.name} as primary`}
              aria-pressed={isPrimary}
              disabled={!selected || !readySelectedProductIds.includes(product.id)}
              className={`${actionButtonBase} ${
                isPrimary ? "bg-calm-tint text-calm-text" : "surface-control surface-interactive-hover text-theme"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Star size={12} aria-hidden="true" />
              {isPrimary ? "Primary" : "Set Primary"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 pt-1">
            <button
              type="button"
              onClick={() => {
                setPreviewImageIndex(0);
                setPreviewProduct(product);
              }}
              aria-label={`View ${product.name}`}
              className={`${actionButtonBase} surface-interactive-hover text-theme-secondary`}
            >
              <Eye size={12} aria-hidden="true" /> View
            </button>
            <button
              type="button"
              onClick={() => void openCollectionProductEditor(product.id)}
              aria-label={`Edit ${product.name}`}
              disabled={openingProductEditor}
              className={`${actionButtonBase} surface-interactive-hover text-theme-secondary disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <Pencil size={11} aria-hidden="true" /> Edit
            </button>
          </div>
        </div>
      </article>
    );
  };

  if (prefillCollectionId && (collectionLoadError || !existingCollectionStatus)) {
    return (
      <div className="space-y-4">
        <StudioCollectionBack iconOnly onClick={() => void navigateAway(STUDIO_COLLECTIONS_URL)} />
        <div className="surface-card rounded-xl border border-theme p-5 text-sm" role={collectionLoadError ? "alert" : "status"}>
          {collectionLoadError ?? "Loading collection…"}
          {collectionLoadError && (
            <button type="button" onClick={() => setCollectionLoadAttempt((previous) => previous + 1)}
              className="ml-3 font-semibold text-calm-text">
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`min-w-0 space-y-2 [overflow-wrap:anywhere] sm:space-y-3 ${isEmbeddedMobile ? "" : "pb-14 lg:pb-0"}`}>
      <header aria-label="Collection editor" className="sticky top-0 z-30 border-b border-theme bg-[color:var(--surface-primary)]">
        <div className="flex min-h-14 min-w-0 items-center gap-2">
          <button type="button" onClick={() => void navigateAway(STUDIO_COLLECTIONS_URL)}
            aria-label="Back to collections" className="grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2">
            <span aria-hidden="true">👈</span>
          </button>
          <div className="shrink-0" aria-hidden="true"><BrandWordmark logoSize={23} /></div>
          <h1 className="min-w-0 flex-1 text-base font-bold leading-tight text-theme sm:text-lg">
            {isDraftCollectionEditMode ? "Edit Collection Draft" : isExistingCollectionEditMode ? "Edit Collection" : "Create Collection"}
          </h1>
          {creationMode === "existing" && (
            <button type="button" aria-label="Search collection products" aria-expanded={showProductSearch}
              aria-controls="collection-product-search" onClick={() => setShowProductSearch((open) => !open)}
              className={`grid size-11 shrink-0 place-items-center rounded-lg text-theme hover:bg-calm-tint focus-visible:outline focus-visible:outline-2 ${mobileStep === "details" ? "hidden lg:grid" : ""}`}>
              <Search size={19} aria-hidden="true" />
            </button>
          )}
        </div>
        {creationMode === "existing" && showProductSearch && (
          <div id="collection-product-search" className={`pb-2 ${mobileStep === "details" ? "hidden lg:block" : ""}`}>
            <SearchField placeholder="Search products..." value={search} onChange={setSearch} showFilter={false} collapsible={false} className="!max-w-none" />
          </div>
        )}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-theme-secondary">
        <span aria-label="Publication status">{effectiveEditorStatus}</span>
        <span role="status" className="rounded-full bg-calm-tint px-2 py-1 font-semibold tabular-nums text-calm-text">Selected {selectedProductIds.length}/{MAX_PRODUCTS}</span>
      </div>

      <div className="flex items-center gap-1.5 lg:hidden">
        {(['products', 'details'] as const).map((step, index) => {
          const active = mobileStep === step;
          return (
            <button
              key={step}
              type="button"
              onClick={() => setMobileStep(step)}
              aria-current={active ? 'step' : undefined}
              className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border px-2 py-1 text-left transition ${
                active
                  ? 'aru-selected-card border-gray-300 dark:border-white/20'
                  : 'border-theme text-theme-secondary'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  active ? 'bg-[color:var(--text-primary)] text-[color:var(--surface-primary)]' : 'bg-gray-200 text-gray-600 dark:bg-white/10 dark:text-gray-300'
                }`}
              >
                {index + 1}
              </span>
              <span className="text-xs font-semibold">
                {step === 'products' ? 'Products' : 'Details'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
        <section
          className={`min-w-0 space-y-2 lg:col-span-2 lg:space-y-3 ${
            mobileStep === 'products' ? '' : 'hidden lg:block'
          }`}
        >
          <div role="group" aria-label="Build collection with" className="grid min-w-0 grid-cols-2 gap-1.5">
            {(["existing", "new"] as const).map((mode) => (
              <button key={mode} type="button" onClick={() => setCreationMode(mode)} aria-pressed={creationMode === mode}
                className={`min-h-11 min-w-0 rounded-xl px-2 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 ${creationMode === mode
                  ? "aru-selected"
                  : "surface-control surface-interactive-hover text-theme-secondary"}`}>
                {creationMode === mode && <span aria-hidden="true">✓ </span>}{mode === "existing" ? "Existing products" : "Create new product"}
              </button>
            ))}
          </div>

          <div className="min-w-0">
            {isExistingCollectionEditMode &&
              existingLinkedProductIds.length > 0 && (
                <div className="mb-2 rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-3 py-2 text-xs font-medium text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-300">
                  {existingLinkedProductIds.length} product(s) are already
                  linked to this collection. They are pinned first and marked
                  below.
                </div>
              )}
            {(hasPendingSelectedProducts || (readySelectedProductIds.length > 0 && !hasPrimarySelection)) && (
              <p role="status" className="mb-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
                <Info size={14} className="shrink-0" aria-hidden="true" />
                {hasPendingSelectedProducts ? "Wait until the selected products are ready to save." : "Choose a primary product."}
              </p>
            )}

            {creationMode === "new" && (
              <div className="surface-subtle rounded-xl border border-dashed p-2">
                <p className="text-sm text-theme-secondary">
                  Products created here go directly into this collection.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openCollectionProductEditor()}
                    disabled={openingProductEditor}
                    className="min-h-11 rounded-lg bg-purple-600 px-3 py-1 text-xs font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {openingProductEditor ? "Opening product editor..." : "Create a Product"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toast.info("Bulk upload is coming soon.");
                    }}
                    className="surface-control surface-interactive-hover rounded-lg border px-4 py-2 text-xs font-semibold"
                  >
                    Bulk Upload (Soon)
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadProducts({ forceRefresh: true })}
                    className="surface-control surface-interactive-hover rounded-lg border px-4 py-2 text-xs font-semibold"
                  >
                    Refresh Products
                  </button>
                </div>
              </div>
            )}

            {creationMode === "existing" && (
              <>
                {productsLoading ? (
                  <div className="py-3 text-sm text-gray-500">
                    Loading products...
                  </div>
                ) : productsError ? (
                  <div className="py-3 text-sm text-red-500">
                    {productsError}
                  </div>
                ) : visibleProducts.length === 0 ? (
                  <div className="py-3 text-sm text-gray-500">
                    No products found.
                  </div>
                ) : (
                  <div className="mt-2 grid max-h-[min(50dvh,38rem)] grid-cols-1 items-start gap-2 overflow-y-auto overscroll-y-contain p-0.5 md:grid-cols-2 xl:grid-cols-3">
                    {displayedProducts.map((product) =>
                      renderProductSelectionCard(product),
                    )}
                  </div>
                )}
              </>
            )}

            {creationMode === "new" && (
              <>
                {sessionProducts.length === 0 &&
                queuedSessionProductsVisible.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-theme bg-gray-50/60 p-3 dark:bg-white/5 text-sm text-theme-secondary">
                    No new products added yet. Use "Create a Product" to add
                    items to this collection.
                  </div>
                ) : (
                  <div className="mt-2 grid max-h-[min(50dvh,38rem)] grid-cols-1 items-start gap-2 overflow-y-auto overscroll-y-contain p-0.5 md:grid-cols-2 xl:grid-cols-3">
                    {sessionProducts.map((product) =>
                      renderProductSelectionCard(product, {
                        showLinkedBadge: false,
                        showSessionBadge: true,
                      }),
                    )}
                    {queuedSessionProductsVisible.map((queuedItem) => (
                      <div
                        key={queuedItem.tempId}
                        className="rounded-xl border border-sky-200/70 dark:border-sky-400/30 bg-sky-50/70 dark:bg-sky-500/10 p-3 text-xs"
                      >
                        <p className="font-semibold text-sky-700 dark:text-sky-300">
                          {queuedItem.name || "New Product"}
                        </p>
                        <p className="mt-1 text-sky-600/90 dark:text-sky-200/90 capitalize">
                          {queuedItem.status === "uploading"
                            ? "Uploading media..."
                            : queuedItem.status === "processing"
                              ? "Processing draft..."
                              : queuedItem.status === "failed"
                                ? "Failed to add"
                                : "Ready"}
                        </p>
                        {queuedItem.error && (
                          <p className="mt-2 text-[11px] text-red-600 dark:text-red-300">
                            {queuedItem.error}
                          </p>
                        )}
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={() => toggleProduct(queuedItem.tempId)}
                            className="text-[11px] font-semibold text-calm-text hover:text-link"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

        </section>

        <section
          className={`min-w-0 space-y-2 self-start lg:sticky lg:top-16 ${
            mobileStep === 'details' ? '' : 'hidden lg:block'
          }`}
        >
          <div className="relative overflow-hidden rounded-2xl border border-theme dark:border-white/10 bg-white/90 p-2.5 space-y-2 dark:bg-white/5 sm:p-4">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400" />
            <h2 className="text-lg font-semibold text-theme relative">
              Collection Details
            </h2>

            <div className="rounded-xl border border-gray-200/70 dark:border-white/10 bg-white/40 dark:bg-white/[0.02] p-3 sm:p-4">
              <div className="space-y-2">
                <div className="space-y-2">
                  <div>
                    <div className="mb-1 flex items-center text-xs font-semibold text-theme-secondary">
                      <label htmlFor="collection-editor-title">Title</label>
                      <InfoTooltip text="The name of your store collection (e.g., 'Holiday Drop', 'Summer Capsule')." />
                    </div>
                    <input
                      type="text"
                      id="collection-editor-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Holiday Drop"
                      className="w-full rounded-lg border border-theme bg-white/80 dark:bg-white/5 px-3 py-2 text-sm text-theme"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center text-xs font-semibold text-theme-secondary">
                      <label htmlFor="collection-editor-description">Description</label>
                      <InfoTooltip text="A brief summary of this collection's theme, season, or purpose." />
                    </div>
                    <textarea
                      rows={2}
                      id="collection-editor-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short description"
                      className="w-full rounded-lg border border-theme bg-white/80 dark:bg-white/5 px-3 py-2 text-sm text-theme"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-theme-secondary mb-1 flex items-center">
                        What is it?
                        <InfoTooltip text="Choose the garment family this collection is built around." />
                      </label>
                      <Select
                        value={categoryId}
                        onChange={(e) => {
                          setHasManualCategoryEdit(true);
                          setCategoryId(e.target.value);
                        }}
                        disabled={loadingCategories || categories.length === 0}
                        variant="default"
                      >
                        {loadingCategories && (
                          <option>Loading categories...</option>
                        )}
                        {!loadingCategories && categories.length === 0 && (
                          <option>No categories available</option>
                        )}
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-theme-secondary mb-1 flex items-center">
                        Garment type
                        <InfoTooltip text="Choose the specific garment type within the selected family." />
                      </label>
                      <Select
                        value={categoryTypeId}
                        onChange={(e) => {
                          setHasManualSubCategoryEdit(true);
                          setCategoryTypeId(e.target.value);
                        }}
                        disabled={
                          loadingCategories || categoryTypeOptions.length === 0
                        }
                        variant="default"
                      >
                        {loadingCategories && (
                          <option>Loading sub-categories...</option>
                        )}
                        {!loadingCategories &&
                          categoryTypeOptions.length === 0 && (
                            <option>No sub-categories available</option>
                          )}
                        {categoryTypeOptions.map((categoryType) => (
                          <option key={categoryType.id} value={categoryType.id}>
                            {categoryType.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div>
                    <FilterSelector
                      value={filterSelection}
                      onChange={handleFilterSelectionChange}
                      entityType="COLLECTION"
                      onTagSuggestions={setTagSuggestions}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-theme-secondary mb-1 flex items-center">
                        Who can see this?
                        <InfoTooltip text={CREATOR_METADATA_HELP.visibility} />
                      </label>
                      <Select
                        value={visibility}
                        onChange={(e) =>
                          setVisibility(e.target.value as CollectionVisibility)
                        }
                        variant="default"
                      >
                        <option value="PUBLIC">Public</option>
                        <option value="PRIVATE">Private</option>
                      </Select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-theme-secondary mb-1 flex items-center">
                        Who is it for?
                        <InfoTooltip text={CREATOR_METADATA_HELP.audience} />
                      </label>
                      <Select
                        value={type}
                        onChange={(e) => {
                          setHasManualAudienceEdit(true);
                          setType(e.target.value as CollectionType);
                        }}
                        variant="default"
                      >
                        {CREATOR_AUDIENCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-theme-secondary mb-1.5 flex items-center">
                      Hashtags
                      <InfoTooltip text={CREATOR_METADATA_HELP.hashtags} />
                    </label>
                    {tagSuggestions.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[10px] text-theme-secondary mb-1">
                          Suggested tags from filters:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {tagSuggestions
                            .filter((t) => !tags.includes(t))
                            .slice(0, 12)
                            .map((suggestion) => (
                              <button
                                key={suggestion}
                                type="button"
                                onClick={() => {
                                  if (
                                    tags.length < MAX_TAGS &&
                                    !tags.includes(suggestion)
                                  ) {
                                    // Suggested tags are explicit owner choices too.
                                    setHasManualTagEdits(true);
                                    setTags((prev) =>
                                      prev.length < MAX_TAGS && !prev.includes(suggestion)
                                        ? [...prev, suggestion] : prev,
                                    );
                                  }
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-medium bg-purple-50 dark:bg-purple-500/10
                            text-purple-600 dark:text-purple-300 border border-theme
                            hover:bg-purple-100 dark:hover:bg-purple-500/20 transition-colors"
                              >
                                + {normalizeHashtagLabel(suggestion)}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                    <div className="surface-card/60 border border-theme-strong rounded-xl px-3 py-2 min-h-[46px] flex items-center gap-2 shadow-sm">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={handleTagKeyDown}
                        placeholder="Add hashtag..."
                        className="bg-transparent border-none outline-none text-sm text-theme placeholder-gray-400 dark:placeholder-gray-500 w-24 flex-1 p-0 focus:ring-0"
                      />
                      <button
                        type="button"
                        onClick={handleAddTag}
                        className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-500 transition"
                      >
                        Add
                      </button>
                    </div>
                    {normalizedTags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {normalizedTags.map((tag, index) => (
                          <Tag
                            key={tag}
                            label={normalizeHashtagLabel(tag)}
                            color={getTagColor(tag, index)}
                            size="xs"
                            rightIcon={
                              <X
                                className="w-3 h-3 cursor-pointer"
                                onClick={() => handleRemoveTag(tag)}
                              />
                            }
                            className="gap-1"
                          />
                        ))}
                      </div>
                    )}
                    <p className="mt-1 text-[11px] text-gray-500">
                      {normalizedTags.length}/{MAX_TAGS} hashtags. Press Enter or
                      click Add.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-theme bg-white/80 p-2.5 dark:bg-white/5 sm:p-4">
            <h3 className="mb-1 text-sm font-semibold text-theme">
              Selected Products
            </h3>
            {readySelectedProductIds.length > 0 && !hasPrimarySelection && (
              <p className="mb-3 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Primary product is required.
              </p>
            )}
            {hasPendingSelectedProducts && (
              <p className="mb-3 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                Waiting for queued products to finish before collection can be saved.
              </p>
            )}
            {collectionProducts.length === 0 ? (
              <p className="text-xs text-gray-500">No products selected yet.</p>
            ) : (
              <div className="space-y-2">
                <div className="space-y-2">
                  {collectionProducts.map((entry) => {
                    const product = entry.product;
                    const displayName =
                      product?.name || entry.queueItem?.name || "New Product";
                    const publicationBlocker = entry.status === 'ready' ? collectionProductBlocker(product) : null;
                    const isPrimary = product ? primaryProductId === product.id : false;
                    const canSetPrimary = Boolean(product && entry.status === "ready");
                    const canEdit = Boolean(product?.id);
                    const statusLabel =
                      entry.status === "uploading"
                        ? "Uploading"
                        : entry.status === "processing"
                          ? "Processing"
                          : entry.status === "failed"
                            ? "Failed"
                            : "Ready";
                    return (
                      <div
                        key={entry.id}
                        className="grid min-w-0 gap-1 border-b border-theme pb-1 last:border-0 text-xs text-theme-secondary"
                      >
                        <span className="flex min-w-0 flex-wrap items-center gap-1 break-words">
                          {displayName}
                          {isPrimary && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                              Primary
                            </span>
                          )}
                          {publicationBlocker && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                              {publicationBlocker}
                            </span>
                          )}
                          {entry.status !== "ready" && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                entry.status === "failed"
                                  ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                                  : "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                              }`}
                            >
                              {statusLabel}
                            </span>
                          )}
                        </span>
                        <div className="grid min-w-0 grid-cols-3 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (product?.id) {
                                handleSetPrimary(product.id);
                              }
                            }}
                            disabled={!canSetPrimary}
                            aria-pressed={isPrimary}
                            className="min-h-11 px-1 text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isPrimary ? "Primary" : "Set Primary"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (product?.id) {
                                void openCollectionProductEditor(product.id);
                              }
                            }}
                            disabled={openingProductEditor || !canEdit}
                            className="min-h-11 px-1 text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleProduct(entry.id)}
                            className="min-h-11 px-1 text-calm-text hover:text-link"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* What pressing the primary action will actually do. Without it, an owner
          in a change-request cycle has no confirmation that resubmitting sends
          the collection back to review rather than publishing it outright. */}
      {publishBlockedByProducts && (
        <div className="space-y-1 text-xs text-theme-secondary" role="status">
          <p>{selectedProductIds.length === 0 ? 'Select at least one published product before going live.' : 'Publish or remove these products before the collection can go live:'}</p>
          {collectionBlockers.length > 0 && (
            <ul className="list-disc pl-4">
              {collectionBlockers.map(({ id, name, reason }) => <li key={id}>{name}: {reason}</li>)}
            </ul>
          )}
        </div>
      )}
      {collectionReviewHint && (
        <p className="pt-2 text-xs text-theme-secondary">{collectionReviewHint}</p>
      )}
      <footer aria-label="Collection editor actions" style={keyboardInset > 0 ? { bottom: keyboardInset } : undefined}
        className={`studio-form-actions z-40 min-w-0 pt-2 pb-1.5 ${isEmbeddedMobile ? "sticky bottom-0" : "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] sm:inset-x-4 lg:sticky lg:inset-x-auto lg:bottom-0"}`}>
        {mobileStep === "products" && (
          <button type="button" onClick={() => setMobileStep("details")}
            className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-[color:var(--wiez-action-brand)] px-3 text-xs font-semibold text-white lg:hidden">
            Next: Collection details <span aria-hidden="true">→</span>
          </button>
        )}
        <div className={`min-w-0 flex-wrap items-center justify-end gap-1.5 ${mobileStep === "products" ? "hidden lg:flex" : "flex"}`}>
        <button type="button" onClick={() => mobileStep === "details" ? setMobileStep("products") : void navigateAway(STUDIO_COLLECTIONS_URL)}
          aria-label="Back" className="min-h-11 min-w-11 rounded-lg px-2 text-xl font-semibold text-theme focus-visible:outline focus-visible:outline-2 lg:hidden"><span aria-hidden="true">👈</span></button>
        {/*
          Only a PUBLISHED collection collapses to a single "Save changes".
          A collection answering a change request keeps the full set — park it
          as a draft, or resubmit — because that is the point at which the owner
          most needs both, and the single-button bar is what stranded them.
        */}
        {isExistingCollectionEditMode && !collectionNeedsResubmission && !publishBlockedByProducts ? (
          <button
            type="button"
            onClick={() => handleSubmit("publish")}
            disabled={submitting || hasPendingSelectedProducts || publishBlockedByProducts}
            className="min-h-11 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg shadow-black/20 disabled:opacity-60 inline-flex items-center gap-2"
          >
            {submitting && (
              <MuseLoader size={14} />
            )}
            {submitting ? "Saving…" : "Save changes"}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleSubmit("draft")}
              disabled={submitting || hasPendingSelectedProducts}
              className="min-h-11 rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-60 inline-flex items-center gap-2 dark:bg-white/10 dark:text-gray-300"
            >
              {submitting && submitAction === "draft" && (
                <MuseLoader size={14} />
              )}
              {submitting && submitAction === "draft"
                ? "Saving..."
                : "Save Draft"}
            </button>
            <button
              type="button"
              onClick={() => handleSubmit("publish")}
              disabled={submitting || hasPendingSelectedProducts || publishBlockedByProducts}
              className="rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-black/20 disabled:opacity-60 inline-flex items-center gap-2"
            >
              {submitting && submitAction === "publish" && (
                <MuseLoader size={14} />
              )}
              {submitting && submitAction === "publish"
                ? primaryActionPendingLabel(collectionReviewStatus)
                : primaryActionLabel({
                    status: collectionReviewStatus,
                    isEditMode: Boolean(prefillCollectionId),
                    entity: "collection",
                  })}
            </button>
          </>
        )}
        </div>
      </footer>

      {previewProduct && (
        <OverlayPortal>
          <div className="fixed inset-0 z-layer-modal flex items-center justify-center px-4 animate-in fade-in duration-200">
            <button
              type="button"
              className="absolute inset-0 bg-gradient-to-br from-neutral-900/60 via-black/70 to-pink-900/60 backdrop-blur-md transition-opacity duration-200"
              onClick={() => setPreviewProduct(null)}
              aria-label="Close product preview"
            />
            <div className="relative w-full max-w-3xl rounded-3xl border border-white/20 bg-gradient-to-br from-white/95 via-white/90 to-neutral-50/90 dark:from-zinc-900/95 dark:via-zinc-900/90 shadow-2xl shadow-black/20 overflow-hidden backdrop-blur-xl animate-in zoom-in-95 slide-in-from-bottom-4 duration-300 ease-out">
              {/* Decorative gradient orbs */}
              <div className="absolute -top-20 -right-20 h-40 w-40 rounded-full bg-gradient-to-br from-neutral-400/30 via-neutral-400/20 to-transparent blur-3xl" />
              <div className="absolute -bottom-20 -left-20 h-40 w-40 rounded-full bg-gradient-to-tr from-pink-400/30 via-neutral-400/20 to-transparent blur-3xl" />

              {/* Header with gradient accent */}
              <div className="relative">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500" />
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-200/50 dark:border-white/10">
                  <div>
                    <div className="text-base font-bold bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 bg-clip-text text-transparent">
                      Product Details
                    </div>
                    <div className="text-xs text-theme-secondary mt-0.5">
                      {previewProduct.name}
                    </div>
                    {previewImages.length > 0 && (
                      <div className="text-[11px] text-theme-secondary mt-0.5">
                        {previewImages.length} image
                        {previewImages.length === 1 ? "" : "s"}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewProduct(null)}
                    className="rounded-full bg-gradient-to-r from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 px-4 py-2 text-xs font-semibold text-theme-secondary hover:from-neutral-100 hover:to-pink-100 dark:hover:to-pink-800 hover:text-link dark:hover:text-white transition-all duration-200 active:scale-95"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="relative grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
                {/* Image Container with enhanced styling */}
                <div className="rounded-2xl bg-gradient-to-br from-gray-100/80 via-white to-neutral-50/50 dark:from-white/10 dark:via-white/5 dark:to-neutral-900/20 p-4 border border-gray-200/50 dark:border-white/10 shadow-inner">
                  <div className="flex items-center justify-center min-h-[260px]">
                    {activePreviewImage ? (
                      <ImageWithFallback
                        src={activePreviewImage.src}
                        fileId={activePreviewImage.fileId}
                        alt={previewProduct.name}
                        fit="contain"
                        className="max-h-[360px] w-auto rounded-xl shadow-lg"
                        containerClassName="w-full flex justify-center"
                        rounded="xl"
                      />
                    ) : (
                      <div className="text-sm text-gray-400">No image</div>
                    )}
                  </div>
                  {previewImages.length > 1 && (
                    <div className="mt-4 grid grid-cols-5 gap-2">
                      {previewImages.map((image, index) => {
                        const isActive = previewImageIndex === index;
                        return (
                          <button
                            key={image.key}
                            type="button"
                            onClick={() => setPreviewImageIndex(index)}
                            className={`h-14 rounded-lg border-2 overflow-hidden transition-all ${
                              isActive
                                ? "border-gray-400 shadow-sm"
                                : "border-gray-200/80 dark:border-white/10"
                            }`}
                          >
                            <ImageWithFallback
                              src={image.src}
                              fileId={image.fileId}
                              alt={`${previewProduct.name} ${index + 1}`}
                              fit="cover"
                              className="h-full w-full object-cover"
                              containerClassName="h-full w-full"
                              rounded="none"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Details Section */}
                <div className="space-y-5">
                  <div>
                    <div className="text-2xl font-bold bg-gradient-to-r from-gray-900 via-purple-800 to-gray-900 dark:from-white dark:via-neutral-200 dark:to-white bg-clip-text text-transparent">
                      {previewProduct.name}
                    </div>
                    <div className="text-lg font-bold aru-price-current mt-1">
                      {formatCurrency(previewProduct.price)}
                    </div>
                  </div>
                  {previewProduct.description ? (
                    <p className="text-sm text-theme-secondary leading-relaxed bg-white/50 dark:bg-white/5 rounded-xl p-3 border border-gray-200/50 dark:border-white/10">
                      {previewProduct.description}
                    </p>
                  ) : null}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-900/30 dark:to-blue-900/30 border border-indigo-200/50 dark:border-indigo-500/20 px-4 py-3 shadow-sm">
                      <div className="text-[10px] uppercase tracking-wider text-indigo-500 dark:text-indigo-400 font-semibold">
                        Stock
                      </div>
                      <div className="font-bold text-indigo-900 dark:text-indigo-100 text-base mt-0.5">
                        {previewProduct.totalStock ?? "-"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-green-50 dark:from-emerald-900/30 dark:to-green-900/30 border border-emerald-200/50 dark:border-emerald-500/20 px-4 py-3 shadow-sm">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-500 dark:text-emerald-400 font-semibold">
                        Status
                      </div>
                      <div
                        className={`font-bold text-base mt-0.5 ${previewProduct.isActive ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300"}`}
                      >
                        {previewProduct.isActive ? "Active" : "Draft"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-neutral-50 to-neutral-50 dark:from-neutral-900/30 dark:to-neutral-900/30 border border-gray-200/50 dark:border-white/10 px-4 py-3 shadow-sm">
                      <div className="text-[10px] uppercase tracking-wider text-calm-text font-semibold">
                        Sizes
                      </div>
                      <div className="font-bold text-calm-text text-base mt-0.5">
                        {previewProduct.sizes?.length
                          ? previewProduct.sizes.join(", ")
                          : "-"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-br from-pink-50 to-rose-50 dark:from-pink-900/30 dark:to-rose-900/30 border border-pink-200/50 dark:border-pink-500/20 px-4 py-3 shadow-sm">
                      <div className="text-[10px] uppercase tracking-wider text-pink-500 dark:text-pink-400 font-semibold">
                        Colors
                      </div>
                      <div className="font-bold text-pink-900 dark:text-pink-100 text-base mt-0.5">
                        {previewProduct.colors?.length
                          ? previewProduct.colors.join(", ")
                          : "-"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};

export default function StoreCollectionCreateRoute() {
  const [searchParams] = useSearchParams();
  const freshStart = searchParams.get("fresh") === "1";
  const routeSessionId = searchParams.get("collectionId");
  const user = useSelector((state: RootState) => state.user.profile);
  const workspaceKey = user?.id ? JSON.stringify([user.id, user.activeBrandId ?? null]) : null;
  const identity = JSON.stringify([workspaceKey, routeSessionId, freshStart]);
  const route = useRef({ identity, workspaceKey, routeSessionId, freshStart, key: 0, expectedId: null as string | null });
  route.current = nextCollectionEditorIdentity(route.current, workspaceKey, routeSessionId, freshStart);
  const authorizeSessionSync = useCallback((id: string) => {
    if (route.current.routeSessionId === null) route.current.expectedId = id;
  }, []);
  return <StoreCollectionCreate key={route.current.key} workspaceKey={workspaceKey} authorizeSessionSync={authorizeSessionSync} />;
}
