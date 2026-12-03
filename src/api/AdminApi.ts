import { apiClient } from './httpClient';
import type {
  AdminUser,
  AdminReactivationRequest,
  AdminBrand,
  AdminBrandOverview,
  AdminProduct,
  AdminCollection,
  AdminDesign,
  AdminPayout,
  AdminPayoutDetail,
  AdminStandardOrderListResponse,
  AdminStandardOrderDetail,
  AdminDispute,
  AdminAuditLog,
  AdminSlaConfig,
  FeatureFlag,
  NotificationTemplate,
  AdminCategory,
  AdminTagItem,
  AdminTagLifecycleDetails,
  AdminMeasurementPointRow,
  AdminMeasurementPointLifecycleDetails,
  FeaturedItem,
  FeaturedSlotsSummary,
  FeaturedPlacement,
  EligibleEntity,
  AdminCommissionRule,
  AdminSettlementPolicy,
  AdminSettlementPolicyPreview,
  AdminReconciliationRun,
  AdminReconciliationItem,
  AdminFinancialDocument,
  AdminFinanceOverview,
  AdminLedgerTransaction,
  AdminFinancePaymentAttempt,
  AdminFinancePaymentDetail,
  AdminFinanceTransaction,
  AdminStalePaymentReconcileResult,
  AdminEscrowHold,
  AdminOperationalAlert,
  AdminOperationalAlertListResponse,
  AdminOperationalAlertSummary,
  AdminMarketGovernanceAuditLogListResponse,
  AdminMarketGovernanceListResponse,
  AdminMarketGovernanceReleaseStatus,
  AdminMarketSectionConfig,
  AdminMarketSectionConfigCreate,
  AdminMarketSectionConfigUpdate,
  AdminMarketSectionLifecycle,
  AdminMarketSectionPreview,
  AdminMarketSectionPublishResult,
  AdminMarketSectionSpec,
  AdminMarketSectionStatusChange,
  AdminMarketSectionTemplate,
  AdminMarketSectionVersion,
  AdminMarketSuggestionBlockConfig,
  AdminMarketSuggestionBlockUpsert,
  AdminContentReport,
  AdminContentReportListResponse,
  AdminContentReviewListResponse,
  AdminContentSubmission,
  ContentReportReasonCode,
  ContentReportStatus,
  ContentReportTargetType,
  ContentReasonOption,
  ContentReviewReasonCode,
} from '../types/admin';
import type {
  AdminVerificationDetails,
  VerificationHistoryResponse,
  VerificationNote,
  VerificationQueueResponse,
  VerificationReason,
} from '../types/verification';

type Paginated<T> = { items: T[]; nextCursor?: string };
type RequestOptions = { signal?: AbortSignal };
type AdminAlertListParams = {
  cursor?: string;
  limit?: number | string;
  category?: string;
  severity?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  entityType?: string;
  entityId?: string;
  correlationId?: string;
};

export type AdminLifecycleReviewStatus = 'APPROVED' | 'PENDING_MODERATION' | 'HIDDEN' | 'FLAGGED' | 'DELETED';
export type AdminLifecycleReviewTargetType = 'PRODUCT' | 'COLLECTION' | 'DESIGN' | 'CUSTOM_ORDER' | 'BRAND';

export interface AdminLifecycleReview {
  id: string;
  reviewerId: string;
  brandId: string | null;
  productId: string | null;
  collectionId: string | null;
  legacyCollectionId: string | null;
  designId: string | null;
  orderId: string | null;
  orderItemId: string | null;
  customOrderId: string | null;
  targetType: AdminLifecycleReviewTargetType;
  rating: number;
  satisfaction: string;
  reviewText: string | null;
  verifiedPurchase: boolean;
  status: AdminLifecycleReviewStatus;
  editWindowExpiresAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  deletedById?: string | null;
  hiddenReason?: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit?: boolean;
  canDelete?: boolean;
  reviewer?: {
    id: string;
    email: string;
    username: string;
    displayName: string;
    profileImage?: string | null;
  } | null;
  brand?: {
    id: string;
    name: string;
    logo?: string | null;
  } | null;
  target?: {
    type: AdminLifecycleReviewTargetType;
    id?: string | null;
    name?: string | null;
    mediaUrl?: string | null;
    product?: Record<string, unknown> | null;
    orderItem?: Record<string, unknown> | null;
    customOrder?: Record<string, unknown> | null;
  } | null;
  deletedBy?: {
    id: string;
    email: string;
    username: string;
  } | null;
}

export interface AdminLifecycleReviewListResponse {
  items: AdminLifecycleReview[];
  nextCursor?: string | null;
}

export interface AdminReviewAnalytics {
  totalReviews: number;
  averageRating: number;
  activeReviewCount: number;
  statusCounts: Record<AdminLifecycleReviewStatus, number>;
  targetTypeCounts: Record<AdminLifecycleReviewTargetType, number>;
  satisfactionDistribution: Record<string, number>;
  flaggedCount: number;
  hiddenCount: number;
  deletedCount: number;
  pendingModerationCount: number;
  reviewsCreatedOverTime: Record<string, number>;
  topReviewedBrands: Array<{
    brandId: string | null;
    name: string | null;
    reviewCount: number;
    averageRating: number;
  }>;
  topReviewedProducts: Array<{
    productId: string | null;
    name: string | null;
    reviewCount: number;
    averageRating: number;
  }>;
}

