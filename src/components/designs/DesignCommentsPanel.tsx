import React from 'react';
import { useSearchParams } from 'react-router-dom';
import type { EmojiClickData } from 'emoji-picker-react';
import NativeEmojiPicker from '@/components/comments/LazyNativeEmojiPicker';
import { useQueryClient } from '@tanstack/react-query';
import type { CommentV2Dto } from '@/types/comments';
import { CommentsApi } from '@/api/CommentsApi';
import { OfflineComments } from '@/lib/offlineComments';
import { captureQueueActor, isQueueActorCurrent, queueRequest } from '@/lib/offlineActorQueue';
import CommentItem from '@/components/comments/CommentItem';
import CommentInput from '@/components/ui/CommentInput';
import { AruIcon } from '@/components/icons/AruIcon';
import {
  fetchCommentRepliesQuery,
  fetchUnifiedCollectionCommentsQuery,
  invalidateCommentListQueries,
  invalidateUnifiedCollectionCommentsQuery,
} from '@/query/queries';
import { useRealtime } from '@/realtime';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { toast } from 'sonner';
import { updateCommentCount } from '@/features/engagementSlice';

type Props = {
  mediaId: string;
  collectionId: string;
  className?: string;
  onCountChange?: (count: number) => void; // Deprecated: use onCommentAdded/Removed
  onCommentAdded?: () => void;
  onCommentRemoved?: () => void;
  showComposer?: boolean;
  boundedDesktopPaging?: boolean;
  contentOwnerId?: string; // brand/content owner for delete gating
  currentUserId?: string; // viewer id
  externalComment?: CommentV2Dto | null;
};

