import { MoneyField } from '@/components/ui/MoneyInput';
import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle,
  X,

} from "lucide-react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSmartBack } from "@/hooks/useSmartBack";
import { useQueryClient } from "@tanstack/react-query";
import { MuseLoader } from '@/components/loaders/MuseLoader';
import ValidationActionNotice from '@/components/ui/ValidationActionNotice';
import { useSelector } from "react-redux";
import type { RootState } from "@/store";
import { useEmbeddedSurface } from "@/hooks/useEmbeddedSurface";

import { toast } from "sonner";
import MediaRenderer from "@/components/media/MediaRenderer";
import {
  productApi,
  type ProductCreateDto,
  type ProductDto,
  type Category,
  type ProductVariant,
} from "@/api/ProductApi";
import { brandApi } from "@/api/BrandApi";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import UniversalSelect, {
  type UniversalSelectOption,
} from "@/components/forms/UniversalSelect";
import Tag from "@/components/ui/Tag";
import InfoTooltip from "@/components/ui/InfoTooltip";
import { useConfirm } from "@/components/ui/useConfirm";
import { DiscardChangesModal } from "@/components/studio/store/modals";
import { isCustomSizingMode, isRtwSizingMode, normalizeSizingMode, type SizingMode } from '@/types/sizing';
import CustomOrderConfigurationEditor, {
  type CustomOrderConfigurationEditorHandle,
} from '@/components/custom-orders/CustomOrderConfigurationEditor';
import {
  customOrderConfigurationsApi,
  type CustomOrderConfigurationUpsertInput,
} from '@/api/CustomOrderApi';
import {
  buildDraftMediaSlotPayload,
  normalizePrimary,
  reorderItems,
  setPrimary,
  validateMedia,
} from "./mediaUtils";
import { getTagColor } from "@/utils/tagColors";
import {
  needsResubmission,
  normalizeContentReviewStatus,
  primaryActionLabel,
  reviewStateHint,
} from "@/utils/contentReviewActions";
import FilterSelector, {
  type FilterSelection,
} from "@/components/categories/FilterSelector";
import SizingConfigurator from "@/components/sizing/SizingConfigurator";
import { normalizeProductHashtag, normalizeProductHashtags, updateProductHashtags } from "@/utils/productHashtags";
import HashtagPickerModal from "@/components/tags/HashtagPickerModal";
import ReviewFeedbackBanner from "@/components/content-review/ReviewFeedbackBanner";
import { PriceChangePreviewModal } from "@/components/collections/PriceChangePreviewModal";
import {
  getProductPriceChangePreview,
  getStorePolicies,
  type CollectionPriceImpact,
} from "@/api/StoreApi";
import { recordCollectionProductHandoff } from '@/utils/collectionProductProvenance';
import { isProductStockConflict } from '@/features/products/productStockConflict';
import { emitProductStudioSync } from "@/utils/productStudioEvents";
import { toInternalPath } from "@/utils/internalPath";
import { createPublishTask } from "@/utils/publishTracker";
import { runProductPublishJob } from "@/features/products/productPublishJob";
import { productPriceCurrencyPrefix, suggestProductFabricPricing } from "@/features/products/fabricPricingSuggestion";
import { isDefinitiveCollectionCreateRejection, settleCollectionProductSetup } from "@/features/products/collectionCreateRecovery";
import { TourOverlay, type TourStep } from "@/components/ui/TourOverlay";
import { useOneTimeTour } from "@/hooks/useOneTimeTour";
import StudioPageSkeleton from "@/components/studio/StudioPageSkeleton";
import {
  isBrandProfileComplete,
  resolveBrandProfileSetupDestination,
} from "@/utils/storeSetup";
import {
  getCustomOrderLeadTimeMaxDays,
  getStoreProcessingTimeLabel,
} from "@/utils/storeProcessing";
import { preprocessImageFile } from "@/utils/imagePreprocess";
import { WEB_UPLOAD_POLICIES } from "@/utils/uploadValidation";
import { getNormalizedImageFile } from "@/api/UploadApi";
import {
  CREATOR_AUDIENCE_OPTIONS,
  CREATOR_METADATA_HELP,
  type CreatorAudience,
  mapCreatorMetadataError,
  normalizeHashtagLabel,
} from "@/utils/creatorMetadata";
import {
  MEDIA_VIEW_SLOT_OPTIONS,
  getContentStatusLabel,
  getContentStatusTone,
  getMediaViewSlotLabel,
  getMissingRequiredMediaSlots,
  normalizeMediaViewSlot,
  toBackendMediaViewSlot,
  type MediaViewSlot,
} from "@/utils/contentIntegrity";
import { queryKeys } from "@/query/queryKeys";
import { useQuery } from '@tanstack/react-query';
import { creatorCategoriesOptions, EMPTY_CREATOR_CATEGORIES } from '@/query/creatorMetadataQueries';
import useCachedResource from "@/hooks/useCachedResource";
import MediaSlotGrid, {
  type MediaSlotGridItem,
} from "@/components/media/MediaSlotGrid";
import {
  MIN_PRODUCT_VARIANTS,
  PRODUCT_PUBLISH_FIELD_ANCHOR,
  PRODUCT_PUBLISH_FIELD_LABEL,
  PRODUCT_PUBLISH_FIELD_STEP,
  fieldsForStep,
  resolveProductInventoryStock,
  validateProductForPublish,
  type ProductPublishField,
} from "./productPublishValidation";
import { appendProductVariantSizes, assignMissingProductVariantSkus, getProductColorwayError, getProductVariantReadiness, normalizeProductVariantSize, PRODUCT_COLORWAY_LENGTH_ERROR, PRODUCT_VARIANT_SIZE_LABELS } from "./productVariantSize";

const RENDERABLE_MEDIA_SLOTS: MediaViewSlot[] = MEDIA_VIEW_SLOT_OPTIONS.slice(
  0,
  6,
).map((option) => option.value);

function toSkuToken(input: string): string {
  const cleaned = input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-");
  return cleaned.replace(/^-+/, "").replace(/-+$/, "");
}

function brandInitialsFromProfile(profile: any): string {
  const raw = String(
    profile?.brandFullName || profile?.brandName || profile?.username || "",
  ).trim();
  if (!raw) return "BR";
  const parts = raw
    .split(/\s+/)
    .map((p: string) => p.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  const initials = parts.map((p: string) => p[0] ?? "").join("");
  return toSkuToken(initials).slice(0, 4) || "BR";
}

function randomSkuSuffix(length = 5): string {
  let out = "";
  while (out.length < length) {
    out += Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)
      .toString(36)
      .toUpperCase();
  }
  return out.slice(0, length);
}

function buildBaseSku(opts: { brandInitials: string; title?: string }): string {
  const prefix = toSkuToken(opts.brandInitials || "BR");
  const titleToken = opts.title ? toSkuToken(opts.title).replace(/-/g, "") : "";
  const shortTitle = titleToken ? titleToken.slice(0, 4) : "PRD";
  return `${prefix}-${shortTitle}-${randomSkuSuffix(5)}`;
}

let colorGroupIdSeq = 0;
const nextColorGroupId = (): string =>
  `cg_${Date.now().toString(36)}_${(colorGroupIdSeq++).toString(36)}`;

const withColorGroupIds = (variants: ProductVariant[]): ProductVariant[] => {
  const byColor = new Map<string, string>();
  return variants.map((v) => {
    if (v.colorGroupId && v.colorGroupId.trim()) return v;
    const color = (v.color ?? "").trim().toLowerCase();
    if (!color) return { ...v, colorGroupId: nextColorGroupId() };
    let gid = byColor.get(color);
    if (!gid) {
      gid = nextColorGroupId();
      byColor.set(color, gid);
    }
    return { ...v, colorGroupId: gid };
  });
};

const variantMatchesGroup = (
  v: ProductVariant,
  group: { colorGroupId?: string; color: string },
): boolean => {
  if (group.colorGroupId) return v.colorGroupId === group.colorGroupId;
  return (
    (v.color ?? "").trim().toLowerCase() === group.color.trim().toLowerCase()
  );
};

const MAX_PRODUCT_TAGS = 20;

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
  if (Object.keys(directSelection).length > 0) return directSelection;

  const rows = Array.isArray((raw as any).filters)
    ? ((raw as any).filters as any[])
    : [];
  if (rows.length === 0) return {};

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


interface FormState {
  title: string;
  description: string;
  categoryId: string;
  taxonomyCategoryId: string;
  categoryTypeId: string;
  gender: CreatorAudience;
  tags: string[];
  price: number;
  compareAtPrice: number;
  costPerItem: number;
  currency: string;
  sku: string;
  weight: number;
  weightUnit: "kg" | "lb";
  materials: string;
  careInstructions: string;
  returnsEligible: boolean;
  sustainabilityClaim: boolean;
  trackInventory: boolean;
  allowBackorders: boolean;
  stock: number;
  lowStockThreshold: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  isPhysicalProduct: boolean;
  onSale: boolean;
  mediaIds: string[];
  variants: ProductVariant[];
  sizingMode: SizingMode;
  rtwSizeSystem: string;
  customMeasurementKeys: string[];
  customOrderEnabled: boolean;
}

type ProductMediaPreview = {
  id: string;
  url: string;
  isPrimary?: boolean;
  fileUploadId?: string | null;
  viewSlot?: MediaViewSlot | string | null;
};

type TaxonomyCategoryOption = {
  id: string;
  name: string;
  types: { id: string; name: string }[];
};

const EMPTY_STORE_COLLECTIONS: Category[] = [];
const EMPTY_COLLECTION_CATEGORIES: Record<string, string> = {};

type ProductEditorSupportData = {
  categories: Category[];
  collectionCategoryById: Record<string, string>;
};

type ProductEditorPolicyDefaults = {
  processingTime: string;
  customOrderLeadTime: string;
};

const defaultFormState: FormState = {
  title: "",
  description: "",
  categoryId: "",
  taxonomyCategoryId: "",
  categoryTypeId: "",
  gender: "EVERYBODY",
  tags: [],
  price: 0,
  compareAtPrice: 0,
  costPerItem: 0,
  currency: "NGN",
  sku: "",
  weight: 0,
  weightUnit: "kg",
  materials: "",
  careInstructions: "",
  returnsEligible: true,
  sustainabilityClaim: false,
  trackInventory: true,
  allowBackorders: false,
  stock: 0,
  lowStockThreshold: 5,
  status: "ACTIVE",
  isPhysicalProduct: true,
  onSale: false,
  mediaIds: [],
  variants: [],
  sizingMode: "NONE",
  rtwSizeSystem: "ALPHA",
  customMeasurementKeys: [],
  customOrderEnabled: false,
};

const STANDALONE_COLLECTION_VALUE = "__standalone__";


const formatCurrency = (amount: number, currency = "NGN", fractionDigits = 0): string => {
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: Math.max(2, fractionDigits),
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
};

const buildHiddenCustomOrderBasisLabel = (productTitle: string): string => {
  const trimmedTitle = productTitle.trim();
  return `${trimmedTitle || 'Product'} fabric rules`;
};

const createCustomOrderConfigurationWithBasis = async (
  draft: Omit<CustomOrderConfigurationUpsertInput, 'sourceId'>,
  sourceId: string,
  productTitle: string,
) => {
  const payload: Omit<CustomOrderConfigurationUpsertInput, 'sourceId'> = { ...draft };
  const basisId = String(payload.fabricRuleBasisId ?? '').trim();

  if (!basisId) {
    const hiddenBasis = await customOrderConfigurationsApi.createFabricRuleBasis({
      label: buildHiddenCustomOrderBasisLabel(productTitle),
      measurementKeys: payload.requiredMeasurementKeys,
    });
    payload.fabricRuleBasisId = hiddenBasis.id;
  } else if (basisId !== payload.fabricRuleBasisId) {
    payload.fabricRuleBasisId = basisId;
  }

  return customOrderConfigurationsApi.create({
    ...payload,
    sourceId,
  });
};