// ── Dashboard ──
export const adminDashboardApi = {
  getStats: () =>
    apiClient.get<{
      totalUsers: number;
      activeUsers30d: number;
      dailySignupCount: number;
      showDailySignupCount: boolean;
      totalBrands: number;
      pendingVerifications: number;
      pendingPayouts: number;
      openDisputes: number;
      ordersNeedingAttention?: number;
      customOrdersNeedingAttention?: number;
      totalDesigns?: number;
      totalProducts?: number;
      totalCollections?: number;
      recentLogs: {
        id: string;
        action: string;
        targetType: string;
        targetId: string;
        createdAt: string;
        actorUserId: string;
        actorName?: string | null;
        actorImage?: string | null;
        targetName?: string | null;
        targetImage?: string | null;
        targetStatus?: string | null;
        targetRoute?: string | null;
      }[];
    }>('/admin/dashboard/stats'),

  /** Cheap live badges for 20s polling (not the full stats fan-out). */
  getLiveBadges: () =>
    apiClient.get<{
      customOrdersNeedingAttention: number;
      openDisputes: number;
      pendingPayouts: number;
      pendingVerifications: number;
      ordersNeedingAttention: number;
    }>('/admin/dashboard/badges'),
};

// ── Users ──
export const adminUsersApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminUser>>('/admin/users', { params }),
  getById: (id: string) =>
    apiClient.get<AdminUser>(`/admin/users/${id}`),
  create: (data: { email: string; firstName: string; lastName: string }) =>
    apiClient.post<AdminUser>('/admin/users', data),
  updateRole: (id: string, role: string) =>
    apiClient.patch(`/admin/users/${id}/role`, { role }),
  updatePermissions: (id: string, permissions: string[]) =>
    apiClient.patch(`/admin/users/${id}/permissions`, { permissions }),
  updateStatus: (id: string, status: string, reason?: string) =>
    apiClient.patch(`/admin/users/${id}/status`, { status, reason }),
  forcePasswordReset: (id: string) =>
    apiClient.post(`/admin/users/${id}/force-password-reset`),
  reissueTempPassword: (
    id: string,
    data: { actorEmail: string; actorUserIdConfirm: string; targetUserIdConfirm: string },
  ) => apiClient.post(`/admin/users/${id}/reissue-temp-password`, data),
  deleteAdminUser: (id: string) =>
    apiClient.delete(`/admin/users/${id}/data-wipe`, {
      headers: { 'x-confirm-wipe': 'true' },
    }),
  permanentlyDeleteAdminUser: (id: string) =>
    apiClient.delete(`/admin/users/${id}/permanent-delete`),
  hardDeleteSeeded: (id: string) =>
    apiClient.delete(`/admin/users/${id}/hard-delete`),
  listReactivationRequests: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminReactivationRequest>>(
      '/admin/users/reactivation-requests',
      { params },
    ),
  reviewReactivationRequest: (
    requestId: string,
    data: { decision: 'APPROVE' | 'REJECT'; adminNote?: string },
  ) =>
    apiClient.patch(`/admin/users/reactivation-requests/${requestId}`, data),
};

// ── Brands ──
export const adminBrandsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminBrand>>('/admin/brands', { params }),
  getById: (id: string) =>
    apiClient.get<AdminBrand>(`/admin/brands/${id}`),
  getOverview: (id: string) =>
    apiClient.get<AdminBrandOverview>(`/admin/brands/${id}/overview`),
  overrideStoreOpen: (id: string, isOpen: boolean) =>
    apiClient.patch(`/admin/brands/${id}/open-close`, { isStoreOpen: isOpen }),
  suspend: (id: string, reason: string) =>
    apiClient.patch(`/admin/brands/${id}/suspend`, { reason }),
  getVerificationQueue: (params?: Record<string, string>) =>
    apiClient.get<VerificationQueueResponse>('/admin/brands/verification-queue', { params }),
  getVerificationRejectionReasons: () =>
    apiClient.get<{ reasons: VerificationReason[] }>('/admin/brands/verification-rejection-reasons'),
  getVerificationDetails: (id: string) =>
    apiClient.get<AdminVerificationDetails>(`/admin/brands/${id}/verification`),
  revealVerificationNin: (id: string) =>
    apiClient.post<{ nin: string; attemptId: string }>(`/admin/brands/${id}/verification/reveal-nin`),
  claimVerification: (id: string, expectedUpdatedAt?: string) =>
    apiClient.patch(`/admin/brands/${id}/verification/claim`, { expectedUpdatedAt }),
  releaseVerification: (id: string, expectedUpdatedAt?: string) =>
    apiClient.patch(`/admin/brands/${id}/verification/release`, { expectedUpdatedAt }),
  reassignVerificationToSelf: (id: string, expectedUpdatedAt?: string) =>
    apiClient.patch(`/admin/brands/${id}/verification/reassign-to-self`, { expectedUpdatedAt }),
  requestVerificationInfo: (
    id: string,
    data: { items: Array<{ field: string; label: string; message?: string }>; generalMessage?: string; expectedUpdatedAt?: string },
  ) => apiClient.patch(`/admin/brands/${id}/verification/request-info`, data),
  reviewVerification: (
    id: string,
    data: { decision: 'APPROVED' | 'REJECTED'; rejectionReasons?: Array<{ code: string; label: string; customReason?: string }>; expectedUpdatedAt?: string },
  ) =>
    apiClient.patch(`/admin/brands/${id}/verification`, data),
  getVerificationNotes: (id: string) =>
    apiClient.get<{ notes: VerificationNote[] }>(`/admin/brands/${id}/verification/notes`),
  addVerificationNote: (id: string, text: string) =>
    apiClient.post<VerificationNote>(`/admin/brands/${id}/verification/notes`, { text }),
  /**
   * Audit trail of every information request sent on this verification and
   * every submission the brand filed in response. The live `infoRequested*`
   * columns only ever hold the most recent OPEN request — they are overwritten
   * by the next request and cleared when the brand replies — so this is the
   * only place the full back-and-forth can be read.
   */
  getVerificationHistory: (id: string) =>
    apiClient.get<VerificationHistoryResponse>(
      `/admin/brands/${id}/verification/history`,
    ),
};

