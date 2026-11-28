import type { PayoutSourceBreakdown } from './payouts';

export type AdminPermissionCode =
  | 'USERS_READ' | 'USERS_WRITE' | 'USERS_SUSPEND' | 'USERS_DEACTIVATE' | 'USERS_NOTIFY'
  | 'BRANDS_READ' | 'BRANDS_WRITE' | 'BRANDS_SUSPEND' | 'BRANDS_VERIFY' | 'BRANDS_STORE_OVERRIDE'
  | 'PRODUCTS_READ' | 'PRODUCTS_WRITE' | 'PRODUCTS_DELETE'
  | 'COLLECTIONS_READ' | 'COLLECTIONS_WRITE' | 'COLLECTIONS_DELETE'
  | 'TAXONOMY_READ' | 'TAXONOMY_WRITE' | 'TAXONOMY_SUGGESTIONS_MODERATE'
  | 'TAGS_READ' | 'TAGS_WRITE'
  | 'MODERATION_READ' | 'MODERATION_REVIEW' | 'MODERATION_QUARANTINE'
  | 'MEASUREMENTS_READ' | 'MEASUREMENTS_REVIEW'
  | 'PAYOUTS_READ' | 'PAYOUTS_PROCESS'
  | 'DISPUTES_READ' | 'DISPUTES_CLAIM' | 'DISPUTES_RESOLVE' | 'DISPUTES_REFUND'
  | 'DISPUTES_HANDOVER_REQUEST' | 'DISPUTES_HANDOVER_APPROVE'
  | 'FEATURED_MANAGE'
  | 'CONTENT_REVIEW_READ' | 'CONTENT_REVIEW_MANAGE' | 'CONTENT_AUTO_PUBLISH_MANAGE'
  | 'AUDIT_READ' | 'ALERTS_READ' | 'ALERTS_MANAGE'
  | 'MARKET_GOVERNANCE_READ' | 'MARKET_GOVERNANCE_WRITE' | 'MARKET_GOVERNANCE_RELEASE'
  | 'MARKET_RANKING_FORMULA_WRITE' | 'MARKET_RANKING_ROLLBACK' | 'MARKET_SUGGESTIONS_WRITE'
  | 'SYSTEM_FEATURE_FLAGS' | 'SYSTEM_BREAK_GLASS' | 'SYSTEM_ROLE_ASSIGN'
  | 'SYSTEM_PERMISSION_ASSIGN' | 'SYSTEM_SLA_READ' | 'SYSTEM_SLA_WRITE'
  | 'SYSTEM_DATA_EXPORT' | 'SYSTEM_DATA_DELETE';

export type AdminOperationalAlertSeverity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
export type AdminOperationalAlertCategory =
  | 'AUTH'
  | 'PAYMENT'
  | 'WEBHOOK'
  | 'UPLOAD'
  | 'ADMIN'
  | 'RANKING'
  | 'QUEUE'
  | 'MIGRATION'
  | 'SECURITY'
  | 'SYSTEM';
export type AdminOperationalAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'IGNORED';

export interface AdminOperationalAlert {
  id: string;
  category: AdminOperationalAlertCategory;
  severity: AdminOperationalAlertSeverity;
  event: string;
  title?: string | null;
  message: string;
  status: AdminOperationalAlertStatus;
  actorId?: string | null;
  userId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  correlationId?: string | null;
  metadata?: Record<string, unknown> | null;
  dedupeKey?: string | null;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  createdAt: string;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  ignoredAt?: string | null;
  ignoredBy?: string | null;
  notificationQueuedAt?: string | null;
  emailQueuedAt?: string | null;
}

export interface AdminOperationalAlertListResponse {
  items: AdminOperationalAlert[];
  nextCursor?: string | null;
}

export interface AdminOperationalAlertSummary {
  open: number;
  acknowledged: number;
  resolved: number;
  ignored: number;
  critical: number;
  paymentWebhook: number;
  ranking: number;
  uploadSecurity: number;
}

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  username: string;
  role: 'SuperAdmin' | 'Admin' | 'User';
  type?: 'BRAND' | 'REGULAR';
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  profileImage?: string | null;
  profileImageId?: string | null;
  profileImageFile?: { id: string; s3Url: string } | null;
  createdAt: string;
  updatedAt: string;
  permissions?: { permissionCode: string }[];
}

export interface AdminReactivationRequest {
  id: string;
  userId: string;
  emailSnapshot: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: 'SuperAdmin' | 'Admin' | 'User';
    status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  };
  reviewedBy?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface AdminBrand {
  id: string;
  name: string | null;
  ownerId?: string;
  isStoreOpen?: boolean;
  /**
   * Null until the brand completes setup and publishes its storefront. An admin
   * store override is only meaningful once this is set — before that there is no
   * storefront to open.
   */
  storePublishedAt?: string | null;
  /**
   * Raw verification outcome. Note this is NOT the same as "shows a verified
   * badge" — the badge additionally requires an open store and an active owner.
   */
  verificationStatus?:
    | 'NOT_SUBMITTED'
    | 'PENDING'
    | 'IN_REVIEW'
    | 'ADDITIONAL_INFO_REQUESTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED';
  description?: string | null;
  logo?: string | null;
  createdAt?: string;
  updatedAt?: string;
  owner?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    username?: string;
    status?: string;
    profileImage?: string | null;
  };
}