const EditProduct: React.FC = () => {
  const navigate = useNavigate();
  const smartBack = useSmartBack("/studio/store");
  const { id: productId } = useParams<{ id: string }>();
  const location = useLocation();
  const returnTo = useMemo(
    () => toInternalPath(new URLSearchParams(location.search).get("returnTo")),
    [location.search],
  );
  const returnContext = useMemo(
    () => new URLSearchParams(location.search).get("returnContext"),
    [location.search],
  );
  const collectionContextId = useMemo(
    () => new URLSearchParams(location.search).get("collectionId"),
    [location.search],
  );
  const user = useSelector((state: RootState) => state.user.profile);
  const queryClient = useQueryClient();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === "mobile-app";
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const focused = document.activeElement;
      const textEntry = focused instanceof HTMLElement &&
        focused.matches('input:not([readonly]), textarea:not([readonly]), [contenteditable="true"]');
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setKeyboardInset(textEntry && viewport.scale === 1 && inset > 80 ? Math.round(inset) : 0);
    };
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  const isEditMode = Boolean(productId);
  const isCollectionContext = returnContext === "collection";
  const isShopEditorPath = location.pathname.startsWith("/studio/store/products/") || isCollectionContext;
  const isCollectionFlow = isCollectionContext && !isEditMode;
  const createRecoveryRef = useRef<{ scope: string; productId?: string } | null>(null);
  const createInFlightRef = useRef(false);
  const createScope = JSON.stringify([user?.id, collectionContextId, returnTo]);
  const pageTitle = isCollectionFlow
    ? "Add Product to Collection"
    : isCollectionContext && isEditMode
      ? "Edit Product in Collection"
      : isEditMode
        ? "Edit Product"
        : "Create Product";
  const includeDeleted = useMemo(
    () => new URLSearchParams(location.search).get("includeDeleted") === "true",
    [location.search],
  );
  const catalogVerificationRedirect = useMemo(() => {
    const nextPath = `${location.pathname}${location.search}`;
    return `/profile?verifyEmailPrompt=catalog-create&next=${encodeURIComponent(nextPath)}`;
  }, [location.pathname, location.search]);
  const catalogProfileSetupRedirect = useMemo(() => {
    const nextPath = `${location.pathname}${location.search}`;
    return resolveBrandProfileSetupDestination(nextPath);
  }, [location.pathname, location.search]);
  const requiresCatalogEmailVerification =
    !isEditMode && user?.type === "BRAND" && user?.isEmailVerified === false;
  const requiresCatalogProfileSetup =
    !isEditMode && user?.type === "BRAND" && !isBrandProfileComplete(user);
  const productDetailQueryKey = useMemo(
    () => queryKeys.store.product(productId, { includeDeleted }),
    [includeDeleted, productId],
  );
  const cachedProductDetail = productId
    ? queryClient.getQueryData<ProductDto | null>(productDetailQueryKey)
    : undefined;
  const productEditorSupportQueryKey = useMemo(
    () => ['product-editor', 'support-data', user?.id ?? 'anon'] as const,
    [user?.id],
  );
  const storePolicyDefaultsQueryKey = useMemo(
    () => ['product-editor', 'store-policy-defaults', user?.id ?? 'anon'] as const,
    [user?.id],
  );

  const { data: creatorCategories = EMPTY_CREATOR_CATEGORIES, isLoading: categoriesLoading } = useQuery(creatorCategoriesOptions);
  const { data: productEditorSupportData, loading: collectionsLoading } =
    useCachedResource<ProductEditorSupportData>({
      queryKey: productEditorSupportQueryKey,
      enabled: Boolean(user?.id),
      retainPreviousData: false,
      queryFn: async () => {
        const collections = await brandApi.getCollections(user!.id, { visibility: 'all', scope: 'store' });
        const categoryByCollection: Record<string, string> = {};
        for (const collection of collections ?? []) {
          if (collection.id && collection.categoryId) categoryByCollection[collection.id] = collection.categoryId;
        }
        return {
          categories: (collections ?? []).filter((collection) => collection.isAvailableInStore).map((collection) => ({
            id: collection.id, name: collection.title || 'Untitled collection', slug: collection.id,
          })),
          collectionCategoryById: categoryByCollection,
        };
      },
      staleTime: 30 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
    });

  const { data: storePolicyDefaults, loading: storePolicyDefaultsLoading } =
    useCachedResource<ProductEditorPolicyDefaults>({
      queryKey: storePolicyDefaultsQueryKey,
      enabled: Boolean(user?.id),
      queryFn: async () => {
        try {
          const policies = await getStorePolicies();
          return {
            processingTime: policies.processingTime || '',
            customOrderLeadTime:
              policies.shippingRules?.customOrderSettings?.leadTime || '',
          };
        } catch (error) {
          console.error("Failed to load store policy defaults", error);
          return {
            processingTime: '',
            customOrderLeadTime: '',
          };
        }
      },
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
    });

  const [form, setForm] = useState<FormState>(defaultFormState);
  const [includedFabricYards, setIncludedFabricYards] = useState("");
  const [fabricSellingRate, setFabricSellingRate] = useState("");
  const currencyPrefix = useMemo(() => productPriceCurrencyPrefix(form.currency), [form.currency]);
  const fabricSuggestion = useMemo(
    () => suggestProductFabricPricing(form.price, includedFabricYards, fabricSellingRate),
    [fabricSellingRate, form.price, includedFabricYards],
  );
  useEffect(() => {
    setIncludedFabricYards("");
    setFabricSellingRate("");
  }, [productId]);
  const [contentStatus, setContentStatus] = useState<string | null>(null);
  const [reviewSearchParams] = useSearchParams();
  const reviewNoteParam = reviewSearchParams.get('reviewNote')?.trim() || '';
  const categories = productEditorSupportData?.categories ?? EMPTY_STORE_COLLECTIONS;
  const collectionCategoryById = productEditorSupportData?.collectionCategoryById ?? EMPTY_COLLECTION_CATEGORIES;
  const categoryTypes = useMemo(() => creatorCategories.flatMap((category) => category.types ?? []), [creatorCategories]);
  const [loading, setLoading] = useState(
    () => isEditMode && cachedProductDetail === undefined,
  );
  const [saving, setSaving] = useState(false);
  const [storeProcessingTime, setStoreProcessingTime] = useState('');
  const [storeCustomOrderLeadTime, setStoreCustomOrderLeadTime] = useState('');
  const [saveAction, setSaveAction] = useState<"draft" | "publish" | null>(
    null,
  );
  const [submitLocked, setSubmitLocked] = useState(false);
  const submitLockRef = useRef(false);
  const stockVersionRef = useRef<string | undefined>(undefined);
  const [stockReloadRequest, setStockReloadRequest] = useState(0);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (!hasChanges) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasChanges]);
  const [tagInput, setTagInput] = useState("");
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<{
    pricing: boolean;
    variants: boolean;
    fulfillment: boolean;
    additional: boolean;
  }>({
    pricing: true,
    variants: true,
    fulfillment: true,
    additional: true,
  });
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const wizardTopRef = useRef<HTMLDivElement | null>(null);
  const { isActive: isTourActive, close: handleTourClose } = useOneTimeTour(
    'wiez_tour_product_create',
    { enabled: !isEditMode },
  );
  const { confirm, ConfirmDialog: ConfirmModal } = useConfirm();

  const taxonomyCategories = useMemo<TaxonomyCategoryOption[]>(() => creatorCategories.map((category) => ({ ...category, types: category.types ?? [] })), [creatorCategories]);
  const [filterSelection, setFilterSelection] = useState<FilterSelection>({});
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);

  const [mediaUrls, setMediaUrls] = useState<ProductMediaPreview[]>([]);
  const mediaRevisionRef = useRef(0);
  const renderedMediaRevisionRef = useRef(0);
  const renderedMediaSnapshotRef = useRef(mediaUrls);
  useLayoutEffect(() => {
    renderedMediaSnapshotRef.current = mediaUrls;
    renderedMediaRevisionRef.current = mediaRevisionRef.current;
  }, [mediaUrls]);
  const mediaHydrationCountRef = useRef(0);
  const mediaWriteCountRef = useRef(0);

  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickAddSizeInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingUploadSlotRef = useRef<MediaViewSlot | null>(null);
  const draftMediaSlotEditRef = useRef<{ productId: string } | null>(null);
  const [pendingMediaFiles, setPendingMediaFiles] = useState<
    Array<{
      id: string;
      tempId: string;
      file: File;
      previewUrl: string;
      isPrimary: boolean;
      viewSlot: MediaViewSlot;
    }>
  >([]);
  const pendingPreviewUrlsRef = useRef<Map<string, string>>(new Map());
  const [carouselIndex, setCarouselIndex] = useState(0);
  const preparingMediaRef = useRef<{ urls: string[] } | null>(null);
  const [preparingPreviews, setPreparingPreviews] = useState<Array<ProductMediaPreview & { viewSlot: MediaViewSlot }>>([]);
  const [preparingMedia, setPreparingMedia] = useState(false);
  // An ambiguous replacement response must never be retried or overwrite the
  // authoritative media order with the editor's stale snapshot.
  const replacementRecoveryRequiredRef = useRef(false);
  const persistedReplacementActiveRef = useRef(false);
  const [replacementRecoveryMessage, setReplacementRecoveryMessage] = useState("");

  useEffect(() => {
    replacementRecoveryRequiredRef.current = false;
    setReplacementRecoveryMessage("");
  }, [productId]);

  useEffect(() => {
    setPreparingPreviews([]);
    setPreparingMedia(false);
    return () => {
      const current = preparingMediaRef.current;
      preparingMediaRef.current = null;
      persistedReplacementActiveRef.current = false;
      current?.urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [productId, createScope]);

  const [originalPrice, setOriginalPrice] = useState<number | null>(null);
  const [showPricePreview, setShowPricePreview] = useState(false);
  const [pricePreviewData, setPricePreviewData] = useState<{
    affectedCollections: CollectionPriceImpact[];
    productName: string;
    oldPrice: number;
    newPrice: number;
  } | null>(null);
  const [pendingSaveDraft, setPendingSaveDraft] = useState(false);
  const [showCustomOrderForm, setShowCustomOrderForm] = useState(false);
  const customOrderSectionRef = useRef<HTMLDivElement | null>(null);
  const [customOrderIssues, setCustomOrderIssues] = useState<string[]>([]);
  const [publishValidationNotice, setPublishValidationNotice] = useState<{
    title: string;
    description: string;
    missingFields?: Array<{ label: string; step?: number; onClick?: () => void }>;
    primaryAction?: { label: string; onClick: () => void };
  } | null>(null);
  const customOrderEditorRef =
    useRef<CustomOrderConfigurationEditorHandle | null>(null);

  const applyFabricPricing = async () => {
    if (!fabricSuggestion || !form.customOrderEnabled) return;
    const approved = await confirm({
      title: "Use this custom-order pricing?",
      message: "This replaces the custom-order base production charge and material rate per yard. Saved yard profiles and sizing rules stay unchanged.",
      confirmText: "Apply suggestion",
      cancelText: "Keep current pricing",
    });
    if (!approved) return;
    if (!customOrderEditorRef.current?.applyProductFabricPricing(fabricSuggestion)) {
      toast.info("Wait for Custom Order to finish loading, then try again.");
      return;
    }
    setHasChanges(true);
    toast.success("Suggestion applied to Custom Order. Save the product to keep it.");
  };

  useEffect(() => {
    if (form.customOrderEnabled) setShowCustomOrderForm(true);
  }, [form.customOrderEnabled]);

  const sizingSectionRef = useRef<HTMLDivElement | null>(null);
  const customOrderSharesSizing = isCustomSizingMode(form.sizingMode);
  const sharedMeasurements = useMemo(
    () =>
      customOrderSharesSizing
        ? {
            onEdit: () =>
              sizingSectionRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              }),
            onAdoptKeys: (keys: string[]) =>
              setForm((current) => ({ ...current, customMeasurementKeys: keys })),
          }
        : undefined,
    [customOrderSharesSizing],
  );

  const revealCustomOrderProblems = useCallback(() => {
    setWizardStep((current) => {
      if (current !== 2) return 2;
      return current;
    });
    setShowCustomOrderForm(true);
    const handle = customOrderEditorRef.current;
    handle?.buildConfigurationDraft();
    requestAnimationFrame(() => {
      customOrderSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, []);
  const [pendingStatusOverride, setPendingStatusOverride] = useState<
    FormState["status"] | null
  >(null);

  const minRequiredMediaCount = 4;
  const maxMediaCount = 6;
  const canAddMoreMedia = mediaUrls.length < maxMediaCount;
  const hasPrimaryMedia = useMemo(
    () => mediaUrls.some((m) => m.isPrimary),
    [mediaUrls],
  );
  const missingRequiredProductMediaSlots = useMemo(
    () => getMissingRequiredMediaSlots(mediaUrls),
    [mediaUrls],
  );

  const mediaBySlot = useMemo(() => {
    const bySlot = new Map<MediaViewSlot, ProductMediaPreview>();
    const used = new Set<MediaViewSlot>();
    mediaUrls.forEach((item, index) => {
      let slot = normalizeMediaViewSlot(item.viewSlot, index);
      if (!RENDERABLE_MEDIA_SLOTS.includes(slot) || used.has(slot)) {
        slot = RENDERABLE_MEDIA_SLOTS.find((candidate) => !used.has(candidate)) ?? slot;
      }
      used.add(slot);
      bySlot.set(slot, item);
    });
    return bySlot;
  }, [mediaUrls]);

  const buildStructuredMediaPayload = useCallback(
    () =>
      mediaUrls
        .map((item, index) => ({
          fileUploadId: String(item.fileUploadId || item.id || "").trim(),
          viewSlot: toBackendMediaViewSlot(item.viewSlot, index),
          orderIndex: index,
        }))
        .filter(
          (entry) =>
            entry.fileUploadId.length > 0 &&
            !entry.fileUploadId.startsWith("pending-"),
        ),
    [mediaUrls],
  );

  const openMediaPickerForSlot = useCallback((slot: MediaViewSlot) => {
    if (preparingMediaRef.current || replacementRecoveryRequiredRef.current) return;
    pendingUploadSlotRef.current = slot;
    mediaFileInputRef.current?.click();
  }, []);

  const profitMargin = useMemo(() => {
    if (form.price <= 0 || form.costPerItem <= 0)
      return { margin: 0, profit: 0 };
    const profit = form.price - form.costPerItem;
    const margin = (profit / form.price) * 100;
    return { margin: Math.round(margin), profit };
  }, [form.price, form.costPerItem]);

  const variantTotalStock = useMemo(() => {
    if (!form.variants.length) return 0;
    return form.variants.reduce(
      (sum, v) => sum + (Number.isFinite(v.stock) ? v.stock : 0),
      0,
    );
  }, [form.variants]);

  const effectiveInventoryStock = resolveProductInventoryStock(form.stock, form.variants.length, variantTotalStock);

  const minVariantPrice = useMemo(() => {
    const prices = form.variants
      .map((v) => (typeof v.price === "number" && v.price > 0 ? v.price : null))
      .filter((p): p is number => p !== null);
    return prices.length ? Math.min(...prices) : 0;
  }, [form.variants]);

  const variantReadiness = useMemo(
    () => getProductVariantReadiness(form.variants),
    [form.variants],
  );
  const { completedCount: completedVariantCount, hasDuplicateVariants, hasInvalidVariants } = variantReadiness;
  const hasInvalidColorways=useMemo(()=>form.variants.some(row=>Boolean(getProductColorwayError(row.color))),[form.variants]);
  const variantCountReady = completedVariantCount >= MIN_PRODUCT_VARIANTS &&
    !hasDuplicateVariants && !hasInvalidVariants;

  const selectedFilterValueIds = useMemo(
    () =>
      Array.from(
        new Set(
          Object.values(filterSelection)
            .flatMap((values) =>
              Array.isArray(values)
                ? values.filter(
                    (value): value is string =>
                      typeof value === "string" && value.trim().length > 0,
                  )
                : [],
            )
            .filter((value) => value.trim().length > 0),
        ),
      ),
    [filterSelection],
  );

  const publishErrors = useMemo(
    () =>
      validateProductForPublish({
        title: form.title,
        description: form.description,
        taxonomyCategoryId: form.taxonomyCategoryId,
        categoryTypeId: form.categoryTypeId,
        gender: form.gender,
        tags: normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS),
        price: form.price,
        minVariantPrice,
        variantCount: completedVariantCount,
        hasDuplicateVariants,
        hasInvalidVariants,
        hasInvalidColorways,
        mediaCount: mediaUrls.length,
        hasCover: hasPrimaryMedia,
        missingMediaSlots:
          missingRequiredProductMediaSlots.map(getMediaViewSlotLabel),
        styleDetailCount: selectedFilterValueIds.length,
        trackInventory: form.trackInventory,
        stock: effectiveInventoryStock,
        customOrderEnabled: form.customOrderEnabled,
      }),
    [
      form.title,
      form.description,
      form.taxonomyCategoryId,
      form.categoryTypeId,
      form.gender,
      form.tags,
      form.price,
      completedVariantCount,
      hasInvalidVariants,
      hasInvalidColorways,
      form.trackInventory,
      effectiveInventoryStock,
      form.customOrderEnabled,
      minVariantPrice,
      hasDuplicateVariants,
      mediaUrls.length,
      hasPrimaryMedia,
      missingRequiredProductMediaSlots,
      selectedFilterValueIds.length,
    ],
  );

  const step1Missing = useMemo(
    () => fieldsForStep(publishErrors, 1),
    [publishErrors],
  );
  const step2Missing = useMemo(
    () => fieldsForStep(publishErrors, 2),
    [publishErrors],
  );
  const step1Complete = step1Missing.length === 0;
  const step2Complete = step2Missing.length === 0;

  const [touchedPublishFields, setTouchedPublishFields] = useState<
    Set<ProductPublishField>
  >(() => new Set());
  const markPublishFieldTouched = useCallback((field: ProductPublishField) => {
    setTouchedPublishFields((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  }, []);
  const fieldError = useCallback(
    (field: ProductPublishField): string | undefined =>
      isEditMode || touchedPublishFields.has(field)
        ? publishErrors[field]
        : undefined,
    [isEditMode, publishErrors, touchedPublishFields],
  );

  const focusPublishField = useCallback(
    (field: ProductPublishField) => {
      markPublishFieldTouched(field);
      const targetStep = PRODUCT_PUBLISH_FIELD_STEP[field];
      setWizardStep(targetStep);
      const anchorId = PRODUCT_PUBLISH_FIELD_ANCHOR[field];
      requestAnimationFrame(() => {
        const node = document.getElementById(anchorId);
        if (!node) return;
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusable = node.matches('input, textarea, select')
          ? node
          : node.querySelector<HTMLElement>('input, textarea, button, [tabindex]');
        focusable?.focus({ preventScroll: true });
      });
    },
    [markPublishFieldTouched],
  );

  const storeProcessingTimeLabel = useMemo(
    () => getStoreProcessingTimeLabel(storeProcessingTime),
    [storeProcessingTime],
  );
  const storeCustomOrderLeadTimeLabel = useMemo(
    () => getStoreProcessingTimeLabel(storeCustomOrderLeadTime || storeProcessingTime),
    [storeCustomOrderLeadTime, storeProcessingTime],
  );
  const storeMaxProductionLeadDays = getCustomOrderLeadTimeMaxDays(storeCustomOrderLeadTime);

  const revokeBlobUrl = useCallback((url?: string) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    for (const it of pendingMediaFiles) {
      if (it.previewUrl && !pendingPreviewUrlsRef.current.has(it.tempId)) {
        pendingPreviewUrlsRef.current.set(it.tempId, it.previewUrl);
      }
    }

    const keepIds = new Set(pendingMediaFiles.map((it) => it.tempId));
    for (const [tempId, url] of Array.from(
      pendingPreviewUrlsRef.current.entries(),
    )) {
      if (!keepIds.has(tempId)) {
        revokeBlobUrl(url);
        pendingPreviewUrlsRef.current.delete(tempId);
      }
    }
  }, [pendingMediaFiles, revokeBlobUrl]);

  useEffect(() => {
    const pendingPreviewUrls = pendingPreviewUrlsRef.current;
    return () => {
      for (const url of pendingPreviewUrls.values()) {
        revokeBlobUrl(url);
      }
      pendingPreviewUrls.clear();
    };
  }, [revokeBlobUrl]);


  useEffect(() => {
    if (!storePolicyDefaults) return;
    setStoreProcessingTime(storePolicyDefaults.processingTime);
    setStoreCustomOrderLeadTime(storePolicyDefaults.customOrderLeadTime);
  }, [storePolicyDefaults]);



  useEffect(() => {
    if (!isEditMode || !productId) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const loadProduct = async () => {
      mediaHydrationCountRef.current++;
      try {
        const cached = queryClient.getQueryData<ProductDto | null>(productDetailQueryKey);
        setLoading(cached === undefined || stockReloadRequest > 0);
        const product = await queryClient.fetchQuery({
          queryKey: productDetailQueryKey,
          staleTime: 0,
          queryFn: () => productApi.getProduct(productId, { includeDeleted, freshInventory: true }),
        });
        if (!product || !mounted) return;
        const resolvedStatus = (() => {
          const rawStatus = String((product as any).status || "").toUpperCase();
          if (
            rawStatus === "DRAFT" ||
            rawStatus === "ACTIVE" ||
            rawStatus === "ARCHIVED"
          ) {
            return rawStatus as FormState["status"];
          }
          if ((product as any).archivedAt) return "ARCHIVED";
          return (product as any).isActive === false ? "DRAFT" : "ACTIVE";
        })();
        setContentStatus(
          String((product as any).publicationStatus || (product as any).status || resolvedStatus),
        );

        setOriginalPrice(product.price || 0);
        stockVersionRef.current = product.stockVersion;

        setForm({
          title: product.title || product.name || "",
          description: product.description || "",
          categoryId:
            (product as any).collectionId ||
            (product as any).collectionIds?.[0] ||
            "",
          taxonomyCategoryId:
            (product as any).categoryType?.categoryId ||
            (product as any).categoryId ||
            "",
          categoryTypeId:
            (product as any).subCategoryId ||
            (product as any).categoryTypeId ||
            "",
          gender:
            product.gender === "MALE" ||
            product.gender === "FEMALE" ||
            product.gender === "EVERYBODY"
              ? product.gender
              : "EVERYBODY",
          tags: normalizeProductHashtags(product.tags || [], MAX_PRODUCT_TAGS),
          price: product.price || 0,
          compareAtPrice:
            (product as any).salePrice || product.compareAtPrice || 0,
          costPerItem: product.costPerItem || 0,
          currency:
            product.currency || (product as any)?.brand?.currency || "NGN",
          sku: product.sku || "",
          weight: product.weight || 0,
          weightUnit: product.weightUnit || "kg",
          materials: product.materials || "",
          careInstructions: product.careInstructions || "",
          returnsEligible: product.returnsEligible ?? true,
          sustainabilityClaim: product.sustainabilityClaim ?? false,
          trackInventory: product.trackInventory ?? true,
          allowBackorders: product.allowBackorders ?? false,
          stock: product.stock ?? product.totalStock ?? 0,
          lowStockThreshold: product.lowStockThreshold ?? 5,
          status: resolvedStatus,
          isPhysicalProduct: product.isPhysicalProduct ?? true,
          onSale: Boolean(
            ((product as any).salePrice ?? product.compareAtPrice) &&
            ((product as any).salePrice ?? product.compareAtPrice) <
              product.price,
          ),
          mediaIds: product.mediaIds || [],
          variants:
            product.variants && product.variants.length
              ? withColorGroupIds(product.variants)
              : (() => {
                  const sizeStock = (product as any).sizeStock as
                    | Record<string, number>
                    | undefined;
                  if (!sizeStock) return [];
                  return Object.entries(sizeStock).map(([size, stock]) => ({
                    size,
                    stock: typeof stock === "number" ? stock : 0,
                  })) as ProductVariant[];
                })(),
          sizingMode: normalizeSizingMode(product.sizingMode) as FormState["sizingMode"],
          rtwSizeSystem: product.rtwSizeSystem || "ALPHA",
          customMeasurementKeys: Array.isArray(product.customMeasurementKeys)
            ? product.customMeasurementKeys
            : [],
          customOrderEnabled:
            product.customOrderEnabled ?? product.customAvailable ?? false,
        });
        setShowCustomOrderForm(
          product.customOrderEnabled ?? product.customAvailable ?? false,
        );

        setFilterSelection(normalizeFilterSelectionFromProduct(product));

        if (product.media?.length) {
          const mediaWithSignedUrls = await Promise.all(
            product.media.map(async (m, index) => {
              let signedUrl = m.url;
              const remoteFileId = m.fileUploadId || m.id;
              if (
                remoteFileId &&
                m.url &&
                !m.url.includes("?") &&
                (m.url.includes("s3") || !m.url.startsWith("http"))
              ) {
                try {
                  const signed = await brandApi.getSignedFileUrl(remoteFileId);
                  if (signed) signedUrl = signed;
                } catch (e) {
                  console.warn("Failed to sign URL for media", remoteFileId, e);
                }
              }
              const fileUploadId = remoteFileId;
              return {
                id: fileUploadId,
                fileUploadId,
                url: signedUrl,
                isPrimary: m.isPrimary,
                viewSlot: normalizeMediaViewSlot(m.viewSlot, index),
              };
            }),
          );
          if (!mounted) return;
          mediaRevisionRef.current++;
          setMediaUrls(normalizePrimary(mediaWithSignedUrls));
        } else if (product.images?.length) {
          const mapped = product.images.map((url, i) => ({
            id: `img-${i}`,
            url,
            isPrimary: product.thumbnail ? url === product.thumbnail : i === 0,
            viewSlot: normalizeMediaViewSlot(null, i),
          }));
          mediaRevisionRef.current++;
          setMediaUrls(normalizePrimary(mapped));
        }
      } catch (error) {
        console.error("Failed to load product", error);
        toast.error("Failed to load product");
        smartBack();
      } finally {
        mediaHydrationCountRef.current--;
        if (mounted) setLoading(false);
      }
    };

    void loadProduct();
    return () => {
      mounted = false;
    };
  }, [includeDeleted, isEditMode, productDetailQueryKey, productId, queryClient, smartBack, stockReloadRequest]);

  const effectiveCollectionId = useMemo(
    () => (isCollectionFlow ? collectionContextId || form.categoryId : form.categoryId),
    [collectionContextId, form.categoryId, isCollectionFlow],
  );

  const selectedCollectionCategoryId = useMemo(
    () =>
      effectiveCollectionId
        ? collectionCategoryById[effectiveCollectionId]
        : undefined,
    [collectionCategoryById, effectiveCollectionId],
  );

  const availableCategoryTypes = useMemo(() => {
    if (!selectedCollectionCategoryId) return categoryTypes;
    return categoryTypes.filter(
      (categoryType) =>
        categoryType.categoryId === selectedCollectionCategoryId,
    );
  }, [categoryTypes, selectedCollectionCategoryId]);

  const selectedTaxonomyCategoryTypes = useMemo(() => {
    if (!form.taxonomyCategoryId) return [];
    const matched = taxonomyCategories.find(
      (category) => category.id === form.taxonomyCategoryId,
    );
    if (matched?.types?.length) {
      return matched.types;
    }
    return categoryTypes.filter(
      (categoryType) => categoryType.categoryId === form.taxonomyCategoryId,
    );
  }, [categoryTypes, form.taxonomyCategoryId, taxonomyCategories]);

  const collectionSelectOptions = useMemo<UniversalSelectOption[]>(
    () => [
      {
        value: STANDALONE_COLLECTION_VALUE,
        label: 'No collection (standalone)',
        description: 'Keep this product separate from a Store Collection.',
      },
      ...categories.map((category) => ({
        value: category.id,
        label: category.name,
      })),
    ],
    [categories],
  );

  const taxonomyCategorySelectOptions = useMemo<UniversalSelectOption[]>(
    () =>
      taxonomyCategories.map((category) => ({
        value: category.id,
        label: category.name,
        description:
          category.types.length > 0
            ? `${category.types.length} ${category.types.length === 1 ? 'sub-category' : 'sub-categories'}`
            : 'No sub-categories yet',
      })),
    [taxonomyCategories],
  );

  const subCategorySelectOptions = useMemo<UniversalSelectOption[]>(
    () => {
      const scopedTypes = form.taxonomyCategoryId
        ? selectedTaxonomyCategoryTypes
        : availableCategoryTypes;

      return scopedTypes.map((categoryType) => ({
        value: categoryType.id,
        label: categoryType.name,
      }));
    },
    [availableCategoryTypes, form.taxonomyCategoryId, selectedTaxonomyCategoryTypes],
  );

  useEffect(() => {
    if (!isCollectionFlow || !collectionContextId || collectionsLoading) return;
    const contextCategoryId = collectionCategoryById[collectionContextId];

    setForm((prev) => {
      let changed = false;
      const next: FormState = { ...prev };

      if (next.categoryId !== collectionContextId) {
        next.categoryId = collectionContextId;
        changed = true;
      }

      if (contextCategoryId && !next.taxonomyCategoryId) {
        next.taxonomyCategoryId = contextCategoryId;
        changed = true;
      }

      if (contextCategoryId && !next.categoryTypeId) {
        const scopedTypes =
          taxonomyCategories.find((category) => category.id === contextCategoryId)
            ?.types ??
          categoryTypes.filter(
            (categoryType) => categoryType.categoryId === contextCategoryId,
          );

        if (scopedTypes.length > 0) {
          next.categoryTypeId = scopedTypes[0].id;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [
    collectionsLoading,
    categoryTypes,
    collectionCategoryById,
    collectionContextId,
    isCollectionFlow,
    taxonomyCategories,
  ]);

  const handleCollectionChange = useCallback(
    (nextCollectionId: string) => {
      const nextCollectionCategoryId = nextCollectionId
        ? collectionCategoryById[nextCollectionId]
        : undefined;

      setForm((prev) => {
        const next: FormState = { ...prev, categoryId: nextCollectionId };

        if (nextCollectionCategoryId) {
          next.taxonomyCategoryId = nextCollectionCategoryId;
          const scopedTypes =
            taxonomyCategories.find((c) => c.id === nextCollectionCategoryId)
              ?.types ??
            categoryTypes.filter((t) => t.categoryId === nextCollectionCategoryId);
          if (
            next.categoryTypeId &&
            !scopedTypes.some((t) => t.id === next.categoryTypeId)
          ) {
            next.categoryTypeId = "";
          }
          return next;
        }
        return next;
      });
      setHasChanges(true);

      if (nextCollectionId && !nextCollectionCategoryId) {
        toast.warning(
          "Selected collection has no category. Sub-category was cleared.",
        );
      }
    },
    [categoryTypes, collectionCategoryById, taxonomyCategories],
  );

  useEffect(() => {
    if (categoriesLoading) return;

    setForm((prev) => {
      const scopedTypes = prev.taxonomyCategoryId
        ? selectedTaxonomyCategoryTypes
        : availableCategoryTypes.length > 0
          ? availableCategoryTypes
          : categoryTypes;

      if (scopedTypes.length === 0) {
        return prev;
      }

      if (
        prev.categoryTypeId &&
        scopedTypes.some(
          (categoryType) => categoryType.id === prev.categoryTypeId,
        )
      ) {
        return prev;
      }
      return { ...prev, categoryTypeId: scopedTypes[0]?.id ?? "" };
    });
  }, [
    availableCategoryTypes,
    categoriesLoading,
    categoryTypes,
    selectedTaxonomyCategoryTypes,
  ]);


  const updateForm = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setHasChanges(true);
    },
    [],
  );

  const syncPersistedMediaIds = useCallback(
    (items: ProductMediaPreview[]) => {
      updateForm(
        "mediaIds",
        items
          .map((item) => item.fileUploadId || item.id)
          .filter((id) => id && !id.startsWith("pending-")),
      );
    },
    [updateForm],
  );

  const addColorGroup = useCallback(() => {
    const next: ProductVariant = {
      size: "",
      color: "",
      sku: "",
      price: undefined,
      stock: 0,
      colorGroupId: nextColorGroupId(),
    };
    updateForm("variants", [...form.variants, next]);
  }, [form.variants, updateForm]);

  const addSizeToGroup = useCallback(
    (group: { colorGroupId?: string; color: string }) => {
      const next: ProductVariant = {
        size: "",
        color: group.color,
        sku: "",
        price: undefined,
        stock: 0,
        colorGroupId: group.colorGroupId ?? nextColorGroupId(),
      };
      updateForm("variants", [...form.variants, next]);
    },
    [form.variants, updateForm],
  );

  const setGroupColor = useCallback(
    (group: { colorGroupId?: string; color: string }, newColor: string) => {
      const next = form.variants.map((v) =>
        variantMatchesGroup(v, group) ? { ...v, color: newColor } : v,
      );
      updateForm("variants", next);
    },
    [form.variants, updateForm],
  );

  const addMultipleSizesForGroup = useCallback(
    (group: { colorGroupId?: string; color: string }, sizesStr: string) => {
      const rawSizes = sizesStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (rawSizes.length === 0) return;
      const unsupportedSizes = rawSizes.filter(
        (size) => normalizeProductVariantSize(size) === null,
      );
      if (unsupportedSizes.length > 0) {
        toast.error(`Use supported sizes only: ${PRODUCT_VARIANT_SIZE_LABELS}`);
        return;
      }
      const next = appendProductVariantSizes(
        form.variants,
        (variant) => variantMatchesGroup(variant, group),
        rawSizes,
        group.color,
        group.colorGroupId ?? nextColorGroupId(),
      );
      if (next === form.variants) {
        toast.warning("All sizes already exist for this color");
        return;
      }
      updateForm("variants", next);
    },
    [form.variants, updateForm],
  );

  const updateVariant = useCallback(
    (index: number, patch: Partial<ProductVariant>) => {
      const next = form.variants.map((v, i) =>
        i === index ? { ...v, ...patch } : v,
      );
      updateForm("variants", next);
    },
    [form.variants, updateForm],
  );

  const removeVariant = useCallback(
    (index: number) => {
      const next = form.variants.filter((_, i) => i !== index);
      updateForm("variants", next);
    },
    [form.variants, updateForm],
  );

  const removeColorGroup = useCallback(
    (group: { colorGroupId?: string; color: string }) => {
      const next = form.variants.filter((v) => !variantMatchesGroup(v, group));
      updateForm("variants", next);
    },
    [form.variants, updateForm],
  );

  const variantColorGroups = useMemo(() => {
    const groups: Array<{
      stableKey: string;
      colorGroupId?: string;
      color: string;
      variants: Array<{ variant: ProductVariant; originalIndex: number }>;
    }> = [];
    const keyMap = new Map<string, (typeof groups)[number]>();
    form.variants.forEach((v, idx) => {
      const colorGroupId = v.colorGroupId?.trim() || undefined;
      const key = colorGroupId
        ? `id:${colorGroupId}`
        : (v.color ?? "").trim().toLowerCase() || `__idx_${idx}`;
      let group = keyMap.get(key);
      if (!group) {
        group = {
          stableKey: key,
          colorGroupId,
          color: v.color ?? "",
          variants: [],
        };
        keyMap.set(key, group);
        groups.push(group);
      }
      group.variants.push({ variant: v, originalIndex: idx });
    });
    return groups;
  }, [form.variants]);

  const changeProductHashtag = useCallback((raw: string, toggle: boolean) => {
    const tag = normalizeProductHashtag(raw);
    if (!tag) {
      toast.error("Add at least two letters or numbers to make a valid hashtag.");
      return false;
    }
    if (!form.tags.includes(tag) && form.tags.length >= MAX_PRODUCT_TAGS) {
      toast.error(`You can add up to ${MAX_PRODUCT_TAGS} hashtags`);
      return false;
    }
    setForm((previous) => ({
      ...previous,
      tags: updateProductHashtags(previous.tags, tag, toggle, MAX_PRODUCT_TAGS),
    }));
    setHasChanges(true);
    return true;
  }, [form.tags]);

  const handleAddTag = useCallback(() => {
    if (tagInput.trim() && changeProductHashtag(tagInput, false)) setTagInput("");
  }, [changeProductHashtag, tagInput]);

  const handleToggleTagFromPicker = useCallback((tag: string) => {
    changeProductHashtag(tag, true);
  }, [changeProductHashtag]);

  const handleRemoveTag = useCallback(
    (tagToRemove: string) => {
      updateForm(
        "tags",
        form.tags.filter((t) => t !== tagToRemove),
      );
    },
    [form.tags, updateForm],
  );

  const handleTagKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddTag();
      }
    },
    [handleAddTag],
  );

  const toggleSection = useCallback(
    (section: keyof typeof collapsedSections) => {
      setCollapsedSections((prev) => ({ ...prev, [section]: !prev[section] }));
    },
    [],
  );

  const goToStep = useCallback((next: 1 | 2 | 3) => {
    setWizardStep(next);
    requestAnimationFrame(() => {
      wizardTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const tourSteps = useMemo<TourStep[]>(
    () => [
      {
        targetId: 'product-media-section',
        title: 'Upload product media',
        description:
          'Add front, left, right, and back-view photos. Clear multi-angle images build buyer trust and reduce return requests.',
        emoji: '🖼️',
      },
      {
        targetId: 'product-category-section',
        title: 'What is it? and garment type',
        description:
          'Choose the garment family, garment type, audience, and style details buyers use for discovery.',
        emoji: '🏷️',
      },
      {
        targetId: 'product-pricing-section',
        title: 'Pricing & go-live status',
        description:
          'Set the selling price, an optional compare-at price, and decide whether to go live now or keep this as a draft.',
        emoji: '💳',
        onEnter: () => {
          setWizardStep(2);
          setCollapsedSections((prev) =>
            prev.pricing ? { ...prev, pricing: false } : prev,
          );
        },
        enterDelay: 400,
      },
    ],
    [],
  );

  const notifyProductStudioSync = useCallback(
    (reason: string, syncedProductId?: string) => {
      const targetProductId = syncedProductId || productId || undefined;
      emitProductStudioSync({
        productId: targetProductId,
        reason,
      });
      void queryClient.invalidateQueries({
        queryKey: ['store', 'panel'],
        refetchType: 'all',
      });
      if (targetProductId) {
        void queryClient.invalidateQueries({
          queryKey: ['store', 'product', targetProductId],
        });
      }
    },
    [productId, queryClient],
  );

  const rollbackCreatedProduct = useCallback(
    async (createdProductId: string) => {
      if (!createdProductId) return;
      try {
        await productApi.permanentlyDeleteProduct(createdProductId);
      } catch {
        try {
          await productApi.deleteProduct(createdProductId);
        } catch {
          // Keep original failure surfaced; rollback best-effort is enough here.
        }
      } finally {
        notifyProductStudioSync("product-create-rollback", createdProductId);
      }
    },
    [notifyProductStudioSync],
  );


  const showCollectionRecovery = useCallback((savedId?: string) => {
    const params = new URLSearchParams({ returnContext: 'collection' });
    if (returnTo) params.set('returnTo', returnTo);
    if (collectionContextId) params.set('collectionId', collectionContextId);
    toast.error(savedId
      ? 'The product was saved, but setup did not finish. Open it to check which photos and details were saved.'
      : 'We could not confirm whether the product was saved. Check your Studio products and drafts before creating another.', {
      id: 'collection-product-create-recovery',
      duration: 15_000,
      action: savedId ? {
        label: 'Open saved product',
        onClick: () => navigate(`/studio/store/products/${encodeURIComponent(savedId)}/edit?${params}`, { replace: true }),
      } : { label: 'Check Studio products', onClick: () => navigate('/studio/store') },
    });
  }, [collectionContextId, navigate, returnTo]);

  const handleStockConflict = useCallback((error: unknown) => {
    if (!isProductStockConflict(error)) return false;
    void queryClient.invalidateQueries({ queryKey: productDetailQueryKey, exact: true, refetchType: 'none' });
    setPublishValidationNotice({
      title: "Stock has changed",
      description: "Your changes have not been saved. Reload the product to see the latest stock before editing again.",
      primaryAction: {
        label: "Reload product",
        onClick: () => {
          void (async () => {
            const reload = await confirm({
              title: "Reload current stock?",
              message: "Reloading replaces your unsaved edits with the latest saved product.",
              confirmText: "Reload product",
              cancelText: "Keep editing",
            });
            if (!reload) return;
            setHasChanges(false);
            setPublishValidationNotice(null);
            setStockReloadRequest((previous) => previous + 1);
          })();
        },
      },
    });
    return true;
  }, [confirm, productDetailQueryKey, queryClient]);

  const handleSave = useCallback(
    async (
      asDraft = false,
      options?: { forceStatus?: FormState["status"] },
    ) => {
      if (replacementRecoveryRequiredRef.current) {
        toast.error("Reopen the product to verify its images before saving.");
        return;
      }
      if (preparingMediaRef.current) {
        toast.info("Wait for your images to finish preparing before saving.");
        return;
      }
      const previousCreate = createRecoveryRef.current;
      if (isCollectionFlow && previousCreate?.scope === createScope) {
        showCollectionRecovery(previousCreate.productId);
        return;
      }
      const forcedStatus = options?.forceStatus;
      const normalizedForcedStatus: FormState["status"] | undefined =
        isCollectionFlow ? "DRAFT" : forcedStatus;
      const effectiveDraft = normalizedForcedStatus
        ? normalizedForcedStatus === "DRAFT"
        : asDraft;
      const shouldValidatePublish = normalizedForcedStatus
        ? normalizedForcedStatus === "ACTIVE"
        : !asDraft;
      const hasDraftContent = Boolean(
        form.title.trim() ||
        form.description.trim() ||
        form.categoryId ||
        form.tags.length > 0 ||
        form.price > 0 ||
        form.compareAtPrice > 0 ||
        form.costPerItem > 0 ||
        form.sku.trim() ||
        form.materials.trim() ||
        form.careInstructions.trim() ||
        form.stock > 0 ||
        form.variants.length > 0 ||
        mediaUrls.length > 0 ||
        pendingMediaFiles.length > 0,
      );
      const invalidVariantSizes = Array.from(
        new Set(
          form.variants
            .map((variant) => String(variant.size ?? "").trim())
            .filter(
              (size) =>
                size.length > 0 && normalizeProductVariantSize(size) === null,
            ),
        ),
      );
      const hasMissingVariantSize = form.variants.some(
        (variant) => String(variant.size ?? "").trim().length === 0,
      );
      let validationError: string | null = null;
      if (form.variants.some(row=>Boolean(getProductColorwayError(row.color)))) {
        validationError=PRODUCT_COLORWAY_LENGTH_ERROR;
      } else if (!shouldValidatePublish) {
        if (!hasDraftContent) {
          validationError = 'Add at least one detail to save a draft';
        } else if (mediaUrls.length > maxMediaCount) {
          validationError = `You can upload up to ${maxMediaCount} images`;
        }
      } else {
        const publishValidationErrors = [
          !form.variants.length
            ? 'Add at least one size variant before this product goes live.'
            : null,
          hasMissingVariantSize
            ? `Each variant needs a supported size: ${PRODUCT_VARIANT_SIZE_LABELS}`
            : null,
          invalidVariantSizes.length > 0
            ? `Supported sizes: ${PRODUCT_VARIANT_SIZE_LABELS}`
            : null,
          form.variants.some((variant) => !Number.isInteger(variant.stock) || variant.stock < 0)
            ? 'Variant stock must be a whole number of 0 or greater'
            : null,
          completedVariantCount < MIN_PRODUCT_VARIANTS
            ? 'Add at least one valid size variant before this product goes live.'
            : null,
          variantTotalStock <= 0
            ? 'Add stock to at least one size variant before this product goes live.'
            : null,
          !form.title.trim() ? 'Please enter a product title' : null,
          !form.taxonomyCategoryId ? 'Choose what this item is.' : null,
          !form.categoryTypeId ? 'Choose a garment type.' : null,
          !form.gender ? 'Choose who this item is for.' : null,
          selectedFilterValueIds.length === 0
            ? 'Add at least one style detail.'
            : null,
          normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS).length === 0 ? 'Add at least one valid hashtag.' : null,
          form.price <= 0 ? 'Please enter a valid price' : null,
          form.onSale && form.compareAtPrice > 0 && form.compareAtPrice >= form.price
            ? 'Sale price must be less than the price'
            : null,
          hasDuplicateVariants
            ? 'Please remove duplicate variant options (same size/color)'
            : null,
        ];

        validationError =
          publishValidationErrors.find((error) => Boolean(error)) ?? null;
      }

      if (validationError) {
        setPublishValidationNotice({
          title: 'Missing Required Information',
          description: validationError,
          primaryAction: {
            label: 'Fix Missing Details',
            onClick: () => validationError === PRODUCT_COLORWAY_LENGTH_ERROR ? focusPublishField('variants') : goToStep(1),
          },
        });
        toast.dismiss();
        toast.error(validationError, { id: 'product-publish-validation' });
        return;
      }

      if (shouldValidatePublish) {
        const mediaValidation = validateMedia(
          mediaUrls,
          maxMediaCount,
          minRequiredMediaCount,
        );
        if (!mediaValidation.ok) {
          const errMsg = mediaValidation.error || "Please review your media selection";
          setPublishValidationNotice({
            title: 'Media Assets Required',
            description: errMsg,
            primaryAction: {
              label: 'Go to Media Setup',
              onClick: () => {
                goToStep(1);
                focusPublishField('media');
              },
            },
          });
          toast.dismiss();
          toast.error(errMsg, { id: 'product-publish-validation' });
          return;
        }
      }

      if (
        isEditMode &&
        productId &&
        originalPrice !== null &&
        form.price !== originalPrice &&
        !showPricePreview
      ) {
        try {
          const preview = await getProductPriceChangePreview(
            productId,
            form.price,
          );
          if (preview.affectedCollections.length > 0) {
            setPricePreviewData({
              affectedCollections: preview.affectedCollections,
              productName: form.title || "This product",
              oldPrice: originalPrice,
              newPrice: form.price,
            });
            setPendingSaveDraft(effectiveDraft);
            setPendingStatusOverride(normalizedForcedStatus ?? null);
            setShowPricePreview(true);
            return; // Wait for user confirmation
          }
        } catch (e) {
          console.warn("Failed to load price change preview", e);
        }
      }

      if (isCollectionFlow && !collectionContextId) {
        toast.error(
          "Missing collection context. Please return to the collection builder and try again.",
        );
        return;
      }

      const selectedCollectionId = isCollectionFlow
        ? collectionContextId || undefined
        : form.categoryId || undefined;

      const payloadCategoryTypeId = form.categoryTypeId || undefined;
      const payloadCategoryId = form.taxonomyCategoryId || undefined;
      const finalStatus =
        normalizedForcedStatus ?? (effectiveDraft ? "DRAFT" : form.status);
      const pendingCustomOrderDraft =
        form.customOrderEnabled
          ? customOrderEditorRef.current?.buildConfigurationDraft() ?? null
          : null;
      const draftMediaSlotEdit = effectiveDraft && productId === draftMediaSlotEditRef.current?.productId
        ? draftMediaSlotEditRef.current
        : null;

      if (shouldValidatePublish && form.customOrderEnabled && !pendingCustomOrderDraft) {
        revealCustomOrderProblems();
        const missingLabels = customOrderIssues.length > 0
          ? customOrderIssues
          : ['Base production charge', 'Fabric cost per yard', 'Production lead time', 'Measurement points'];

        setPublishValidationNotice({
          title: 'Custom Order Setup Incomplete',
          description: 'Complete or correct these custom order fields before going live:',
          missingFields: missingLabels.map((lbl) => ({
            label: lbl,
            step: 2,
            onClick: () => {
              goToStep(2);
              setShowCustomOrderForm(true);
              requestAnimationFrame(() => {
                customOrderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
            },
          })),
          primaryAction: {
            label: 'Complete Custom Order Setup',
            onClick: () => {
              goToStep(2);
              setShowCustomOrderForm(true);
              requestAnimationFrame(() => {
                customOrderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
            },
          },
        });

        toast.dismiss();
        return;
      }

      let ownsCollectionCreate = false;
      setSaving(true);
      try {
        const structuredMediaPayload = shouldValidatePublish
          ? buildStructuredMediaPayload()
          : draftMediaSlotEdit ? buildDraftMediaSlotPayload(mediaUrls) : undefined;
        if (shouldValidatePublish && !isCollectionFlow) {
          await productApi.acknowledgeContentPolicy();
        }
        const ensuredSku =
          form.sku?.trim() ||
          buildBaseSku({
            brandInitials: brandInitialsFromProfile(user),
            title: form.title,
          });
        const normalizedVariants =
          form.variants.length > 0
            ? assignMissingProductVariantSkus(ensuredSku,form.variants).map((v) => ({
                ...v,
                size: normalizeProductVariantSize(v.size) || undefined,
                color: v.color?.trim() || undefined,
                sku: v.sku?.trim() || undefined,
                price:
                  typeof v.price === "number" && v.price > 0
                    ? v.price
                    : undefined,
                stock: Number.isFinite(v.stock) ? v.stock : 0,
              }))
            : undefined;

        const payload: ProductCreateDto = {
          title: effectiveDraft
            ? form.title.trim() || "Untitled Draft"
            : form.title.trim(),
          description: form.description.trim() || undefined,
          collectionId: selectedCollectionId,
          categoryId: payloadCategoryId,
          subCategoryId: payloadCategoryTypeId,
          categoryTypeId: payloadCategoryTypeId,
          gender: form.gender,
          tags: normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS),
          filterValueIds: selectedFilterValueIds,
          price: effectiveDraft
            ? form.price > 0
              ? form.price
              : minVariantPrice
            : form.price,
          compareAtPrice:
            form.onSale && form.compareAtPrice > 0
              ? form.compareAtPrice
              : undefined,
          costPerItem: form.costPerItem || undefined,
          ...(!productId ? { currency: form.currency } : {}),
          sku: ensuredSku,
          weight: form.weight || undefined,
          weightUnit: form.weightUnit,
          materials: form.materials || undefined,
          careInstructions: form.careInstructions || undefined,
          returnsEligible: form.returnsEligible,
          sustainabilityClaim: form.sustainabilityClaim,
          trackInventory: form.trackInventory,
          allowBackorders: form.allowBackorders,
          stock: effectiveInventoryStock,
          lowStockThreshold: form.lowStockThreshold,
          status: finalStatus,
          isPhysicalProduct: form.isPhysicalProduct,
          customOrderEnabled: form.customOrderEnabled,
          mediaIds: form.mediaIds.length > 0 ? form.mediaIds : undefined,
          media:
            structuredMediaPayload && structuredMediaPayload.length > 0
              ? structuredMediaPayload
              : undefined,
          sizingMode: normalizeSizingMode(form.sizingMode),
          rtwSizeSystem:
            isRtwSizingMode(form.sizingMode)
              ? form.rtwSizeSystem || "ALPHA"
              : undefined,
          customMeasurementKeys:
            isCustomSizingMode(form.sizingMode)
              ? form.customMeasurementKeys
              : [],
          variants: normalizedVariants,
        };

        let createdProductId: string | null = null;

        if (isEditMode && productId) {
          if (form.customOrderEnabled) {
            let saved = false;
            try {
              saved =
                (await customOrderEditorRef.current?.saveConfiguration({
                  silentSuccess: true,
                })) === true;
            } catch (customOrderError: any) {
              throw new Error(
                customOrderError?.response?.data?.message ||
                  "Custom-order setup could not be saved. Product changes were not saved.",
              );
            }
            if (!saved) {
              throw new Error(
                "Custom-order setup could not be saved. Product changes were not saved.",
              );
            }
          }

          const updated = await productApi.updateProduct(productId, { ...payload, expectedStockVersion: stockVersionRef.current });
        if (draftMediaSlotEditRef.current === draftMediaSlotEdit) draftMediaSlotEditRef.current = null;
        stockVersionRef.current = updated.stockVersion;
          queryClient.setQueryData(productDetailQueryKey, updated);
          setContentStatus(
            String((updated as any).publicationStatus || (updated as any).status || finalStatus),
          );
          notifyProductStudioSync("product-updated", productId);
          toast.success(
            isCollectionContext
              ? "Product updated for this collection."
              : "Product updated successfully",
          );
          if (returnTo && isCollectionContext) {
            navigate(returnTo);
            return;
          }
        } else {
          const pendingUploads = (() => {
            if (pendingMediaFiles.length === 0)
              return [] as Array<{
                file: File;
                isPrimary: boolean;
                viewSlot: MediaViewSlot;
                previewUrl?: string;
              }>;
            const pendingById = new Map(
              pendingMediaFiles.map((p) => [p.tempId, p]),
            );
            const orderedPending = mediaUrls
              .map((m) => pendingById.get(m.id))
              .filter(Boolean)
              .map((p) => ({
                ...(p as {
                  id: string;
                  tempId: string;
                  file: File;
                  previewUrl: string;
                  isPrimary: boolean;
                  viewSlot: MediaViewSlot;
                }),
                id:
                  (p as { id: string }).id ||
                  (p as { tempId: string }).tempId,
              }));
            return normalizePrimary(orderedPending);
          })();

          if (!isCollectionContext && !isCollectionFlow) {
            const goingLive = !effectiveDraft;
            const productTitle =
              payload.title || form.title.trim() || "New product";
            const coverUpload =
              pendingUploads.find((u) => u.isPrimary) ?? pendingUploads[0];
            const coverPreviewUrl = coverUpload?.file
              ? URL.createObjectURL(coverUpload.file)
              : undefined;
            const task = createPublishTask({
              ownerId: user?.id,
              title: productTitle,
              visibility: "PUBLIC",
              coverPreviewUrl,
              ownsCoverPreview: Boolean(coverPreviewUrl),
              entity: "product",
              kind: goingLive ? "publish" : "draft",
              message: goingLive ? "Uploading…" : "Saving…",
            });
            setSaving(false);
            setHasChanges(false);
            toast.info(
              goingLive ? "Submitting for review…" : "Saving draft…",
            );
            navigate(
              goingLive
                ? "/studio/store?status=in_review"
                : "/studio/store?status=draft",
              { state: { publishingProductTaskId: task.id } },
            );
            void runProductPublishJob({
              taskId: task.id,
              ownerId: user?.id,
              title: productTitle,
              payload,
              finalStatus,
              pendingUploads: pendingUploads.map((u) => ({
                file: u.file,
                isPrimary: u.isPrimary,
                viewSlot: u.viewSlot,
              })),
              pendingCustomOrderDraft,
              acknowledgeContentPolicy: false,
              publishTaskScope: { ownerId: user?.id },
            });
            return;
          }

          if (createInFlightRef.current) return;
          createInFlightRef.current = true;
          ownsCollectionCreate = true;
          const shouldCreateAsDraftForUploads =
            pendingUploads.length > 0 && finalStatus === "ACTIVE";
          let created: Awaited<ReturnType<typeof productApi.createProduct>>;
          try {
            created = await productApi.createProduct(
              shouldCreateAsDraftForUploads ? { ...payload, status: "DRAFT" } : payload,
            );
            if (!created?.id) throw new Error('Product ID was not returned');
          } catch (error) {
            if (isDefinitiveCollectionCreateRejection(error)) throw error;
            createRecoveryRef.current = { scope: createScope };
            notifyProductStudioSync("product-create-unconfirmed");
            showCollectionRecovery();
            return;
          }
          createdProductId = created.id;
          try {
            const uploaded = await settleCollectionProductSetup(
              () => pendingCustomOrderDraft
                ? createCustomOrderConfigurationWithBasis(pendingCustomOrderDraft, created.id, form.title)
                : Promise.resolve(),
              pendingUploads.map((upload) => () =>
                productApi.uploadProductMedia(created.id, upload.file, upload.isPrimary, upload.viewSlot)),
            );
            if (uploaded.length) notifyProductStudioSync("product-media-uploaded", created.id);
            if (shouldCreateAsDraftForUploads) {
              const updated = await productApi.updateProduct(created.id, {
                ...payload,
                status: finalStatus,
                media: uploaded.map((item, index) => ({
                  fileUploadId: item.id,
                  viewSlot: toBackendMediaViewSlot(pendingUploads[index]?.viewSlot, index),
                  orderIndex: index,
                })),
                ...(created.stockVersion ? { expectedStockVersion: created.stockVersion } : {}),
              });
              queryClient.setQueryData(queryKeys.store.product(created.id, { includeDeleted: false }), updated);
              setContentStatus(String((updated as any).publicationStatus || (updated as any).status || finalStatus));
            }
          } catch {
            createRecoveryRef.current = { scope: createScope, productId: created.id };
            notifyProductStudioSync("product-create-incomplete", created.id);
            showCollectionRecovery(created.id);
            return;
          }

          const successMessage = isCollectionContext
            ? "Product added to collection."
            : effectiveDraft
              ? "Draft saved successfully"
              : "Product created successfully";
          notifyProductStudioSync("product-created", created.id);
          toast.success(successMessage);
          if (returnTo && returnContext === "collection") {
            const joiner = returnTo.includes("?") ? "&" : "?";
            const createdId = encodeURIComponent(created.id);
            if (collectionContextId) recordCollectionProductHandoff(collectionContextId, created.id, effectiveDraft);
            navigate(`${returnTo}${joiner}productId=${createdId}&createdProductId=${createdId}`);
            return;
          }
        }

        setHasChanges(false);
        if (!isEditMode && createdProductId) {
          navigate(`/studio/store?createdProductId=${createdProductId}`, { replace: true });
          return;
        }
        smartBack();
      } catch (error: any) {
        if (handleStockConflict(error)) return;

        const message =
          error?.response?.data?.message ||
          error?.message ||
          "Could not finish saving the product. Check Studio before trying again.";
        toast.error(
          mapCreatorMetadataError(
            message,
            "Could not finish saving the product. Check Studio before trying again.",
          ),
        );
      } finally {
        if (ownsCollectionCreate) createInFlightRef.current = false;
        if (!createInFlightRef.current) setSaving(false);
      }
    },
    [
      form,
      handleStockConflict,
      revealCustomOrderProblems,
      selectedFilterValueIds,
      hasDuplicateVariants,
      completedVariantCount,
      isEditMode,
      isCollectionFlow,
      isCollectionContext,
      collectionContextId,
      maxMediaCount,
      mediaUrls,
      navigate,
      smartBack,
      pendingMediaFiles,
      productId,
      variantTotalStock,
      effectiveInventoryStock,
      originalPrice,
      showPricePreview,
      notifyProductStudioSync,
      showCollectionRecovery,
      createScope,
      returnContext,
      returnTo,
      user,
      buildStructuredMediaPayload,
      productDetailQueryKey,
      queryClient,
    ],
  );

  const handlePriceChangeConfirm = useCallback(async () => {
    if(form.variants.some(row=>Boolean(getProductColorwayError(row.color)))){setShowPricePreview(false);toast.error(PRODUCT_COLORWAY_LENGTH_ERROR);goToStep(2);focusPublishField('variants');return;}
    if (preparingMediaRef.current) {
      toast.info("Wait for your images to finish preparing before saving.");
      return;
    }
    if (replacementRecoveryRequiredRef.current) {
      toast.error("Reopen the product to verify its images before saving.");
      return;
    }
    const pendingCustomOrderDraft =
      form.customOrderEnabled
        ? customOrderEditorRef.current?.buildConfigurationDraft() ?? null
        : null;

    if (form.customOrderEnabled && !pendingCustomOrderDraft) {
      setShowPricePreview(false);
      revealCustomOrderProblems();
      toast.dismiss();
      return;
    }

    setShowPricePreview(false);
    setSaving(true);
    try {
      const normalizedPendingStatus: FormState["status"] | null =
        isCollectionFlow ? "DRAFT" : pendingStatusOverride;
      const effectiveDraft = normalizedPendingStatus
        ? normalizedPendingStatus === "DRAFT"
        : pendingSaveDraft;
      const statusToPersist =
        normalizedPendingStatus ?? (effectiveDraft ? "DRAFT" : form.status);
      const draftMediaSlotEdit = effectiveDraft && productId === draftMediaSlotEditRef.current?.productId
        ? draftMediaSlotEditRef.current
        : null;
      const structuredMediaPayload =
        statusToPersist === "ACTIVE" ? buildStructuredMediaPayload() :
          draftMediaSlotEdit ? buildDraftMediaSlotPayload(mediaUrls) : undefined;
      const ensuredSku =
        form.sku?.trim() ||
        buildBaseSku({
          brandInitials: brandInitialsFromProfile(user),
          title: form.title,
        });

      const selectedCollectionId = isCollectionFlow
        ? collectionContextId || undefined
        : form.categoryId || undefined;

      const payloadCategoryTypeId = form.categoryTypeId || undefined;
      const payloadCategoryId = form.taxonomyCategoryId || undefined;
      const normalizedVariants =
        form.variants.length > 0
          ? assignMissingProductVariantSkus(ensuredSku,form.variants).map((v) => ({
              ...v,
              size: normalizeProductVariantSize(v.size) || undefined,
              color: v.color?.trim() || undefined,
              sku: v.sku?.trim() || undefined,
              price:
                typeof v.price === "number" && v.price > 0
                  ? v.price
                  : undefined,
              stock: Number.isFinite(v.stock) ? v.stock : 0,
            }))
          : undefined;

      const payload: ProductCreateDto = {
        title: effectiveDraft
          ? form.title.trim() || "Untitled Draft"
          : form.title.trim(),
        description: form.description.trim() || undefined,
        collectionId: selectedCollectionId,
        categoryId: payloadCategoryId,
        subCategoryId: payloadCategoryTypeId,
        categoryTypeId: payloadCategoryTypeId,
        gender: form.gender,
        tags: normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS),
        filterValueIds: selectedFilterValueIds,
        price: effectiveDraft
          ? form.price > 0
            ? form.price
            : minVariantPrice
          : form.price,
        compareAtPrice:
          form.onSale && form.compareAtPrice > 0
            ? form.compareAtPrice
            : undefined,
        costPerItem: form.costPerItem || undefined,
        ...(!productId ? { currency: form.currency } : {}),
        sku: ensuredSku,
        weight: form.weight || undefined,
        weightUnit: form.weightUnit,
        materials: form.materials || undefined,
        careInstructions: form.careInstructions || undefined,
        returnsEligible: form.returnsEligible,
        sustainabilityClaim: form.sustainabilityClaim,
        trackInventory: form.trackInventory,
        allowBackorders: form.allowBackorders,
        stock: effectiveInventoryStock,
        lowStockThreshold: form.lowStockThreshold,
        status: statusToPersist,
        isPhysicalProduct: form.isPhysicalProduct,
        customOrderEnabled: form.customOrderEnabled,
        mediaIds: form.mediaIds.length > 0 ? form.mediaIds : undefined,
        media:
          structuredMediaPayload && structuredMediaPayload.length > 0
            ? structuredMediaPayload
            : undefined,
        sizingMode: normalizeSizingMode(form.sizingMode),
        rtwSizeSystem:
          isRtwSizingMode(form.sizingMode)
            ? form.rtwSizeSystem || "ALPHA"
            : undefined,
        customMeasurementKeys:
          isCustomSizingMode(form.sizingMode)
            ? form.customMeasurementKeys
            : [],
        variants: normalizedVariants,
      };

      if (productId) {
        if (statusToPersist === "ACTIVE" && !isCollectionFlow) {
          await productApi.acknowledgeContentPolicy();
        }
        if (form.customOrderEnabled) {
          let saved = false;
          try {
            saved =
              (await customOrderEditorRef.current?.saveConfiguration({
                silentSuccess: true,
              })) === true;
          } catch (customOrderError: any) {
            throw new Error(
              customOrderError?.response?.data?.message ||
                "Custom-order setup could not be saved. Product changes were not saved.",
            );
          }
          if (!saved) {
            throw new Error(
              "Custom-order setup could not be saved. Product changes were not saved.",
            );
          }
        }

        const updated = await productApi.updateProduct(productId, { ...payload, expectedStockVersion: stockVersionRef.current });
        if (draftMediaSlotEditRef.current === draftMediaSlotEdit) draftMediaSlotEditRef.current = null;
        stockVersionRef.current = updated.stockVersion;
        queryClient.setQueryData(productDetailQueryKey, updated);
        setContentStatus(
          String((updated as any).publicationStatus || (updated as any).status || statusToPersist),
        );
      } else {
        const created = await productApi.createProduct(payload);
        try {
          if (pendingCustomOrderDraft) {
            await createCustomOrderConfigurationWithBasis(
              pendingCustomOrderDraft,
              created.id,
              form.title,
            );
          }
        } catch (customOrderError: any) {
          await rollbackCreatedProduct(created.id);
          throw new Error(
            customOrderError?.response?.data?.message ||
              customOrderError?.message ||
              "Custom-order setup could not be saved for the new product. The draft was rolled back.",
          );
        }
      }
      notifyProductStudioSync("product-updated", productId || undefined);
      toast.success(
        productId ? "Product updated successfully" : "Product created successfully",
      );
      setOriginalPrice(form.price); // Update tracked price
      setHasChanges(false);
      if (returnTo && isCollectionContext) {
        navigate(returnTo);
        return;
      }
      smartBack();
    } catch (error: any) {
      if (handleStockConflict(error)) return;
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to save product.";
      toast.error(
        mapCreatorMetadataError(
          message,
          "Failed to save product.",
        ),
      );
    } finally {
      setSaving(false);
      setPendingSaveDraft(false);
      setPendingStatusOverride(null);
    }
  }, [
    form,
      goToStep,
      focusPublishField,
      handleStockConflict,
    revealCustomOrderProblems,
    selectedFilterValueIds,
    user,
    isCollectionFlow,
    collectionContextId,
    pendingSaveDraft,
    pendingStatusOverride,
    effectiveInventoryStock,
    productId,
    navigate,
    smartBack,
    isCollectionContext,
    returnTo,
    notifyProductStudioSync,
    rollbackCreatedProduct,
    mediaUrls,
    buildStructuredMediaPayload,
    productDetailQueryKey,
    queryClient,
  ]);

  const triggerSave = useCallback(
    async (
      asDraft: boolean,
      options: {
        action: "draft" | "publish";
        forceStatus?: FormState["status"];
      },
    ) => {
      if (submitLockRef.current || saving || submitLocked) return;
      submitLockRef.current = true;
      setSubmitLocked(true);
      setSaveAction(options.action);
      try {
        await handleSave(asDraft, { forceStatus: options.forceStatus });
      } finally {
        submitLockRef.current = false;
        setSaveAction(null);
        setSubmitLocked(false);
      }
    },
    [handleSave, saving, submitLocked],
  );

  useEffect(() => {
    if (!user) return;
    if (!form.title.trim()) return;
    if (form.sku && form.sku.trim()) return;
    const nextSku = buildBaseSku({
      brandInitials: brandInitialsFromProfile(user),
      title: form.title,
    });
    setForm((prev) => ({ ...prev, sku: nextSku }));
  }, [user, form.title, form.sku]);

  useEffect(() => {
    if (!form.variants.length) return;
    const baseSku = form.sku?.trim();
    if (!baseSku) return;

    const nextVariants = assignMissingProductVariantSkus(baseSku,form.variants);
    if(nextVariants!==form.variants)setForm(prev=>({...prev,variants:nextVariants}));
  }, [form.sku, form.variants]);

  const normalizePending = useCallback(
    (
      items: Array<{
        id: string;
        tempId: string;
        file: File;
        previewUrl: string;
        isPrimary: boolean;
        viewSlot: MediaViewSlot;
      }>,
    ) => {
      return normalizePrimary(items);
    },
    [],
  );

  const pushMediaPreviews = useCallback(
    (
      files: File[],
      {
        makePrimary,
        replacingSlot = false,
        requestedSlot,
      }: { makePrimary: boolean; replacingSlot?: boolean; requestedSlot?: MediaViewSlot },
    ): Array<{
      id: string;
      tempId: string;
      file: File;
      previewUrl: string;
      isPrimary: boolean;
      viewSlot: MediaViewSlot;
    }> => {
      if (!files.length) return [];

      const remaining = Math.max(
        0,
        maxMediaCount - mediaUrls.length + (replacingSlot ? 1 : 0),
      );
      const toAdd = files.slice(0, remaining);
      if (toAdd.length === 0) {
        toast.error(`You can upload up to ${maxMediaCount} images`);
        return [];
      }

      const now = Date.now();
      const occupiedSlots = new Set(
        mediaUrls.map((item, index) => normalizeMediaViewSlot(item.viewSlot, index)),
      );
      const availableSlots = MEDIA_VIEW_SLOT_OPTIONS.slice(0, maxMediaCount)
        .map((option) => option.value)
        .filter((slot) => slot !== requestedSlot && !occupiedSlots.has(slot));
      const nextPending = toAdd.map((file, idx) => {
        const previewUrl = URL.createObjectURL(file);
        const tempId = `pending-${now}-${idx}-${Math.random().toString(16).slice(2)}`;
        const viewSlot =
          idx === 0 && requestedSlot
            ? requestedSlot
            : availableSlots[requestedSlot ? idx - 1 : idx] ?? normalizeMediaViewSlot(null, mediaUrls.length + idx);
        return {
          id: tempId,
          tempId,
          file,
          previewUrl,
          isPrimary: makePrimary && idx === 0,
          viewSlot,
        };
      });

      setPendingMediaFiles((prev) => {
        const merged = [...prev, ...nextPending];
        if (makePrimary && nextPending[0]) {
          return normalizePending(
            merged.map((m) => ({
              ...m,
              isPrimary: m.tempId === nextPending[0].tempId,
            })),
          );
        }
        return normalizePending(merged);
      });

      mediaRevisionRef.current++;

      setMediaUrls((prev) => {
        const mapped = nextPending.map((m) => ({
          id: m.tempId,
          url: m.previewUrl,
          isPrimary: false,
          viewSlot: m.viewSlot,
        }));
        const next = [...prev, ...mapped];
        if (makePrimary && mapped[0]) {
          return normalizePrimary(setPrimary(next, mapped[0].id));
        }
        return normalizePrimary(next);
      });

      return nextPending;
    },
    [mediaUrls, maxMediaCount, normalizePending],
  );

  const preprocessProductMediaFiles = useCallback(async (files: File[]) => {
    const policy = WEB_UPLOAD_POLICIES.productMedia;
    const maxSizeBytes = policy.maxSizeBytes;
    const targetSizeBytes = policy.preferredSizeBytes ?? maxSizeBytes;
    const isGif = (file: File) =>
      file.type.trim().toLowerCase() === 'image/gif' || /\.gif$/i.test(file.name);
    const prepareFile = async (file: File) => {
        if (isGif(file) && file.size <= maxSizeBytes) {
          return { ok: true as const, file, optimized: false };
        }

        try {
          const processed = await preprocessImageFile(file, {
            maxSizeBytes,
            preferredSizeBytes: targetSizeBytes,
          });
          if (processed.file.size <= maxSizeBytes) {
            return { ok: true as const, file: processed.file, optimized: !processed.skipped };
          }
        } catch {
          // A Safari/HEIC local-decode failure is recovered by the server pass.
        }

        try {
          if (!isGif(file)) {
            const transcoded = await getNormalizedImageFile(file);
            if (transcoded.size <= maxSizeBytes && transcoded.size < file.size) {
              return { ok: true as const, file: transcoded, optimized: true };
            }
          }
        } catch {
          /* Server normalize unavailable — fall through to raw checks. */
        }

        return { ok: false as const, file };
    };

    const prepResults: Awaited<ReturnType<typeof prepareFile>>[] = [];
    for (let index = 0; index < files.length; index += 2) {
      prepResults.push(
        ...(await Promise.all(files.slice(index, index + 2).map(prepareFile))),
      );
    }

    const validFiles = prepResults
      .filter((result) => result.ok)
      .map((result) => result.file);
    const optimizedCount = prepResults.filter((result) => result.ok && result.optimized).length;
    const failedCount = prepResults.length - validFiles.length;

    if (optimizedCount > 0) {
      toast.message(
        optimizedCount === 1
          ? "Optimized 1 image for faster upload"
          : `Optimized ${optimizedCount} images for faster upload`,
      );
    }

    if (failedCount > 0) {
      const limitMb = Math.round(maxSizeBytes / (1024 * 1024));
      toast.error(
        failedCount === 1
          ? `1 image is still over ${limitMb}MB after compression — try a smaller photo`
          : `${failedCount} images are still over ${limitMb}MB after compression — try smaller photos`,
      );
    }

    return validFiles;
  }, []);

  const processAndUploadFiles = async (
    selectedFiles: File[],
    targetSlot?: MediaViewSlot,
    replaceExisting?: () => Promise<boolean>,
    persistedReplacement?: ProductMediaPreview,
  ) => {
    if (preparingMediaRef.current || submitLockRef.current || saving || replacementRecoveryRequiredRef.current) return;
    const replacingSlot = Boolean(replaceExisting || persistedReplacement);
    if (persistedReplacement && (mediaHydrationCountRef.current > 0 || mediaWriteCountRef.current > 0 ||
        renderedMediaRevisionRef.current !== mediaRevisionRef.current || renderedMediaSnapshotRef.current !== mediaUrls)) {
      toast.info("Wait for the existing image changes to finish before replacing an image.");
      return;
    }
    const replacementRevision = mediaRevisionRef.current;

    if (!canAddMoreMedia && !replacingSlot) {
      toast.error(`You can upload up to ${maxMediaCount} images`);
      return;
    }

    const capacity = Math.max(0, maxMediaCount - mediaUrls.length + (replacingSlot ? 1 : 0));
    const candidates = selectedFiles.slice(0, targetSlot ? Math.min(capacity, 1) : capacity);
    if (!candidates.length) return;
    const batch = { urls: [] as string[] };
    preparingMediaRef.current = batch;
    persistedReplacementActiveRef.current = Boolean(persistedReplacement);
    setPreparingMedia(true);

    try {
      const slots = MEDIA_VIEW_SLOT_OPTIONS.slice(0, maxMediaCount)
        .map((option) => option.value)
        .filter((slot) => !mediaBySlot.has(slot));
      const previews = candidates.map((file, index) => {
        const url = URL.createObjectURL(file);
        batch.urls.push(url);
        const viewSlot = targetSlot ?? slots[index] ?? normalizeMediaViewSlot(null, mediaUrls.length + index);
        const isPrimary = mediaBySlot.get(viewSlot)?.isPrimary ?? (!hasPrimaryMedia && index === 0);
        return { id: `preparing-${index}`, url, viewSlot, isPrimary };
      });
      // Keep the original persisted image visible until the server confirms the swap.
      if (!persistedReplacement) setPreparingPreviews(previews);

      const files = await preprocessProductMediaFiles(candidates);
      if (preparingMediaRef.current !== batch || !files.length) return;
      if (persistedReplacement) {
        if (!isEditMode || !productId || !targetSlot || !persistedReplacement.fileUploadId) {
          toast.error("Reopen the product before replacing this image.");
          return;
        }
        const oldId = persistedReplacement.fileUploadId;
        if (mediaRevisionRef.current !== replacementRevision ||
            mediaHydrationCountRef.current > 0 || mediaWriteCountRef.current > 0) {
          toast.error("The images changed. Reopen the product before replacing this image.");
          return;
        }
        const expectedBefore = mediaUrls
          .filter((item) => item.fileUploadId && !item.id.startsWith("pending-"))
          .map((item, index) => ({
            id: item.fileUploadId,
            slot: normalizeMediaViewSlot(item.viewSlot, index),
            primary: Boolean(item.isPrimary),
          }));
        const matches = (fresh: ProductDto | null, expected: typeof expectedBefore) =>
          Boolean(fresh?.media && fresh.media.length === expected.length &&
            fresh.media.every((item, index) => {
              const same = expected[index];
              return (item.fileUploadId || item.id) === same.id &&
                normalizeMediaViewSlot(item.viewSlot, index) === same.slot &&
                Boolean(item.isPrimary) === same.primary;
            }));
        const localSnapshotUnchanged = () =>
          mediaRevisionRef.current === replacementRevision &&
          renderedMediaRevisionRef.current === replacementRevision && renderedMediaSnapshotRef.current === mediaUrls &&
          mediaHydrationCountRef.current === 0 && mediaWriteCountRef.current === 0;
        try {
          // Prior optimistic or concurrent media actions must be reconciled
          // before staging any new file.
          const before = await productApi.getProduct(productId, { freshInventory: true });
          if (preparingMediaRef.current !== batch) return;
          if (!localSnapshotUnchanged() || expectedBefore.length !== mediaUrls.length ||
              !matches(before, expectedBefore)) {
            throw new Error("Saved image order or cover changed");
          }
          const uploaded = await productApi.uploadProductMedia(
            productId, files[0], Boolean(persistedReplacement.isPrimary), targetSlot, oldId,
          );
          if (!uploaded?.id || uploaded.id === oldId || !uploaded.url) throw new Error("Replacement response was not confirmed");
          if (preparingMediaRef.current !== batch) return;
          // Recheck the authoritative saved media before allowing later save.
          // A concurrent edit to another slot/order must not be overwritten.
          const fresh = await productApi.getProduct(productId, { freshInventory: true });
          if (preparingMediaRef.current !== batch) return;
          const expected = expectedBefore.map((item) => item.id === oldId ? { ...item, id: uploaded.id } : item);
          if (!localSnapshotUnchanged() || !matches(fresh, expected)) {
            throw new Error("Saved image order or cover changed");
          }
          const next = normalizePrimary(mediaUrls.map((item) =>
            item.id === persistedReplacement.id
              ? { ...item, id: uploaded.id, fileUploadId: uploaded.id, url: uploaded.url }
              : item,
          ));
          mediaRevisionRef.current++;
          setMediaUrls(next);
          syncPersistedMediaIds(next);
          notifyProductStudioSync("product-media-uploaded", productId);
          toast.success("Image replaced");
        } catch {
          if (preparingMediaRef.current !== batch) return;
          // Even an error after upload could be a lost successful response.
          // Never issue a follow-up delete or retry against an uncertain slot.
          replacementRecoveryRequiredRef.current = true;
          let retained = false;
          try {
            const fresh = await productApi.getProduct(productId, { freshInventory: true });
            if (preparingMediaRef.current !== batch) return;
            retained = Boolean(fresh?.media?.some((item, index) =>
              (item.fileUploadId || item.id) === oldId &&
              normalizeMediaViewSlot(item.viewSlot, index) === targetSlot &&
              Boolean(item.isPrimary) === Boolean(persistedReplacement.isPrimary),
            ));
          } catch {
            // Unavailable fresh evidence also requires reopening the editor.
          }
          if (preparingMediaRef.current !== batch) return;
          const message = retained
            ? "The original image is still saved. Reopen the product before retrying."
            : "The replacement could not be confirmed. Reopen the product to verify its images before editing or retrying.";
          setReplacementRecoveryMessage(message);
          toast.error(message);
        }
        return;
      }
      // Only unsaved local previews may use the pre-existing local removal flow.
      if (replaceExisting && !(await replaceExisting())) return;
      if (preparingMediaRef.current !== batch) return;
      const queuedPreviews = pushMediaPreviews(files, {
        makePrimary: !hasPrimaryMedia || Boolean(targetSlot && mediaBySlot.get(targetSlot)?.isPrimary),
        replacingSlot,
        requestedSlot: targetSlot,
      });
      if (!queuedPreviews.length || !isEditMode || !productId) return;
      setPreparingPreviews([]);

      const results = await Promise.all(
        queuedPreviews.map(async (pending) => {
          try {
            const uploaded = await productApi.uploadProductMedia(
              productId,
              pending.file,
              pending.isPrimary,
              pending.viewSlot,
            );

            if (preparingMediaRef.current !== batch) return { ok: true as const, reason: null };

            mediaRevisionRef.current++;

            setMediaUrls((prev) => {
              const next = prev.map((item) =>
                item.id === pending.tempId
                  ? {
                      id: uploaded.id,
                      fileUploadId: uploaded.id,
                      url: uploaded.url,
                      isPrimary: item.isPrimary,
                      viewSlot:
                        normalizeMediaViewSlot(
                          uploaded.viewSlot ?? pending.viewSlot,
                        ),
                    }
                  : item,
              );
              const normalized = normalizePrimary(next);
              syncPersistedMediaIds(normalized);
              return normalized;
            });
            setPendingMediaFiles((prev) =>
              normalizePending(
                prev.filter((item) => item.tempId !== pending.tempId),
              ),
            );

            return { ok: true as const, reason: null };
          } catch (err) {
            if (preparingMediaRef.current !== batch) return { ok: true as const, reason: null };
            console.error("Upload failed", err);
            const reason =
              (err as any)?.response?.data?.message ??
              (err as any)?.response?.data?.error ??
              null;
            mediaRevisionRef.current++;
            setMediaUrls((prev) => {
              const next = normalizePrimary(
                prev.filter((item) => item.id !== pending.tempId),
              );
              syncPersistedMediaIds(next);
              return next;
            });
            setPendingMediaFiles((prev) =>
              normalizePending(
                prev.filter((item) => item.tempId !== pending.tempId),
              ),
            );
            return {
              ok: false as const,
              reason: typeof reason === 'string' && reason.trim() ? reason.trim() : null,
            };
          }
        }),
      );

      if (preparingMediaRef.current !== batch) return;
      const successCount = results.filter((result) => result.ok).length;
      const failedCount = results.length - successCount;
      const failureReasons = Array.from(
        new Set(
          results
            .map((result) => (result.ok ? null : result.reason))
            .filter((reason): reason is string => Boolean(reason)),
        ),
      );

      if (successCount > 0) {
        notifyProductStudioSync("product-media-uploaded", productId);
        toast.success(
          successCount === 1
            ? "Image uploaded"
            : `${successCount} images uploaded`,
        );
      }
      if (failedCount > 0) {
        const summary =
          failedCount === 1 ? "Failed to upload 1 image" : `Failed to upload ${failedCount} images`;
        toast.error(
          failureReasons.length === 1
            ? failureReasons[0]
            : failureReasons.length > 1
              ? `${summary}: ${failureReasons.join(' ')}`
              : summary,
        );
      }
    } catch {
      if (preparingMediaRef.current === batch) toast.error("Couldn't prepare the selected images.");
    } finally {
      if (preparingMediaRef.current === batch) {
        preparingMediaRef.current = null;
        persistedReplacementActiveRef.current = false;
        setPreparingPreviews([]);
        setPreparingMedia(false);
        batch.urls.forEach((url) => URL.revokeObjectURL(url));
      }
    }
  };

  const handleMediaFilesSelected: React.ChangeEventHandler<
    HTMLInputElement
  > = async (e) => {
    const selectedFiles = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith("image/"),
    );
    const targetSlot = pendingUploadSlotRef.current ?? undefined;
    pendingUploadSlotRef.current = null;
    e.target.value = "";
    if (!selectedFiles.length) return;
    if (targetSlot && mediaBySlot.has(targetSlot)) return;
    await processAndUploadFiles(selectedFiles, targetSlot);
  };



  const handleSwapMediaSlots = useCallback(
    (sourceSlot: string, targetSlot: string) => {
      if (persistedReplacementActiveRef.current || replacementRecoveryRequiredRef.current) return;
      const sourceSlotNormalized = normalizeMediaViewSlot(sourceSlot) as MediaViewSlot;
      const targetSlotNormalized = normalizeMediaViewSlot(targetSlot) as MediaViewSlot;
      if (sourceSlotNormalized === targetSlotNormalized) return;

      const sourceItem = mediaBySlot.get(sourceSlotNormalized);
      const targetItem = mediaBySlot.get(targetSlotNormalized);
      if (!sourceItem && !targetItem) return;
      if (productId) draftMediaSlotEditRef.current = { productId };

      const slotUpdates = new Map<string, MediaViewSlot>();
      if (sourceItem) slotUpdates.set(sourceItem.id, targetSlotNormalized);
      if (targetItem) slotUpdates.set(targetItem.id, sourceSlotNormalized);

      mediaRevisionRef.current++;

      setMediaUrls((prev) => {
        const next = prev.map((item) =>
          slotUpdates.has(item.id)
            ? { ...item, viewSlot: slotUpdates.get(item.id) as MediaViewSlot }
            : item,
        );
        const normalized = normalizePrimary(next);
        syncPersistedMediaIds(normalized);
        return normalized;
      });

      setPendingMediaFiles((prev) => {
        if (!prev.some((item) => slotUpdates.has(item.tempId))) return prev;
        return normalizePending(
          prev.map((item) =>
            slotUpdates.has(item.tempId)
              ? { ...item, viewSlot: slotUpdates.get(item.tempId) as MediaViewSlot }
              : item,
          ),
        );
      });

      setHasChanges(true);
      toast.success(
        `Swapped positions: ${getMediaViewSlotLabel(sourceSlotNormalized)} and ${getMediaViewSlotLabel(targetSlotNormalized)}`,
      );
    },
    [mediaBySlot, normalizePending, productId, syncPersistedMediaIds],
  );

  const displayMediaBySlot = useMemo(() => {
    if (!preparingPreviews.length) return mediaBySlot;
    const bySlot = new Map(mediaBySlot);
    preparingPreviews.forEach((item) => bySlot.set(item.viewSlot, item));
    return bySlot;
  }, [mediaBySlot, preparingPreviews]);
  const displayMedia = preparingPreviews.length ? [...displayMediaBySlot.values()] : mediaUrls;
  const lastDisplayMediaIndex = Math.max(0, displayMedia.length - 1);
  const displayedCarouselIndex = Math.min(carouselIndex, lastDisplayMediaIndex);

  useEffect(() => {
    setCarouselIndex((index) => Math.min(index, lastDisplayMediaIndex));
  }, [lastDisplayMediaIndex]);

  const slotGridMedia = useMemo(() => {
    const grid = new Map<MediaViewSlot, MediaSlotGridItem>();
    displayMediaBySlot.forEach((item, slot) => {
      grid.set(slot, {
        id: item.id,
        url: item.url,
        kind: "image",
        isCover: Boolean(item.isPrimary),
      });
    });
    return grid;
  }, [displayMediaBySlot]);

  const handleSetCover = useCallback(
    async (mediaId: string) => {
      if (!mediaId || persistedReplacementActiveRef.current || replacementRecoveryRequiredRef.current) return;
      mediaRevisionRef.current++;
      setMediaUrls((prev) => normalizePrimary(setPrimary(prev, mediaId)));
      setPendingMediaFiles((prev) =>
        normalizePending(
          prev.map((p) => ({ ...p, isPrimary: p.tempId === mediaId })),
        ),
      );

      if (isEditMode && productId && !mediaId.startsWith("pending-")) {
        mediaWriteCountRef.current++;
        try {
          await productApi.setPrimaryMedia(productId, mediaId);
          notifyProductStudioSync("product-media-primary", productId);
          toast.success("Cover image updated");
        } catch {
          toast.error("Failed to update cover image");
        } finally {
          mediaWriteCountRef.current--;
        }
      }
    },
    [isEditMode, normalizePending, notifyProductStudioSync, productId],
  );

  const handleDeleteMedia = useCallback(
    async (mediaId: string) => {
      if (replacementRecoveryRequiredRef.current || persistedReplacementActiveRef.current) return false;
      const target = mediaUrls.find((m) => m.id === mediaId);
      if (!target) return false;

      const pendingTarget = pendingMediaFiles.find((p) => p.tempId === mediaId);
      if (pendingTarget) {
        revokeBlobUrl(pendingTarget.previewUrl);
        pendingPreviewUrlsRef.current.delete(pendingTarget.tempId);
      }

      const nextMedia = normalizePrimary(
        mediaUrls.filter((m) => m.id !== mediaId),
      );
      mediaRevisionRef.current++;
      setMediaUrls(nextMedia);
      setPendingMediaFiles((prev) => prev.filter((p) => p.tempId !== mediaId));

      if (isEditMode && productId && !mediaId.startsWith("pending-")) {
        mediaWriteCountRef.current++;
        try {
          await productApi.deleteProductMedia(productId, mediaId);
          const orderedIds = nextMedia
            .map((m) => m.id)
            .filter((id) => !id.startsWith("pending-"));
          updateForm("mediaIds", orderedIds);
          if (target.isPrimary && orderedIds[0]) {
            await productApi.setPrimaryMedia(productId, orderedIds[0]);
          }
          notifyProductStudioSync("product-media-deleted", productId);
          toast.success("Image deleted");
        } catch {
          toast.error("Failed to delete image");
          mediaRevisionRef.current++;
          setMediaUrls((prev) => normalizePrimary([...prev, target]));
          return false;
        } finally {
          mediaWriteCountRef.current--;
        }
      }
      return true;
    },
    [
      isEditMode,
      mediaUrls,
      notifyProductStudioSync,
      pendingMediaFiles,
      productId,
      revokeBlobUrl,
      updateForm,
    ],
  );

  const handleDropFilesOnSlot = async (targetSlot: MediaViewSlot, files: File[]) => {
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;
    const existing = mediaBySlot.get(targetSlot);
    if (isEditMode && existing && !existing.id.startsWith("pending-")) {
      // Legacy URL-only rows have no authoritative expected upload ID. Refuse
      // replacement rather than guessing an ID or deleting the old image.
      if (!existing.fileUploadId || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(existing.fileUploadId)) {
        toast.error("Reopen the product before replacing this image.");
        return;
      }
      await processAndUploadFiles(images, targetSlot, undefined, existing);
      return;
    }
    await processAndUploadFiles(images, targetSlot, existing ? () => handleDeleteMedia(existing.id) : undefined);
  };

  const handleReorderMedia = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (!isEditMode || !productId || saving || submitLockRef.current ||
          draftMediaSlotEditRef.current?.productId === productId ||
          preparingMediaRef.current || persistedReplacementActiveRef.current ||
          replacementRecoveryRequiredRef.current || mediaHydrationCountRef.current ||
          mediaWriteCountRef.current || fromIndex === toIndex || toIndex < 0 ||
          toIndex >= mediaUrls.length || fromIndex === 0 || toIndex === 0 || !mediaUrls[0]?.isPrimary ||
          mediaUrls.some(item => !item.fileUploadId || item.id.startsWith("pending-")) ||
          renderedMediaSnapshotRef.current !== mediaUrls ||
          renderedMediaRevisionRef.current !== mediaRevisionRef.current) return;
      const snapshot = mediaUrls.map((item, index) => ({
        id: item.fileUploadId!,
        slot: normalizeMediaViewSlot(item.viewSlot, index),
        primary: Boolean(item.isPrimary),
      }));
      const nextMedia = reorderItems(mediaUrls, fromIndex, toIndex);
      const nextSnapshot = reorderItems(snapshot, fromIndex, toIndex);
      const matches = (fresh: ProductDto | null, expected: typeof snapshot) =>
        Boolean(fresh?.media && fresh.media.length === expected.length &&
          fresh.media.every((item, index) => {
            const same = expected[index];
            return (item.fileUploadId || item.id) === same.id &&
              normalizeMediaViewSlot(item.viewSlot, index) === same.slot &&
              Boolean(item.isPrimary) === same.primary;
          }));
      const revision = mediaRevisionRef.current;
      const batch = { urls: [] as string[] };
      preparingMediaRef.current = batch;
      persistedReplacementActiveRef.current = true;
      setPreparingMedia(true);
      const unchanged = () => preparingMediaRef.current === batch &&
        mediaRevisionRef.current === revision &&
        renderedMediaSnapshotRef.current === mediaUrls &&
        renderedMediaRevisionRef.current === revision &&
        mediaHydrationCountRef.current === 0 && mediaWriteCountRef.current === 0;
      try {
        const before = await productApi.getProduct(productId, { freshInventory: true });
        if (!unchanged() || !matches(before, snapshot)) throw new Error("Saved image order changed");
        await productApi.reorderProductMedia(productId, nextSnapshot.map(item => item.id), snapshot.map(item => item.id));
        const fresh = await productApi.getProduct(productId, { freshInventory: true });
        if (!unchanged() || !matches(fresh, nextSnapshot)) throw new Error("Saved image order changed");
        const selectedId = mediaUrls[displayedCarouselIndex]?.id;
        mediaRevisionRef.current++;
        setMediaUrls(nextMedia);
        if (selectedId) setCarouselIndex(Math.max(0, nextMedia.findIndex(item => item.id === selectedId)));
        syncPersistedMediaIds(nextMedia);
        notifyProductStudioSync("product-media-reordered", productId);
        toast.success("Image order saved");
      } catch {
        if (preparingMediaRef.current !== batch) return;
        // A lost successful response is ambiguous; keep the old preview and block
        // every subsequent media mutation/save until the authoritative editor reload.
        replacementRecoveryRequiredRef.current = true;
        const message = "Image order could not be confirmed. Reopen the product before editing or retrying.";
        setReplacementRecoveryMessage(message);
        toast.error(message);
      } finally {
        if (preparingMediaRef.current === batch) {
          preparingMediaRef.current = null;
          persistedReplacementActiveRef.current = false;
          setPreparingMedia(false);
        }
      }
    },
    [isEditMode, mediaUrls, notifyProductStudioSync, productId, saving, syncPersistedMediaIds, displayedCarouselIndex],
  );

  const handleDuplicate = useCallback(async () => {
    if (!productId) return;
    try {
      const duplicated = await productApi.duplicateProduct(productId);
      toast.success("Product duplicated");
      navigate(`/studio/store/products/${duplicated.id}/edit`);
    } catch {
      toast.error("Failed to duplicate product");
    }
  }, [productId, navigate]);

  const handleArchive = useCallback(async () => {
    if (!productId) return;
    try {
      await productApi.archiveProduct(productId);
      toast.success("Product archived");
      smartBack();
    } catch {
      toast.error("Failed to archive product");
    }
  }, [productId, smartBack]);

  const handleDelete = useCallback(async () => {
    if (!productId) return;
    const approved = await confirm({
      title: "Delete product?",
      message: "This action cannot be undone.",
      confirmText: "Delete",
      cancelText: "Cancel",
      isDestructive: true,
    });
    if (!approved) return;
    try {
      await productApi.deleteProduct(productId);
      toast.success("Product deleted");
      if (isCollectionContext && returnTo) {
        navigate(returnTo);
        return;
      }
      smartBack();
    } catch {
      toast.error("Failed to delete product");
    }
  }, [confirm, isCollectionContext, productId, navigate, returnTo, smartBack]);

  void handleDuplicate;
  void handleArchive;
  void handleDelete;

  const navigateBack = useCallback(() => {
    if (isCollectionContext && returnTo) {
      navigate(returnTo);
      return;
    }
    smartBack();
  }, [isCollectionContext, navigate, returnTo, smartBack]);

  const handleDiscard = useCallback(() => {
    if (hasChanges) {
      setShowDiscardPrompt(true);
      return;
    }
    navigateBack();
  }, [hasChanges, navigateBack]);

  const productReviewStatus = useMemo(
    () => normalizeContentReviewStatus(contentStatus),
    [contentStatus],
  );
  const productReviewHint = useMemo(
    () => reviewStateHint(productReviewStatus),
    [productReviewStatus],
  );


  if (requiresCatalogEmailVerification) {
    return <Navigate to={catalogVerificationRedirect} replace />;
  }

  if (requiresCatalogProfileSetup) {
    return <Navigate to={catalogProfileSetupRedirect} replace />;
  }

  if (loading) {
    return <StudioPageSkeleton variant="form" />;
  }

  const isDraftEditMode = isEditMode && form.status === "DRAFT";
  const isResubmission = needsResubmission(productReviewStatus);

  const submitKeepsCurrentStatus =
    isEditMode && !isDraftEditMode && !isCollectionContext && !isCollectionFlow;
  const isDraftOnlySubmit =
    isCollectionFlow ||
    (submitKeepsCurrentStatus &&
      (form.status === "DRAFT" || form.status === "ARCHIVED"));
  const blockingPublishFields: ProductPublishField[] = isDraftOnlySubmit
    ? []
    : [...step1Missing, ...step2Missing];
  const currentStepMissing =
    isDraftOnlySubmit || wizardStep === 3
      ? []
      : wizardStep === 1
        ? step1Missing
        : step2Missing;
  const hasCustomOrderIssues = !isDraftOnlySubmit && form.customOrderEnabled && customOrderIssues.length > 0;
  const canAdvanceFromCurrentStep = currentStepMissing.length === 0 && !(wizardStep === 2 && hasCustomOrderIssues);

  const handleContinue = () => {
    if (canAdvanceFromCurrentStep) {
      setPublishValidationNotice(null);
      goToStep((wizardStep + 1) as 1 | 2 | 3);
      return;
    }

    if (wizardStep === 2 && hasCustomOrderIssues && currentStepMissing.length === 0) {
      revealCustomOrderProblems();
      return;
    }

    currentStepMissing.forEach(markPublishFieldTouched);
    const firstMissing = currentStepMissing[0];
    if (firstMissing) {
      focusPublishField(firstMissing);
      setPublishValidationNotice({
        title: 'Step Incomplete',
        description: `Complete the required fields below to proceed to the next step:`,
        missingFields: currentStepMissing.map((f) => ({
          label: PRODUCT_PUBLISH_FIELD_LABEL[f],
          onClick: () => focusPublishField(f),
        })),
        primaryAction: {
          label: `Fix ${PRODUCT_PUBLISH_FIELD_LABEL[firstMissing]}`,
          onClick: () => focusPublishField(firstMissing),
        },
      });
      toast.dismiss();
      toast.error(
        `${PRODUCT_PUBLISH_FIELD_LABEL[firstMissing]} is needed before you continue.`,
        { id: 'product-publish-validation' }
      );
    }
  };

  return (
    <div className={`flex flex-col bg-transparent text-theme font-sans ${isEmbeddedMobile ? 'flex-1' : 'pb-20 lg:min-h-dvh lg:pb-0'}`}>
      {/* Main Content Area */}
      <main className={`flex-1 w-full max-w-7xl mx-auto px-3 py-3 sm:px-5 sm:py-5 pb-3 sm:pb-4`}>
        <div className="mb-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:mb-6">
          <div className="flex flex-col gap-1">
            <div className="flex items-center text-xs text-theme-secondary gap-2">
              {isCollectionContext ? (
                <>
                  <button
                    onClick={() => navigate("/studio/store?view=collections")}
                    className="hover:text-theme transition-colors flex items-center"
                  >
                    <ArrowLeft className="w-3 h-3 mr-1" /> Collections
                  </button>
                  <span>/</span>
                  <button
                    onClick={() =>
                      navigate(returnTo || "/studio/store/collections/new")
                    }
                    className="hover:text-theme transition-colors"
                  >
                    Create Collection
                  </button>
                  <span>/</span>
                  <span>{isEditMode ? "Edit Product" : "Add Product"}</span>
                </>
              ) : (
                <>
                  <button
                    onClick={handleDiscard}
                    aria-label={isShopEditorPath ? "Back" : undefined}
                    className={isShopEditorPath
                      ? "grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2"
                      : "hover:text-theme transition-colors flex items-center"}
                  >
                    {isShopEditorPath ? <span aria-hidden="true">👈</span> : <><ArrowLeft className="w-3 h-3 mr-1" /> Back</>}
                  </button>
                  <span>/</span>
                  <span>{pageTitle}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-theme flex items-center gap-2">
                {pageTitle}
              </h1>
              {isEditMode && form.title && (
                <span className="text-sm text-theme-secondary">• {form.title}</span>
              )}
              {isEditMode && (
                <div className="relative group">
                  <button
                    className={`flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${getContentStatusTone(contentStatus ?? form.status)}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {getContentStatusLabel(contentStatus ?? form.status)}
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto justify-end">
            {/* Action buttons removed - duplicate/archive/delete should be done from Store page */}
          </div>
        </div>

        {isEditMode && productId ? (
          <ReviewFeedbackBanner productId={productId} fallbackNote={reviewNoteParam} />
        ) : null}

        {/* Wizard progress stepper — jumpable, fillers reflect live completion */}
        <div ref={wizardTopRef} className="mb-6 sm:mb-8">
          <div className="mx-auto flex w-full max-w-3xl items-center">
            {([
              { n: 1 as const, label: "Details", done: step1Complete },
              { n: 2 as const, label: "Operations", done: step2Complete },
              { n: 3 as const, label: "Review", done: false },
            ]).map((s, i, arr) => {
              const isActive = wizardStep === s.n;
              return (
                <React.Fragment key={s.n}>
                  <button
                    type="button"
                    onClick={() => goToStep(s.n)}
                    className="flex shrink-0 flex-col items-center gap-1.5"
                    aria-current={isActive ? "step" : undefined}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                        isActive ? "bg-[color:var(--text-primary)] text-[color:var(--surface-primary)]" : s.done ? "bg-purple-600/15 text-purple-600 dark:text-purple-300 font-bold" : "surface-control text-theme-secondary"
                      }`}
                    >
                      {s.done && !isActive ? (
                        <CheckCircle className="h-5 w-5" />
                      ) : (
                        s.n
                      )}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        isActive ? "text-theme" : "text-theme-secondary"
                      }`}
                    >
                      {s.label}
                    </span>
                  </button>
                  {i < arr.length - 1 && (
                    <div className="mx-2 mb-5 h-0.5 flex-1 overflow-hidden rounded-full surface-control">
                      <div
                        className={`h-full rounded-full bg-purple-600 transition-all duration-500 ${
                          s.done ? "w-full" : "w-0"
                        }`}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Persistent Validation Notice */}
        {publishValidationNotice && (
          <div className="mx-auto w-full max-w-4xl px-4 pt-2 sm:px-6">
            <ValidationActionNotice
              title={publishValidationNotice.title}
              description={publishValidationNotice.description}
              missingFields={publishValidationNotice.missingFields}
              primaryAction={publishValidationNotice.primaryAction}
              onDismiss={() => setPublishValidationNotice(null)}
            />
          </div>
        )}

        {/* STEP 1 — Details: Media + Basic Information */}
        <div className={wizardStep === 1 ? "" : "hidden"}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* LEFT COLUMN: Media — sticky rail so it stays in view while the long
              details column scrolls, instead of leaving a tall empty gap and
              pushing overall page height down. */}
          <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-6 lg:self-start">
            {/* Media Gallery */}
            <div
              id="product-media-section"
              className="scroll-mt-24 space-y-4"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-theme">
                  Media
                </h3>
                <span className="text-xs text-theme-secondary">
                  {mediaUrls.length} of {maxMediaCount} used
                </span>
              </div>

              <input
                ref={mediaFileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                data-testid="product-media-input"
                onChange={handleMediaFilesSelected}
              />

              {/* Carousel for media (shows one at a time with navigation) */}
              {displayMedia.length > 0 ? (
                <div className="relative">
                  {/*
                    Main preview, sized by the media — the same treatment the
                    design creation screen uses.

                    This was a fixed `aspect-[4/5]` box with `object-contain`,
                    so a portrait garment shot — which is most of them — sat
                    letterboxed inside a ratio it does not have, showing small
                    with bars down both sides. That is the "just shows all the
                    contents with a small view of each" report: the grid below
                    was doing the real work because the preview above it was not
                    big enough to be one.

                    A min-height that grows with the breakpoint and an 85vh
                    ceiling lets the photograph decide, exactly as design
                    creation does, while still never running off the screen.
                  */}
                  <div className="relative flex max-h-[85vh] min-h-[300px] w-full items-center justify-center overflow-hidden rounded-2xl border-0 shadow-[0_4px_24px_-4px_rgba(168,85,247,0.12)] dark:shadow-[0_4px_24px_-4px_rgba(147,51,234,0.25)] bg-gradient-to-br from-white via-purple-50/20 to-purple-100/30 dark:from-[#171026] dark:to-[#0e0817] sm:min-h-[440px] lg:min-h-[620px]">
                    {displayMedia[displayedCarouselIndex] && (
                      <>
                        <MediaRenderer
                          kind="image"
                          src={displayMedia[displayedCarouselIndex].url}
                          alt="Product"
                          fit="contain"
                          maxHeightClassName="max-h-[85vh]"
                          maxWidthClassName="max-w-full"
                          className="flex h-full w-full items-center justify-center"
                          mediaClassName="h-full w-full object-contain"
                        />

                        {/* Slot label overlay */}
                        <div className="absolute top-2 left-2 flex items-center gap-1.5">
                          {displayMedia[displayedCarouselIndex].isPrimary && (
                            <span className="px-2 py-1 bg-black/70 backdrop-blur-sm rounded text-[10px] font-semibold text-white">
                              Cover
                            </span>
                          )}
                          <span className="px-2 py-1 bg-black/60 backdrop-blur-sm rounded text-[10px] font-medium text-white/90">
                            {displayedCarouselIndex + 1}. {getMediaViewSlotLabel(
                              normalizeMediaViewSlot(
                                displayMedia[displayedCarouselIndex].viewSlot,
                                displayedCarouselIndex,
                              ),
                            )}
                          </span>
                        </div>

                        {/* Action buttons - Set cover + Delete only */}
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-2 px-3 py-3 bg-gradient-to-t from-black/80 to-transparent">
                          {!displayMedia[displayedCarouselIndex].isPrimary && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSetCover(displayMedia[displayedCarouselIndex].id)
                              }
                              className="px-3 py-1.5 rounded-lg bg-white/20 backdrop-blur-sm hover:bg-white/30 text-white text-sm font-medium flex items-center gap-1.5"
                              disabled={preparingMedia || saving}
                              title="Set this image as the product cover"
                            >
                              <span>⭐</span>
                              <span>Set Cover</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              handleDeleteMedia(displayMedia[displayedCarouselIndex].id);
                              setCarouselIndex(Math.max(0, displayedCarouselIndex - 1));
                            }}
                            className="p-2 rounded-lg bg-red-500/80 backdrop-blur-sm hover:bg-red-600 text-white"
                            disabled={preparingMedia || saving}
                            title="Delete this image"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}

                    {/* Navigation arrows */}
                    {displayMedia.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselIndex(Math.max(0, displayedCarouselIndex - 1))
                          }
                          disabled={displayedCarouselIndex === 0}
                          className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 backdrop-blur-sm text-white hover:bg-black/70 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          aria-label="Previous image"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselIndex(
                              Math.min(displayMedia.length - 1, displayedCarouselIndex + 1),
                            )
                          }
                          disabled={displayedCarouselIndex === displayMedia.length - 1}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 backdrop-blur-sm text-white hover:bg-black/70 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          aria-label="Next image"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Dot indicators + add button */}
                  <div className="flex items-center justify-center gap-2 mt-3">
                    {displayMedia.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCarouselIndex(idx)}
                        className={`w-2.5 h-2.5 rounded-full transition-all ${
                          idx === displayedCarouselIndex
                            ? "bg-purple-600 scale-110"
                            : "surface-control-muted hover:bg-gray-400"
                        }`}
                        aria-label={`Go to image ${idx + 1}`}
                      />
                    ))}
                    {canAddMoreMedia && (
                      <button
                        type="button"
                        onClick={() => {
                          pendingUploadSlotRef.current = null;
                          mediaFileInputRef.current?.click();
                        }}
                        disabled={preparingMedia || saving}
                        className="w-6 h-6 rounded-full border-2 border-dashed border-theme-strong flex items-center justify-center text-gray-400 hover:text-purple-500 transition-all"
                        aria-label="Add more images"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    pendingUploadSlotRef.current = null;
                    mediaFileInputRef.current?.click();
                  }}
                  disabled={preparingMedia || saving}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async (e) => {
                    e.preventDefault();
                    const files = Array.from(e.dataTransfer.files).filter((f) =>
                      f.type.startsWith("image/"),
                    );
                    if (files.length > 0) {
                      await processAndUploadFiles(files);
                    }
                  }}
                  className="group aspect-[4/3] w-full rounded-2xl border-2 border-dashed border-gray-300/80 bg-gray-50/50 hover:bg-purple-50/5 dark:border-white/15 dark:bg-white/[0.02] flex items-center justify-center transition-all cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-white/10 flex items-center justify-center text-purple-600 transition-colors group-hover:bg-purple-200">
                    <Plus className="w-6 h-6" />
                  </div>
                </button>
              )}

              {preparingMedia && (
                <p role="status" className="text-xs text-theme-secondary">
                  {isEditMode ? "Preparing and uploading images…" : "Preparing images…"}
                </p>
              )}
              {replacementRecoveryMessage && (
                <p role="alert" className="text-sm text-theme-secondary">{replacementRecoveryMessage}</p>
              )}
              <MediaSlotGrid
                className="mt-4"
                mediaBySlot={slotGridMedia}
                maxSlots={maxMediaCount}
                missingRequiredSlots={missingRequiredProductMediaSlots}
                selectedId={displayMedia[displayedCarouselIndex]?.id ?? null}
                disabled={saving || preparingMedia || Boolean(replacementRecoveryMessage)}
                canAddMore={canAddMoreMedia}
                onPickForSlot={(slot) => openMediaPickerForSlot(slot)}
                onSelect={(item) => {
                  const idx = displayMedia.findIndex((media) => media.id === item.id);
                  if (idx !== -1) setCarouselIndex(idx);
                }}
                onDelete={(item) => void handleDeleteMedia(item.id)}
                onSetCover={(item) => void handleSetCover(item.id)}
                onSlotDrop={(from, to) => handleSwapMediaSlots(from, to)}
                onDropFiles={(slot, files) => void handleDropFilesOnSlot(slot, files)}
              />

              {isEditMode && mediaUrls.length > 1 && mediaUrls.every(item => item.fileUploadId && !item.id.startsWith("pending-")) && (
                <section aria-label="Saved image order" className="mt-4">
                  <p className="text-sm font-medium text-theme-primary">Image order</p>
                  <p className="text-xs text-theme-secondary">Move other images earlier or later. The cover stays first.</p>
                  {draftMediaSlotEditRef.current?.productId === productId && <p role="status" className="text-xs text-theme-secondary">Save your view-slot changes before reordering.</p>}
                  {!mediaUrls[0]?.isPrimary && <p role="status" className="text-xs text-theme-secondary">Reordering is unavailable until the saved cover is first.</p>}
                  <ol className="mt-2 space-y-1">
                    {mediaUrls.map((item, index) => (
                      <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                        <span>{index + 1}. {normalizeMediaViewSlot(item.viewSlot, index).replaceAll("_", " ")}{item.isPrimary ? " · Cover" : ""}</span>
                        <span className="flex gap-2">
                          <button type="button" aria-label={`Move image ${index + 1} earlier`} disabled={index <= 1 || !mediaUrls[0]?.isPrimary || draftMediaSlotEditRef.current?.productId === productId || saving || preparingMedia || Boolean(replacementRecoveryMessage)} onClick={() => void handleReorderMedia(index, index - 1)}><ChevronUp aria-hidden="true" size={20} /></button>
                          <button type="button" aria-label={`Move image ${index + 1} later`} disabled={index === 0 || index === mediaUrls.length - 1 || !mediaUrls[0]?.isPrimary || draftMediaSlotEditRef.current?.productId === productId || saving || preparingMedia || Boolean(replacementRecoveryMessage)} onClick={() => void handleReorderMedia(index, index + 1)}><ChevronDown aria-hidden="true" size={20} /></button>
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {publishErrors.media && mediaUrls.length > 0 && (
                <p className="mt-3 text-xs text-orange-500">
                  {publishErrors.media}
                </p>
              )}

              {publishErrors.cover && (
                <p className="mt-3 text-xs text-orange-500">
                  {publishErrors.cover}
                </p>
              )}

              <div className="pt-4">
                <p className="text-xs text-theme-secondary">
                  Up to 6 images • Cover required when images exist
                </p>
                <p className="text-[11px] text-theme-secondary mt-1">
                  Minimum 4 images required: front, left, right, and back.
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Details — widened to take the space freed by the
              narrower sticky media rail. */}
          <div className="space-y-6 lg:col-span-7">
            {/* Basic Info — same collapsible card language as Create Design */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-2 border-l-2 border-purple-500 pl-2.5">
                <span className="text-base">📝</span>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-theme-secondary">
                  Basic Information
                </h2>
              </div>

              <div className="space-y-4">
                <Input
                  id="product-title-field"
                  label="Product Title"
                  required
                  type="text"
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  onBlur={() => markPublishFieldTouched("title")}
                  error={fieldError("title")}
                  placeholder="Enter product title"
                  data-testid="product-title-input"
                />

                <div className="space-y-4" id="product-category-section">
                        {/* Group 1: Category & Subcategory */}
                        <div className="grid min-w-0 grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:gap-4">
                          <div className="min-w-0">
                            <UniversalSelect
                              label="What is it?"
                              required
                              error={fieldError("taxonomyCategoryId")}
                              value={form.taxonomyCategoryId}
                              onChange={(value) => {
                                markPublishFieldTouched("taxonomyCategoryId");
                                updateForm("taxonomyCategoryId", value);
                              }}
                              options={taxonomyCategorySelectOptions}
                              placeholder={
                                categoriesLoading
                                  ? 'Loading categories...'
                                  : 'Choose what this item is'
                              }
                              disabled={
                                categoriesLoading ||
                                taxonomyCategorySelectOptions.length === 0
                              }
                              searchable
                              emptyMessage="No categories available"
                              optionAllowWrap
                              selectedAllowWrap
                              showSelectionMark
                              menuLayer="modal"
                            />
                          </div>

                          <div className="min-w-0">
                            <UniversalSelect
                              label="Garment type"
                              required
                              error={fieldError("categoryTypeId")}
                              value={form.categoryTypeId}
                              onChange={(value) => {
                                markPublishFieldTouched("categoryTypeId");
                                updateForm("categoryTypeId", value);
                              }}
                              options={subCategorySelectOptions}
                              placeholder={
                                form.taxonomyCategoryId ||
                                availableCategoryTypes.length > 0
                                  ? 'Choose a garment type'
                                  : 'Select a category first'
                              }
                              disabled={
                                (!form.taxonomyCategoryId &&
                                  availableCategoryTypes.length === 0 &&
                                  subCategorySelectOptions.length === 0) ||
                                categoriesLoading
                              }
                              searchable
                              emptyMessage={
                                form.taxonomyCategoryId ||
                                availableCategoryTypes.length > 0
                                  ? 'No sub-categories available'
                                  : 'Select a category first'
                              }
                              optionAllowWrap
                              selectedAllowWrap
                              showSelectionMark
                              menuLayer="modal"
                            />
                          </div>
                        </div>

                        {/* Group 2: Audience & Collection */}
                        <div className="grid min-w-0 grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:gap-4">
                          <div className="min-w-0">
                            <UniversalSelect
                              label="Who is it for?"
                              required
                              error={fieldError("gender")}
                              value={form.gender}
                              onChange={(value) => {
                                markPublishFieldTouched("gender");
                                updateForm("gender", value as CreatorAudience);
                              }}
                              options={CREATOR_AUDIENCE_OPTIONS.map((option) => ({
                                value: option.value,
                                label: option.label,
                              }))}
                              disabled={saving}
                              optionAllowWrap
                              selectedAllowWrap
                              showSelectionMark
                              menuLayer="modal"
                            />
                          </div>

                          <div className="min-w-0">
                            <UniversalSelect
                              label="Collection (optional)"
                              value={
                                form.categoryId || STANDALONE_COLLECTION_VALUE
                              }
                              onChange={(value) =>
                                handleCollectionChange(
                                  value === STANDALONE_COLLECTION_VALUE
                                    ? ''
                                    : value,
                                )
                              }
                              options={collectionSelectOptions}
                              placeholder={
                                collectionsLoading
                                  ? 'Loading collections...'
                                  : 'No collection (standalone)'
                              }
                              disabled={collectionsLoading || isCollectionFlow}
                              searchable
                              emptyMessage="No collections available"
                              optionAllowWrap
                              selectedAllowWrap
                              showSelectionMark
                              menuLayer="modal"
                            />
                            <p className="mt-1.5 text-[11px] text-theme-secondary">
                              {collectionsLoading
                                ? 'Loading collections…'
                                : categories.length
                                  ? 'Optional. Use only if this product belongs in a store collection.'
                                  : 'No collections yet — product can stay standalone.'}
                              {!collectionsLoading && categories.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const suffix = productId
                                      ? `?productId=${encodeURIComponent(productId)}`
                                      : '';
                                    navigate(
                                      `/studio/store/collections/new${suffix}`,
                                    );
                                  }}
                                  className="ml-1 font-semibold text-purple-600 hover:text-purple-700"
                                >
                                  Create collection
                                </button>
                              ) : null}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div id="product-style-details-field">
                        <p className="mb-2 text-xs text-theme-secondary break-words">For patterned textiles, select Multicolor and relevant Color families (e.g. Blue and White), then Fabric (e.g. Adire). These describe discovery, not additional stock variants.</p>
                        <FilterSelector
                          value={filterSelection}
                          onChange={(next) => {
                            markPublishFieldTouched("styleDetails");
                            setFilterSelection(next);
                          }}
                          entityType="PRODUCT"
                          onTagSuggestions={setTagSuggestions}
                        />
                        {fieldError("styleDetails") && (
                          <p className="mt-1.5 text-xs text-red-500">
                            {fieldError("styleDetails")}
                          </p>
                        )}
                        {selectedFilterValueIds.length > 8 && (
                          <p className="mt-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                            ⚠️ {selectedFilterValueIds.length} style details selected — fewer,
                            precise details improve discovery and buyer trust.
                          </p>
                        )}
                      </div>

                      <div id="product-hashtags-field">
                        <label className="text-[11px] font-semibold text-theme-secondary mb-1.5 flex items-center">
                          Hashtags (up to {MAX_PRODUCT_TAGS})
                          <span className="text-purple-500 ml-1">*</span>
                          <InfoTooltip text={CREATOR_METADATA_HELP.hashtags} />
                        </label>
                        {tagSuggestions.length > 0 && (
                          <div className="mb-2">
                            <p className="text-xs text-theme-secondary mb-1.5">
                              Suggested tags from filters:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {tagSuggestions
                                .filter((t) => !form.tags.includes(t))
                                .slice(0, 12)
                                .map((suggestion) => (
                                  <button
                                    key={suggestion}
                                    type="button"
                                    onClick={() => changeProductHashtag(suggestion, false)}
                                    className="tag-badge-outline px-2.5 py-1.5 rounded-full text-[12px] font-medium sm:py-1"
                                  >
                                    + {normalizeHashtagLabel(suggestion)}
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowTagPicker(true)}
                          className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gray-200 bg-purple-50 px-3 py-1.5 text-[12px] font-semibold text-purple-700 transition hover:bg-purple-100 dark:border-white/10 dark:bg-purple-500/10 dark:text-purple-300 dark:hover:bg-purple-500/20"
                        >
                          🔎 See more hashtags ({form.tags.length}/{MAX_PRODUCT_TAGS})
                        </button>
                        <div className="surface-control flex min-h-[42px] items-center gap-2 rounded-lg border border-gray-200/60 px-3 py-2 shadow-sm dark:border-white/10">
                          <input
                            type="text"
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={handleTagKeyDown}
                            placeholder="Add hashtag..."
                            className="placeholder-theme bg-transparent border-none outline-none text-sm text-theme w-24 flex-1 p-0 focus:ring-0"
                          />
                          <button
                            type="button"
                            onClick={handleAddTag}
                            className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-500 transition"
                          >
                            Add
                          </button>
                        </div>
                        {form.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {form.tags.map((tag, index) => (
                              <Tag
                                key={tag}
                                label={normalizeHashtagLabel(tag)}
                                color={getTagColor(tag, index)}
                                size="sm"
                                rightIcon={
                                  <X
                                    className="w-3.5 h-3.5 cursor-pointer"
                                    onClick={() => handleRemoveTag(tag)}
                                  />
                                }
                                className="gap-1"
                              />
                            ))}
                          </div>
                        )}
                        {fieldError("tags") ? (
                          <p className="mt-1 text-xs text-red-500">
                            {fieldError("tags")}
                          </p>
                        ) : (
                          <p className="text-[11px] text-theme-secondary mt-1">
                            Add one tag at a time. Use Enter or the Add button.
                          </p>
                        )}
                        <HashtagPickerModal
                          open={showTagPicker}
                          onClose={() => setShowTagPicker(false)}
                          selected={form.tags}
                          onToggle={handleToggleTagFromPicker}
                          maxTags={MAX_PRODUCT_TAGS}
                          extraSuggestions={tagSuggestions}
                        />
                      </div>

                      <Textarea
                        id="product-description-field"
                        label="Description"
                        required
                        error={fieldError("description")}
                        rows={4}
                        placeholder="Describe your product..."
                        value={form.description}
                        onChange={(e) =>
                          updateForm("description", e.target.value)
                        }
                        onBlur={() => markPublishFieldTouched("description")}
                      />
                    </div>
                  </div>

        </div>
        </div>
        </div>

        {/* STEP 2 — Operations: Pricing, Variants, Inventory & Shipping, Sizing, Fulfillment, Additional Details */}
        <div className={wizardStep === 2 ? "" : "hidden"}>
        <div className="mx-auto w-full max-w-4xl">
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-2 border-l-2 border-purple-500 pl-2.5">
                <span className="text-base">⚙️</span>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-theme-secondary">
                  Product Operations
                </h2>
              </div>
              <div className="space-y-4">
                {/* Pricing */}
                <div
                  id="product-pricing-section"
                  className="scroll-mt-24 py-2 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => toggleSection("pricing")}
                      className="flex items-center gap-2 text-left"
                    >
                      <h2 className="text-base font-medium text-theme">
                        Pricing
                      </h2>
                      {collapsedSections.pricing ? (
                        <ChevronDown className="h-4 w-4 text-[color:var(--text-secondary)]" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-[color:var(--text-secondary)]" />
                      )}
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-theme-secondary">
                        On Sale
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.onSale}
                          onChange={(e) =>
                            updateForm("onSale", e.target.checked)
                          }
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 surface-control peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-purple-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600" />
                      </label>
                    </div>
                  </div>

                  {!collapsedSections.pricing && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 items-start">
                      <MoneyField
                        label="Price"
                        required
                        error={fieldError("price")}
                        value={form.price || ""}
                        numeric onValueChange={(raw) =>
                          updateForm("price", Number(raw))
                        }
                        onBlur={() => markPublishFieldTouched("price")}
                        placeholder="0"
                        startIcon={
                          <span className="text-theme-secondary text-xs">
                            {currencyPrefix}
                          </span>
                        }
                        data-testid="product-price-input"
                        inputSize="sm"
                        className="[&_label]:text-xs [&_label]:mb-1"
                      />
                      <MoneyField
                        label="Sale Price"
                        value={form.compareAtPrice || ""}
                        numeric onValueChange={(raw) =>
                          updateForm("compareAtPrice", Number(raw))
                        }
                        placeholder="0"
                        disabled={!form.onSale}
                        startIcon={
                          <span className="text-theme-secondary text-xs">
                            {currencyPrefix}
                          </span>
                        }
                        inputSize="sm"
                        className="[&_label]:text-xs [&_label]:mb-1"
                      />
                      <div>
                        <MoneyField
                          label="Cost per Item"
                          value={form.costPerItem || ""}
                          numeric onValueChange={(raw) =>
                            updateForm("costPerItem", Number(raw))
                          }
                          placeholder="0"
                          startIcon={
                            <span className="text-theme-secondary text-xs">
                              {currencyPrefix}
                            </span>
                          }
                          inputSize="sm"
                          className="[&_label]:text-xs [&_label]:mb-1"
                        />
                        {profitMargin.margin > 0 && (
                          <p className="text-[10px] text-gray-500 mt-1 break-words">
                            Margin: {profitMargin.margin}% • Profit:{" "}
                            {formatCurrency(profitMargin.profit, form.currency)}
                          </p>
                        )}
                      </div>
                      {form.customOrderEnabled ? (
                        <div className="col-span-full rounded-xl bg-[color:var(--wiez-surface-subtle)] p-2.5">
                          <div className="grid grid-cols-2 gap-2.5">
                            <Input
                              label="Included fabric yards"
                              inputMode="decimal"
                              value={includedFabricYards}
                              onChange={(event) => setIncludedFabricYards(event.target.value)}
                              placeholder="e.g. 2.5"
                              disabled={saving}
                              inputSize="sm"
                              className="[&_label]:mb-1 [&_label]:text-xs"
                            />
                            <MoneyField
                              label="Fabric selling price per yard"
                              value={fabricSellingRate}
                              onValueChange={(raw) => setFabricSellingRate(raw)}
                              placeholder="e.g. 4000"
                              disabled={saving}
                              startIcon={<span className="text-theme-secondary text-xs" aria-hidden="true">{currencyPrefix}</span>}
                              inputSize="sm"
                              className="[&_label]:mb-1 [&_label]:text-xs"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-theme-secondary" aria-live="polite">
                              {fabricSuggestion ? (
                                <>Suggested production charge: <strong>{formatCurrency(Number(fabricSuggestion.baseProductionCharge), form.currency, 2)}</strong></>
                              ) : includedFabricYards && fabricSellingRate ? (
                                "Use positive amounts with up to two decimal places. Fabric must cost less than the regular product price."
                              ) : "Regular price minus the cost of the included fabric."}
                            </p>
                            <button
                              type="button"
                              onClick={() => void applyFabricPricing()}
                              disabled={!fabricSuggestion || saving}
                              className="surface-control rounded-lg px-3 py-1.5 text-xs font-semibold text-purple-700 disabled:opacity-50 dark:text-purple-300"
                            >
                              Use in Custom Order
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Variants */}
                <div id="product-variants-section" className="scroll-mt-24 space-y-4 py-2">
                  <div
                    className={`pb-2 ${collapsedSections.variants ? "" : "border-b border-gray-100 dark:border-white/5"}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSection("variants")}
                        className="flex items-center gap-2 text-left"
                      >
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-medium text-theme">
                              Variants
                            </h2>
                            {collapsedSections.variants ? (
                              <ChevronDown className="h-4 w-4 text-[color:var(--text-secondary)]" />
                            ) : (
                              <ChevronUp className="h-4 w-4 text-[color:var(--text-secondary)]" />
                            )}
                          </div>
                        </div>
                      </button>
                      {!collapsedSections.variants && (
                        <button
                          type="button"
                          onClick={addColorGroup}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-semibold transition active:scale-95"
                        >
                          + Add Colorway
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-theme-secondary mt-0.5 font-medium tracking-wide">
                      Supported sizes: XXS, XS, S, M, L, XL, XXL, XXXL, XXXXL
                    </span>
                    <p
                      className={`inline-flex items-center gap-2 rounded-full border font-semibold ${
                        collapsedSections.variants
                          ? 'mt-2 px-2 py-0.5 text-[10px]'
                          : 'mt-3 px-3 py-1 text-[11px]'
                      } ${
                        variantCountReady
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100'
                          : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-100'
                      }`}
                    >
                      <span aria-hidden="true">
                        {variantCountReady ? '✅' : 'ℹ️'}
                      </span>
                      {collapsedSections.variants
                        ? `${completedVariantCount} ${completedVariantCount === 1 ? 'size variant' : 'size variants'}`
                        : variantCountReady
                          ? `Ready: ${completedVariantCount} ${completedVariantCount === 1 ? 'size variant' : 'size variants'}.`
                          : hasInvalidVariants || hasDuplicateVariants
                            ? `${completedVariantCount} completed ${completedVariantCount === 1 ? 'size variant' : 'size variants'}. Complete or remove unfinished or duplicate rows.`
                            : 'Add at least one size variant.'}
                    </p>
                  </div>

                  {!collapsedSections.variants && hasDuplicateVariants && (
                    <div className="px-6 py-3 text-xs text-orange-700 bg-orange-50 border-b border-orange-300 dark:text-orange-300 dark:bg-orange-500/10 dark:border-orange-500/20">
                      Duplicate variants detected (same size/color). Please
                      adjust or remove duplicates.
                    </div>
                  )}

                  {!collapsedSections.variants &&
                    (form.variants.length === 0 ? (
                      <div className="p-6 text-center">
                        <p className="text-theme-secondary text-sm mb-2">
                          No colorways yet
                        </p>
                        <p className="text-theme-secondary text-xs">
                          Tap <span className="font-semibold">+ Add Colorway</span>{" "}
                          to name the complete fabric colorway (e.g. Indigo/White Adire), then add only the sizes it comes in. One size is enough; additional sizes and colorways are optional. One stock option per size and colorway.
                        </p>
                      </div>
                    ) : (
                      <div className="p-3 space-y-3">
                        {variantColorGroups.map((group) => {
                          return (
                            <div
                              key={group.stableKey}
                              className="overflow-hidden bg-transparent py-2 border-b border-gray-100 dark:border-white/5 last:border-0"
                            >
                              {/* Color group header & Add sizes — compact side-by-side row */}
                              <div className="py-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-transparent border-b border-gray-100 dark:border-white/5">
                                <div className="min-w-0 flex-1 w-full">
                                  <Input
                                    label="Colorway"
                                    type="text"
                                    value={group.color}
                                    onChange={(e) => setGroupColor(group, e.target.value)}
                                    placeholder="e.g. Indigo/White Adire"
                                    helperText="One complete colorway; up to 40 characters."
                                    error={getProductColorwayError(group.color)}
                                    inputSize="sm"
                                    className="min-w-0"
                                  />
                                  {group.color.trim().length>22&&<p className="text-xs text-theme-secondary [overflow-wrap:anywhere] sm:hidden">{group.color}</p>}
                                  <span className="text-[10px] text-theme-secondary">{group.variants.length} size{group.variants.length !== 1 ? "s" : ""}</span>
                                </div>

                                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                  <span className="text-[10px] font-semibold uppercase text-theme-secondary shrink-0">
                                    Add sizes
                                  </span>
                                  <div className="flex items-center gap-1 flex-1 min-w-0 rounded-lg border border-gray-200 dark:border-white/10 px-2 py-0.5 bg-white/50 dark:bg-white/[0.03]">
                                    <input
                                      ref={(el) => {
                                        quickAddSizeInputRefs.current[group.stableKey] = el;
                                      }}
                                      type="text"
                                      enterKeyHint="done"
                                      autoCapitalize="characters"
                                      placeholder="e.g. S, M, L, XL"
                                      className="h-7 flex-1 min-w-0 text-xs bg-transparent border-none outline-none text-theme-secondary placeholder:text-gray-400"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          const input = e.currentTarget;
                                          addMultipleSizesForGroup(
                                            group,
                                            input.value,
                                          );
                                          input.value = "";
                                        }
                                      }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const input =
                                          quickAddSizeInputRefs.current[group.stableKey];
                                        if (!input) return;
                                        addMultipleSizesForGroup(
                                          group,
                                          input.value,
                                        );
                                        input.value = "";
                                        input.focus();
                                      }}
                                      className="inline-flex h-6 shrink-0 items-center justify-center rounded bg-purple-600 px-2 text-[10px] font-semibold text-white transition hover:bg-purple-500"
                                    >
                                      Add
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeColorGroup(group)}
                                    className="inline-flex items-center justify-center h-6 w-6 rounded-full text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition shrink-0 ml-1"
                                    title="Remove this color and all its sizes"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Size rows */}
                              {group.variants.length > 0 && (
                                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_auto] items-center gap-2 px-3 pt-1.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto]">
                                  <span>Size</span>
                                  <span>Price ({currencyPrefix})</span>
                                  <span>Stock</span>
                                  <span className="hidden sm:block">SKU</span>
                                  <span className="w-6" />
                                </div>
                              )}
                              <div className="divide-y divide-gray-100 dark:divide-white/5">
                                {group.variants.map(
                                  ({ variant, originalIndex }) => (
                                    <div
                                      key={variant.id || originalIndex}
                                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_auto] items-center gap-2 px-3 py-1.5 transition-colors hover:bg-gray-50/50 dark:hover:bg-white/[0.02] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto]"
                                    >
                                      <Input
                                        type="text"
                                        list="wiez-size-options"
                                        value={variant.size ?? ""}
                                        onChange={(e) =>
                                          updateVariant(originalIndex, {
                                            size: e.target.value,
                                          })
                                        }
                                        placeholder="Size"
                                        inputSize="sm"
                                        className="w-full min-w-0"
                                      />
                                      <MoneyField
                                        value={
                                          typeof variant.price === "number"
                                            ? variant.price
                                            : ""
                                        }
                                        numeric onValueChange={(raw) =>
                                          updateVariant(originalIndex, {
                                            price:
                                              raw === ""
                                                ? undefined
                                                : Number(raw),
                                          })
                                        }
                                        placeholder={form.price ? `e.g. ${form.price}` : "e.g. 25,000"}
                                        startIcon={
                                          <span className="text-theme-secondary text-[10px]">
                                            {currencyPrefix}
                                          </span>
                                        }
                                        inputSize="sm"
                                        className="w-full min-w-0"
                                      />
                                      <Input
                                        type="number"
                                        value={
                                          variant.stock === ("" as any)
                                            ? ""
                                            : Number.isFinite(variant.stock)
                                              ? variant.stock
                                              : ""
                                        }
                                        min={0}
                                        onChange={(e) =>
                                          updateVariant(originalIndex, {
                                            stock:
                                              e.target.value === ""
                                                ? ("" as any)
                                                : Number(e.target.value),
                                          })
                                        }
                                        placeholder="Stock"
                                        inputSize="sm"
                                        className="w-full min-w-0"
                                      />
                                      <span data-product-variant-sku className="hidden min-w-0 break-all text-[9px] text-gray-400 sm:block">
                                        {variant.sku || "auto-SKU"}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeVariant(originalIndex)
                                        }
                                        className="inline-flex items-center justify-center h-6 w-6 rounded-full text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition shrink-0"
                                        title="Remove size"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ),
                                )}
                              </div>

                              {/* Manual add for a one-off / custom size */}
                              <button
                                type="button"
                                onClick={() => addSizeToGroup(group)}
                                className="mt-1 inline-flex items-center gap-1 px-3 py-1 text-[10px] font-medium text-purple-600 dark:text-purple-400 hover:underline"
                              >
                                <Plus className="w-3 h-3" /> Add size row
                              </button>
                            </div>
                          );
                        })}

                        <datalist id="wiez-size-options">
                          <option value="XXS" />
                          <option value="XS" />
                          <option value="S" />
                          <option value="M" />
                          <option value="L" />
                          <option value="XL" />
                          <option value="XXL" />
                          <option value="XXXL" />
                          <option value="XXXXL" />
                        </datalist>

                        <div className="px-3 py-2 text-[11px] text-theme-secondary flex items-center justify-between">
                          <span>
                            Total variant stock:{" "}
                            <span className="text-theme">
                              {variantTotalStock}
                            </span>
                          </span>
                          <span>Tip: leave price blank to use base price</span>
                        </div>
                      </div>
                    ))}
                </div>

                <div ref={sizingSectionRef} className="scroll-mt-24">
                  <SizingConfigurator
                    sizingMode={form.sizingMode}
                    onSizingModeChange={(value) => updateForm("sizingMode", value)}
                    rtwSizeSystem={form.rtwSizeSystem}
                    onRtwSizeSystemChange={(value) =>
                      updateForm("rtwSizeSystem", value)
                    }
                    customMeasurementKeys={form.customMeasurementKeys}
                    onCustomMeasurementKeysChange={(keys) =>
                      updateForm("customMeasurementKeys", keys)
                    }
                    measurementGender={
                      form.gender === "MALE"
                        ? "MEN"
                        : form.gender === "FEMALE"
                          ? "WOMEN"
                          : "UNISEX"
                    }
                  />
                </div>
                {form.variants.length > 0 &&
                normalizeSizingMode(form.sizingMode) === "NONE" ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                    <span aria-hidden="true">ℹ️</span>
                    <span>
                      You added {form.variants.length} size variant
                      {form.variants.length === 1 ? "" : "s"} but the sizing
                      mode is "No Sizing". Switch it to RTW so buyers get size
                      guidance that matches your stocked sizes.
                    </span>
                  </div>
                ) : null}

                {/* Custom order toggle */}
                <div className="py-2">
                  <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 dark:border-white/5 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={form.customOrderEnabled}
                      onChange={(e) => {
                        const nextValue = e.target.checked;
                        updateForm("customOrderEnabled", nextValue);
                        setShowCustomOrderForm(nextValue);
                      }}
                      className="w-5 h-5 mt-0.5 rounded border-gray-300 dark:border-gray-600 text-purple-600 focus:ring-purple-500 bg-white dark:bg-slate-900"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-semibold text-theme">
                        Custom Order
                      </span>
                      <p className="mt-0.5 text-xs text-theme-secondary leading-relaxed">
                        Allow buyers to request this product with their own measurements. Custom order does not replace the required stocked size variants.
                      </p>
                    </div>
                  </label>

                  {showCustomOrderForm && (
                    <div className="mt-4 scroll-mt-24" ref={customOrderSectionRef}>
                      <CustomOrderConfigurationEditor
                        ref={customOrderEditorRef}
                        sourceType="PRODUCT"
                        sourceId={isEditMode ? productId : undefined}
                        sourceTitle={form.title}
                        measurementKeys={form.customMeasurementKeys}
                        sharedMeasurements={sharedMeasurements}
                        measurementGender={
                          form.gender === "MALE"
                            ? "MEN"
                            : form.gender === "FEMALE"
                              ? "WOMEN"
                              : "UNISEX"
                        }
                        defaultBaseCharge={form.price > 0 ? form.price : null}
                        defaultProductionLeadLabel={storeCustomOrderLeadTimeLabel}
                        maxProductionLeadDays={storeMaxProductionLeadDays}
                        disabled={saving}
                        onCompletenessChange={setCustomOrderIssues}
                      />
                    </div>
                  )}
                </div>

                <div className="py-2">
                  <button
                    type="button"
                    onClick={() => toggleSection("fulfillment")}
                    className="flex items-center gap-2 text-left"
                  >
                    <h2 className="text-base font-medium text-theme">
                      Inventory & Shipping
                    </h2>
                    {collapsedSections.fulfillment ? (
                      <ChevronDown className="h-4 w-4 text-gray-500" />
                    ) : (
                      <ChevronUp className="h-4 w-4 text-gray-500" />
                    )}
                  </button>

                  {!collapsedSections.fulfillment && (
                    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Inventory */}
                      <div id="product-inventory-section" className="scroll-mt-24 py-2 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-medium text-theme">
                            Inventory
                          </h2>
                        </div>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-3">
                            <Input
                              label="SKU (Stock Keeping Unit)"
                              type="text"
                              value={form.sku}
                              onChange={() => {}}
                              placeholder="Auto-generated"
                              disabled
                              helperText="Auto-generated inventory code."
                              inputSize="sm"
                              className="[&_label]:text-xs [&_label]:mb-1"
                            />
                            <Input
                              label="Stock Quantity"
                              type="number"
                              value={
                                form.variants.length > 0
                                  ? variantTotalStock
                                  : form.stock || ""
                              }
                              onChange={(e) =>
                                updateForm("stock", Number(e.target.value))
                              }
                              placeholder="0"
                              disabled={form.variants.length > 0}
                              inputSize="sm"
                              className="[&_label]:text-xs [&_label]:mb-1"
                            />
                          </div>
                          {form.variants.length > 0 && (
                            <p className="text-[10px] text-gray-500">
                              Stock is derived from variants. Edit stock per variant above.
                            </p>
                          )}
                          <div className="flex items-center gap-3 pt-2">
                            <input
                              type="checkbox"
                              id="track-qty"
                              checked={form.trackInventory}
                              onChange={(e) =>
                                updateForm("trackInventory", e.target.checked)
                              }
                              className="w-4 h-4 rounded border-theme-strong bg-white dark:bg-gray-700 text-purple-600 focus:ring-purple-500"
                            />
                            <label
                              htmlFor="track-qty"
                              className="text-xs text-theme-secondary"
                            >
                              Track quantity
                            </label>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              id="continue-selling"
                              checked={form.allowBackorders}
                              onChange={(e) =>
                                updateForm("allowBackorders", e.target.checked)
                              }
                              className="w-4 h-4 rounded border-theme-strong bg-white dark:bg-gray-700 text-purple-600 focus:ring-purple-500"
                            />
                            <label
                              htmlFor="continue-selling"
                              className="text-xs text-theme-secondary"
                            >
                              Continue selling when out of stock
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Shipping */}
                      <div className="space-y-4">
                        <h2 className="text-base font-medium text-theme">
                          Shipping
                        </h2>
                        <div className="space-y-4">
                          <div className="flex items-center gap-3 mb-4">
                            <input
                              type="checkbox"
                              id="physical-product"
                              checked={form.isPhysicalProduct}
                              onChange={(e) =>
                                updateForm(
                                  "isPhysicalProduct",
                                  e.target.checked,
                                )
                              }
                              className="w-4 h-4 rounded border-theme-strong bg-white dark:bg-gray-700 text-purple-600 focus:ring-purple-500"
                            />
                            <label
                              htmlFor="physical-product"
                              className="text-xs text-theme-secondary"
                            >
                              This is a physical product
                            </label>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <div className="relative">
                                <Input
                                  label="Weight"
                                  type="number"
                                  value={form.weight || ""}
                                  onChange={(e) =>
                                    updateForm("weight", Number(e.target.value))
                                  }
                                  placeholder="0"
                                  endIcon={
                                    <span className="text-theme-secondary text-xs">
                                      {form.weightUnit}
                                    </span>
                                  }
                                  inputSize="sm"
                                  className="[&_label]:text-xs [&_label]:mb-1"
                                />
                              </div>
                            </div>
                            <div className="md:col-span-2">
                              <p className="text-[11px] text-theme-secondary">
                                Shipping destinations are managed in Store Settings.
                              </p>
                              <p className="mt-1 text-[11px] text-theme-secondary">
                                Store processing time:{" "}
                                <span className="font-semibold text-theme">
                                  {storePolicyDefaultsLoading ? "Loading…" : storeProcessingTimeLabel || "Not set"}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Additional Details */}
                <div className="rounded-xl bg-white/35 p-4 dark:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => toggleSection("additional")}
                    className="flex items-center gap-2 text-left"
                  >
                    <h2 className="text-base font-medium text-theme">
                      Additional Details
                    </h2>
                    {collapsedSections.additional ? (
                      <ChevronDown className="h-4 w-4 text-gray-500" />
                    ) : (
                      <ChevronUp className="h-4 w-4 text-gray-500" />
                    )}
                  </button>

                  {!collapsedSections.additional && (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                        <Input
                          label="Materials"
                          type="text"
                          value={form.materials}
                          onChange={(e) =>
                            updateForm("materials", e.target.value)
                          }
                          placeholder="e.g., 100% Organic Cotton"
                          inputSize="sm"
                          className="[&_label]:text-xs [&_label]:mb-1"
                        />
                        <Input
                          label="Care Instructions"
                          type="text"
                          value={form.careInstructions}
                          onChange={(e) =>
                            updateForm("careInstructions", e.target.value)
                          }
                          placeholder="e.g., Machine wash cold, tumble dry low"
                          inputSize="sm"
                          className="[&_label]:text-xs [&_label]:mb-1"
                        />
                      </div>
                      <div className="mt-4 pt-4 border-t border-gray-200/70 dark:border-white/5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-theme font-medium">
                              Returns Eligible
                            </p>
                            <p className="text-xs text-gray-500">
                              Allow customers to return this item within 30 days
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.returnsEligible}
                              onChange={(e) =>
                                updateForm("returnsEligible", e.target.checked)
                              }
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 surface-control peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-purple-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600" />
                          </label>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-theme font-medium">
                              Sustainability Claim
                            </p>
                            <p className="text-xs text-gray-500">
                              Display eco-friendly badge on product page
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.sustainabilityClaim}
                              onChange={(e) =>
                                updateForm(
                                  "sustainabilityClaim",
                                  e.target.checked,
                                )
                              }
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 surface-control peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-purple-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600" />
                          </label>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
        </div>
        </div>

        {/* STEP 3 — Review: read-only summary + publish (numbers reuse the same
            live form state / profitMargin, so they always match Operations) */}
        <div className={wizardStep === 3 ? "" : "hidden"}>
          <div className="mx-auto w-full max-w-4xl space-y-4">
            <div className="mb-1">
              <h2 className="text-lg font-semibold text-theme">Review &amp; publish</h2>
              <p className="text-sm text-theme-secondary">
                Confirm everything looks right, then publish or save as a draft.
              </p>
            </div>

            {/* Media */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Media
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              {mediaUrls.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {mediaUrls.map((m) => (
                    <div
                      key={m.id}
                      className="relative h-16 w-16 overflow-hidden rounded-lg border border-theme"
                    >
                      {/* MediaRenderer, not a raw <img> — the project's media
                          invariant (enforced by `threadly/no-raw-media-elements`).
                          Pre-existing violation; fixed here because these
                          thumbnails render blob previews and signed URLs, which
                          is exactly what the shared renderer exists to handle. */}
                      <MediaRenderer
                        kind="image"
                        src={m.url}
                        alt=""
                        fit="cover"
                        className="h-full w-full"
                        mediaClassName="h-full w-full object-cover"
                      />
                      {m.isPrimary && (
                        <span className="absolute inset-x-0 bottom-0 bg-purple-600/80 text-center text-[10px] text-white">
                          Cover
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-theme-secondary">No images added yet.</p>
              )}
            </section>

            {/* Basic Information */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Basic Information
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-theme-secondary">Title</dt>
                  <dd className="text-sm text-theme">{form.title || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Audience</dt>
                  <dd className="text-sm text-theme">
                    {CREATOR_AUDIENCE_OPTIONS.find((o) => o.value === form.gender)
                      ?.label ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Category</dt>
                  <dd className="text-sm text-theme">
                    {taxonomyCategories.find(
                      (c) => c.id === form.taxonomyCategoryId,
                    )?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Subcategory</dt>
                  <dd className="text-sm text-theme">
                    {taxonomyCategories
                      .find((c) => c.id === form.taxonomyCategoryId)
                      ?.types?.find((t) => t.id === form.categoryTypeId)?.name ??
                      categoryTypes.find(
                        (t) => t.id === form.categoryTypeId,
                      )?.name ??
                      "—"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-theme-secondary">Description</dt>
                  <dd className="whitespace-pre-wrap text-sm text-theme">
                    {form.description || "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Pricing */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Pricing
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-theme-secondary">Price</dt>
                  <dd className={`text-sm ${form.onSale && form.compareAtPrice > 0 && form.compareAtPrice < (form.price || minVariantPrice) ? 'aru-price-former' : 'font-bold aru-price-current'}`}>
                    {formatCurrency(form.price || minVariantPrice, form.currency)}
                  </dd>
                </div>
                {form.onSale && form.compareAtPrice > 0 && (
                  <div>
                    <dt className="text-xs text-theme-secondary">Sale price</dt>
                    <dd className="text-sm font-bold aru-price-current">
                      {formatCurrency(form.compareAtPrice, form.currency)}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-theme-secondary">Unit cost</dt>
                  <dd className="text-sm text-theme">
                    {form.costPerItem > 0
                      ? formatCurrency(form.costPerItem, form.currency)
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Margin</dt>
                  <dd className="text-sm text-theme">
                    {profitMargin.margin > 0 ? `${profitMargin.margin}%` : "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Variants */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Variants
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              {form.variants.length > 0 ? (
                <div className="space-y-1">
                  {form.variants.map((v, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="text-theme">
                        {[v.color, v.size].filter(Boolean).join(" · ") ||
                          `Variant ${i + 1}`}
                      </span>
                      <span className="text-theme-secondary">
                        Stock: {Number.isFinite(v.stock) ? v.stock : 0}
                        {typeof v.price === "number" && v.price > 0
                          ? ` · ${formatCurrency(v.price, form.currency)}`
                          : ""}
                      </span>
                    </div>
                  ))}
                  <div className="pt-1 text-xs text-theme-secondary">
                    Total stock: {variantTotalStock}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-theme-secondary">No variants added.</p>
              )}
            </section>

            {/* Inventory & Fulfillment */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Inventory &amp; Fulfillment
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-theme-secondary">Track inventory</dt>
                  <dd className="text-sm text-theme">
                    {form.trackInventory ? "On" : "Off"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Sizing</dt>
                  <dd className="text-sm text-theme">
                    {form.sizingMode === "NONE" ? "None" : form.sizingMode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Custom order</dt>
                  {/*
                    "Enabled" alone was a promise the product could not keep: a
                    product with custom orders on and an incomplete setup cannot
                    go live, and this row said nothing about it. Now the row
                    reports the state that actually governs publishing, and
                    names the first things missing.
                  */}
                  <dd className="text-sm text-theme">
                    {!form.customOrderEnabled ? (
                      "Off"
                    ) : customOrderIssues.length === 0 ? (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Enabled — Ready
                      </span>
                    ) : (
                      <div className="space-y-1.5">
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          Enabled — setup needs attention
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {customOrderIssues.map((f, i) => (
                            <span key={i} className="inline-flex items-center rounded-lg bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              {f}
                            </span>
                          ))}
                        </div>
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              goToStep(2);
                              setShowCustomOrderForm(true);
                              requestAnimationFrame(() => {
                                customOrderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400 underline cursor-pointer"
                          >
                            Complete custom order setup now ›
                          </button>
                        </div>
                      </div>
                    )}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Additional Details */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-secondary border-l-2 border-purple-500 pl-2.5">
                  Additional Details
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-medium text-purple-600 hover:underline"
                >
                  Edit
                </button>
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-theme-secondary">SKU</dt>
                  <dd className="text-sm text-theme">
                    {form.sku || "Auto-generated"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-theme-secondary">Materials</dt>
                  <dd className="text-sm text-theme">{form.materials || "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-theme-secondary">Tags</dt>
                  <dd className="text-sm text-theme">
                    {form.tags.length > 0 ? form.tags.join(", ") : "—"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
            {publishValidationNotice && (
        <div className="mx-auto max-w-6xl px-3 sm:px-4 mb-3">
          <ValidationActionNotice
            title={publishValidationNotice.title}
            description={publishValidationNotice.description}
            missingFields={publishValidationNotice.missingFields}
            primaryAction={publishValidationNotice.primaryAction}
            onDismiss={() => setPublishValidationNotice(null)}
          />
        </div>
      )}
      <footer aria-label="Product form actions"
        style={keyboardInset > 0 ? { bottom: keyboardInset } : undefined}
        className={`studio-form-actions z-40 px-2 pt-2 sm:px-6 ${
          isEmbeddedMobile
            ? 'sticky bottom-0 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] -mx-3 w-[calc(100%+1.5rem)] sm:-mx-4 sm:w-[calc(100%+2rem)]'
            : 'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] pb-2 sm:inset-x-4 lg:sticky lg:inset-x-auto lg:bottom-0 lg:w-full'
        }`}
      >
        {/*
          Why the primary button is inactive — stated once, not enumerated.

          This was a roll-call of every blocking field as a row of chips. It
          answered "what is missing" in the one place where none of those fields
          are visible, so reading it meant memorising names and then going to
          look for them. Each field now carries its own required mark where it
          lives, which is where the question is actually asked; the footer only
          has to say that something upstream is unfinished.
        */}
        {blockingPublishFields.length > 0 && !isDraftOnlySubmit && (
          <div className="mx-auto mb-1 max-w-7xl">
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              {blockingPublishFields.length === 1
                ? '1 required field is still empty — look for the * marks.'
                : `${blockingPublishFields.length} required fields are still empty — look for the * marks.`}
            </span>
          </div>
        )}
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-stretch md:items-center justify-between gap-1.5">
          {(productReviewHint || isEditMode) && <div className="flex items-center gap-2 text-xs text-theme-secondary">
            {/* The "changes" concept only means something when editing an entity
                that already exists (draft or active). For a first-time create
                there is no saved version to have unsaved changes against — the
                indicator would just be noise next to "Save as Draft". */}
            {productReviewHint ? (
              <span>{productReviewHint}</span>
            ) : isEditMode &&
              (hasChanges ? (
                <span className="text-orange-400">Unsaved changes</span>
              ) : (
                <>
                  <CheckCircle className="w-3 h-3 text-green-500" />
                  <span>All changes saved</span>
                </>
              ))}
          </div>}
          <div className={`w-full items-stretch gap-1.5 md:flex md:w-auto md:items-center md:gap-4 ${isEditMode || isCollectionContext ? "flex flex-wrap" : "grid grid-flow-col auto-cols-fr"}`}>
            {wizardStep > 1 && (
              <button
                type="button"
                onClick={() => goToStep((wizardStep - 1) as 1 | 2 | 3)}
                aria-label={isShopEditorPath ? "Back" : undefined}
                className="surface-control surface-interactive-hover inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full border px-2 py-2 text-xs font-semibold transition md:min-h-10 md:flex-initial md:px-4 md:text-sm"
              >
                {isShopEditorPath ? <span aria-hidden="true">👈</span> : <><ChevronLeft className="h-4 w-4" /> Back</>}
              </button>
            )}
            {/*
              Also shown while answering a change request. Previously this was
              create-only, so an owner whose product came back with requested
              changes had exactly one control — submit — and no way to park the
              work in progress. Deliberately NOT extended to live products:
              draft-saving an ACTIVE product would silently unpublish it.
            */}
            {((!isEditMode && !isCollectionContext) ||
              (isResubmission && !isCollectionContext && !isCollectionFlow)) && (
              <button
                onClick={() =>
                  void triggerSave(true, {
                    action: "draft",
                    forceStatus: "DRAFT",
                  })
                }
                disabled={saving || submitLocked}
                aria-label="Save as Draft"
                className="surface-control surface-interactive-hover relative inline-flex min-h-11 flex-1 items-center justify-center rounded-full border px-2 py-2 text-xs font-semibold transition disabled:opacity-60 md:min-h-10 md:flex-initial md:px-4 md:text-sm"
              >
                {(saving || submitLocked) && saveAction === "draft" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <MuseLoader size={16} />
                  </span>
                )}
                <span className={(saving || submitLocked) && saveAction === "draft" ? "opacity-0" : ""}>
                  <span className="whitespace-nowrap sm:hidden">Save Draft</span>
                  <span className="hidden sm:inline">Save as Draft</span>
                </span>
              </button>
            )}
            {isDraftEditMode && !isCollectionContext && (
              <button
                onClick={() =>
                  void triggerSave(true, {
                    action: "draft",
                    forceStatus: "DRAFT",
                  })
                }
                disabled={saving || submitLocked}
                className="surface-control surface-interactive-hover relative inline-flex min-h-11 flex-1 items-center justify-center rounded-full border px-2 py-2 text-xs font-semibold transition disabled:opacity-60 md:min-h-10 md:flex-initial md:px-4 md:text-sm"
              >
                {(saving || submitLocked) && saveAction === "draft" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <MuseLoader size={16} />
                  </span>
                )}
                <span className={(saving || submitLocked) && saveAction === "draft" ? "opacity-0" : ""}>
                  Save Changes
                </span>
              </button>
            )}
            <button
              onClick={handleDiscard}
              aria-label={isCollectionContext ? "Back to Collection" : undefined}
              className="surface-control surface-interactive-hover inline-flex min-h-11 flex-1 items-center justify-center rounded-full border px-2 py-2 text-xs font-semibold transition md:min-h-10 md:flex-initial md:px-4 md:text-sm"
            >
              {isCollectionContext
                ? <span aria-hidden="true">👈</span>
                : isEditMode && hasChanges
                  ? "Discard Changes"
                  : "Cancel"}
            </button>
            {wizardStep < 3 ? (
              <button
                type="button"
                onClick={handleContinue}
                aria-label={`Continue to ${wizardStep === 1 ? "Operations" : "Review"}`}
                aria-disabled={!canAdvanceFromCurrentStep}
                title={
                  canAdvanceFromCurrentStep
                    ? undefined
                    : "Complete this step's required fields first"
                }
                className={`relative inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-xs font-semibold text-white transition-all md:min-h-10 md:flex-initial md:px-6 md:text-sm ${
                  canAdvanceFromCurrentStep ? "bg-purple-600 hover:bg-purple-500 text-white active:scale-[0.985]" : "bg-purple-600/45 text-white/60"
                }`}
              >
                <span className="sm:hidden">Continue</span>
                <span className="hidden sm:inline">Continue to {wizardStep === 1 ? "Operations" : "Review"}</span>
                <ChevronRight className="hidden h-4 w-4 sm:block" />
              </button>
            ) : (
              <button
                onClick={() =>
                  void triggerSave(false, {
                    action: "publish",
                    forceStatus: isCollectionFlow
                      ? "DRAFT"
                      : isCollectionContext
                      ? "ACTIVE"
                      : isDraftEditMode
                        ? "ACTIVE"
                        : isResubmission
                          ? "ACTIVE"
                          : !isEditMode
                          ? "ACTIVE"
                          : undefined,
                  })
                }
                disabled={
                  saving || submitLocked || blockingPublishFields.length > 0 || hasCustomOrderIssues
                }
                title={
                  blockingPublishFields.length > 0
                    ? `Still needed: ${blockingPublishFields
                        .map((field) => PRODUCT_PUBLISH_FIELD_LABEL[field])
                        .join(", ")}`
                    : hasCustomOrderIssues ? "Correct the custom order setup before submitting." : undefined
                }
                className="relative inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-purple-500 active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-purple-600/50 md:min-h-10 md:flex-initial md:px-6 md:text-sm"
              >
                {(saving || submitLocked) && saveAction === "publish" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <MuseLoader size={16} />
                  </span>
                )}
                <span className={(saving || submitLocked) && saveAction === "publish" ? "opacity-0" : ""}>
                  {isResubmission
                    ? primaryActionLabel({
                        status: productReviewStatus,
                        isEditMode,
                        entity: "product",
                      })
                    : isDraftEditMode
                      ? "Go live"
                      : isCollectionContext && isEditMode
                        ? "Save to Collection"
                        : isEditMode
                          ? "Save Changes"
                          : isCollectionFlow
                            ? "Add to Collection"
                            : "Create Product"}
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {ConfirmModal}

      {/* Price Change Preview Modal */}
      {showPricePreview && pricePreviewData && (
        <PriceChangePreviewModal
          isOpen={showPricePreview}
          productName={pricePreviewData.productName}
          currentPrice={pricePreviewData.oldPrice}
          newPrice={pricePreviewData.newPrice}
          affectedCollections={pricePreviewData.affectedCollections}
          onConfirm={handlePriceChangeConfirm}
          onClose={() => setShowPricePreview(false)}
          isLoading={saving}
        />
      )}

      {/* Spotlight tour — shown automatically on first visit (create mode) */}
      <TourOverlay
        steps={tourSteps}
        isActive={isTourActive}
        onClose={handleTourClose}
      />

      {/* Discard Changes Modal - Premium styled */}
      <DiscardChangesModal
        isOpen={showDiscardPrompt}
        onClose={() => setShowDiscardPrompt(false)}
        onDiscard={() => {
          setHasChanges(false);
          navigateBack();
        }}
        title="Discard Changes?"
        message={
          !isEditMode
            ? isCollectionContext
              ? "You have unsaved changes. Go back to collection without adding this product?"
              : "You have unsaved changes. Would you like to save this as a draft before leaving?"
            : "You have unsaved changes. Are you sure you want to discard them? This action cannot be undone."
        }
      />
    </div>
  );
};

export default EditProduct;