// ── Products ──
export const adminProductsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminProduct>>('/admin/products', { params }),
  moderate: (id: string, data: { isActive?: boolean; action?: 'UNPUBLISH' | 'REPUBLISH' | 'HARD_DELETE'; reason?: string }) =>
    apiClient.patch(`/admin/products/${id}/moderate`, data),
};

// ── Featured ──
export const adminFeaturedApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<FeaturedItem>>('/admin/featured', { params }),
  listActive: (params?: { placementKey?: string }) =>
    apiClient.get<FeaturedItem[]>('/admin/featured/active', { params }),
  listPlacements: () =>
    apiClient.get<FeaturedPlacement[]>('/admin/featured/placements'),
  updatePosition: (id: string, position: number) =>
    apiClient.patch<FeaturedItem>('/admin/featured/' + id + '/position', { position }),
  getSlots: () =>
    apiClient.get<FeaturedSlotsSummary>('/admin/featured/slots'),
  search: (params?: Record<string, string>) =>
    apiClient.get<EligibleEntity[]>('/admin/featured/search', { params }),
  history: (params?: Record<string, string>) =>
    apiClient.get<Paginated<FeaturedItem>>('/admin/featured/history', { params }),
  getPerformance: (id: string) =>
    apiClient.get('/admin/featured/' + id + '/performance'),
  create: (data: {
    entityType: string;
    entityId: string;
    startsAt?: string;
    displayImages?: string[];
    useCoverOnly?: boolean;
    placementKey?: string;
    position?: number;
    durationDays?: number;
  }) =>
    apiClient.post<FeaturedItem>('/admin/featured', data),
  remove: (id: string) =>
    apiClient.delete('/admin/featured/' + id),
  toggleBlockProduct: (id: string) =>
    apiClient.patch('/admin/featured/block/product/' + id),
  toggleBlockCollection: (id: string) =>
    apiClient.patch('/admin/featured/block/collection/' + id),
  toggleBlockBrand: (id: string) =>
    apiClient.patch('/admin/featured/block/brand/' + id),
};

// ── Collections ──
export const adminCollectionsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminCollection>>('/admin/collections', { params }),
  moderate: (id: string, data: { status?: string; action?: 'UNPUBLISH' | 'REPUBLISH' | 'HARD_DELETE'; reason?: string }) =>
    apiClient.patch(`/admin/collections/${id}/moderate`, data),
};

export const adminDesignsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminDesign>>('/admin/designs', { params }),
  moderate: (id: string, data: { status?: string; action?: 'UNPUBLISH' | 'REPUBLISH' | 'HARD_DELETE'; reason?: string }) =>
    apiClient.patch(`/admin/designs/${id}/moderate`, data),
};

export type BrandAutoPublishStatus = {
  brandId: string;
  brandName: string | null;
  enabled: boolean;
};

export const adminContentReviewApi = {
  getBrandAutoPublish: (brandId: string) =>
    apiClient.get<BrandAutoPublishStatus>(
      `/admin/content-review/brands/${brandId}/auto-publish`,
    ),
  setBrandAutoPublish: (brandId: string, data: { enabled: boolean; reason: string }) =>
    apiClient.put<BrandAutoPublishStatus>(
      `/admin/content-review/brands/${brandId}/auto-publish`,
      data,
    ),
  getReasonCodes: () =>
    apiClient.get<ContentReasonOption<ContentReviewReasonCode>[]>(
      '/admin/content-review/reason-codes',
    ),
  getReportReasonCodes: () =>
    apiClient.get<ContentReasonOption<ContentReportReasonCode>[]>(
      '/admin/content-review/report-reason-codes',
    ),
  listSubmissions: (params?: Record<string, string>) =>
    apiClient.get<AdminContentReviewListResponse>(
      '/admin/content-review/submissions',
      { params },
    ),
  getSubmission: (id: string) =>
    apiClient.get<AdminContentSubmission>(
      `/admin/content-review/submissions/${id}`,
    ),
  approveSubmission: (id: string) =>
    apiClient.patch<AdminContentSubmission>(
      `/admin/content-review/submissions/${id}/approve`,
      {},
    ),
  rejectSubmission: (
    id: string,
    data: { reasonCode: ContentReviewReasonCode; reasonNote?: string },
  ) =>
    apiClient.patch<AdminContentSubmission>(
      `/admin/content-review/submissions/${id}/reject`,
      data,
    ),
  requestChanges: (
    id: string,
    data: { reasonCode: ContentReviewReasonCode; reasonNote?: string },
  ) =>
    apiClient.patch<AdminContentSubmission>(
      `/admin/content-review/submissions/${id}/request-changes`,
      data,
    ),
  listReports: (params?: Record<string, string>) =>
    apiClient.get<AdminContentReportListResponse>(
      '/admin/content-review/reports',
      { params },
    ),
  getReport: (id: string) =>
    apiClient.get<AdminContentReport>(`/admin/content-review/reports/${id}`),
  resolveReport: (
    id: string,
    data: { status: Exclude<ContentReportStatus, 'OPEN'>; resolution?: string },
  ) =>
    apiClient.patch<AdminContentReport>(
      `/admin/content-review/reports/${id}/resolve`,
      data,
    ),
};