/** `GET /admin/brands/:id/overview` — everything the brand manage modal renders. */
export interface AdminBrandOverview {
  brand: {
    id: string;
    name: string | null;
    ownerId: string;
    currency: string;
    isStoreOpen: boolean;
    storePublishedAt: string | null;
    createdAt: string;
    /** Public storefront slug, or null when the store is not publicly reachable. */
    storefrontSlug: string | null;
  };
  verification: {
    status:
      | 'NOT_SUBMITTED'
      | 'PENDING'
      | 'IN_REVIEW'
      | 'ADDITIONAL_INFO_REQUESTED'
      | 'APPROVED'
      | 'REJECTED'
      | 'CANCELLED';
    /** A submission is awaiting an admin decision right now. */
    isReviewOpen: boolean;
    /** Any verification record exists (i.e. not NOT_SUBMITTED). */
    hasSubmission: boolean;
    submittedAt: string | null;
    reviewedAt: string | null;
    attemptNumber: number;
  };
  content: {
    designs: number;
    designsPublished: number;
    storeCollections: number;
    products: number;
    productsLive: number;
    productsInReview: number;
    productsDraft: number;
    posts: number;
  };
  transactions: {
    currency: string;
    grossInflow: number;
    paidOut: number;
    items: AdminBrandTransaction[];
  };
  reminders: AdminBrandReminder[];
  disputes: AdminBrandDispute[];
}

export interface AdminBrandTransaction {
  id: string;
  kind: 'ORDER' | 'CUSTOM_ORDER' | 'PAYOUT';
  direction: 'IN' | 'OUT';
  title: string;
  reference: string | null;
  amount: number;
  currency: string;
  status: string;
  occurredAt: string;
  orderId: string | null;
  customOrderId: string | null;
  payoutId: string | null;
}

export interface AdminBrandReminder {
  id: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  orderId: string | null;
  customOrderId: string | null;
  detail: string | null;
}

export interface AdminBrandDispute {
  id: string;
  type: string;
  status: string;
  description: string;
  targetType: string;
  targetId: string;
  resolution: string | null;
  resolvedAt: string | null;
  createdAt: string;
  isOpen: boolean;
}

export interface AdminPayout {
  id: string;
  brandId: string;
  amount: string;
  currency: string;
  provider?: string | null;
  providerRecipientCode?: string | null;
  providerRecipientId?: string | null;
  providerTransferCode?: string | null;
  providerTransferId?: string | null;
  providerTransferReference?: string | null;
  providerTransferStatus?: string | null;
  providerTransferFailureCode?: string | null;
  providerTransferFailureMessage?: string | null;
  providerTransferInitiatedAt?: string | null;
  providerTransferFinalizedAt?: string | null;
  providerTransferReversedAt?: string | null;
  status:
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'PROCESSING'
    | 'PAID'
    | 'FAILED'
    | 'REJECTED'
    | 'ON_HOLD'
    | 'RECONCILIATION_REVIEW';
  reference: string | null;
  gatewayReference?: string | null;
  statusReason?: string | null;
  failureReason?: string | null;
  approvedAt?: string | null;
  claimedAt?: string | null;
  processedAt?: string | null;
  paidAt?: string | null;
  assignedAdminId?: string | null;
  assignedAt?: string | null;
  createdAt: string;
  brand?: { id: string; name: string };
  assignedAdmin?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  approvedBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
}

