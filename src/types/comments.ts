export type CommentTarget = 'POST' | 'COLLECTION' | 'COLLECTION_MEDIA';

export interface UserSummary {
  id: string;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  profileImage?: string | null;
  isBrand?: boolean;
  brandName?: string | null;
  brandFullName?: string | null;
  displayName?: string | null;
  brandLogo?: string | null;
}

export interface CommentV2Dto {
  id: string;
  targetType: CommentTarget;
  targetId: string;
  userId: string;
  user: UserSummary;
  parentId?: string | null;
  depth: number;
  contentRaw?: string | null;
  contentSanitized: string;
  threadCount: number;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  isThreadedByMe?: boolean;
  children?: CommentV2Dto[];
  optimistic?: boolean;
  pending?: boolean;
}

export interface PageResult<T> {
  items: T[];
  hasNextPage: boolean;
  endCursor: string | null;
}