export const contentIntegrityApi = {
  getReviewReasonCodes: () =>
    apiClient.get<ContentReasonOption<ContentReviewReasonCode>[]>(
      '/content-integrity/review-reason-codes',
    ),
  getReportReasonCodes: () =>
    apiClient.get<ContentReasonOption<ContentReportReasonCode>[]>(
      '/content-integrity/report-reason-codes',
    ),
  getMySubmission: (id: string) =>
    apiClient.get<AdminContentSubmission>(`/content-integrity/submissions/${id}`),
  reportContent: (data: {
    targetType: ContentReportTargetType;
    targetId: string;
    mediaId?: string;
    reasonCode: ContentReportReasonCode;
    note?: string;
  }) => apiClient.post<AdminContentReport>('/content-integrity/reports', data),
};

// ── Taxonomy ──
export const adminTaxonomyApi = {
  listCategories: (includeInactive?: boolean) =>
    apiClient.get<AdminCategory[]>('/admin/categories', { params: includeInactive ? { includeInactive: 'true' } : undefined }),
  listSubCategories: (categoryId: string, includeInactive?: boolean) =>
    apiClient.get<Array<{ id: string; name: string; slug?: string; description?: string; order?: number }>>(
      `/admin/categories/${categoryId}/sub-categories`,
      { params: includeInactive ? { includeInactive: 'true' } : undefined },
    ),
  createSubCategory: (
    categoryId: string,
    data: { name: string; description?: string; order?: number },
  ) => apiClient.post(`/admin/categories/${categoryId}/sub-categories`, data),
  updateSubCategory: (
    subCategoryId: string,
    data: { name?: string; description?: string; order?: number },
  ) => apiClient.patch(`/admin/categories/sub-categories/${subCategoryId}`, data),
  activateSubCategory: (subCategoryId: string) =>
    apiClient.patch(`/admin/categories/sub-categories/${subCategoryId}/activate`),
  deactivateSubCategory: (subCategoryId: string) =>
    apiClient.patch(`/admin/categories/sub-categories/${subCategoryId}/deactivate`),
  createCategory: (data: { name: string; slug?: string; description?: string; order?: number }) =>
    apiClient.post<AdminCategory>('/admin/categories', data),
  updateCategory: (id: string, data: { name?: string; slug?: string; description?: string; order?: number }) =>
    apiClient.patch<AdminCategory>(`/admin/categories/${id}`, data),
  activateCategory: (id: string) =>
    apiClient.patch(`/admin/categories/${id}/activate`),
  deactivateCategory: (id: string) =>
    apiClient.patch(`/admin/categories/${id}/deactivate`),
  deleteCategory: (id: string) =>
    apiClient.delete(`/admin/categories/${id}`),
  /**
   * Brand-proposed garment categories awaiting a decision.
   *
   * `CategorySuggestionsApi` was stubbed to `[]` at some point ("legacy client
   * removed"), but the backend never went away — `CategorySuggestionsAdminController`
   * still serves these under TAXONOMY_READ. The result was a moderation queue
   * that accrued submissions with no surface anywhere in the admin app.
   */
  listCategorySuggestions: (status: AdminCategorySuggestionStatus = 'PENDING', cursor?: string) =>
    apiClient.get<{ items: AdminCategorySuggestion[]; nextCursor: string | null }>('/admin/categories/suggestions', {
      params: { status, cursor, limit: 25 },
    }),
  moderateCategorySuggestion: (
    id: string,
    data: { status: 'APPROVED' | 'REJECTED'; rejectionReason?: string; approvalDescription?: string; approvalGarmentTypeDescription?: string },
  ) => apiClient.patch<AdminCategorySuggestion>(`/admin/categories/suggestions/${id}`, { decision: data.status === 'APPROVED' ? 'APPROVE' : 'REJECT', rejectionReason: data.rejectionReason, approvalDescription: data.approvalDescription, approvalGarmentTypeDescription: data.approvalGarmentTypeDescription }),
};

