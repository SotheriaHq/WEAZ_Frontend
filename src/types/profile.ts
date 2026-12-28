import type { CatalogEntityType } from '@/constants/catalogDomain';
import type { ContentPublicationStatus } from '@/utils/contentIntegrity';
import type { ProfilePhotoViewState } from './profilePhoto';
import type { VerificationStatusValue } from './verification';

export interface CollectionDto {
  storedStatus?: string | null;
  hasUnpublishedProducts?: boolean;
  hasProductsInReview?: boolean;
  publicationBlockedReason?: string | null;
  id: string;
  entityType?: CatalogEntityType;
  status?: ContentPublicationStatus | 'ARCHIVED' | 'REMOVED' | string;
  publicationStatus?: ContentPublicationStatus | string | null;
  reviewMode?: string | null;
  submissionId?: string | null;
  name: string;
  description?: string;
  ownerId: string;
  title: string;
  isPublic: boolean;
  visibility?: 'PUBLIC' | 'PRIVATE';
  type?: 'MALE' | 'FEMALE' | 'EVERYBODY';
  domain?: 'DESIGN' | 'STORE';
  categoryId?: string;
  subCategoryId?: string;
  categoryTypeId?: string;
  coverImage?: string;
  coverFileId?: string;
  coverWidth?: number | null;
  coverHeight?: number | null;
  previewImages?: Array<{ url?: string | null; fileId?: string | null; width?: number | null; height?: number | null }>;
  deletedAt?: string | null;
  deleteExpiresAt?: string | null;
  itemCount?: number;
  linkedProductCount?: number;
  catalogEligibleProductCount?: number;
  createdAt: string;
  updatedAt: string;
  postsCount?: number;
  threadsCount?: number;
  commentsCount?: number;
  minPrice?: number;
  maxPrice?: number;
  saleMinPrice?: number | null;
  saleMaxPrice?: number | null;
  saleStartAt?: string | null;
  saleEndAt?: string | null;
  brandName?: string;
  username?: string;
  brandLogo?: string;
  brandLogoFileId?: string;
  isAvailableInStore?: boolean;
  isSystemGenerated?: boolean;
  tags?: string[];
  isThreaded?: boolean; // Backend includes this for authenticated users
  draftReason?: string;
  clientStatus?: 'publishing' | 'publish-failed';
  clientStatusMessage?: string;
  clientStatusMeta?: {
    startedAt?: number;
    attempts?: number;
    offline?: boolean;
    progress?: number;
    previewUrl?: string;
    taskId?: string;
    kind?: 'publish' | 'draft';
  };
}

export interface ReviewRatingDistributionItem {
  stars: number;
  count: number;
  percentage: number;
}

export interface BrandMediaAssetDto {
  fileId: string;
  url: string;
  originalName: string | null;
  fileName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BrandProfileDto {
  id: string;
  username?: string | null;
  brandFullName: string;
  description: string | null;
  isStoreOpen?: boolean;
  country: string | null;
  state: string | null;
  city: string | null;
  location: string | null;
  streetAddress?: string | null;
  bannerImage: string | null;
  bannerImageMeta?: BrandMediaAssetDto | null;
  logoImage: string | null;
  logoImageMeta?: BrandMediaAssetDto | null;
  profilePhotoUpdatedAt?: string | null;
  profilePhotoViewState?: ProfilePhotoViewState | null;
  socialLinks: {
    instagram?: string | null;
    facebook?: string | null;
    twitter?: string | null;
    website?: string | null;
  };
  contactInfo: {
    email: string | null;
    publicEmail?: string | null;
    contactEmailPublic?: boolean | null;
    phone?: string | null;
    businessType?: string | null;
  };
  tags: string[];
  hashtags?: string[];
  cacNumber?: string | null;
  tin?: string | null;
  verified?: boolean;
  verificationStatus?: VerificationStatusValue;
  verificationBadgeVisible?: boolean;
  verifiedExplanationUrl?: string | null;
  averageRating?: number;
  totalReviews?: number;
  collectionsCount?: number;
  designsCount?: number;
  productsCount?: number;
  patchesCount?: number;
  followersCount?: number;
  totalThreads?: number;
  totalLikes?: number;
  totalShares?: number | null;
  storeStatus?: 'OPEN' | 'CLOSED' | 'PENDING_VERIFICATION' | 'UNAVAILABLE' | null;
  /** Canonical storefront display availability; older servers may omit it. */
  storeAvailability?: 'OPEN' | 'CLOSED' | 'LIMITED' | null;
  publicProfileUrl?: string | null;
  qrTargetUrl?: string | null;
  shareUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProfileTabType = 'Collections' | 'About' | 'Reviews';

export interface CollectionsResponse {
  collections: CollectionDto[];
  total: number;
}
