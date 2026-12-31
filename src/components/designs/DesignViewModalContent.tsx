import ThreadButton from '@/components/ui/ThreadButton';
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import EmojiPicker, { EmojiStyle, Theme } from 'emoji-picker-react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
const AuthRequiredPrompt = React.lazy(() => import('@/components/auth/AuthRequiredPrompt'));
import type { RootState } from '@/store';
import type { MarketItem } from '@/types/market';
import { CommentsApi } from '@/api/CommentsApi';
import { messagingApi, type SendMessagePayload } from '@/api/MessagingApi';
import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken, type SessionRequestConfig } from '@/api/httpClient';
import { useBoundSecurityAuthority } from '@/auth/useBoundSecurityAuthority';
import { resolveExistingBrandConversation } from '@/lib/resolveExistingBrandConversation';
import useDesignClip from '@/features/clipping/useDesignClip';
import DesignCommentsPanel from '@/components/designs/DesignCommentsPanel';
import MediaRenderer from '@/components/media/MediaRenderer';
import useImagePreload from '@/hooks/useImagePreload';
import PinchZoomImage from '@/components/media/PinchZoomImage';
import ImageWithFallback from '@/components/ImageWithFallback';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { selectIsMobile } from '@/features/uiSlice';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { formatPrice } from '@/utils/helpers';
import { getAvatarFallback, resolveProfileImageSource } from '@/utils/profileImage';
import CustomOrderWindow from '@/components/custom-orders/CustomOrderWindow';
import BagPulseIcon from '@/components/bagging/BagPulseIcon';
import OrdersOffStamp from '@/components/commerce/OrdersOffStamp';
import { useBagFlow } from '@/features/bagging/BagFlowProvider';
import {
  ownsDesignBrand,
  runDesignBagFlow,
} from '@/features/bagging/designBagActions';
import { AruIcon, AruIconGlyph } from '@/components/icons/AruIcon';
import { useAruMotionFeedback } from '@/components/icons/useAruMotionFeedback';
import { inboxIconDef } from '@/components/icons/definitions/inbox';
import { marketIconDef } from '@/components/icons/definitions/market';
import {
  BRAND_BAG_BLOCKED_MESSAGE,
  BRAND_ORDERS_OFF_MESSAGE,
  areBrandOrdersOff,
  isBrandAccountBlockedFromBagging,
} from '@/lib/baggingAccess';
import { BAG_IT_LABEL } from '@/constants/bagging';
import {
  CLIP_OWN_CONTENT_TOAST,
  clipActionHint,
  clipActionLabel,
} from '@/constants/clipping';
import type { CommentV2Dto } from '@/types/comments';
import {
  CONTENT_DISPLAY_FRAME_CLASS,
  CONTENT_DISPLAY_MEDIA_CLASS,
  CONTENT_DISPLAY_RENDERER_CLASS,
} from '@/components/media/contentDisplayPresets';
import { isRateLimited, TOO_MANY_REQUESTS_MESSAGE } from '@/utils/errorMessage';
import { useBrandPatchState } from '@/context/BrandPatchContext';
import {
  patchButtonColorClasses,
  patchButtonLabel,
  patchToastMessage,
} from '@/lib/patchPresentation';
import { buildDesignUrl } from '@/utils/publicUrlBuilder';
import { buildBrandProfilePathFromMarketItem } from '@/utils/brandProfileRoute';
import {
  fetchActiveCustomOrderConfigurationQuery,
} from '@/query/queries';
import ReportContentButton from '@/components/content-integrity/ReportContentButton';
import { useDesignGalleryMedia } from './useDesignGalleryMedia';
import DesignGalleryPending from './DesignGalleryPending';

export type DesignViewModalProps = {
  open: boolean;
  item: MarketItem | null;
  onClose: () => void;
  onCommentCountChange?: (newCount: number) => void;
  backLabel?: string | null;
  preferredMediaId?: string | null;
  onActiveMediaChange?: (mediaId: string) => void;
  embeddedPanel?: { target: HTMLElement; detailsExpanded: boolean; actionsExpanded: boolean; commentsExpanded: boolean; focusComments?: boolean };
};

const ACTION_TILE_CLASS =
  'neu-pressed-button flex h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center transition-colors';
const ACTION_TILE_NEUTRAL_CLASS =
  'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/[0.08] dark:text-slate-200 dark:hover:bg-white/[0.14]';
const ACTION_TILE_ACTIVE_CLASS =
  'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400';
const ACTION_TILE_LABEL_CLASS = 'w-full truncate text-[9px] font-bold leading-none';