export type AdminCategorySuggestionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type AdminCategorySuggestion = {
  id: string;
  name: string;
  slug: string;
  garmentTypeName?: string | null;
  description?: string | null;
  status: AdminCategorySuggestionStatus;
  proposedByUserId: string;
  proposedByUser?: { id: string; username?: string | null; email?: string | null } | null;
  rejectionReason?: string | null;
  approvedCategoryId?: string | null;
  approvedCategoryTypeId?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

// ── Tags ──
export const adminTagsApi = {
  list: (params?: Record<string, string | number>) =>
    apiClient.get<AdminTagItem[] | Paginated<AdminTagItem>>('/tags/admin', {
      params: { limit: 100, ...params },
    }),
  search: (q: string, limit = 20, params?: Record<string, string | number>) =>
    apiClient.get<{ items: AdminTagItem[] }>('/tags/admin/search', {
      params: { q, limit, ...params },
    }),
  getLifecycle: (normalizedName: string) =>
    apiClient.get<AdminTagLifecycleDetails>(`/tags/${encodeURIComponent(normalizedName)}/lifecycle`),
  updateMetadata: (normalizedName: string, data: { displayName?: string }) =>
    apiClient.patch<AdminTagItem>(`/tags/admin/meta/${encodeURIComponent(normalizedName)}`, data),
  updateStatus: (
    normalizedName: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
  ) =>
    apiClient.patch<AdminTagItem>(
      `/tags/admin/status/${encodeURIComponent(normalizedName)}`,
      { status },
    ),
  ban: (normalizedName: string, banned = true) =>
    apiClient.post(`/tags/admin/ban/${encodeURIComponent(normalizedName)}`, null, {
      params: { banned: banned ? 'true' : 'false' },
    }),
  merge: (sourceTag: string, targetTag: string) =>
    apiClient.post('/tags/admin/merge', { sourceTag, targetTag }),
  reindex: () => apiClient.post('/tags/admin/reindex'),
};

// ── Payouts ──
export const adminPayoutsApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<AdminPayout[] | Paginated<AdminPayout>>('/admin/payouts', { params }),
  getById: (id: string) =>
    apiClient.get<AdminPayoutDetail>(`/admin/payouts/${id}`),
  updateStatus: (id: string, status: string, reason?: string) =>
    apiClient.patch(`/admin/payouts/${id}/status`, { status, reason }),
  claim: (id: string) => apiClient.post<AdminPayout>(`/admin/payouts/${id}/claim`),
  release: (id: string, reason?: string) =>
    apiClient.post<AdminPayout>(`/admin/payouts/${id}/release`, { reason }),
  initiateTransfer: (id: string) =>
    apiClient.post<AdminPayout>(`/admin/payouts/${id}/initiate-transfer`),
  finalizeTransferOtp: (id: string, otp: string) =>
    apiClient.post<AdminPayout>(`/admin/payouts/${id}/finalize-transfer-otp`, { otp }),
  getProviderStatus: (id: string) =>
    apiClient.get<AdminPayout>(`/admin/payouts/${id}/provider-status`),
};

export const adminOrdersApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<AdminStandardOrderListResponse>('/admin/orders', { params }),
  getById: (id: string) =>
    apiClient.get<AdminStandardOrderDetail>(`/admin/orders/${id}`),
};

// ── Disputes ──
export const adminDisputesApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminDispute>>('/admin/disputes', { params }),
  create: (data: { type: string; reporterId: string; targetType: string; targetId: string; description: string }) =>
    apiClient.post<AdminDispute>('/admin/disputes', data),
  update: (id: string, data: Record<string, unknown>) =>
    apiClient.patch(`/admin/disputes/${id}`, data),
  claim: (id: string) => apiClient.post<AdminDispute>(`/admin/disputes/${id}/claim`),
  release: (id: string, reason?: string) =>
    apiClient.post<AdminDispute>(`/admin/disputes/${id}/release`, { reason }),
  reopen: (id: string, reason: string) =>
    apiClient.post(`/admin/disputes/${id}/reopen`, { reason }),
};

// ── Moderation ──
export const adminModerationApi = {
  getQueue: (params?: Record<string, string>) =>
    apiClient.get('/admin/moderation/queue', { params }),
  reviewItem: (id: string, data: { action: string; reason?: string }) =>
    apiClient.patch(`/admin/moderation/items/${id}`, data),
  listMeasurementPoints: (params?: Record<string, string | number>) =>
    apiClient.get<{ items: AdminMeasurementPointRow[]; nextCursor?: string | null }>(
      '/admin/moderation/measurement-points',
      { params },
    ),
  getMeasurementPointLifecycle: (id: string) =>
    apiClient.get<AdminMeasurementPointLifecycleDetails>(
      `/admin/moderation/measurement-points/${encodeURIComponent(id)}/lifecycle`,
    ),
  updateMeasurementPointLifecycle: (
    id: string,
    data: { action: 'approve' | 'reject' | 'activate' | 'deactivate'; reason?: string },
  ) =>
    apiClient.patch(
      `/admin/moderation/measurement-points/${encodeURIComponent(id)}/lifecycle`,
      data,
    ),
};

export const adminReviewsApi = {
  getReviews: (params?: Record<string, string>) =>
    apiClient.get('/admin/reviews', { params }),
  getLifecycleReviews: (params?: Record<string, string>) =>
    apiClient.get<AdminLifecycleReviewListResponse>('/admin/reviews/lifecycle', { params }),
  getLifecycleReview: (reviewId: string) =>
    apiClient.get<AdminLifecycleReview>(`/admin/reviews/lifecycle/${reviewId}`),
  getReviewAnalytics: () =>
    apiClient.get<AdminReviewAnalytics>('/admin/reviews/analytics'),
  getReports: (params?: Record<string, string>) =>
    apiClient.get('/admin/reviews/reports', { params }),
  moderateReview: (
    reviewId: string,
    data: { action: 'KEEP' | 'HIDE' | 'RESTORE' | 'DELETE'; reason?: string; moderatorNote?: string },
  ) => apiClient.patch(`/admin/reviews/${reviewId}/moderation`, data),
  hideLifecycleReview: (reviewId: string, data: { reason?: string }) =>
    apiClient.patch<AdminLifecycleReview>(`/admin/reviews/${reviewId}/hide`, data),
  approveLifecycleReview: (reviewId: string) =>
    apiClient.patch<AdminLifecycleReview>(`/admin/reviews/${reviewId}/approve`, {}),
  flagLifecycleReview: (reviewId: string, data: { reason?: string }) =>
    apiClient.patch<AdminLifecycleReview>(`/admin/reviews/${reviewId}/flag`, data),
};

// ── Audit Logs ──
export const adminAuditApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<Paginated<AdminAuditLog>>('/admin/audit-logs', { params }),
};