export interface AdminPayoutEvent {
  id: string;
  type: string;
  source: string;
  providerEventType?: string | null;
  providerEventReceivedAt?: string | null;
  processedAt?: string | null;
  payload?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminPayoutAccountSummary {
  id: string | null;
  status: string;
  provider: string;
  bankName: string | null;
  accountName: string | null;
  maskedAccountNumber: string | null;
  subaccountCode: string | null;
  transferRecipientCode: string | null;
  transferRecipientActive: boolean;
  lastSyncError: string | null;
  subaccountLastSyncAt: string | null;
  transferRecipientLastSyncAt: string | null;
  updatedAt: string | null;
}

export interface AdminPayoutDetail extends AdminPayout {
  events: AdminPayoutEvent[];
  payoutAccount: AdminPayoutAccountSummary | null;
  sourceBreakdown: PayoutSourceBreakdown;
}

export interface AdminStandardOrderLineItem {
  id: string;
  quantity: number;
  unitPrice: string | number;
  totalPrice: string | number;
  selectedSize?: string | null;
  selectedColor?: string | null;
  sizingMode?: string | null;
  requiredMeasurementKeys?: string[] | null;
  sizeFitSnapshot?: Record<string, unknown> | null;
  thumbnailAtPurchase?: string | null;
  nameAtPurchase?: string | null;
}

export interface AdminStandardOrderFinanceBreakdown {
  currency: string;
  itemSubtotal: number;
  shippingAmount: number;
  discountAmount: number;
  grossAmount: number;
  paymentReference?: string | null;
  paymentStatus?: string | null;
  paidAt?: string | null;
  escrowStatus?: string | null;
  commissionRate?: number | null;
  commissionAmount?: number | null;
  netBrandAmount?: number | null;
  releaseSchedule?: Array<{
    stage: 'SHIPPED_RELEASE' | 'DELIVERED_RELEASE' | string;
    grossAmount: number;
    commissionAmount: number;
    netAmount: number;
    releasedAt?: string | null;
    eligibleAt?: string | null;
    condition?: string | null;
  }>;
  ledgerTransactions?: Array<{
    id: string;
    type: string;
    description: string;
    totalAmount: number;
    currency: string;
    createdAt: string;
    entries: Array<{
      id: string;
      direction: 'DEBIT' | 'CREDIT';
      amount: number;
      accountCode?: string | null;
      accountName?: string | null;
      accountType?: string | null;
      accountSubType?: string | null;
    }>;
  }>;
}

export interface AdminStandardOrderBuyerReceipt {
  id: string;
  documentNumber: string;
  type: string;
  issuedAt: string;
  currency: string;
  grossAmount: number;
  commissionAmount?: number | null;
  netAmount?: number | null;
  paymentAttemptId?: string | null;
  paymentReference?: string | null;
  settlementCurrency?: string | null;
  settlementAmount?: number | null;
  issuedToName?: string | null;
  lineItems?: Array<{
    label: string;
    amount: number;
  }>;
}

export interface AdminStandardOrderDetail {
  id: string;
  brandId: string;
  buyerId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  shippingAddress?: Record<string, unknown> | null;
  formattedShippingAddress?: string | null;
  contactInfo?: Record<string, unknown> | null;
  totalAmount: string | number;
  shippingCost?: string | number | null;
  discountAmount?: string | number | null;
  currency: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paidAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  orderItems: AdminStandardOrderLineItem[];
  financeBreakdown?: AdminStandardOrderFinanceBreakdown | null;
  buyerReceipt?: AdminStandardOrderBuyerReceipt | null;
  brand?: {
    id: string;
    name?: string | null;
    logo?: string | null;
    currency?: string | null;
    contactEmail?: string | null;
    owner?: {
      id?: string;
      phoneNumber?: string | null;
      address?: string | null;
    } | null;
  } | null;
}

export interface AdminStandardOrderListItem {
  id: string;
  brandId: string;
  buyerId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  totalAmount: string | number;
  currency: string;
  status: string;
  paymentStatus: string;
  paymentReference?: string | null;
  paidAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  itemCount: number;
  primaryItemName?: string | null;
  primaryItemImage?: string | null;
  brand?: {
    id: string;
    ownerId: string;
    name?: string | null;
  } | null;
}

export interface AdminStandardOrderListResponse {
  items: AdminStandardOrderListItem[];
  total: number;
  page: number;
  totalPages: number;
  summary?: {
    totalOrders: number;
    totalRevenue: string | number;
    pendingCount: number;
    processingCount: number;
    shippedCount: number;
    deliveredCount: number;
    cancelledCount: number;
    returnedCount: number;
  };
}

export interface AdminProduct {
  id: string;
  name: string;
  description: string | null;
  brandId: string;
  isActive: boolean;
  price: string;
  salePrice: string | null;
  currency: string;
  thumbnail?: string | null;
  images?: string[];
  primaryMediaUrl?: string | null;
  orderCount?: number;
  /** Deduped views. Named to match the admin designs list. */
  viewCount?: number;
  createdAt: string;
  updatedAt: string;
  brand?: { id: string; name: string | null };
}

export interface FeaturedItem {
  id: string;
  entityType: 'PRODUCT' | 'DESIGN';
  entityId: string;
  brandId: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  removedAt: string | null;
  removeReason: string | null;
  displayImages: string[] | null;
  useCoverOnly: boolean;
  viewsDelta: number;
  threadsDelta: number;
  clicksDelta: number;
  createdAt: string;
  /** HOME_FEATURED or a curated Market section's key. */
  placementKey?: string;
  /** Order inside a curated section (lowest first). */
  position?: number;
  entityName?: string;
  entityThumbnail?: string | null;
  brandName?: string;
  featuredBy?: { id: string; email: string };
  removedBy?: { id: string; email: string } | null;
  status?: 'active' | 'scheduled' | 'expired' | 'removed';
}

/** Home featuring quota, as returned by GET /admin/featured/slots. */
export interface FeaturedSlotsSummary {
  activeCount: number;
  scheduledCount: number;
  totalAllTime: number;
  maxGlobal: number;
  slotsRemaining: number;
}

export const HOME_FEATURED_PLACEMENT = 'HOME_FEATURED';

export interface FeaturedPlacement {
  placementKey: string;
  kind: 'HOME' | 'CURATED';
  title: string;
  sectionKey: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  entityTypes: Array<'PRODUCT' | 'DESIGN'>;
  capacity: number;
  activeCount: number;
}

export interface EligibleEntity {
  entityType: 'PRODUCT' | 'DESIGN';
  entityId: string;
  name: string;
  brandId: string;
  brandName: string;
  thumbnail: string | null;
  eligible: boolean;
  reason: string | null;
}

export interface AdminCollection {
  id: string;
  title: string | null;
  description: string | null;
  status: string;
  visibility: string;
  ownerId: string;
  coverImage?: string | null;
  orderCount?: number;
  createdAt: string;
  updatedAt: string;
  owner?: { id: string; email: string; firstName: string; lastName: string };
}

export interface AdminDesign {
  id: string;
  title: string | null;
  description: string | null;
  status: string;
  visibility: string;
  ownerId: string;
  coverImage?: string | null;
  coverImageFileId?: string | null;
  orderCount?: number;
  viewCount?: number;
  createdAt: string;
  updatedAt: string;
  owner?: { id: string; email: string; firstName: string; lastName: string };
}

export type ContentEntityType = 'PRODUCT' | 'DESIGN';
export type ContentSubmissionStatus =
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CHANGES_REQUESTED'
  /** The brand withdrew the item from review. */
  | 'CANCELLED'
  /** A newer submission for the same item replaced this row. */
  | 'SUPERSEDED';
export type ContentMediaViewSlot =
  | 'FRONT'
  | 'BACK'
  | 'LEFT_SIDE'
  | 'RIGHT_SIDE'
  | 'DETAIL'
  | 'ON_MODEL'
  | 'FABRIC_DETAIL'
  | 'OTHER';
export type ContentReviewReasonCode =
  | 'POOR_IMAGE_QUALITY'
  | 'MISSING_REQUIRED_VIEW'
  | 'DUPLICATE_ANGLE'
  | 'MODEL_FABRIC_MISMATCH'
  | 'PROHIBITED_CONTENT'
  | 'AI_OR_MANIPULATED_IMAGE_SUSPECTED'
  | 'WRONG_CATEGORY_OR_METADATA_MISMATCH'
  | 'UNSAFE_OR_FALSE_CLAIM'
  | 'INTELLECTUAL_PROPERTY_OR_BRAND_MISUSE'
  | 'NOT_A_PRODUCT_OR_DESIGN_LISTING'
  | 'OTHER';
export type ContentReportTargetType = 'PRODUCT' | 'DESIGN' | 'COLLECTION' | 'MEDIA' | 'BRAND';
export type ContentReportReasonCode =
  | 'WRONG_OR_UNRELATED_IMAGE'
  | 'MISLEADING_MEDIA'
  | 'STOLEN_OR_COPYRIGHTED_IMAGE'
  | 'OFFENSIVE_OR_UNSAFE_MEDIA'
  | 'FAKE_OR_SCAM_LISTING'
  | 'DETAILS_DO_NOT_MATCH_MEDIA'
  | 'OTHER';
export type ContentReportStatus = 'OPEN' | 'REVIEWED' | 'RESOLVED' | 'DISMISSED';

export interface ContentReasonOption<TCode extends string = string> {
  code: TCode;
  label: string;
}

export interface ContentReviewMediaItem {
  id: string;
  fileId: string | null;
  mediaType: string | null;
  mimeType: string | null;
  slot: ContentMediaViewSlot;
  slotLabel: string;
  mediaPurpose: string;
  reviewStatus: string;
  reviewReasonCode?: ContentReviewReasonCode | null;
  reviewReasonLabel?: string | null;
  reviewReason?: string | null;
  orderIndex: number;
  canPreview: boolean;
  url?: string | null;
  previewUrl?: string | null;
  thumbnailUrl?: string | null;
}

export interface ContentReviewSlotChecklistItem {
  slot: ContentMediaViewSlot;
  label: string;
  present: boolean;
  mediaId: string | null;
  reviewStatus: string | null;
}

export interface AdminContentReport {
  id: string;
  reporter?: { id: string; username: string } | null;
  targetType: ContentReportTargetType;
  targetId: string;
  mediaId?: string | null;
  target?: {
    id: string;
    type: string;
    title?: string | null;
    brandId?: string | null;
    status?: string | null;
  } | null;
  reasonCode: ContentReportReasonCode;
  reasonLabel: string;
  note?: string | null;
  status: ContentReportStatus;
  reviewedBy?: { id: string; username: string } | null;
  reviewedAt?: string | null;
  resolution?: string | null;
  createdAt: string;
  updatedAt: string;
  duplicate?: boolean;
}

export interface AdminContentSubmission {
  id: string;
  entityType: ContentEntityType;
  status: ContentSubmissionStatus;
  previousStatus?: string | null;
  targetStatus?: string | null;
  reasonCode?: ContentReviewReasonCode | null;
  reasonLabel?: string | null;
  reasonNote?: string | null;
  /**
   * What the brand changed since the previous submission, e.g.
   * ["1 image(s) replaced", "Description edited"]. Empty for a first
   * submission, and for rows that predate change detection.
   */
  changeSummary?: string[];
  submittedAt: string;
  reviewedAt?: string | null;
  target: {
    id: string;
    type: ContentEntityType;
    reportTargetType?: ContentReportTargetType;
    title?: string | null;
    description?: string | null;
    brandId?: string | null;
    status?: string | null;
    isActive?: boolean;
    createdAt?: string | null;
    updatedAt?: string | null;
    /** Commercial terms. Products only — null on designs, which are not sold. */
    price?: number | null;
    salePrice?: number | null;
    currency?: string | null;
    customOrderEnabled?: boolean | null;
    standardCheckoutEnabled?: boolean | null;
  };
  brand?: {
    id: string;
    name: string;
    trustTier?: string | null;
    reviewMode?: string | null;
    latestTrustEvent?: string | null;
    latestTrustEventAt?: string | null;
    /** Identity signals a reviewer needs before approving a first listing. */
    verificationStatus?: string | null;
    isVerified?: boolean | null;
    emailVerified?: boolean | null;
  } | null;
  submittedBy?: { id: string; username: string } | null;
  reviewedBy?: { id: string; username: string } | null;
  media: ContentReviewMediaItem[];
  requiredSlotChecklist: ContentReviewSlotChecklistItem[];
  slotCompleteness: {
    required: number;
    present: number;
    missing: ContentMediaViewSlot[];
  };
  reviewHistory: Array<{
    id: string;
    status: ContentSubmissionStatus;
    reasonCode?: ContentReviewReasonCode | null;
    reasonLabel?: string | null;
    reasonNote?: string | null;
    submittedAt: string;
    reviewedAt?: string | null;
    reviewedById?: string | null;
    /** Resolved reviewer — the raw id alone is unusable in an audit trail. */
    reviewedBy?: { id: string; username: string | null } | null;
  }>;
  reports: AdminContentReport[];
}

export interface AdminContentReviewListResponse {
  items: AdminContentSubmission[];
  summary: {
    pending: number;
    changesRequested: number;
    rejected: number;
    approvedPublished: number;
  };
  nextCursor?: string | null;
}

export interface AdminContentReportListResponse {
  items: AdminContentReport[];
  summary: {
    open: number;
    reviewed: number;
    resolved: number;
    dismissed: number;
  };
}

export interface AdminCategory {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  order?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type AdminTagStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AdminTagItem {
  name: string;
  usageCount: number;
  displayName?: string;
  status?: AdminTagStatus;
  isBanned?: boolean;
  aliasOfTagName?: string | null;
  lifecycleStage?: 'LIVE' | 'REJECTED' | 'ALIAS' | 'DORMANT';
  createdById?: string | null;
  createdBy?: AdminIdentitySnapshot | null;
  createdAt?: string;
  lastUsedAt?: string | null;
  updatedAt?: string;
}

export interface AdminIdentitySnapshot {
  id: string;
  username: string | null;
  brandFullName: string | null;
  profileImage: string | null;
}

export interface AdminTagLifecycleEvent {
  id: string;
  type: string;
  at: string;
  summary: string;
}

export interface AdminTagLifecycleActor {
  userId: string;
  username: string | null;
  brandFullName: string | null;
  profileImage: string | null;
  usageCount: number;
  latestTaggedAt: string | null;
}

export interface AdminTagLifecycleEntityUsage {
  entityType: string;
  entityId: string;
  usageCount: number;
  latestTaggedAt: string | null;
  label: string;
}

export interface AdminTagLifecycleDetails {
  name: string;
  displayName: string | null;
  usageCount: number;
  status?: AdminTagStatus;
  isBanned: boolean;
  lifecycleStage: 'LIVE' | 'REJECTED' | 'ALIAS' | 'DORMANT';
  createdById?: string | null;
  createdBy?: AdminIdentitySnapshot | null;
  lastUsedAt: string | null;
  aliasOf: {
    name: string;
    displayName: string | null;
  } | null;
  aliases: Array<{
    name: string;
    displayName: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  resolvedTag: {
    id: string;
    name: string;
    displayName: string | null;
  };
  entityCounts: Record<string, number>;
  usage: {
    distinctUsersCount: number;
    users: AdminTagLifecycleActor[];
    entities: AdminTagLifecycleEntityUsage[];
  };
  timeline: AdminTagLifecycleEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminMeasurementPointRow {
  id: string;
  key: string;
  label: string;
  description: string | null;
  category: string;
  gender: string | null;
  source: string;
  status: string;
  brandId: string | null;
  brand: {
    id: string;
    name: string;
    ownerId: string;
    owner: AdminIdentitySnapshot;
  } | null;
  minValueCm: number | null;
  maxValueCm: number | null;
  minValueChildCm?: number | null;
  maxValueChildCm?: number | null;
  sortOrder: number;
  isActive: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: AdminIdentitySnapshot | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMeasurementLifecycleEvent {
  id: string;
  type: string;
  at: string;
  summary: string;
}

export interface AdminMeasurementLifecycleUserUsage {
  userId: string;
  username: string | null;
  brandFullName: string | null;
  profileImage: string | null;
  usageCount: number;
  latestUsedAt: string | null;
}

export interface AdminMeasurementPointLifecycleDetails {
  point: AdminMeasurementPointRow;
  usage: {
    collectionUsageCountById: number;
    collectionUsageCountByKey: number;
    productUsageCountById: number;
    productUsageCountByKey: number;
    distinctUsersCount: number;
    users: AdminMeasurementLifecycleUserUsage[];
  };
  references: {
    collections: Array<{
      id: string;
      title: string | null;
      ownerId: string;
      status: string;
      visibility: string;
      createdAt: string;
      updatedAt: string;
    }>;
    products: Array<{
      id: string;
      name: string;
      isActive: boolean;
      brandId: string;
      brandName: string;
      ownerId: string;
      createdAt: string;
      updatedAt: string;
    }>;
  };
  timeline: AdminMeasurementLifecycleEvent[];
}

export interface AdminDispute {
  id: string;
  type: 'ORDER' | 'PRODUCT' | 'SIZING' | 'GENERAL';
  status: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'REOPENED';
  description: string;
  reporterId: string;
  assignedToId: string | null;
  assignedAt?: string | null;
  resolvedById: string | null;
  resolution: string | null;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
  reporter?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
  assignedTo?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface AdminAuditLog {
  id: string;
  actorUserId: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor?: { email: string; firstName: string; lastName: string };
}

export type AdminMarketSectionKey =
  | 'hot-right-now'
  | 'fresh-drops'
  | 'picked-for-you'
  | 'new-designers-to-watch'
  | 'shop-by-style'
  | 'loved-near-you'
  | 'shop-the-look'
  | 'almost-gone'
  | 'still-thinking-about-these'
  | 'more-from-brands-you-like'
  | 'style-picks-of-the-week';

export type AdminMarketSuggestionContext =
  | 'PRODUCT_DETAIL'
  | 'COLLECTION_DETAIL'
  | 'BRAND_DETAIL'
  | 'BRAND_STORE'
  | 'SEARCH_EMPTY'
  | 'MARKET_SECTION_DETAIL'
  | 'WISHLIST';

export type AdminMarketSuggestionTargetType =
  | 'PRODUCT'
  | 'COLLECTION'
  | 'BRAND'
  | 'CATEGORY'
  | 'SECTION'
  | 'QUERY';

export type AdminMarketSuggestionSourceType =
  | 'PRODUCT'
  | 'COLLECTION'
  | 'BRAND'
  | 'CATEGORY'
  | 'MIXED';

export type AdminMarketConfigSource = 'code-default' | 'db' | string;

export interface AdminMarketGovernanceListResponse<T> {
  items: T[];
  nextCursor?: string | null;
  configReadStatus?: string | null;
}

export type AdminMarketGovernanceAuditLogListResponse =
  AdminMarketGovernanceListResponse<AdminAuditLog>;

export interface AdminMarketSectionConfig {
  id?: string;
  sectionKey: AdminMarketSectionKey | string;
  title: string;
  subtitle: string | null;
  enabled: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  sourceType?: 'PRODUCT' | 'COLLECTION' | 'DESIGN' | 'BRAND' | 'MIXED';
  rankingProfileKey?: string | null;
  displayOrder: number;
  previewItemLimit: number;
  detailPageLimit: number;
  minimumItems: number;
  viewAllEnabled: boolean;
  viewAllLabel?: string | null;
  fallbackMode: string;
  fallbackSectionKey?: string | null;
  guestEnabled?: boolean;
  requiresAuth?: boolean;
  newBrandReservedRatio?: number;
  metadata: Record<string, unknown> | null;
  source?: AdminMarketConfigSource;
  createdById?: string | null;
  updatedById?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AdminMarketSuggestionBlockConfig {
  id?: string;
  blockKey: string;
  context: AdminMarketSuggestionContext;
  targetType: AdminMarketSuggestionTargetType;
  title: string;
  subtitle: string | null;
  enabled: boolean;
  displayOrder: number;
  sourceType: AdminMarketSuggestionSourceType | string;
  fallbackSourceType: AdminMarketSuggestionSourceType | string | null;
  itemLimit: number;
  metadata: Record<string, unknown> | null;
  source?: AdminMarketConfigSource;
  createdById?: string | null;
  updatedById?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AdminMarketGovernanceReleaseStatus {
  rankingEnabled: boolean;
  rankingDefaultDisabled: boolean;
  deterministicFallbackEnabled: boolean;
  shadowMode: boolean;
  configReadStatus: string;
  productionReady: boolean;
  phase14Required: boolean;
}

export type AdminMarketSectionConfigUpdate = Partial<
  Pick<
    AdminMarketSectionConfig,
    | 'title'
    | 'subtitle'
    | 'enabled'
    | 'status'
    | 'sourceType'
    | 'rankingProfileKey'
    | 'displayOrder'
    | 'previewItemLimit'
    | 'detailPageLimit'
    | 'minimumItems'
    | 'viewAllEnabled'
    | 'viewAllLabel'
    | 'fallbackMode'
    | 'fallbackSectionKey'
    | 'guestEnabled'
    | 'requiresAuth'
    | 'newBrandReservedRatio'
    | 'metadata'
  >
> & { reason?: string };

export type AdminMarketSectionConfigCreate = AdminMarketSectionConfigUpdate & {
  sectionKey: string;
  title: string;
  sourceType: NonNullable<AdminMarketSectionConfig['sourceType']>;
};

// ── Market section publishing (draft → preview → publish) ──

export type AdminMarketSectionSpecStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

/** A pipeline section spec. The server parser owns validation; unknown keys are kept as-is. */
export type AdminMarketSectionSpec = Record<string, unknown> & {
  key?: string;
  version?: number;
  template?: string;
  title?: string;
  subtitle?: string | null;
  status?: AdminMarketSectionSpecStatus;
};

export interface AdminMarketSectionTemplate {
  template: string;
  title: string;
  policy: string;
  entityType: 'PRODUCT' | 'BRAND' | 'CATEGORY' | 'COLLECTION' | 'DESIGN';
  sorts: string[];
  signedInOnly: boolean;
  regional: boolean;
}

export interface AdminMarketSectionLifecycle {
  sectionKey: string;
  draft: { spec: AdminMarketSectionSpec; presentation: Record<string, unknown> } | null;
  draftRevision: number;
  published: AdminMarketSectionSpec | null;
  publishedVersion: number;
  publishedAt?: string | null;
  hasUnpublishedDraft: boolean;
}

export interface AdminMarketSectionPreview {
  sectionKey: string;
  draftRevision: number;
  viewer: 'guest';
  preview: {
    title: string;
    subtitle: string | null;
    template: string;
    productList: boolean;
    fallbackUsed: boolean;
    fallbackReason: string | null;
    candidateCount: number;
    minItems: number;
    items: Array<{
      id: string;
      title: string;
      entityType: string;
      imageUrl: string | null;
      fileId: string | null;
      price: number | null;
      currency: string | null;
    }>;
  };
}

export interface AdminMarketSectionVersion {
  version: number;
  draftRevision: number;
  publishedAt: string;
  publishedById: string | null;
  reason: string;
  spec: AdminMarketSectionSpec;
}

export interface AdminMarketSectionPublishResult {
  sectionKey: string;
  version: number;
  publishedAt: string;
  status: AdminMarketSectionSpecStatus;
}

export type AdminMarketSectionStatusChange = 'pause' | 'resume' | 'archive';

export type AdminMarketSuggestionBlockUpsert = Partial<
  Pick<
    AdminMarketSuggestionBlockConfig,
    | 'context'
    | 'targetType'
    | 'title'
    | 'subtitle'
    | 'enabled'
    | 'displayOrder'
    | 'sourceType'
    | 'fallbackSourceType'
    | 'itemLimit'
    | 'metadata'
  >
> & {
  blockKey?: string;
  reason?: string;
};

export interface AdminSlaConfig {
  id: string;
  area: string;
  targetHours: number;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  createdBy?: { email: string; firstName: string; lastName: string };
}

export interface FeatureFlag {
  id: string;
  key: string;
  enabled: boolean;
  description: string | null;
  createdAt: string;
}

export interface NotificationTemplate {
  id: string;
  subject: string;
  body: string;
}

export interface AdminCommissionRule {
  id: string;
  name: string;
  scope: 'PLATFORM' | 'BRAND';
  brandId?: string | null;
  currency?: string | null;
  ratePercent: string;
  minFeeAmount?: string | null;
  maxFeeAmount?: string | null;
  isDefault: boolean;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  createdById?: string | null;
  updatedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSettlementPolicy {
  id: string;
  orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
  scope: 'PLATFORM' | 'BRAND';
  brandId?: string | null;
  currency?: string | null;
  releaseMode: 'HOLD_UNTIL_DELIVERY' | 'SPLIT_RELEASE';
  upfrontReleaseEnabled: boolean;
  upfrontReleasePercent: string | number;
  settlementDelayHours: number;
  autoReleaseDays: number;
  finalReleaseTrigger: string;
  isDefault: boolean;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  createdById?: string | null;
  updatedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSettlementResolvedPolicy {
  id: string | null;
  orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
  scope: 'PLATFORM' | 'BRAND';
  brandId?: string | null;
  currency?: string | null;
  releaseMode: 'HOLD_UNTIL_DELIVERY' | 'SPLIT_RELEASE';
  upfrontReleaseEnabled: boolean;
  upfrontReleasePercent: number;
  settlementDelayHours: number;
  autoReleaseDays: number;
  finalReleaseTrigger: string;
  isDefault: boolean;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface AdminSettlementBreakdown {
  orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
  brandId: string;
  orderId?: string | null;
  customOrderId?: string | null;
  grossAmount: number;
  currency: string;
  commissionRuleId: string | null;
  commissionScope: string | null;
  commissionSource: string | null;
  commissionRate: number;
  commissionAmount: number;
  brandNetAmount: number;
  settlementPolicyId: string | null;
  releaseMode: 'HOLD_UNTIL_DELIVERY' | 'SPLIT_RELEASE';
  upfrontReleaseEnabled: boolean;
  upfrontReleasePercent: number;
  upfrontReleaseGrossAmount: number;
  upfrontReleaseCommissionAmount: number;
  upfrontReleaseNetBrandAmount: number;
  finalReleaseGrossAmount: number;
  finalReleaseCommissionAmount: number;
  finalReleaseNetBrandAmount: number;
  settlementDelayHours: number;
  autoReleaseDays: number;
  finalReleaseTrigger: string;
  calculatedAt: string;
}

export interface AdminSettlementPolicyPreview {
  writesSnapshot: boolean;
  writesLedger: boolean;
  resolvedSettlementPolicy: AdminSettlementResolvedPolicy;
  settlementBreakdown: AdminSettlementBreakdown;
  commissionBreakdown: {
    commissionRuleId: string | null;
    commissionSource: string | null;
    commissionScope: string | null;
    commissionRate: number;
    commissionAmount: number;
  };
}

export interface AdminFinanceSettlementState {
  currency: string;
  totalHeldFunds: number;
  upfrontReleasedFunds: number;
  finalReleasePendingFunds: number;
  finalReleaseEligibleFunds: number;
  frozenFunds: number;
  refundedFunds: number;
  availableBrandWalletFunds: number;
  payoutPendingFunds: number;
  paidOutFunds: number;
}

export interface AdminReconciliationRun {
  id: string;
  scope: 'PAYMENTS' | 'PAYOUTS' | 'LEDGER_INTEGRITY';
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  startedById?: string | null;
  filtersJson?: Record<string, unknown> | null;
  summaryJson?: Record<string, unknown> | null;
  errorMessage?: string | null;
  startedAt: string;
  completedAt?: string | null;
  failedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    items: number;
  };
}

export interface AdminReconciliationItem {
  id: string;
  runId: string;
  status: 'MATCHED' | 'UNMATCHED_INTERNAL' | 'DISCREPANCY' | 'RESOLVED';
  referenceType: string;
  referenceId?: string | null;
  expectedAmount?: string | null;
  actualAmount?: string | null;
  currency?: string | null;
  summary: string;
  detailsJson?: Record<string, unknown> | null;
  assignedAdminId?: string | null;
  assignedAt?: string | null;
  releasedAt?: string | null;
  resolvedById?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFinancialDocument {
  id: string;
  type:
    | 'BUYER_RECEIPT'
    | 'BRAND_SETTLEMENT_STATEMENT'
    | 'PLATFORM_COMMISSION_INVOICE'
    | 'CREDIT_NOTE';
  status: 'GENERATED' | 'VOIDED';
  documentNumber: string;
  paymentAttemptId?: string | null;
  payoutId?: string | null;
  orderId?: string | null;
  customOrderId?: string | null;
  currency: string;
  grossAmount: string;
  commissionAmount?: string | null;
  netAmount?: string | null;
  metadataJson?: Record<string, unknown> | null;
  contentHtml?: string | null;
  issuedAt: string;
  voidedAt?: string | null;
  emailSentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFinanceOverview {
  queuedCustomHeldAmount?: number;
  queuedCustomOrderCount?: number;
  pendingRefundAmount?: number;
  currency: string;
  gmv: number;
  totalCommissions: number;
  totalPayouts: number;
  totalRefunds: number;
  activeCommissionRules: number;
  unresolvedReconciliationItems: number;
  pendingPayouts?: number;
  activeEscrowHolds?: number;
  settlementState?: AdminFinanceSettlementState | null;
  recentRuns: AdminReconciliationRun[];
  recentDocuments: AdminFinancialDocument[];
}

export interface AdminPaymentSettlementDetail {
  orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
  orderId?: string | null;
  customOrderId?: string | null;
  brand?: { id: string; name: string | null } | null;
  grossAmount: number;
  commissionAmount: number;
  brandNetAmount: number;
  releaseMode: string | null;
  upfrontReleasePercent: number;
  upfrontReleasedAmount: number;
  finalHeldAmount: number;
  snapshotId: string | null;
  settlementPolicyId: string | null;
  commissionRuleId: string | null;
  releaseStatus: string;
}

export interface AdminFinancePaymentAttempt {
  id: string;
  reference: string;
  gateway: string;
  providerMode: 'mock' | 'live' | string;
  paymentMethod: string;
  channel?: string | null;
  status: string;
  amount: number;
  currency: string;
  settlementAmount: number;
  settlementCurrency: string;
  subjectType: 'STANDARD_ORDER' | 'CUSTOM_ORDER' | string;
  createdAt: string;
  confirmedAt?: string | null;
  lastVerifiedAt?: string | null;
  buyer?: {
    id: string;
    name: string;
    username?: string | null;
  } | null;
  brands: Array<{
    id: string;
    name: string | null;
  }>;
  orderCount: number;
  orders: Array<{
    id: string;
    type: 'ORDER' | 'CUSTOM_ORDER' | string;
    title: string;
  }>;
}

export interface AdminFinancePaymentDetail {
  id: string;
  reference: string;
  gateway: string;
  providerMode: string;
  paymentMethod: string;
  channel?: string | null;
  status: string;
  amount: number;
  currency: string;
  settlementAmount: number;
  settlementCurrency: string;
  subjectType: string;
  createdAt: string;
  confirmedAt?: string | null;
  lastVerifiedAt?: string | null;
  requestSnapshot?: Record<string, unknown> | null;
  responseSnapshot?: Record<string, unknown> | null;
  nextAction?: Record<string, unknown> | null;
  bankAccount?: Record<string, unknown> | null;
  failureCode?: string | null;
  failureMessage?: string | null;
  buyer?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    username?: string | null;
  } | null;
  orders: Array<{
    id: string;
    customerName: string;
    totalAmount: string;
    currency: string;
    brand?: { id: string; name: string | null } | null;
  }>;
  customOrder?: {
    id: string;
    title?: string | null;
    sourceTitleSnapshot?: string | null;
    brand?: { id: string; name: string | null } | null;
    buyer?: {
      id: string;
      firstName?: string | null;
      lastName?: string | null;
      username?: string | null;
    } | null;
  } | null;
  settlementDetails?: AdminPaymentSettlementDetail[];
  events: Array<{
    id: string;
    type: string;
    source: string;
    payload?: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface AdminStalePaymentReconcileFailure {
  reference: string;
  reason: string;
}

export interface AdminStalePaymentReconcileResult {
  scanned: number;
  updated: number;
  skipped: string[];
  reconciled: string[];
  failed: AdminStalePaymentReconcileFailure[];
}

export interface AdminFinanceTransaction extends AdminLedgerTransaction {
  brand?: { id: string; name: string | null } | null;
  buyerName?: string | null;
  referenceTitle?: string | null;
}

export interface AdminEscrowHold {
  id: string;
  holdType: 'STANDARD_ORDER' | 'CUSTOM_ORDER' | string;
  referenceId?: string | null;
  title: string;
  brand?: { id: string; name: string | null } | null;
  buyerName?: string | null;
  currency: string;
  grossAmount: number;
  commissionAmount?: number;
  netBrandAmount?: number;
  releasedGrossAmount?: number;
  releasedNetAmount: number;
  heldGrossAmount?: number;
  heldNetAmount: number;
  status: string;
  nextReleaseAt?: string | null;
  releaseCondition?: string | null;
  frozenReason?: string | null;
  canManualRelease: boolean;
  createdAt: string;
}

export interface AdminLedgerEntry {
  id: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  balanceAfter: string;
  createdAt: string;
  account: {
    id: string;
    code: string;
    name: string;
    type: 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';
    subType: string;
    entityType?: string | null;
    entityId?: string | null;
  };
}

export interface AdminLedgerTransaction {
  id: string;
  type:
    | 'PAYMENT_RECEIVED'
    | 'ESCROW_RELEASE'
    | 'PAYOUT_DISBURSED'
    | 'REFUND_ISSUED'
    | 'REVERSAL';
  description: string;
  referenceType?: string | null;
  referenceId?: string | null;
  totalAmount: string;
  currency: string;
  createdAt: string;
  entries: AdminLedgerEntry[];
}