const DesignCommentsPanelForViewer: React.FC<Props> = ({
  mediaId,
  collectionId,
  className,
  onCommentAdded,
  onCommentRemoved,
  showComposer = true,
  boundedDesktopPaging = false,
  contentOwnerId,
  currentUserId,
  externalComment,
}) => {
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const viewerId = useSelector((s: RootState) => s.user.profile?.id);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const windowSize = 100;
  const [windowIndex, setWindowIndex] = React.useState(0);
  const commentScroller = React.useRef<HTMLDivElement>(null);
  const windowPositions = React.useRef<Record<number, number>>({});
  const [pageFailed, setPageFailed] = React.useState(false);
  const [items, setItems] = React.useState<CommentV2Dto[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [hasNext, setHasNext] = React.useState(false);
  const [text, setText] = React.useState('');
  const [postedOk, setPostedOk] = React.useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = React.useState(false);
  const requestGeneration = React.useRef(0);
  const [initialFailed, setInitialFailed] = React.useState(false);
  const commentNodeRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const [searchParams] = useSearchParams();
  const highlightCommentId = searchParams.get('commentId');
  const { joinCollection, joinCollectionMedia, joinComment, onComment, degraded } = useRealtime();

  const mergeAndSort = (a: CommentV2Dto[], b: CommentV2Dto[]) => {
    const merged = [...a, ...b];
    merged.sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime());
    return boundedDesktopPaging ? [...new Map(merged.map(item => [item.id, item])).values()] : merged.slice(0, 400);
  };

  React.useEffect(() => {
    if (!externalComment) return;
    let inserted = false;
    setItems((prev) => {
      if (prev.some((comment) => comment.id === externalComment.id)) return prev;
      inserted = true;
      return [externalComment, ...prev];
    });
    if (!inserted) return;
    onCommentAdded?.();
    joinComment(externalComment.id);
    dispatch(updateCommentCount({
      contentType: 'COLLECTION_MEDIA',
      contentId: mediaId,
      commentCount: items.length + 1,
    }));
  }, [dispatch, externalComment, items.length, joinComment, mediaId, onCommentAdded]);

  const loadInitial = async (forceRefresh = false) => {
    const generation = requestGeneration.current;
    setBusy(true);
    setInitialFailed(false);
    try {
      const res = await fetchUnifiedCollectionCommentsQuery(queryClient, collectionId, {
        limit: 20,
        forceRefresh,
      });
      if (generation !== requestGeneration.current) return;
      const list = Array.isArray(res.items) ? res.items : [];
      setItems(list);
      dispatch(updateCommentCount({ contentType: 'COLLECTION_MEDIA', contentId: mediaId, commentCount: list.length }));
      list.forEach((c) => joinComment(c.id));
      setCursor(res.endCursor);
      setHasNext(res.hasNextPage);
    } catch {
      if (generation === requestGeneration.current) setInitialFailed(true);
    } finally {
      if (generation === requestGeneration.current) setBusy(false);
    }
  };

  const loadMore = async () => {
    if (busy || !hasNext) return;
    const generation = requestGeneration.current;
    setBusy(true);
    setPageFailed(false);
    try {
      const res = await fetchUnifiedCollectionCommentsQuery(queryClient, collectionId, {
        cursor,
        limit: 20,
      });
      if (generation !== requestGeneration.current) return;
      const more = Array.isArray(res.items) ? res.items : [];
      const next = mergeAndSort(items ?? [], more);
      setItems(next);
      dispatch(updateCommentCount({ contentType: 'COLLECTION_MEDIA', contentId: mediaId, commentCount: next.length }));
      more.forEach((c) => joinComment(c.id));
      setCursor(res.endCursor);
      setHasNext(res.hasNextPage);
    } catch {
      if (generation === requestGeneration.current) setPageFailed(true);
    } finally {
      if (generation === requestGeneration.current) setBusy(false);
    }
  };

  React.useEffect(() => {
    requestGeneration.current += 1;
    setItems([]); setCursor(null); setHasNext(false);
    setWindowIndex(0); setPageFailed(false); setInitialFailed(false); windowPositions.current = {};
    void loadInitial();
    joinCollectionMedia(mediaId);
    joinCollection(collectionId);

    const applyEvent = (p: any) => {
      if (!p?.commentId) return;
      invalidateCommentListQueries(queryClient, p.targetType, p.targetId);
      invalidateUnifiedCollectionCommentsQuery(queryClient, collectionId);

      const isDelete = !p.comment && (p.deleted || p.event === 'comment.deleted');
      if (isDelete) {
        setItems((prev) => {
          const next = prev.filter((c) => c.id !== p.commentId);
          if (next.length !== prev.length) {
            onCommentRemoved?.();
            dispatch(updateCommentCount({ contentType: 'COLLECTION_MEDIA', contentId: mediaId, commentCount: next.length }));
          }
          return next;
        });
        return;
      }

      if (!p.comment) return;
      setItems((prev) => {
        if (prev.some((c) => c.id === p.commentId)) return prev;
        if (p.comment.parentId) {
          const parentId = p.comment.parentId as string;
          return prev.map((c) =>
            c.id === parentId
              ? { ...c, replyCount: (c.replyCount ?? 0) + 1, children: c.children && c.children.length > 0 ? [p.comment, ...c.children] : c.children }
              : c,
          );
        }
        const next = [p.comment, ...prev];
        onCommentAdded?.();
        joinComment(p.commentId);
        dispatch(updateCommentCount({ contentType: 'COLLECTION_MEDIA', contentId: mediaId, commentCount: next.length }));
        return next;
      });
    };

    const unsubMedia = onComment(`COLLECTION_MEDIA:${mediaId}`, applyEvent);
    const unsubCollection = onComment(`COLLECTION:${collectionId}`, applyEvent);
    return () => { requestGeneration.current += 1; unsubMedia(); unsubCollection(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaId, collectionId]);

  React.useEffect(() => {
    if (!highlightCommentId || !items.length) return;
    const node = commentNodeRefs.current[highlightCommentId];
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    node.classList.add('ring-2', 'ring-fuchsia-400');
    const timer = window.setTimeout(
      () => node.classList.remove('ring-2', 'ring-fuchsia-400'),
      2200,
    );
    return () => window.clearTimeout(timer);
  }, [highlightCommentId, items]);

  React.useEffect(() => {
    if (!degraded) return;
    const id = setInterval(() => {
      void loadInitial(true);
    }, 20000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [degraded, mediaId, collectionId]);

  const submit = async () => {
    const actor = captureQueueActor();
    if (!isAuth || !actor || actor.ownerId.split(':')[0] !== viewerId) { toast.info('Please sign in to comment.'); return; }
    const content = text.trim();
    if (!content || content.length > 500) { toast.error('Comment must be 1-500 characters.'); return; }
    setBusy(true);
    try {
      if (!navigator.onLine) {
        const optimistic = OfflineComments.enqueue('COLLECTION_MEDIA', mediaId, content);
        setText('');
        setPostedOk(true);
        setTimeout(() => setPostedOk(false), 1200);
        setItems((prev) => [optimistic, ...prev]);
        onCommentAdded?.();
      } else {
        const created = await CommentsApi.create('COLLECTION_MEDIA', mediaId, content, undefined, queueRequest(actor));
        if (!isQueueActorCurrent(actor)) return;
        setText('');
        setPostedOk(true);
        setTimeout(() => setPostedOk(false), 1200);
        invalidateCommentListQueries(queryClient, 'COLLECTION_MEDIA', mediaId);
        invalidateUnifiedCollectionCommentsQuery(queryClient, collectionId);
        setItems((prev) => {
          const next = [created, ...prev];
          onCommentAdded?.();
          return next;
        });
      }
    } catch (e: any) {
      if (isQueueActorCurrent(actor)) toast.error(e?.response?.data?.message ?? 'Failed to post comment');
    } finally { setBusy(false); }
  };

  const loadReplies = async (parentId: string) => {
    try {
      const res = await fetchCommentRepliesQuery(queryClient, parentId, { limit: 20 });
      setItems((prev) => prev.map((c) => c.id === parentId ? { ...c, children: res.items } : c));
    } catch {}
  };

  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const toggleReplies = async (parentId: string, replyCount: number) => {
    setExpanded((e) => ({ ...e, [parentId]: !e[parentId] }));
    const parent = items.find((c) => c.id === parentId);
    if (parent && !parent.children && replyCount > 0) {
      await loadReplies(parentId);
    }
  };

  function onEmojiClick(emojiData: EmojiClickData) {
    setText((prev) => prev + emojiData.emoji);
    setShowEmojiPicker(false);
  }

  const lastWindow = Math.max(0, Math.ceil(items.length / windowSize) - 1);
  const activeWindow = Math.min(windowIndex,lastWindow);
  const visibleItems = boundedDesktopPaging ? items.slice(activeWindow * windowSize, (activeWindow + 1) * windowSize) : items;
  React.useLayoutEffect(() => {
    if (boundedDesktopPaging && commentScroller.current) commentScroller.current.scrollTop = windowPositions.current[activeWindow] ?? 0;
  }, [activeWindow,boundedDesktopPaging]);
  const goToWindow = (destination: number) => {
    if (commentScroller.current) windowPositions.current[activeWindow] = commentScroller.current.scrollTop;
    setWindowIndex(destination);
  };

  return (
    <div className={`flex h-full flex-col ${className ?? ''}`}>
      {boundedDesktopPaging && lastWindow > 0 ? <nav className="mb-1 flex shrink-0 items-center justify-between gap-1 text-xs text-theme-secondary" aria-label="Comment pages">
        <button type="button" disabled={activeWindow === 0} onClick={() => goToWindow(activeWindow - 1)}>Newer comments</button>
        <span aria-live="polite">{activeWindow * windowSize + 1}–{Math.min((activeWindow + 1) * windowSize, items.length)}</span>
        <button type="button" disabled={activeWindow === lastWindow} onClick={() => goToWindow(activeWindow + 1)}>Older comments</button>
      </nav> : null}
      {/* List — scrolls inline, no frame of its own; the modal supplies the surface. */}
      <div ref={commentScroller} className="min-h-0 flex-1 overflow-y-auto scrollbar-wiez overscroll-contain pr-1">
        <div className="space-y-1">
          {visibleItems.map((c) => (
            <div
              key={c.id}
              ref={(node) => { commentNodeRefs.current[c.id] = node; }}
              className="rounded-xl py-1.5 transition-shadow"
            >
              <CommentItem
                comment={c}
                onReply={loadReplies}
                currentUserId={currentUserId}
                contentOwnerId={contentOwnerId}
                enableReplyComposer
                onCreateReply={async (parentId, content) => {
                  const created = await CommentsApi.create(c.targetType, c.targetId, content, parentId);
                  invalidateCommentListQueries(queryClient, c.targetType, c.targetId);
                  invalidateUnifiedCollectionCommentsQuery(queryClient, collectionId);
                  setItems((prev) => prev.map((it) => it.id === parentId ? { ...it, children: [created, ...(it.children ?? [])], replyCount: (it.replyCount ?? 0) + 1 } : it));
                  setExpanded((e) => ({ ...e, [parentId]: true }));
                }}
              />
              {/* Replies toggler */}
              {c.replyCount > 0 && (
                <button
                  type="button"
                  className="ml-10 mt-1 text-[12px] text-purple-600 hover:text-purple-700 dark:text-purple-300"
                  onClick={() => void toggleReplies(c.id, c.replyCount)}
                >
                  {expanded[c.id] ? `Hide replies (${c.replyCount})` : `View replies (${c.replyCount})`}
                </button>
              )}
              {expanded[c.id] && c.children && c.children.length > 0 && (
                <div className="mt-0.5 space-y-1 pl-10">
                  {c.children.map((r) => (
                    <CommentItem
                      key={r.id}
                      comment={r}
                      onReply={loadReplies}
                      currentUserId={currentUserId}
                      contentOwnerId={contentOwnerId}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
          {initialFailed && !busy && (
            <div role="status" className="flex min-h-[110px] flex-col items-center justify-center gap-2 px-3 text-center">
              <p className="text-xs text-theme-secondary">Could not load comments.</p>
              <button type="button" className="text-xs font-semibold text-primary underline" onClick={() => void loadInitial(true)}>Retry comments</button>
            </div>
          )}
          {!items.length && !busy && !initialFailed && (
            <div className="flex min-h-[160px] flex-col items-center justify-center px-5 text-center">
              <div className="mb-2 inline-flex items-center justify-center opacity-85" aria-hidden="true">
                <AruIcon name="comments-chat" size={32} />
              </div>
              <div className="text-sm font-semibold text-slate-800 dark:text-white">No comments yet</div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">Start the conversation below.</div>
            </div>
          )}
        </div>
        {hasNext && (!boundedDesktopPaging || activeWindow === lastWindow) && (
          <div className="pt-2">
            {boundedDesktopPaging && pageFailed ? <p role="status" className="px-3 text-xs text-theme-secondary">Could not load older comments. Try again.</p> : null}
            <button
              type="button"
              className="w-full rounded-lg px-3 py-2 text-sm font-medium text-fuchsia-700 transition hover:bg-fuchsia-500/10 disabled:opacity-50 dark:text-fuchsia-300"
              onClick={() => void loadMore()}
              disabled={busy}
            >
              {busy ? 'Loading…' : 'Load more comments'}
            </button>
          </div>
        )}
      </div>

      {/* Composer pinned bottom – styled for visibility on light panel */}
      {showComposer && (
        <div className="mt-2 relative">
          <CommentInput
            value={text}
            onChange={setText}
            onSubmit={submit}
            disabled={busy}
            busy={busy}
            placeholder="Add a comment..."
            className=""
          />
          <button
            type="button"
            onClick={() => setShowEmojiPicker((p) => !p)}
            className="absolute right-12 top-1/2 -translate-y-1/2 p-1.5 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
          >
            <span aria-hidden="true" className="text-base">🙂</span>
          </button>
          {showEmojiPicker && (
            <div className="absolute bottom-full right-0 mb-2 z-50 scrollbar-hide">
              <NativeEmojiPicker
                onEmojiClick={onEmojiClick}
              />
            </div>
          )}
          {postedOk && (
            <div className="absolute -right-8 top-1/2 -translate-y-1/2 text-emerald-500">
              <span aria-hidden="true" className="text-base">✅</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const DesignCommentsPanel: React.FC<Props> = (props) => {
  const viewer = useSelector((state: RootState) => state.user.profile?.id ?? 'guest');
  return <DesignCommentsPanelForViewer key={viewer} {...props} />;
};
export default DesignCommentsPanel;