// ── Market Governance ──
export const adminAlertsApi = {
  list: (params?: AdminAlertListParams, options?: RequestOptions) =>
    apiClient.get<AdminOperationalAlertListResponse>('/admin/alerts', {
      params,
      signal: options?.signal,
    }),
  summary: (options?: RequestOptions) =>
    apiClient.get<AdminOperationalAlertSummary>('/admin/alerts/summary', {
      signal: options?.signal,
    }),
  getById: (id: string, options?: RequestOptions) =>
    apiClient.get<AdminOperationalAlert>(`/admin/alerts/${id}`, {
      signal: options?.signal,
    }),
  acknowledge: (id: string, options?: RequestOptions) =>
    apiClient.patch<AdminOperationalAlert>(
      `/admin/alerts/${id}/acknowledge`,
      {},
      { signal: options?.signal },
    ),
  resolve: (id: string, options?: RequestOptions) =>
    apiClient.patch<AdminOperationalAlert>(
      `/admin/alerts/${id}/resolve`,
      {},
      { signal: options?.signal },
    ),
  ignore: (id: string, options?: RequestOptions) =>
    apiClient.patch<AdminOperationalAlert>(
      `/admin/alerts/${id}/ignore`,
      {},
      { signal: options?.signal },
    ),
};

export const adminMarketGovernanceApi = {
  getReleaseStatus: (options?: RequestOptions) =>
    apiClient.get<AdminMarketGovernanceReleaseStatus>(
      '/admin/market-governance/release-status',
      { signal: options?.signal },
    ),
  getSections: (options?: RequestOptions) =>
    apiClient.get<AdminMarketGovernanceListResponse<AdminMarketSectionConfig>>(
      '/admin/market-governance/sections',
      { signal: options?.signal },
    ),
  createSection: (
    data: AdminMarketSectionConfigCreate,
    options?: RequestOptions,
  ) =>
    apiClient.post<AdminMarketSectionConfig>(
      '/admin/market-governance/sections',
      data,
      { signal: options?.signal },
    ),
  updateSection: (
    sectionKey: string,
    data: AdminMarketSectionConfigUpdate,
    options?: RequestOptions,
  ) =>
    apiClient.patch<AdminMarketSectionConfig>(
      `/admin/market-governance/sections/${encodeURIComponent(sectionKey)}`,
      data,
      { signal: options?.signal },
    ),
  getSuggestionBlocks: (options?: RequestOptions) =>
    apiClient.get<AdminMarketGovernanceListResponse<AdminMarketSuggestionBlockConfig>>(
      '/admin/market-governance/suggestions/blocks',
      { signal: options?.signal },
    ),
  createSuggestionBlock: (
    data: AdminMarketSuggestionBlockUpsert & {
      blockKey: string;
      context: string;
      targetType: string;
      title: string;
      sourceType: string;
    },
    options?: RequestOptions,
  ) =>
    apiClient.post<AdminMarketSuggestionBlockConfig>(
      '/admin/market-governance/suggestions/blocks',
      data,
      { signal: options?.signal },
    ),
  updateSuggestionBlock: (
    blockKey: string,
    data: AdminMarketSuggestionBlockUpsert,
    options?: RequestOptions,
  ) =>
    apiClient.patch<AdminMarketSuggestionBlockConfig>(
      `/admin/market-governance/suggestions/blocks/${encodeURIComponent(blockKey)}`,
      data,
      { signal: options?.signal },
    ),
  getAuditLogs: (
    params?: {
      cursor?: string;
      limit?: number;
      action?: string;
      targetType?: string;
      targetId?: string;
    },
    options?: RequestOptions,
  ) =>
    apiClient.get<AdminMarketGovernanceAuditLogListResponse>(
      '/admin/market-governance/audit-logs',
      { params, signal: options?.signal },
    ),

  // Section publishing. Preview runs the full pipeline, so it gets the long timeout.
  getSectionTemplates: (options?: RequestOptions) =>
    apiClient.get<AdminMarketSectionTemplate[]>(
      '/admin/market-governance/section-templates',
      { signal: options?.signal },
    ),
  getSectionLifecycle: (sectionKey: string, options?: RequestOptions) =>
    apiClient.get<AdminMarketSectionLifecycle>(
      `${sectionPath(sectionKey)}/lifecycle`,
      { signal: options?.signal },
    ),
  saveSectionDraft: (
    sectionKey: string,
    data: { spec: AdminMarketSectionSpec; expectedRevision: number; reason?: string },
  ) =>
    apiClient.put<{ sectionKey: string; draftRevision: number }>(
      `${sectionPath(sectionKey)}/draft`,
      data,
    ),
  previewSectionDraft: (sectionKey: string) =>
    apiClient.post<AdminMarketSectionPreview>(
      `${sectionPath(sectionKey)}/preview`,
      {},
      { timeout: SECTION_PREVIEW_TIMEOUT_MS },
    ),
  publishSection: (sectionKey: string, data: { draftRevision: number; reason: string }) =>
    apiClient.post<AdminMarketSectionPublishResult>(`${sectionPath(sectionKey)}/publish`, data),
  changeSectionStatus: (
    sectionKey: string,
    change: AdminMarketSectionStatusChange,
    reason: string,
  ) =>
    apiClient.post<AdminMarketSectionPublishResult>(`${sectionPath(sectionKey)}/${change}`, {
      reason,
    }),
  getSectionVersions: (sectionKey: string, options?: RequestOptions) =>
    apiClient.get<{ sectionKey: string; items: AdminMarketSectionVersion[] }>(
      `${sectionPath(sectionKey)}/versions`,
      { signal: options?.signal },
    ),
  restoreSectionVersion: (sectionKey: string, version: number, reason: string) =>
    apiClient.post<AdminMarketSectionPublishResult>(
      `${sectionPath(sectionKey)}/restore/${version}`,
      { reason },
    ),
};

