import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AppDispatch, RootState } from '@/store';
import type { AuthUserDto } from '@/types/auth';
import { setUser } from '@/features/userSlice';
import { brandApi } from '@/api/BrandApi';
import { ProfilePhotoViewApi } from '@/api/ProfilePhotoViewApi';
import { useSignedFileUrl } from '@/hooks/useSignedFileUrl';
import { queryKeys } from '@/query/queryKeys';
import ProfileHeader from './ProfileHeader';
import ImageCropModal from '@/components/upload/ImageCropModal';
import ProfileImageModal from '@/components/profile/ProfileImageModal';
import { resolveBannerImageSource, resolveProfileImageSource } from '@/utils/profileImage';
import {
  createUnviewedProfilePhotoViewState,
  type ProfilePhotoViewState,
} from '@/types/profilePhoto';
import {
  WEB_UPLOAD_POLICIES,
  assertSupportedUploadType,
  getUploadValidationMessage,
} from '@/utils/uploadValidation';

type OwnerHeaderProfileBase = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  address?: string;
  location?: string;
  verificationBadgeVisible?: boolean;
  isVerifiedBrand?: boolean;
  verifiedExplanationUrl?: string;
  storeStatus?: string | null;
  tags?: string[];
  description?: string;
  isOwner: true;
  profileVisibility: 'UNLOCKED' | 'LOCKED';
  profileImage?: string | null;
  profileImageFileId?: string | null;
  profilePhotoViewState?: ProfilePhotoViewState | null;
  bannerImage?: string | null;
  bannerImageFileId?: string | null;
};

interface OwnerCatalogMediaHeaderProps {
  profile: OwnerHeaderProfileBase;
  isStoreOpen?: boolean;
  storeStatus?: string | null;
  onEditProfile?: () => void;
  onShareProfile?: () => void;
  onShowQrCode?: () => void;
  showPatchAction?: boolean;
  isPatched?: boolean;
  patchLoading?: boolean;
  onTogglePatch?: () => void;
}

const mapUploadedMedia = (uploaded: any, fallbackFileName: string) => ({
  id: uploaded?.id ?? null,
  s3Url: uploaded?.url ?? null,
  fileName: uploaded?.fileName ?? fallbackFileName,
  originalName: uploaded?.originalName ?? fallbackFileName,
  createdAt: uploaded?.createdAt ?? new Date().toISOString(),
  updatedAt: uploaded?.updatedAt ?? new Date().toISOString(),
});