const DesignViewModal: React.FC<DesignViewModalProps> = ({
  open,
  item,
  onClose,
  onCommentCountChange,
  backLabel = null,
  preferredMediaId,
  onActiveMediaChange,
  embeddedPanel,
}) => {
  const isEmbedded = Boolean(embeddedPanel);
  const descriptionMeasure = React.useRef<HTMLParagraphElement>(null);
  const descriptionDialog = React.useRef<HTMLDialogElement>(null);
  const [descriptionNeedsLayer, setDescriptionNeedsLayer] = React.useState(false);
  const embeddedTarget = embeddedPanel?.target;
  const commentsFocusRef = useRef<HTMLDivElement>(null);
  const shouldFocusComments = Boolean(embeddedPanel?.focusComments);
  useEffect(() => {
    if (!shouldFocusComments || !embeddedTarget) return;
    const frame = window.requestAnimationFrame(() => {
      const region = commentsFocusRef.current;
      if (!region) return;
      region.focus({ preventScroll: true });
      region.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [shouldFocusComments, embeddedTarget, item?.collectionId, item?.id]);
  React.useLayoutEffect(() => {
    if (!embeddedTarget || !descriptionMeasure.current) return;
    const measure = descriptionMeasure.current;
    const check = () => setDescriptionNeedsLayer(measure.scrollHeight > Math.max(36, Math.min(52, embeddedTarget.clientHeight * .12)));
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(embeddedTarget);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [embeddedTarget, item?.collectionDescription]);
  const [commentCount, setCommentCount] = React.useState<number>(item?.commentsCount ?? 0);
  const [commentText, setCommentText] = React.useState('');
  const [showCommentEmojiPicker, setShowCommentEmojiPicker] = React.useState(false);
  const [postingComment, setPostingComment] = React.useState(false);
  const [externalComment, setExternalComment] = React.useState<CommentV2Dto | null>(null);
  const mobileClipMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');
  const desktopClipMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');
  const [messageOpen, setMessageOpen] = React.useState(false);
  // A guest who taps Message Brand gets the same sign-in box as on products.
  const [messageAuthOpen, setMessageAuthOpen] = React.useState(false);
  const [messageText, setMessageText] = React.useState('');
  const [messageComposerScope, setMessageComposerScope] = React.useState<string | null>(null);
  const [messageBusy, setMessageBusy] = React.useState(false);
  const [messageRouteBusy, setMessageRouteBusy] = React.useState(false);
  const messageRouteGeneration = React.useRef(0);
  const messageRouteInFlight = React.useRef(false);
  const messageSendInFlight = React.useRef(false);
  const messageAttempt = React.useRef<{ scope: string; body: string; payload: SendMessagePayload } | null>(null);
  const [customComposerOpen, setCustomComposerOpen] = React.useState(false);
  const [customConfigurationId, setCustomConfigurationId] = React.useState<string | null>(null);
  const [openingCustomComposer, setOpeningCustomComposer] = React.useState(false);
  const [resolvingCustomConfiguration, setResolvingCustomConfiguration] = React.useState(false);

  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const authProfile = useSelector((s: RootState) => s.user.profile);
  const isMobile = useSelector(selectIsMobile);
  const currentUserId = authProfile?.id;
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const [mobileDetailsOpen, setMobileDetailsOpen] = React.useState(false);
  const runwaySwipe = React.useRef<{x: number; y: number} | null>(null);
  const metaSwipeStartYRef = React.useRef<number | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bagFlow = useBagFlow();
  const itemId = item?.id ?? null;
  const itemCollectionId = item?.collectionId ?? null;
  const itemMediaType = item?.media?.type ?? null;
  const itemMediaUrl = item?.media?.url ?? null;
  const itemCommentsCount = item?.commentsCount ?? 0;

  const { mediaItems, activeMedia, activeMediaIndex, selectMedia, stepMedia } = useDesignGalleryMedia({
    open, itemId, collectionId: itemCollectionId, initialType: itemMediaType, initialUrl: itemMediaUrl,
    embedded: isEmbedded, viewerId: isAuth && currentUserId ? currentUserId : null, preferredMediaId,
  });
  const activeMediaId = activeMedia?.id ?? itemId;
  useEffect(() => {
    if (open && activeMedia?.id) onActiveMediaChange?.(activeMedia.id);
  }, [open, activeMedia?.id, onActiveMediaChange]);
  const mediaPending = activeMedia?.status === 'pending';
  const { clipped: isSaved, busy: saveBusy, toggle: toggleDesignClip } = useDesignClip({
    mediaId: activeMediaId, designId: itemCollectionId, enabled: open, isAuthenticated: isAuth,
  });

  const mediaPreloadUrls = React.useMemo(
    () => mediaItems.map((m) => m.url),
    [mediaItems],
  );
  useImagePreload(mediaPreloadUrls);

  const isRegularViewer = authProfile?.type === 'REGULAR';
  const brandId = item?.brandId ?? null;
  const {
    isPatchCapable,
    getPatched,
    isLoading: isPatchLoading,
    ensureStatus,
    toggleStatus,
  } = useBrandPatchState();
  const isPatched = brandId ? getPatched(brandId) : false;
  const patchBusy = brandId ? isPatchLoading(brandId) : false;
  const isOwnBrandContent = ownsDesignBrand(authProfile, item?.brandId);
  const canMessageBrand = Boolean(brandId) && !isOwnBrandContent;
  const { identity: messageIdentity, pending: messageAuthorityPending } = useBoundSecurityAuthority(isAuth ? currentUserId ?? '' : '');
  const messageAuthScope = React.useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const messageAttemptScope = JSON.stringify([isAuth, currentUserId, brandId, item?.designId ?? itemCollectionId ?? itemId, canMessageBrand, messageIdentity, messageAuthScope]);
  const priorAttemptScope = React.useRef(messageAttemptScope);
  const messageScope = JSON.stringify([open, messageAttemptScope]);
  const latestMessageScope = React.useRef(messageScope);
  latestMessageScope.current = messageScope;
  // The composer text/open state and its scope are committed together by the
  // reset effect. A new render before that reset may still hold old plaintext.
  const isCurrentMessageScope = () => messageComposerScope === messageScope && latestMessageScope.current === messageScope &&
    getApiSecurityIdentity() === messageIdentity && getApiSessionScope() === messageAuthScope;
  const currentActor = () => isCurrentMessageScope() && Boolean(
    currentUserId && messageIdentity && messageIdentity.split(':')[0] === currentUserId,
  );
  const messageSession = (): SessionRequestConfig => ({
    _authScope: messageAuthScope, _securityIdentity: messageIdentity ?? undefined,
  });
  useEffect(() => {
    messageRouteGeneration.current += 1;
    messageRouteInFlight.current = false;
    messageSendInFlight.current = false;
    if (priorAttemptScope.current !== messageAttemptScope) {
      if (messageAttempt.current?.scope !== messageAttemptScope) messageAttempt.current = null;
      priorAttemptScope.current = messageAttemptScope;
    }
    setMessageRouteBusy(false);
    setMessageBusy(false);
    setMessageOpen(false);
    setMessageAuthOpen(false);
    setMessageText('');
    setMessageComposerScope(messageScope);
    return () => {
      messageRouteGeneration.current += 1;
      messageRouteInFlight.current = false;
      messageSendInFlight.current = false;
    };
  }, [messageScope, messageAttemptScope]);
  const handleOpenBrandMessage = async () => {
    if (!open || !brandId || !canMessageBrand || !isCurrentMessageScope() || messageRouteInFlight.current || messageSendInFlight.current) return;
    if (!isAuth || !currentUserId) {
      setMessageAuthOpen(true);
      return;
    }
    if (!currentActor()) return;
    if (messageOpen) { setMessageOpen(false); return; }
    const generation = ++messageRouteGeneration.current;
    const current = () => generation === messageRouteGeneration.current && currentActor();
    messageRouteInFlight.current = true;
    setMessageRouteBusy(true);
    try {
      const threadId = await resolveExistingBrandConversation(brandId, messageSession());
      if (!current()) return;
      if (threadId) navigate(`/messages?threadId=${encodeURIComponent(threadId)}`);
      else setMessageOpen(true); // No existing conversation: explicit Send is still required.
    } catch {
      if (current()) toast.error('Could not open this brand’s conversation. Please try again.');
    } finally {
      if (current()) {
        messageRouteInFlight.current = false;
        setMessageRouteBusy(false);
      }
    }
  };

  const handleSendBrandMessage = async () => {
    if (!open || !isCurrentMessageScope() || !messageOpen || messageSendInFlight.current || messageRouteInFlight.current) return;
    if (!isAuth) {
      setMessageAuthOpen(true);
      return;
    }
    if (!currentActor()) return;
    const content = messageText.trim();
    if (!content || content.length > 4000) {
      toast.error('Message must be 1-4000 characters.');
      return;
    }
    if (!brandId || !canMessageBrand) {
      toast.error('Brand is unavailable for this design.');
      return;
    }
    // An uncertain response may already have committed. Never generate a new
    // idempotency key or change context/body for a retry of this attempt.
    const priorAttempt = messageAttempt.current?.scope === messageAttemptScope ? messageAttempt.current : null;
    if (priorAttempt && priorAttempt.body !== content) {
      toast.info('Check your inbox before sending a different message.');
      return;
    }
    const attempt = priorAttempt ?? {
      scope: messageAttemptScope,
      body: content,
      payload: {
        bodyText: content,
        clientMessageId: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        contextDesignId: item?.designId ?? undefined,
        contextDesignTitle: item?.collectionTitle,
        contextDesignCoverFileId: item?.coverMediaId ?? item?.media?.fileId ?? undefined,
        contextDesignCoverUrl: item?.media?.url ?? item?.media?.previewUrl ?? undefined,
      },
    };
    messageAttempt.current = attempt;
    const generation = ++messageRouteGeneration.current;
    const current = () => generation === messageRouteGeneration.current && currentActor();
    messageSendInFlight.current = true;
    setMessageBusy(true);
    try {
      await messagingApi.sendBrandMessage(brandId, attempt.payload, messageSession());
      if (!current()) return;
      messageAttempt.current = null;
      setMessageText('');
      setMessageOpen(false);
      toast.success('Message sent — the reply lands in your inbox.');
    } catch {
      if (current()) toast.error('Message delivery could not be confirmed. Check your inbox, then retry the same message in this view if needed. If you leave and return, check your inbox before starting another message.');
    } finally {
      if (current()) {
        messageSendInFlight.current = false;
        setMessageBusy(false);
      }
    }
  };
  const ordersOff = areBrandOrdersOff(item);
  const brandBagBlocked = isBrandAccountBlockedFromBagging(authProfile) || ordersOff;
  const bagBlockedMessage = ordersOff ? BRAND_ORDERS_OFF_MESSAGE : BRAND_BAG_BLOCKED_MESSAGE;
  const canPatchBrand = Boolean(isAuth && isPatchCapable && isRegularViewer && item?.brandId && !isOwnBrandContent);

  useFocusTrap({
    containerRef: dialogRef,
    active: Boolean(open && item && !isEmbedded),
    onEscape: onClose,
  });


  React.useEffect(() => {
    if (!open || !itemId) return;

    setExternalComment(null);
    setCommentText('');
    setShowCommentEmojiPicker(false);
  }, [open, itemId, itemMediaType, itemMediaUrl]);
  React.useEffect(() => {
    if (open) setCommentCount(itemCommentsCount);
  }, [open, itemId, itemCommentsCount]);

  React.useEffect(() => {
    let mounted = true;

    const resolveCustomConfiguration = async () => {
      if (!open || !itemCollectionId) {
        if (mounted) {
          setCustomConfigurationId(null);
          setResolvingCustomConfiguration(false);
        }
        return;
      }

      setResolvingCustomConfiguration(true);
      try {
        const activeConfiguration = await fetchActiveCustomOrderConfigurationQuery(
          queryClient,
          'DESIGN',
          itemCollectionId,
        );
        if (!mounted) return;
        setCustomConfigurationId(activeConfiguration?.id ?? null);
      } catch {
        if (!mounted) return;
        setCustomConfigurationId(null);
      } finally {
        if (mounted) {
          setResolvingCustomConfiguration(false);
        }
      }
    };

    void resolveCustomConfiguration();
    return () => {
      mounted = false;
    };
  }, [open, itemCollectionId, queryClient]);

  const onCommentCountChangeRef = React.useRef(onCommentCountChange);
  React.useEffect(() => {
    onCommentCountChangeRef.current = onCommentCountChange;
  }, [onCommentCountChange]);

  React.useEffect(() => {
    if (!open) return;
    onCommentCountChangeRef.current?.(commentCount);
  }, [commentCount, open]);

  React.useEffect(() => {
    if (open) setMobileDetailsOpen(false);
  }, [open, itemId]);

  React.useEffect(() => {
    if (!open || isEmbedded) return;
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, [open, isEmbedded]);

  React.useEffect(() => {
    if (!open || !canPatchBrand || !brandId) return;
    void ensureStatus(brandId);
  }, [brandId, canPatchBrand, ensureStatus, open]);

  React.useEffect(() => {
    if (!open || isEmbedded || mediaItems.length < 2) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

      event.preventDefault();
      stepMedia(event.key === 'ArrowRight' ? 1 : -1);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isEmbedded, mediaItems.length, stepMedia]);

  if (!open || !item) return null;

  const baseBand = (() => {
    const min = typeof item.minPrice === 'number' ? formatPrice(item.minPrice) : undefined;
    const max = typeof item.maxPrice === 'number' ? formatPrice(item.maxPrice) : undefined;
    if (min && max) return `${min} - ${max}`;
    if (min) return `From ${min}`;
    if (max) return `Up to ${max}`;
    return null;
  })();

  const saleBand = (() => {
    const min = typeof item.saleMinPrice === 'number' ? formatPrice(item.saleMinPrice) : undefined;
    const max = typeof item.saleMaxPrice === 'number' ? formatPrice(item.saleMaxPrice) : undefined;
    if (min && max) return `${min} - ${max}`;
    if (min) return `${min}+`;
    if (max) return `Up to ${max}`;
    return null;
  })();

  const brandLabel = item.brandName ?? item.username ?? 'Brand';
  const avatar = resolveProfileImageSource({
    brandLogo: item.brandLogo,
    brandLogoFileId: item.brandLogoFileId,
  });
  const avatarFallback = getAvatarFallback(brandLabel, item.username);

  const handleCommentPickerTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Escape' || !showCommentEmojiPicker) return;
    event.preventDefault();
    event.stopPropagation();
    setShowCommentEmojiPicker(false);
    event.currentTarget.focus({ preventScroll: true });
  };

  const handleCommentPickerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setShowCommentEmojiPicker(false);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('button[aria-label="Insert emoji"]')?.focus({ preventScroll: true });
  };

  const handleCommentSubmit = async () => {
    if (!isAuth) {
      toast.info('Please sign in to comment.');
      return;
    }
    if (!activeMediaId) {
      toast.error('Comment thread is unavailable for this design.');
      return;
    }

    const content = commentText.trim();
    if (!content || content.length > 500) {
      toast.error('Comment must be 1-500 characters.');
      return;
    }
    setPostingComment(true);
    try {
      const created = await CommentsApi.create('COLLECTION_MEDIA', activeMediaId, content);
      setExternalComment(created);
      setCommentText('');
      toast.success('Comment posted');
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? 'Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  };

  const handleOpenDesignCustomOrder = async () => {
    if (!item) return;
    if (openingCustomComposer) return;
    if (resolvingCustomConfiguration) {
      toast.info('Checking custom-order setup...');
      return;
    }

    setOpeningCustomComposer(true);
    try {
      await runDesignBagFlow({
        item,
        user: authProfile,
        isAuthenticated: isAuth,
        bagFlow,
        onOpenCustomComposer: async (configurationId) => {
          setCustomConfigurationId(configurationId);
          setCustomComposerOpen(true);
        },
      });
    } finally {
      setOpeningCustomComposer(false);
    }
  };

  const handleOpenBrandCatalog = () => {
    const path = buildBrandProfilePathFromMarketItem(item, 'Store');
    if (!path) return;
    onClose();
    navigate(path);
  };

  const handleCustomOrderComposerDismiss = () => {
    setCustomComposerOpen(false);
    onClose();
  };

  const handleTogglePatch = async () => {
    if (!item.brandId) return;
    if (!canPatchBrand) {
      toast.info('Only regular users can patch brands.');
      return;
    }

    try {
      const next = await toggleStatus(item.brandId);
      toast.success(patchToastMessage(next, item.brandName));
    } catch (error) {
      toast.error(isRateLimited(error) ? TOO_MANY_REQUESTS_MESSAGE : 'We couldn’t change your patch. Please try again.');
    }
  };

  const handleToggleSave = async () => {
    if (isOwnBrandContent) {
      toast.info(CLIP_OWN_CONTENT_TOAST);
      return;
    }
    await toggleDesignClip();
  };

  const handleShare = async () => {
    const shareUrl = buildDesignUrl({
      id: item.collectionId,
      legacyCollectionId: item.collectionId,
    });
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link copied to clipboard.');
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  const showMediaNav = mediaItems.length > 1;
  const isVideoMedia = activeMedia?.type === 'POST_VIDEO';

  const bagDisabled =
    openingCustomComposer ||
    resolvingCustomConfiguration ||
    isOwnBrandContent ||
    brandBagBlocked;
  const bagTitle = brandBagBlocked
    ? bagBlockedMessage
    : isOwnBrandContent
      ? 'Brands cannot place custom orders on their own designs'
      : resolvingCustomConfiguration
        ? 'Checking custom-order setup for this design'
        : !customConfigurationId
          ? 'Check custom-order setup for this design'
          : 'Bag this design as a custom order';
  const bagStatus: 'bagging' | 'disabled' | 'not_bagged' =
    openingCustomComposer || resolvingCustomConfiguration
      ? 'bagging'
      : isOwnBrandContent ||
          brandBagBlocked ||
          (!customConfigurationId && !resolvingCustomConfiguration)
        ? 'disabled'
        : 'not_bagged';

  const desktopBagAction = (
                  <button
                    type="button"
                    disabled={
                      openingCustomComposer ||
                      resolvingCustomConfiguration ||
                      isOwnBrandContent ||
                      brandBagBlocked
                    }
                    className={`relative ${ACTION_TILE_CLASS} ${isAuth && isRegularViewer && !bagDisabled && customConfigurationId ? "aru-bag-action-pulse" : ""} ${embeddedPanel ? "text-primary hover:bg-[color:var(--surface-muted)]" : "bg-indigo-600 text-white hover:bg-indigo-500"} disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400`}
                    onClick={() => {
                      void handleOpenDesignCustomOrder();
                    }}
                    title={
                      brandBagBlocked
                        ? bagBlockedMessage
                        : isOwnBrandContent
                          ? 'Brands cannot place custom orders on their own designs'
                          : resolvingCustomConfiguration
                            ? 'Checking custom-order setup for this design'
                            : !customConfigurationId
                              ? 'Check custom-order setup for this design'
                              : 'Bag this design as a custom order'
                    }
                    aria-label={BAG_IT_LABEL}
                    data-orders-off={ordersOff ? '' : undefined}
                  >
                    {ordersOff ? <OrdersOffStamp className="-top-2" /> : null}
                    <BagPulseIcon
                      status={
                        openingCustomComposer || resolvingCustomConfiguration
                          ? 'bagging'
                          : isOwnBrandContent ||
                              brandBagBlocked ||
                              (!customConfigurationId && !resolvingCustomConfiguration)
                            ? 'disabled'
                            : 'not_bagged'
                      }
                      context="detail"
                      size={22}
                      disabled={
                        openingCustomComposer ||
                        resolvingCustomConfiguration ||
                        isOwnBrandContent ||
                        brandBagBlocked
                      }
                    />
                    <span className={ACTION_TILE_LABEL_CLASS}>
                      {openingCustomComposer ? 'Loading' : BAG_IT_LABEL}
                    </span>
                  </button>
  );
  const desktopMessageAction = (
                  <button
                    type="button"
                    onClick={() => void handleOpenBrandMessage()}
                    disabled={!canMessageBrand || messageRouteBusy || messageBusy || messageAuthorityPending || messageComposerScope !== messageScope}
                    aria-label="Message Brand"
                    aria-busy={messageRouteBusy}
                    aria-expanded={messageOpen}
                    title={
                      isOwnBrandContent
                        ? 'This is your design'
                        : canMessageBrand
                          ? `Message ${item?.brandName ?? 'this brand'}`
                          : 'Brand unavailable'
                    }
                    className={`${ACTION_TILE_CLASS} ${ACTION_TILE_NEUTRAL_CLASS} disabled:opacity-50`}
                  >
                    {/* ✉️ is direct message. 💬 is comments, and the two must not
                        swap — the app settled that split deliberately. */}
                    <span aria-hidden="true" className="inline-flex items-center leading-none">
                      <AruIconGlyph def={inboxIconDef} size={17} />
                    </span>
                    <span className={ACTION_TILE_LABEL_CLASS}>{messageRouteBusy ? "Opening…" : embeddedPanel ? "Message Brand" : "Message"}</span>
                  </button>
  );

  const messageAuthOverlay = messageAuthOpen ? (
    <React.Suspense fallback={null}>
      <AuthRequiredPrompt
        isOpen
        onClose={() => setMessageAuthOpen(false)}
        title="Sign in to message this brand"
        description="Sign in or create an account to send this brand a message."
      />
    </React.Suspense>
  ) : null;
  const customComposerOverlay =
    open && item && customComposerOpen && customConfigurationId ? (
      <CustomOrderWindow
        configurationId={customConfigurationId}
        onClose={() => setCustomComposerOpen(false)}
        onFinished={handleCustomOrderComposerDismiss}
      />
    ) : null;

  if (isMobile && !embeddedPanel) {
    const mobileActionBtn =
      'neu-pressed-button inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200';
    const mobileActionBtnActive =
      'chip-inset inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-medium text-white transition bg-indigo-600 dark:bg-indigo-500';

    return (
      <OverlayPortal>
        <div
          className="fixed inset-0 z-layer-modal flex items-end justify-center bg-black/70 sm:items-center sm:p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={item.collectionTitle || 'Design'}
        >
          <div
            ref={dialogRef}
            className="relative flex w-full max-w-[560px] flex-col overflow-hidden rounded-t-3xl bg-black shadow-2xl sm:rounded-3xl"
            style={{ maxHeight: '94vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close chip — a back arrow when closing means going somewhere. */}
            <button
              type="button"
              onClick={onClose}
              aria-label={backLabel ? `Back to ${backLabel}` : 'Close'}
              className={`wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive absolute right-3 top-3 z-30 flex h-9 items-center justify-center gap-1 rounded-full ${
                backLabel ? 'px-3' : 'w-9'
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-none">{backLabel ? '←' : '×'}</span>
              {backLabel ? (
                <span className="text-xs font-semibold">{backLabel}</span>
              ) : null}
            </button>

            {/* MEDIA REGION — flexes to the image's natural height and shrinks
                when the sheet needs room. object-contain keeps the FULL image
                visible for every aspect ratio (portrait and landscape). */}
            <div
              className="relative min-h-0 flex-auto"
              onClick={(e) => {
                const t = e.target as HTMLElement | null;
                if (t?.closest('button, a, input, textarea, video')) {
                  return;
                }
                onClose();
              }}
            >
              {mediaPending ? <DesignGalleryPending /> : isVideoMedia ? (
                <MediaRenderer
                  key={activeMedia?.id}
                  kind="video"
                  src={activeMedia?.url || ''}
                  fit="contain"
                  className="h-full w-full"
                  mediaClassName="block h-auto max-h-full w-full object-contain"
                  maxHeightClassName="max-h-full"
                  controls={true}
                />
              ) : (
                <PinchZoomImage
                  key={activeMedia?.id}
                  src={activeMedia?.url || ''}
                  alt={item.collectionTitle || 'Design image'}
                  className="h-full max-h-full"
                />
              )}

              {showMediaNav ? (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-interactive absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      stepMedia(-1);
                    }}
                  >
                    <span aria-hidden="true" className="text-lg">‹</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-interactive absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      stepMedia(1);
                    }}
                  >
                    <span aria-hidden="true" className="text-lg">›</span>
                  </button>
                  <div className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-1 text-xs">
                    {activeMediaIndex + 1} / {mediaItems.length}
                  </div>
                </>
              ) : null}
            </div>

            {/* META REGION — in normal flow BELOW the media (never covers it
                while collapsed). Details expand with a smooth pure-CSS
                grid-rows transition; swipe up/down on the handle also
                expands/collapses. */}
            <div
              className="shrink-0 border-t border-white/10 bg-white/95 backdrop-blur-md dark:bg-[#0f0b11]/95"
              onTouchStart={(e) => {
                const t = e.target as HTMLElement | null;
                if (t?.closest('[data-meta-sheet-scroll]')) return;
                metaSwipeStartYRef.current = e.touches[0]?.clientY ?? null;
              }}
              onTouchEnd={(e) => {
                const startY = metaSwipeStartYRef.current;
                metaSwipeStartYRef.current = null;
                if (startY === null) return;
                const endY = e.changedTouches[0]?.clientY ?? startY;
                const dy = endY - startY;
                if (Math.abs(dy) < 30) return;
                setMobileDetailsOpen(dy < 0);
              }}
            >
              {/* Drag handle */}
              <button
                type="button"
                aria-label={mobileDetailsOpen ? 'Collapse details' : 'Expand details'}
                onClick={() => setMobileDetailsOpen((v) => !v)}
                className="flex w-full items-center justify-center pb-1 pt-2"
              >
                <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-white/25" />
              </button>

              <div className="px-4 pb-3">
                <>
                      <div className="flex items-center justify-between gap-2 pr-1">
                        <button
                          type="button"
                          onClick={handleOpenBrandCatalog}
                          className="group flex min-w-0 items-center gap-2.5 text-left"
                          title={`Open ${brandLabel} catalog`}
                        >
                          <span className="size-9 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/[0.08] dark:ring-white/[0.12]">
                            <ImageWithFallback
                              src={avatar.src}
                              fileId={avatar.fileId}
                              alt={brandLabel}
                              fit="cover"
                              rounded="xl"
                              fallbackName={avatarFallback}
                              containerClassName="size-9 rounded-2xl"
                              className="size-9 object-cover"
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                              {brandLabel}
                            </span>
                            {item.username ? (
                              <span className="block truncate text-[11px] text-slate-400 dark:text-white/40">
                                @{item.username}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileDetailsOpen((v) => !v)}
                          aria-expanded={mobileDetailsOpen}
                          className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-200"
                        >
                          {mobileDetailsOpen ? 'Hide' : 'Details'}
                          {commentCount > 0 && !mobileDetailsOpen ? ` · ${commentCount}` : ''}
                        </button>
                      </div>

                      <h1 className="aru-content-title mt-2 text-base font-bold leading-snug">
                        {item.collectionTitle}
                      </h1>

                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-sm font-bold aru-price-current">
                          {saleBand || baseBand || 'Price on request'}
                        </span>
                        {saleBand && baseBand ? (
                          <span className="text-[10px] aru-price-former">{baseBand}</span>
                        ) : null}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={bagDisabled}
                          onClick={() => {
                            void handleOpenDesignCustomOrder();
                          }}
                          title={bagTitle}
                          aria-label={BAG_IT_LABEL}
                          data-orders-off={ordersOff ? '' : undefined}
                          className={`relative inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none dark:disabled:bg-slate-700 dark:disabled:text-slate-300 ${isAuth && isRegularViewer && !bagDisabled && customConfigurationId ? "aru-bag-action-pulse" : ""}`}
                        >
                          {ordersOff ? <OrdersOffStamp className="-top-2" /> : null}
                          <BagPulseIcon status={bagStatus} context="detail" size={26} disabled={bagDisabled} />
                          {openingCustomComposer ? 'Loading...' : BAG_IT_LABEL}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            mobileClipMotion.trigger();
                            handleToggleSave();
                          }}
                          disabled={saveBusy}
                          aria-pressed={isSaved}
                          title={isOwnBrandContent ? CLIP_OWN_CONTENT_TOAST : clipActionHint(isSaved)}
                          className={`${isSaved ? mobileActionBtnActive : mobileActionBtn} disabled:opacity-50`}
                        >
                          <span ref={mobileClipMotion.ref} className="aru-motion-wrap" aria-hidden="true">
                            <AruIcon name="clip" size={16} active={isSaved} />
                          </span>
                          {clipActionLabel(isSaved)}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOpenBrandMessage()}
                          disabled={!canMessageBrand || messageRouteBusy || messageBusy || messageAuthorityPending || messageComposerScope !== messageScope}
                          aria-label="Message Brand"
                          aria-busy={messageRouteBusy}
                          aria-expanded={messageOpen}
                          className={`${mobileActionBtn} disabled:opacity-50`}
                        >
                          <span aria-hidden="true" className="inline-flex items-center">
                            <AruIconGlyph def={inboxIconDef} size={16} />
                          </span>
                          Message
                        </button>
                        <button type="button" onClick={handleShare} className={mobileActionBtn}>
                          <span aria-hidden="true">🔗</span>
                          Share
                        </button>
                        {item ? (
                          <ReportContentButton
                            targetType={item.designId ? 'DESIGN' : 'COLLECTION'}
                            targetId={item.designId ?? item.collectionId ?? item.id}
                            label="Report"
                            className={mobileActionBtn}
                          />
                        ) : null}
                        <button type="button" onClick={handleOpenBrandCatalog} className={mobileActionBtn}>
                          <span aria-hidden="true" className="inline-flex items-center">
                            <AruIconGlyph def={marketIconDef} size={16} />
                          </span>
                          Store
                        </button>
                      </div>

                      {messageComposerScope === messageScope && messageOpen && canMessageBrand ? (
                        <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-slate-900/5 px-2.5 py-1.5 dark:bg-white/10">
                          <input
                            type="text"
                            value={messageText}
                            autoFocus
                            onChange={(event) => { if (isCurrentMessageScope()) setMessageText(event.target.value); }}
                            onKeyDown={(event) => {
                              event.stopPropagation();
                              if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault();
                                void handleSendBrandMessage();
                              }
                              if (event.key === 'Escape' && isCurrentMessageScope()) setMessageOpen(false);
                            }}
                            disabled={messageBusy}
                            maxLength={4000}
                            placeholder={`Message ${item.brandName ?? 'this brand'}...`}
                            aria-label="Message this brand"
                            className="flex-1 border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white dark:placeholder:text-white/50"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSendBrandMessage()}
                            disabled={messageBusy || messageAuthorityPending || !messageText.trim()}
                            className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900"
                          >
                            {messageBusy ? 'Sending...' : 'Send'}
                          </button>
                        </div>
                      ) : null}
                </>
              </div>

              {/* Collapsible details/comments — smooth pure-CSS grid-rows
                  transition (expanding compresses the media region above,
                  it never slides OVER the image). */}
              <div
                className="grid transition-[grid-template-rows] duration-300 ease-out"
                style={{ gridTemplateRows: mobileDetailsOpen ? '1fr' : '0fr' }}
              >
                <div className="min-h-0 overflow-hidden">
                  <div
                    data-meta-sheet-scroll
                    className="max-h-[42vh] overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
                    style={{ touchAction: 'pan-y' }}
                  >
                    <div className="space-y-3 pt-1">
                      {item.collectionDescription ? (
                        <p className="text-xs leading-relaxed text-slate-500 dark:text-white/60">
                          {item.collectionDescription}
                        </p>
                      ) : null}

                      {item.tags?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-700 dark:border dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      <div className="pt-3">
                        <div className="relative flex items-center gap-1.5 rounded-xl bg-slate-900/5 px-2.5 py-2 dark:bg-white/10">
                          <input
                            type="text"
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void handleCommentSubmit();
                              }
                            }}
                            disabled={postingComment}
                            placeholder="Add a comment..."
                            maxLength={500}
                            className="flex-1 border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white dark:placeholder:text-white/50"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCommentEmojiPicker((prev) => !prev)}
                            aria-label="Insert emoji"
                            onKeyDownCapture={handleCommentPickerTriggerKeyDown}
                            aria-expanded={showCommentEmojiPicker}
                            className="shrink-0 rounded-lg px-1.5 py-1 text-base leading-none transition hover:bg-slate-900/10 dark:hover:bg-white/10"
                          >
                            <span aria-hidden="true">🙂</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleCommentSubmit();
                            }}
                            disabled={postingComment || !commentText.trim()}
                            className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900"
                            aria-label="Post comment"
                          >
                            {postingComment ? '...' : 'Post'}
                          </button>
                          {showCommentEmojiPicker && (
                            <div className="absolute bottom-full right-0 z-50 mb-2" onKeyDownCapture={handleCommentPickerKeyDown}>
                              <EmojiPicker
                                onEmojiClick={(emojiData) => {
                                  setCommentText((prev) => `${prev}${emojiData.emoji}`);
                                  setShowCommentEmojiPicker(false);
                                }}
                                emojiStyle={EmojiStyle.NATIVE}
                                theme={Theme.AUTO}
                                searchDisabled
                                skinTonesDisabled
                                lazyLoadEmojis
                                width={280}
                                height={320}
                              />
                            </div>
                          )}
                        </div>
                        <div className="mt-3">
                          <DesignCommentsPanel
                            mediaId={activeMediaId ?? item.id}
                            collectionId={item.collectionId}
                            contentOwnerId={item.brandId}
                            currentUserId={currentUserId}
                            className="h-full"
                            onCommentAdded={() => setCommentCount((c) => c + 1)}
                            onCommentRemoved={() => setCommentCount((c) => Math.max(0, c - 1))}
                            showComposer={false}
                            externalComment={externalComment}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        {customComposerOverlay}
        {messageAuthOverlay}
      </OverlayPortal>
    );
  }

  const desktopMedia = (
    <div className="relative h-full min-h-0 min-w-0 overflow-hidden" data-runway-content={embeddedPanel ? "true" : undefined}
      data-runway-gallery={embeddedPanel && showMediaNav ? "true" : undefined}
      tabIndex={embeddedPanel && showMediaNav ? 0 : undefined}
      aria-label={embeddedPanel && showMediaNav ? 'Design photos, use left and right arrows' : undefined}
      onKeyDown={embeddedPanel && showMediaNav ? (event) => {
        if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key) ||
            event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
        event.preventDefault();
        event.stopPropagation();
        stepMedia(event.key === 'ArrowLeft' ? -1 : 1);
      } : undefined}
      onTouchStart={embeddedPanel ? (event) => {
        const touch = event.touches[0];
        runwaySwipe.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      } : undefined}
      onTouchCancel={embeddedPanel ? () => { runwaySwipe.current = null; } : undefined}
      onTouchEnd={embeddedPanel ? (event) => {
        const start = runwaySwipe.current;
        runwaySwipe.current = null;
        const touch = event.changedTouches[0];
        if (!start || !touch || !showMediaNav) return;
        const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
        if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.5) stepMedia(dx < 0 ? 1 : -1);
      } : undefined}>
              <div className={embeddedPanel ? "desktop-runway-gallery-frame h-full w-full overflow-hidden bg-transparent" : CONTENT_DISPLAY_FRAME_CLASS}>
                {mediaPending ? <DesignGalleryPending /> : <MediaRenderer
                  key={activeMedia?.id}
                  kind={activeMedia?.type === 'POST_VIDEO' ? 'video' : 'image'}
                  src={activeMedia?.url || ''}
                  fit="contain" // Override MediaRenderer's default cover constraints
                  className={embeddedPanel ? "h-full w-full flex items-center justify-center" : CONTENT_DISPLAY_RENDERER_CLASS}
                  mediaClassName={embeddedPanel ? "h-full w-full object-contain" : CONTENT_DISPLAY_MEDIA_CLASS}
                  maxHeightClassName={embeddedPanel ? "max-h-full" : ""}
                  allowScroll={!embeddedPanel}
                  controls={true}
                />}
              </div>

              {embeddedPanel && item?.id ? (
                <div className="desktop-runway-media-rail" role="group" aria-label="Look actions">
                  <ThreadButton variant="runway" contentType="COLLECTION_MEDIA" contentId={item.id}
                    initialCount={item.threadsCount ?? 0} initialThreaded={item.isThreaded}
                    ownerId={item.brandId} parentCollectionId={item.collectionId} size={22} />
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      desktopClipMotion.trigger();
                      handleToggleSave();
                    }}
                    disabled={saveBusy}
                    aria-pressed={isSaved}
                    aria-label={clipActionLabel(isSaved)}
                    title={isOwnBrandContent ? CLIP_OWN_CONTENT_TOAST : clipActionHint(isSaved)}
                    className="desktop-runway-media-rail-clip disabled:opacity-50"
                  >
                    <span ref={desktopClipMotion.ref} aria-hidden="true" className="aru-motion-wrap leading-none">
                      <AruIcon name="clip" size={22} active={isSaved} theme="dark" />
                    </span>
                    <span className="desktop-runway-media-rail-label">{clipActionLabel(isSaved)}</span>
                  </button>
                </div>
              ) : null}

              {showMediaNav ? (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    className="wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      stepMedia(-1);
                    }}
                  >
                    <span aria-hidden="true" className="text-lg">‹</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    className="wiez-lg-surface wiez-lg-regular wiez-lg-stage wiez-lg-interactive absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      stepMedia(1);
                    }}
                  >
                    <span aria-hidden="true" className="text-lg">›</span>
                  </button>
                  {embeddedPanel ? (
                    <div className="desktop-runway-media-strip" aria-label="Design gallery">
                      <span aria-live="polite">{activeMediaIndex + 1} / {mediaItems.length}</span>
                      <div className="desktop-runway-media-strip-items">
                        {mediaItems.map((media, index) => (
                          <button key={media.id} type="button" aria-label={`View image ${index + 1}`} aria-current={index === activeMediaIndex ? 'true' : undefined}
                            onClick={event => { event.stopPropagation(); selectMedia(index); }}>
                            {media.type === 'POST_VIDEO' ? <span aria-hidden="true">▶</span> : media.status === 'pending' ? (
                              <span aria-hidden="true" className="block h-full w-full bg-black/5 dark:bg-white/5" />
                            ) : (
                              <ImageWithFallback src={media.url} alt="" fit="contain"
                                className="h-full w-full" containerClassName="h-full w-full" rounded="none" loading="lazy"/>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : <div className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-1 text-xs">
                    {activeMediaIndex + 1} / {mediaItems.length}
                  </div>}
                </>
              ) : null}
            </div>
  );
  const desktopMetadata = (
    <div className={embeddedPanel ? "desktop-runway-meta-body flex h-full min-h-0 min-w-0 flex-col overflow-hidden text-theme" : "flex h-full min-w-0 flex-col overflow-hidden bg-white/65 text-slate-900 dark:bg-[#0f0b11]/70 dark:text-white"}>
              {/* Fixed metadata header — never scrolls; only the comments feed below does. */}
              <div className={embeddedPanel ? "shrink-0 space-y-2 px-2 pb-2" : "shrink-0 space-y-2.5 p-3.5 md:p-4"}>
                <div className={embeddedPanel ? (embeddedPanel.detailsExpanded ? "desktop-runway-details" : "hidden") : "contents"}>
                {/* Brand row */}
                <div className="flex items-center justify-between gap-2 pr-8">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleOpenBrandCatalog}
                      className="group flex min-w-0 items-center gap-2.5 text-left"
                      title={`Open ${brandLabel} catalog`}
                    >
                      <div className="size-9 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/[0.08] dark:ring-white/[0.12]">
                        <ImageWithFallback
                          src={avatar.src}
                          fileId={avatar.fileId}
                          alt={brandLabel}
                          fit="cover"
                          rounded="xl"
                          fallbackName={avatarFallback}
                          containerClassName="size-9 rounded-2xl"
                          className="size-9 object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="runway-brand-name truncate text-[13px] font-semibold leading-tight transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400">{brandLabel}</p>
                        {item.username ? <p className="runway-brand-handle truncate text-[10px] leading-tight text-slate-500 dark:text-white/45">@{item.username}</p> : null}
                      </div>
                    </button>
                    {canPatchBrand ? (
                      <button
                        type="button"
                        onClick={() => {
                          void handleTogglePatch();
                        }}
                        disabled={patchBusy}
                        aria-live="polite"
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide shadow-sm transition ${patchButtonColorClasses(
                          isPatched,
                        )} ${patchBusy ? 'cursor-not-allowed opacity-60' : ''}`}
                      >
                        {patchButtonLabel(isPatched, patchBusy)}
                      </button>
                    ) : null}
                  </div>

                </div>


                {/* Title + description */}
                <div className={embeddedPanel ? 'relative' : undefined}>
                  <h1 className="text-[17px] font-bold leading-tight tracking-tight">{item.collectionTitle}</h1>
                  {item.collectionDescription ? embeddedPanel ? (
                    <>
                      <p ref={descriptionMeasure} aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 runway-description mt-0.5 text-[11px] font-medium italic leading-snug">{item.collectionDescription}</p>
                      {descriptionNeedsLayer ? <button type="button" className="mt-1 text-xs font-semibold text-primary underline"
                          onClick={() => descriptionDialog.current?.showModal()}>Read full description</button> :
                        <p className="runway-description mt-0.5 text-[11px] font-medium italic leading-snug text-indigo-600/90 dark:text-indigo-300/90">{item.collectionDescription}</p>}
                      <dialog ref={descriptionDialog} aria-labelledby="runway-description-title"
                        className="m-auto max-h-[78dvh] w-[min(38rem,90vw)] rounded-2xl border border-theme bg-[color:var(--surface-base)] p-4 text-theme backdrop:bg-black/40">
                        <div className="flex items-start justify-between gap-3">
                          <h2 id="runway-description-title" className="text-base font-bold">{item.collectionTitle}</h2>
                          <button type="button" className="shrink-0 rounded-md px-3 py-1 text-sm font-semibold" onClick={() => descriptionDialog.current?.close()}>Close</button>
                        </div>
                        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{item.collectionDescription}</p>
                      </dialog>
                    </>
                  ) : (
                    <p className="mt-0.5 line-clamp-2 text-[11px] font-medium italic leading-snug text-indigo-600/90 dark:text-indigo-300/90">{item.collectionDescription}</p>
                  ) : null}
                </div>

                {/* Tags */}
                {item.tags?.length ? (
                  <div className="flex flex-wrap gap-1">
                    {item.tags.map((tag) => (
                      <span key={tag} className="rounded border border-indigo-200/70 bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-700 dark:border-indigo-800/50 dark:bg-indigo-950/40 dark:text-indigo-200">
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}

                {/* Price + Custom Order badge — labelled column on the left so the
                    number is never mistaken for a single price, badge pinned right
                    on its own baseline. */}
                <div className="flex items-end justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                      {saleBand && baseBand ? 'Sale price' : 'Price range'}
                    </span>
                    <span className="truncate text-[15px] font-bold leading-tight aru-price-current">
                      {saleBand || baseBand || 'Price on request'}
                    </span>
                    {saleBand && baseBand ? (
                      <span className="text-[10px] leading-tight aru-price-former">{baseBand}</span>
                    ) : null}
                  </div>
                  {item.customAvailable ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-pink-400/25 bg-pink-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-pink-600 dark:text-pink-400">
                      <span className="inline-flex items-center" aria-hidden="true">
                        <AruIcon name="custom-made" size={13} active />
                      </span>
                      Custom
                    </span>
                  ) : null}
                </div>

                </div>
                <div className={embeddedPanel ? (embeddedPanel.actionsExpanded ? "desktop-runway-actions" : "hidden") : "contents"}>
                {/* Action tiles — fixed 5-up grid.
                    Every tile is the same height and the labels sit under the
                    glyph, so nothing reflows when a label changes length
                    ("Save"→"Saved", "Bag It"→"Loading..."). The old wrap-flow of
                    pills re-laid-out on every state change, which is what read
                    as the panel shaking. */}
                {/* Six, not five: Message earned a place beside Bag It. The
                    tiles hold a fixed height so nothing reflows when a label
                    changes length. */}
                <div className={embeddedPanel ? "desktop-runway-action-grid" : "grid grid-cols-6 gap-1.5"}>
                  {embeddedPanel ? <div className="desktop-runway-primary-actions">{desktopBagAction}{desktopMessageAction}</div> : <>{desktopBagAction}{desktopMessageAction}</>}

                  {/* On Runway, Clip sits on the media with threads, as on mobile and native. */}
                  {!embeddedPanel ? <button
                    type="button"
                    onClick={() => {
                      desktopClipMotion.trigger();
                      handleToggleSave();
                    }}
                    disabled={saveBusy}
                    aria-pressed={isSaved}
                    title={isOwnBrandContent ? CLIP_OWN_CONTENT_TOAST : clipActionHint(isSaved)}
                    className={`${ACTION_TILE_CLASS} ${isSaved ? ACTION_TILE_ACTIVE_CLASS : ACTION_TILE_NEUTRAL_CLASS} disabled:opacity-50`}
                  >
                    <span ref={desktopClipMotion.ref} aria-hidden="true" className="aru-motion-wrap leading-none">
                      <AruIcon name="clip" size={17} active={isSaved} />
                    </span>
                    <span className={ACTION_TILE_LABEL_CLASS}>{clipActionLabel(isSaved)}</span>
                  </button> : null}

                  <button
                    type="button"
                    onClick={handleShare}
                    className={`${ACTION_TILE_CLASS} ${ACTION_TILE_NEUTRAL_CLASS}`}
                  >
                    <span aria-hidden="true" className="text-base leading-none">🔗</span>
                    <span className={ACTION_TILE_LABEL_CLASS}>
                      {/* The collab count came off the deleted floating button. */}
                      {item.collectionCollabCount ? `Share ${item.collectionCollabCount}` : 'Share'}
                    </span>
                  </button>
                  {item ? (
                    <ReportContentButton
                      targetType={item.designId ? 'DESIGN' : 'COLLECTION'}
                      targetId={item.designId ?? item.collectionId ?? item.id}
                      label="Report"
                      className={`${ACTION_TILE_CLASS} ${ACTION_TILE_NEUTRAL_CLASS} [&>span]:text-[9px]`}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={handleOpenBrandCatalog}
                    className={`${ACTION_TILE_CLASS} ${ACTION_TILE_NEUTRAL_CLASS}`}
                  >
                    <span aria-hidden="true" className="inline-flex items-center leading-none">
                      <AruIconGlyph def={marketIconDef} size={17} />
                    </span>
                    <span className={ACTION_TILE_LABEL_CLASS}>Store</span>
                  </button>
                </div>

                {messageComposerScope === messageScope && messageOpen && canMessageBrand ? (
                  <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-slate-900/5 px-2.5 py-1.5 dark:bg-white/10">
                    <input
                      type="text"
                      value={messageText}
                      autoFocus
                      onChange={(event) => { if (isCurrentMessageScope()) setMessageText(event.target.value); }}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          void handleSendBrandMessage();
                        }
                        if (event.key === 'Escape' && isCurrentMessageScope()) setMessageOpen(false);
                      }}
                      disabled={messageBusy}
                      maxLength={4000}
                      placeholder={`Message ${item.brandName ?? 'this brand'}...`}
                      aria-label="Message this brand"
                      className="flex-1 border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white dark:placeholder:text-white/50"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSendBrandMessage()}
                      disabled={messageBusy || messageAuthorityPending || !messageText.trim()}
                      className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900"
                    >
                      {messageBusy ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                ) : null}
                </div>
              </div>

              {/* Comments sit directly on the panel surface: no card, no border,
                  no tinted inner box — the list scrolls inline against the modal
                  background so the text reads as part of the content. */}
              <div ref={commentsFocusRef} role="region" aria-label="Comments" tabIndex={-1} className={embeddedPanel ? (embeddedPanel.commentsExpanded ? "min-h-0 flex-1 overflow-hidden px-2 py-2" : "hidden") : "min-h-0 flex-1 overflow-hidden px-3.5 py-3 md:px-4"}>
                <DesignCommentsPanel
                  boundedDesktopPaging={isEmbedded}
                  mediaId={activeMediaId ?? item.id}
                  collectionId={item.collectionId}
                  contentOwnerId={item.brandId}
                  currentUserId={currentUserId}
                  className="h-full"
                  onCommentAdded={() => setCommentCount((c) => c + 1)}
                  onCommentRemoved={() => setCommentCount((c) => Math.max(0, c - 1))}
                  showComposer={false}
                  externalComment={externalComment}
                />
              </div>

              {/* Sticky composer — pinned below the scrolling feed. */}
              <div className={embeddedPanel ? (embeddedPanel.commentsExpanded ? "relative shrink-0 p-2" : "hidden") : "relative shrink-0 p-3"} onClick={(e) => e.stopPropagation()}>
                <div className={embeddedPanel ? "desktop-runway-comment-composer" : "flex items-center gap-1.5 rounded-xl bg-slate-900/5 px-2.5 py-1.5 dark:bg-white/10"}>
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleCommentSubmit();
                      }
                    }}
                    disabled={postingComment}
                    aria-label="Add a comment"
                    placeholder="Add a comment..."
                    maxLength={500}
                    className="flex-1 border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white dark:placeholder:text-white/50"
                  />
                  {/* The emoji affordance lived only on DesignCommentsPanel's own
                      composer, which this modal renders with showComposer={false}
                      — so on the design modal there was no emoji button at all. */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowCommentEmojiPicker((prev) => !prev);
                    }}
                    aria-label="Insert emoji"
                    onKeyDownCapture={handleCommentPickerTriggerKeyDown}
                    aria-expanded={showCommentEmojiPicker}
                    className="shrink-0 rounded-lg px-1.5 py-1 text-base leading-none transition hover:bg-slate-900/10 dark:hover:bg-white/10"
                  >
                    <span aria-hidden="true">🙂</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleCommentSubmit();
                    }}
                    disabled={postingComment || !commentText.trim()}
                    className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                    aria-label="Post comment"
                    type="button"
                  >
                    {postingComment ? 'Posting...' : 'Post'}
                  </button>
                </div>
                {showCommentEmojiPicker && (
                  <div className={embeddedPanel ? "absolute bottom-full inset-x-2 z-50 mb-2" : "absolute bottom-full right-0 z-50 mb-2"} onKeyDownCapture={handleCommentPickerKeyDown}>
                    <EmojiPicker
                      onEmojiClick={(emojiData) => {
                        setCommentText((prev) => `${prev}${emojiData.emoji}`);
                        setShowCommentEmojiPicker(false);
                      }}
                      emojiStyle={EmojiStyle.NATIVE}
                      theme={Theme.AUTO}
                      searchDisabled
                      skinTonesDisabled
                      lazyLoadEmojis
                      width={embeddedPanel ? "100%" : 300}
                      height={embeddedPanel ? "min(360px, 42dvh)" : 360}
                    />
                  </div>
                )}
              </div>
            </div>
  );
  if (embeddedPanel) {
    return <>{desktopMedia}{createPortal(desktopMetadata, embeddedPanel.target)}{customComposerOverlay}{messageAuthOverlay}</>;
  }

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-layer-modal flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        role="dialog"
        aria-modal="true"
      >
        <div
          ref={dialogRef}
          className="relative w-[98vw] md:w-[88vw] max-w-[1360px] neu-modal-surface rounded-[28px] overflow-hidden shadow-2xl border border-white/20"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className={`wiez-lg-surface wiez-lg-regular wiez-lg-interactive absolute top-3 right-3 z-50 inline-flex h-9 items-center justify-center gap-1 rounded-full ${
              backLabel ? 'px-3' : 'w-9'
            }`}
            aria-label={backLabel ? `Back to ${backLabel}` : 'Close'}
          >
            <span aria-hidden="true" className="text-lg leading-none text-[color:var(--neu-text-muted)]">
              {backLabel ? '←' : '×'}
            </span>
            {backLabel ? (
              <span className="text-xs font-semibold text-[color:var(--neu-text-muted)]">{backLabel}</span>
            ) : null}
          </button>

          <div className="grid md:grid-cols-[minmax(0,58%)_minmax(0,42%)] h-[min(92vh,860px)]">
            {desktopMedia}
            {desktopMetadata}
          </div>

          {/* The floating share button that used to live here is gone.
              It hovered at `right-4 bottom-28`, which put it on top of the
              comment list — a white glyph over other people's words, with a
              tooltip that opened across them. It ran `handleShare`, the exact
              same action as the Share tile in the action row above, so the only
              thing it carried that the tile did not was the collab count. That
              count moved onto the tile; the duplicate is deleted. Actions belong
              together at the top of the panel, not scattered over the reading
              area. */}
        </div>
      </div>

      {customComposerOverlay}
      {messageAuthOverlay}
    </OverlayPortal>
  );
};

export default DesignViewModal;