const SECTION_PREVIEW_TIMEOUT_MS = 45_000;
function sectionPath(sectionKey: string): string {
  return `/admin/market-governance/sections/${encodeURIComponent(sectionKey)}`;
}

// ── SLA Config ──
export const adminSlaApi = {
  list: () =>
    apiClient.get<AdminSlaConfig[]>('/admin/sla-config'),
  create: (data: { area: string; targetHours: number; startDate?: string; endDate?: string }) =>
    apiClient.post<AdminSlaConfig>('/admin/sla-config', data),
  update: (id: string, data: Record<string, unknown>) =>
    apiClient.patch(`/admin/sla-config/${id}`, data),
  delete: (id: string) =>
    apiClient.delete(`/admin/sla-config/${id}`),
};

// ── Feature Flags ──
export const adminFeatureFlagsApi = {
  list: () =>
    apiClient.get<FeatureFlag[]>('/admin/feature-flags'),
  create: (data: { key: string; description?: string }) =>
    apiClient.post<FeatureFlag>('/admin/feature-flags', data),
  toggle: (id: string) =>
    apiClient.patch(`/admin/feature-flags/${id}/toggle`),
};

// ── Notifications ──
export const adminNotificationsApi = {
  getTemplates: () =>
    apiClient.get<NotificationTemplate[]>('/admin/notifications/templates'),
  send: (data: {
    targetUserId: string;
    channel: string;
    relatedAuditLogId?: string;
    messageTemplate: string;
    customMessage?: string;
  }) => apiClient.post('/admin/notifications/send', data),
};

// ── Break Glass ──
export const adminBreakGlassApi = {
  attempt: (code: string) =>
    apiClient.post('/admin/break-glass', { code }),
  recoverSuperAdmin: (data: {
    recoveryToken: string;
    email: string;
    firstName: string;
    lastName: string;
  }) => apiClient.post('/admin/break-glass/recover-superadmin', data),
};