const OwnerCatalogMediaHeaderComponent: React.FC<OwnerCatalogMediaHeaderProps> = ({
  profile,
  isStoreOpen,
  storeStatus,
  onEditProfile,
  onShareProfile,
  onShowQrCode,
  showPatchAction = false,
  isPatched = false,
  patchLoading = false,
  onTogglePatch,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const queryClient = useQueryClient();
  const currentUser = useSelector((state: RootState) => state.user.profile);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const avatarPreviewObjectUrl = useRef<string | null>(null);
  const bannerPreviewObjectUrl = useRef<string | null>(null);

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [avatarHighlight, setAvatarHighlight] = useState(false);
  const [bannerPreviewUrl, setBannerPreviewUrlState] = useState<string | null>(null);
  const [localAvatarPreview, setLocalAvatarPreviewState] = useState<string | null>(null);
  const [cropTask, setCropTask] = useState<{ type: 'avatar' | 'banner'; file: File } | null>(null);

  const avatarAsset = useMemo(() => resolveProfileImageSource(currentUser), [currentUser]);
  const bannerAsset = useMemo(() => resolveBannerImageSource(currentUser), [currentUser]);
  const avatarFileId = avatarAsset.fileId;
  const avatarInitial = avatarAsset.src;
  const bannerFileId = bannerAsset.fileId;
  const bannerInitial = bannerAsset.src;

  const { url: resolvedAvatarUrl } = useSignedFileUrl(avatarFileId, avatarInitial);
  const { url: resolvedBannerUrl } = useSignedFileUrl(bannerFileId, bannerInitial);

  const updateAvatarPreview = useCallback((url: string | null) => {
    const current = avatarPreviewObjectUrl.current;
    if (current && current !== url) {
      URL.revokeObjectURL(current);
      avatarPreviewObjectUrl.current = null;
    }
    if (url && url.startsWith('blob:')) {
      avatarPreviewObjectUrl.current = url;
    } else if (!url) {
      avatarPreviewObjectUrl.current = null;
    }
    setLocalAvatarPreviewState(url);
  }, []);

  const updateBannerPreview = useCallback((url: string | null) => {
    const current = bannerPreviewObjectUrl.current;
    if (current && current !== url) {
      URL.revokeObjectURL(current);
      bannerPreviewObjectUrl.current = null;
    }
    if (url && url.startsWith('blob:')) {
      bannerPreviewObjectUrl.current = url;
    } else if (!url) {
      bannerPreviewObjectUrl.current = null;
    }
    setBannerPreviewUrlState(url);
  }, []);

  useEffect(() => {
    return () => {
      if (avatarPreviewObjectUrl.current) {
        URL.revokeObjectURL(avatarPreviewObjectUrl.current);
      }
      if (bannerPreviewObjectUrl.current) {
        URL.revokeObjectURL(bannerPreviewObjectUrl.current);
      }
    };
  }, []);

  useEffect(() => {
    if (
      bannerPreviewUrl?.startsWith('blob:') &&
      resolvedBannerUrl &&
      resolvedBannerUrl !== bannerPreviewUrl
    ) {
      updateBannerPreview(null);
    }
  }, [bannerPreviewUrl, resolvedBannerUrl, updateBannerPreview]);

  useEffect(() => {
    if (resolvedAvatarUrl && (!localAvatarPreview || localAvatarPreview.startsWith('blob:'))) {
      updateAvatarPreview(resolvedAvatarUrl);
    }
  }, [localAvatarPreview, resolvedAvatarUrl, updateAvatarPreview]);

  const persistUserMedia = useCallback(
    (nextUser: AuthUserDto) => {
      dispatch(setUser(nextUser));
    },
    [dispatch],
  );

  const persistBrandProfileMedia = useCallback(
    (
      userId: string,
      media: {
        profileImage?: string | null;
        profileImageId?: string | null;
        profileImageFile?: ReturnType<typeof mapUploadedMedia>;
        profilePhotoUpdatedAt?: string | null;
        profilePhotoViewState?: ProfilePhotoViewState | null;
        bannerImage?: string | null;
        bannerImageId?: string | null;
        bannerImageFile?: ReturnType<typeof mapUploadedMedia>;
      },
    ) => {
      brandApi.invalidateBrandProfileCache(userId);
      queryClient.setQueryData(queryKeys.brand.profile(userId), (current: any) => {
        if (!current) return current;
        return {
          ...current,
          ...(media.profileImage !== undefined
            ? {
                logoImage: media.profileImage,
                logoImageId: media.profileImageId ?? null,
                logoImageMeta: media.profileImageFile
                  ? {
                      fileId: media.profileImageFile.id,
                      id: media.profileImageFile.id,
                      url: media.profileImageFile.s3Url,
                      s3Url: media.profileImageFile.s3Url,
                      originalName: media.profileImageFile.originalName,
                      fileName: media.profileImageFile.fileName,
                      createdAt: media.profileImageFile.createdAt,
                      updatedAt: media.profileImageFile.updatedAt,
                    }
                  : null,
              }
            : {}),
          ...(media.profilePhotoUpdatedAt !== undefined
            ? { profilePhotoUpdatedAt: media.profilePhotoUpdatedAt }
            : {}),
          ...(media.profilePhotoViewState !== undefined
            ? { profilePhotoViewState: media.profilePhotoViewState }
            : {}),
          ...(media.bannerImage !== undefined
            ? {
                bannerImage: media.bannerImage,
                bannerImageId: media.bannerImageId ?? null,
                bannerImageMeta: media.bannerImageFile
                  ? {
                      fileId: media.bannerImageFile.id,
                      id: media.bannerImageFile.id,
                      url: media.bannerImageFile.s3Url,
                      s3Url: media.bannerImageFile.s3Url,
                      originalName: media.bannerImageFile.originalName,
                      fileName: media.bannerImageFile.fileName,
                      createdAt: media.bannerImageFile.createdAt,
                      updatedAt: media.bannerImageFile.updatedAt,
                    }
                  : null,
              }
            : {}),
        };
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.brand.profile(userId),
      });
    },
    [queryClient],
  );

  const processAvatarUpload = useCallback(
    async (file: File, previewUrl: string, disposePreview?: () => void) => {
      if (!currentUser) {
        disposePreview?.();
        return;
      }

      const previousPreview = localAvatarPreview ?? resolvedAvatarUrl ?? null;
      updateAvatarPreview(previewUrl);
      setAvatarUploading(true);

      try {
        const uploaded = await brandApi.uploadLogo(currentUser.id, file);
        if (!uploaded) {
          throw new Error('No upload payload returned');
        }

        const signedUrl = (await brandApi.getSignedFileUrl(uploaded.id)) ?? uploaded.url;
        const uploadedMedia = mapUploadedMedia(uploaded, file.name);
        const nextProfilePhotoUpdatedAt = new Date().toISOString();
        const nextProfilePhotoViewState = createUnviewedProfilePhotoViewState(
          currentUser.id,
          nextProfilePhotoUpdatedAt,
        );
        updateAvatarPreview(signedUrl);
        persistUserMedia({
          ...currentUser,
          profileImage: uploaded.url,
          profileImageId: uploaded.id,
          profileImageFile: uploadedMedia,
          profilePhotoUpdatedAt: nextProfilePhotoUpdatedAt,
        });
        persistBrandProfileMedia(currentUser.id, {
          profileImage: uploaded.url,
          profileImageId: uploaded.id,
          profileImageFile: uploadedMedia,
          profilePhotoUpdatedAt: nextProfilePhotoUpdatedAt,
          profilePhotoViewState: nextProfilePhotoViewState,
        });
        setAvatarHighlight(true);
        toast.success('Profile photo updated');
      } catch (error) {
        console.error('Failed to upload profile photo', error);
        updateAvatarPreview(previousPreview);
        toast.error('Could not update profile photo. Please try again.');
      } finally {
        setAvatarUploading(false);
        disposePreview?.();
      }
    },
    [
      currentUser,
      localAvatarPreview,
      persistBrandProfileMedia,
      persistUserMedia,
      resolvedAvatarUrl,
      updateAvatarPreview,
    ],
  );

  const processBannerUpload = useCallback(
    async (file: File, previewUrl: string, disposePreview?: () => void) => {
      if (!currentUser) {
        disposePreview?.();
        return;
      }

      const previousPreview = bannerPreviewUrl ?? resolvedBannerUrl ?? null;
      updateBannerPreview(previewUrl);
      setBannerUploading(true);

      try {
        const uploaded = await brandApi.uploadBanner(currentUser.id, file);
        if (!uploaded) {
          throw new Error('No banner upload payload returned');
        }

        const signedUrl = (await brandApi.getSignedFileUrl(uploaded.id)) ?? uploaded.url;
        const uploadedMedia = mapUploadedMedia(uploaded, file.name);
        updateBannerPreview(signedUrl);
        persistUserMedia({
          ...currentUser,
          bannerImage: uploaded.url,
          bannerImageId: uploaded.id,
          bannerImageFile: uploadedMedia,
        });
        persistBrandProfileMedia(currentUser.id, {
          bannerImage: uploaded.url,
          bannerImageId: uploaded.id,
          bannerImageFile: uploadedMedia,
        });
        toast.success('Banner image updated');
      } catch (error) {
        console.error('Failed to upload banner image', error);
        updateBannerPreview(previousPreview);
        toast.error('Could not update banner. Please try again.');
      } finally {
        setBannerUploading(false);
        disposePreview?.();
      }
    },
    [
      bannerPreviewUrl,
      currentUser,
      persistBrandProfileMedia,
      persistUserMedia,
      resolvedBannerUrl,
      updateBannerPreview,
    ],
  );

  const handleTriggerAvatarUpload = useCallback(() => {
    avatarInputRef.current?.click();
  }, []);

  const handleTriggerBannerUpload = useCallback(() => {
    bannerInputRef.current?.click();
  }, []);

  const handleAvatarSelected: React.ChangeEventHandler<HTMLInputElement> = useCallback((event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      assertSupportedUploadType(file, WEB_UPLOAD_POLICIES.profileImage);
    } catch (uploadError) {
      toast.error(getUploadValidationMessage(uploadError));
      return;
    }
    setCropTask({ type: 'avatar', file });
  }, []);

  const handleBannerSelected: React.ChangeEventHandler<HTMLInputElement> = useCallback((event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      assertSupportedUploadType(file, WEB_UPLOAD_POLICIES.bannerImage);
    } catch (uploadError) {
      toast.error(getUploadValidationMessage(uploadError));
      return;
    }
    setCropTask({ type: 'banner', file });
  }, []);

  const handleCropConfirm = useCallback(
    async (result: { file: File; previewUrl: string; disposePreview: () => void }) => {
      const activeTask = cropTask;
      setCropTask(null);
      if (!activeTask) {
        result.disposePreview();
        return;
      }

      if (activeTask.type === 'avatar') {
        await processAvatarUpload(result.file, result.previewUrl, result.disposePreview);
        return;
      }

      await processBannerUpload(result.file, result.previewUrl, result.disposePreview);
    },
    [cropTask, processAvatarUpload, processBannerUpload],
  );

  const handleCropUseOriginal = useCallback(
    async (result: { file: File; previewUrl: string; disposePreview: () => void }) => {
      const activeTask = cropTask;
      setCropTask(null);
      if (!activeTask || activeTask.type !== 'avatar') {
        result.disposePreview();
        return;
      }
      await processAvatarUpload(result.file, result.previewUrl, result.disposePreview);
    },
    [cropTask, processAvatarUpload],
  );

  const handleViewAvatar = useCallback(() => {
    if (!localAvatarPreview && !resolvedAvatarUrl) {
      return;
    }

    setIsAvatarModalOpen(true);
    if (avatarHighlight) {
      setAvatarHighlight(false);
    }

    if (!currentUser?.id || !profile.profilePhotoViewState?.canMarkViewed) return;

    void ProfilePhotoViewApi.markViewed(currentUser.id)
      .then((nextState) => {
        persistBrandProfileMedia(currentUser.id, {
          profilePhotoUpdatedAt: nextState.profilePhotoUpdatedAt,
          profilePhotoViewState: nextState,
        });
      })
      .catch((error) => {
        console.error('Failed to mark profile photo viewed', error);
      });
  }, [
    avatarHighlight,
    currentUser?.id,
    localAvatarPreview,
    persistBrandProfileMedia,
    profile.profilePhotoViewState,
    resolvedAvatarUrl,
  ]);

  const headerProfile = useMemo(
    () => ({
      ...profile,
      profileImage: (localAvatarPreview ?? resolvedAvatarUrl) ?? undefined,
      profileImageFileId: avatarFileId,
      bannerImage: (bannerPreviewUrl ?? resolvedBannerUrl) ?? undefined,
      bannerImageFileId: bannerFileId,
    }),
    [avatarFileId, bannerFileId, bannerPreviewUrl, localAvatarPreview, profile, resolvedAvatarUrl, resolvedBannerUrl],
  );

  return (
    <>
      <input
        id="avatar-file-input"
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarSelected}
      />
      <input
        id="banner-file-input"
        ref={bannerInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleBannerSelected}
      />

      <ProfileHeader
        profile={headerProfile}
        isStoreOpen={isStoreOpen}
        storeStatus={storeStatus}
        canEdit
        onEditProfile={onEditProfile}
        onShareProfile={onShareProfile}
        onShowQrCode={onShowQrCode}
        onEditAvatar={handleTriggerAvatarUpload}
        onEditBanner={handleTriggerBannerUpload}
        avatarLoading={avatarUploading}
        bannerLoading={bannerUploading}
        avatarHighlight={avatarHighlight}
        onViewAvatar={handleViewAvatar}
        showPatchAction={showPatchAction}
        isPatched={isPatched}
        patchLoading={patchLoading}
        onTogglePatch={onTogglePatch}
      />

      <ProfileImageModal
        open={isAvatarModalOpen && Boolean(localAvatarPreview ?? resolvedAvatarUrl)}
        src={(localAvatarPreview ?? resolvedAvatarUrl) ?? undefined}
        fileId={avatarFileId}
        alt={profile.firstName}
        onClose={() => setIsAvatarModalOpen(false)}
      />

      <ImageCropModal
        open={Boolean(cropTask)}
        file={cropTask?.file ?? null}
        aspect={cropTask?.type === 'banner' ? 3.2 : 1}
        title={cropTask?.type === 'banner' ? 'Crop banner image' : 'Adjust profile photo'}
        enforceAspect={cropTask?.type === 'banner'}
        allowUseOriginal={cropTask?.type === 'avatar'}
        onConfirm={handleCropConfirm}
        onUseOriginal={cropTask?.type === 'avatar' ? handleCropUseOriginal : undefined}
        onClose={() => setCropTask(null)}
      />
    </>
  );
};

export default React.memo(OwnerCatalogMediaHeaderComponent);