// —— Finance ——
export const adminFinanceApi = {
  getOverview: () =>
    apiClient.get<AdminFinanceOverview>('/admin/finance/overview'),
  repairCustomOrderSettlements: (data?: { limit?: number }) =>
    apiClient.post<{
      scanned: number;
      repaired: number;
      limit: number;
      message: string;
    }>('/admin/finance/settlement-repair/custom-orders', data ?? {}),
  listCommissionRules: () =>
    apiClient.get<AdminCommissionRule[]>('/admin/finance/commission-rules'),
  createCommissionRule: (data: {
    name: string;
    scope?: 'PLATFORM' | 'BRAND';
    brandId?: string | null;
    currency?: string | null;
    ratePercent: number;
    minFeeAmount?: number | null;
    maxFeeAmount?: number | null;
    isDefault?: boolean;
    isActive?: boolean;
    effectiveFrom?: string;
    effectiveTo?: string | null;
  }) => apiClient.post<AdminCommissionRule>('/admin/finance/commission-rules', data),
  updateCommissionRule: (
    id: string,
    data: {
      name?: string;
      currency?: string | null;
      ratePercent?: number;
      minFeeAmount?: number | null;
      maxFeeAmount?: number | null;
      isDefault?: boolean;
      isActive?: boolean;
      effectiveFrom?: string;
      effectiveTo?: string | null;
    },
  ) => apiClient.patch<AdminCommissionRule>(`/admin/finance/commission-rules/${id}`, data),
  listSettlementPolicies: (params?: Record<string, string>) =>
    apiClient.get<AdminSettlementPolicy[]>('/admin/finance/settlement-policies', { params }),
  getSettlementPolicy: (id: string) =>
    apiClient.get<AdminSettlementPolicy>(`/admin/finance/settlement-policies/${id}`),
  createSettlementPolicy: (data: {
    orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
    scope?: 'PLATFORM' | 'BRAND';
    brandId?: string | null;
    currency?: string | null;
    releaseMode?: 'HOLD_UNTIL_DELIVERY' | 'SPLIT_RELEASE';
    upfrontReleaseEnabled?: boolean;
    upfrontReleasePercent?: number;
    settlementDelayHours?: number;
    autoReleaseDays?: number;
    finalReleaseTrigger?: 'BUYER_DELIVERY_CONFIRMED' | 'AUTO_AFTER_DELIVERY' | 'ADMIN_APPROVED';
    isDefault?: boolean;
    isActive?: boolean;
    effectiveFrom?: string;
    effectiveTo?: string | null;
  }) => apiClient.post<AdminSettlementPolicy>('/admin/finance/settlement-policies', data),
  updateSettlementPolicy: (
    id: string,
    data: {
      orderType?: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
      scope?: 'PLATFORM' | 'BRAND';
      brandId?: string | null;
      currency?: string | null;
      releaseMode?: 'HOLD_UNTIL_DELIVERY' | 'SPLIT_RELEASE';
      upfrontReleaseEnabled?: boolean;
      upfrontReleasePercent?: number;
      settlementDelayHours?: number;
      autoReleaseDays?: number;
      finalReleaseTrigger?: 'BUYER_DELIVERY_CONFIRMED' | 'AUTO_AFTER_DELIVERY' | 'ADMIN_APPROVED';
      isDefault?: boolean;
      isActive?: boolean;
      effectiveFrom?: string;
      effectiveTo?: string | null;
    },
  ) => apiClient.patch<AdminSettlementPolicy>(`/admin/finance/settlement-policies/${id}`, data),
  activateSettlementPolicy: (id: string) =>
    apiClient.post<AdminSettlementPolicy>(`/admin/finance/settlement-policies/${id}/activate`),
  deactivateSettlementPolicy: (id: string) =>
    apiClient.post<AdminSettlementPolicy>(`/admin/finance/settlement-policies/${id}/deactivate`),
  previewSettlementPolicy: (data: {
    orderType: 'STANDARD_ORDER' | 'CUSTOM_ORDER';
    brandId: string;
    currency: string;
    amount: number;
    effectiveAt?: string;
  }) => apiClient.post<AdminSettlementPolicyPreview>('/admin/finance/settlement-policies/preview', data),
  createReconciliationRun: (data: { scope: 'PAYMENTS' | 'PAYOUTS' | 'LEDGER_INTEGRITY' }) =>
    apiClient.post<AdminReconciliationRun>('/admin/finance/reconciliation-runs', data),
  listReconciliationRuns: (params?: Record<string, string>) =>
    apiClient.get<AdminReconciliationRun[]>('/admin/finance/reconciliation-runs', { params }),
  listReconciliationItems: (params?: Record<string, string>) =>
    apiClient.get<AdminReconciliationItem[]>('/admin/finance/reconciliation-items', { params }),
  claimReconciliationItem: (id: string) =>
    apiClient.post<AdminReconciliationItem>(`/admin/finance/reconciliation-items/${id}/claim`),
  releaseReconciliationItem: (id: string, reason?: string) =>
    apiClient.post<AdminReconciliationItem>(`/admin/finance/reconciliation-items/${id}/release`, { reason }),
  resolveReconciliationItem: (id: string, note: string) =>
    apiClient.post<AdminReconciliationItem>(`/admin/finance/reconciliation-items/${id}/resolve`, { note }),
  listDocuments: (params?: Record<string, string>) =>
    apiClient.get<AdminFinancialDocument[]>('/admin/finance/documents', { params }),
  getDocument: (id: string) =>
    apiClient.get<AdminFinancialDocument>(`/admin/finance/documents/${id}`),
  listPayments: (params?: Record<string, string>) =>
    apiClient.get<{ items: AdminFinancePaymentAttempt[]; total: number }>('/admin/finance/payments', { params }),
  reconcileStalePayments: (data?: { olderThanMinutes?: number; limit?: number }) =>
    apiClient.post<AdminStalePaymentReconcileResult>('/payment/reconcile/stale', data ?? {}),
  getPayment: (reference: string) =>
    apiClient.get<AdminFinancePaymentDetail>(`/admin/finance/payments/${reference}`),
  listTransactions: (params?: Record<string, string>) =>
    apiClient.get<{ items: AdminFinanceTransaction[]; total: number }>('/admin/finance/transactions', { params }),
  listEscrowHolds: (params?: Record<string, string>) =>
    apiClient.get<{ items: AdminEscrowHold[]; total: number }>('/admin/finance/escrow-holds', { params }),
  releaseEscrowHold: (
    id: string,
    data: { holdType: 'STANDARD_ORDER' | 'CUSTOM_ORDER'; note?: string },
  ) => apiClient.post(`/admin/finance/escrow-holds/${id}/release`, data),
  freezeEscrowHold: (id: string, reason: string) =>
    apiClient.post(`/admin/finance/escrow-holds/${id}/freeze`, { reason }),
  unfreezeEscrowHold: (id: string) =>
    apiClient.post(`/admin/finance/escrow-holds/${id}/unfreeze`),
  listBooks: (params?: Record<string, string>) =>
    apiClient.get<AdminLedgerTransaction[]>('/admin/ledger', { params }),
};

// ── Admin Email Change (admin self-service + super admin review) ──
export type AdminEmailChangeStatus = 'PENDING_VERIFICATION' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface AdminEmailChangeRequest {
  id: string;
  newEmail: string;
  status: AdminEmailChangeStatus;
  otpExpiresAt?: string | null;
  createdAt: string;
  admin?: {
    id: string;
    email: string;
    role: string;
    userProfile?: { displayName?: string | null; avatarUrl?: string | null } | null;
  };
}

export const adminEmailChangeApi = {
  requestChange: (data: { newEmail: string; currentPassword: string }) =>
    apiClient.post<{ message: string; newEmail: string }>('/admin/email-change/request', data),
  verifyOtp: (data: { otp: string }) =>
    apiClient.post<{ message: string; status: string }>('/admin/email-change/verify-otp', data),
  getMyRequest: () =>
    apiClient.get<AdminEmailChangeRequest | null>('/admin/email-change/my-request'),
  cancelMyRequest: () =>
    apiClient.delete<{ message: string }>('/admin/email-change/my-request'),
  listRequests: (params?: { page?: number; limit?: number }) =>
    apiClient.get<{ items: AdminEmailChangeRequest[]; total: number; page: number; limit: number }>(
      '/admin/email-change/requests',
      { params },
    ),
  approveRequest: (id: string) =>
    apiClient.post<{ message: string }>(`/admin/email-change/requests/${id}/approve`),
  rejectRequest: (id: string, reason?: string) =>
    apiClient.post<{ message: string }>(`/admin/email-change/requests/${id}/reject`, { reason }),
};
