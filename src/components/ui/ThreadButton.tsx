import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  optimisticToggle,
  reconcile,
  setThreadState,
  syncRunwayThread,
  wsApplied,
  adjustAggregatedCollectionThreads,
} from '@/features/engagementSlice';
import { ReactionsApi } from '@/api/ReactionsApi';
import { useRealtime } from '@/realtime';
import ThreadListModal from '@/components/engagement/ThreadListModal';
import { captureQueueActor, isQueueActorCurrent, queueRequest } from '@/lib/offlineActorQueue';
import { OfflineThreads } from '@/lib/offlineThreads';
import { toast } from 'sonner';
import ThreadActivityIndicator, { type ThreadActivityIndicatorState } from './ThreadActivityIndicator';
import { useThreadedStatusQuery } from '@/query/queries';

import { formatCompactCount } from '@/utils/compactCount';

import './ThreadButton.css';

type ContentType = 'COLLECTION' | 'COLLECTION_MEDIA';

type ThreadVisualState =
  | 'idle_unthreaded'
  | 'idle_threaded'
  | 'animating_add'
  | 'animating_remove'
  | 'pending_server_ack'
  | 'revert_error';

type Props = {
  contentType: ContentType;
  contentId: string;
  initialCount?: number;
  initialThreaded?: boolean;
  className?: string;
  size?: number;
  ownerId?: string;
  parentCollectionId?: string;
  variant?: 'standard' | 'runway' | 'catalog';
};

const ThreadButton: React.FC<Props> = ({
  contentType,
  contentId,
  initialCount = 0,
  initialThreaded,
  className,
  size = 20,
  ownerId,
  parentCollectionId,
  variant = 'standard',
}) => {
  const isRunway = variant === 'runway';
  const isCatalog = variant === 'catalog';
  const scopedThread = isRunway || isCatalog;
  const dispatch = useDispatch();
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const me = useSelector((s: RootState) => s.user.profile?.id);
  const realtime = useRealtime();
  const viewerScope = isAuth && me ? `user:${me}` : 'guest';

  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [initializing, setInitializing] = React.useState(!isRunway || (initialThreaded === undefined && isAuth));
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);
  const [activityState, setActivityState] = React.useState<ThreadActivityIndicatorState>('idle');
  const [visualState, setVisualState] = React.useState<ThreadVisualState>(
    initialThreaded ? 'idle_threaded' : 'idle_unthreaded',
  );
  const [countAnimClass, setCountAnimClass] = React.useState('');
  const [revertNudge, setRevertNudge] = React.useState(false);

  const k = `${contentType}:${contentId}`;
  const stateItem = useSelector((s: RootState) => s.engagement.items?.[k]);

  const item = useMemo(() => {
    const scoped = stateItem?.runwayThreads?.[viewerScope];
    if (scopedThread && scoped) {
      return scoped;
    }
    if (!scopedThread && stateItem) {
      return {
        threadedByMe: stateItem.threadedByMe ?? !!initialThreaded,
        threadCount: stateItem.threadCount ?? initialCount,
      };
    }
    return { threadedByMe: (!scopedThread || isAuth) && !!initialThreaded, threadCount: initialCount };
  }, [stateItem, initialThreaded, initialCount, scopedThread, isAuth, viewerScope]);

  const recordRunwayThread = useCallback((
    threadedByMe: boolean,
    threadCount: number,
    source: 'feed' | 'mutation' | 'realtime',
  ) => {
    if (!scopedThread) return;
    dispatch(syncRunwayThread({ contentType, contentId, viewerScope, threadedByMe, threadCount, source }));
  }, [dispatch, contentType, contentId, viewerScope, scopedThread]);

  const shouldFetchInitialThreadState = initialThreaded === undefined && isAuth && Boolean(contentId);
  const threadStatusQuery = useThreadedStatusQuery(contentType, contentId, {
    enabled: shouldFetchInitialThreadState,
  });

  const currentThreadedRef = useRef(item.threadedByMe);
  const queuedDesiredRef = useRef<boolean | null>(null);
  const animationTimersRef = useRef<number[]>([]);

  const clearAnimationTimers = useCallback(() => {
    animationTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    animationTimersRef.current = [];
  }, []);

  const queueTimer = useCallback((timerId: number) => {
    animationTimersRef.current.push(timerId);
  }, []);

  const playThreadAnimation = useCallback(
    (nextThreaded: boolean) => {
      clearAnimationTimers();

      if (prefersReducedMotion) {
        setActivityState('reduced');
        if (!isRunway) setCountAnimClass('thread-count-reduced');
        setVisualState(nextThreaded ? 'animating_add' : 'animating_remove');

        queueTimer(
          window.setTimeout(() => {
            setCountAnimClass('');
            setActivityState('pending');
            setVisualState('pending_server_ack');
          }, 150),
        );
        return;
      }

      if (nextThreaded) {
        setActivityState('adding');
        setCountAnimClass('');
        setVisualState('animating_add');

        if (!isRunway) {
          queueTimer(window.setTimeout(() => setCountAnimClass('thread-count-up'), 520));
        }
        queueTimer(
          window.setTimeout(() => {
            setCountAnimClass('');
            setActivityState('pending');
            setVisualState('pending_server_ack');
          }, 680),
        );
        return;
      }

      setActivityState('removing');
      setCountAnimClass('');
      setVisualState('animating_remove');

      if (!isRunway) {
        queueTimer(window.setTimeout(() => setCountAnimClass('thread-count-down'), 80));
      }
      queueTimer(
        window.setTimeout(() => {
          setCountAnimClass('');
          setActivityState('pending');
          setVisualState('pending_server_ack');
        }, isRunway ? 320 : 260),
      );
    },
    [clearAnimationTimers, isRunway, prefersReducedMotion, queueTimer],
  );

  const triggerRevert = useCallback(() => {
    setVisualState('revert_error');
    setRevertNudge(true);
    setActivityState('revert');

    const nudgeTimer = window.setTimeout(() => {
      setRevertNudge(false);
      setActivityState('idle');
      setVisualState(currentThreadedRef.current ? 'idle_threaded' : 'idle_unthreaded');
    }, 180);

    queueTimer(nudgeTimer);
  }, [queueTimer]);

  useEffect(() => {
    currentThreadedRef.current = item.threadedByMe;
    if (!busy && visualState !== 'revert_error' && !visualState.startsWith('animating')) {
      setActivityState('idle');
      setVisualState(item.threadedByMe ? 'idle_threaded' : 'idle_unthreaded');
    }
  }, [busy, item.threadedByMe, visualState]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updatePreference = () => {
      setPrefersReducedMotion(Boolean(mediaQuery.matches));
    };

    updatePreference();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updatePreference);
      return () => {
        mediaQuery.removeEventListener('change', updatePreference);
      };
    }

    mediaQuery.addListener(updatePreference);
    return () => {
      mediaQuery.removeListener(updatePreference);
    };
  }, []);

  useEffect(() => {
    const { joinCollection, joinCollectionMedia, onThread } = realtime;
    if (contentType === 'COLLECTION') joinCollection(contentId);
    else if (contentType === 'COLLECTION_MEDIA') joinCollectionMedia(contentId);

    if (initialThreaded !== undefined) {
      recordRunwayThread(isAuth && initialThreaded, initialCount, 'feed');
      dispatch(
        setThreadState({
          contentType,
          contentId,
          threadedByMe: initialThreaded,
          threadCount: initialCount,
        }),
      );
      setInitializing(false);
    } else if (isAuth) {
      if (threadStatusQuery.data) {
        recordRunwayThread(!!threadStatusQuery.data.threaded, initialCount, 'feed');
        dispatch(
          setThreadState({
            contentType,
            contentId,
            threadedByMe: !!threadStatusQuery.data.threaded,
            threadCount: initialCount,
          }),
        );
        setInitializing(false);
      } else if (threadStatusQuery.error) {
        recordRunwayThread(false, initialCount, 'feed');
        dispatch(
          setThreadState({
            contentType,
            contentId,
            threadedByMe: false,
            threadCount: initialCount,
          }),
        );
        setInitializing(false);
      } else {
        setInitializing(threadStatusQuery.isLoading);
      }
    } else {
      recordRunwayThread(false, initialCount, 'feed');
      dispatch(
        setThreadState({
          contentType,
          contentId,
          threadedByMe: false,
          threadCount: initialCount,
        }),
      );
      setInitializing(false);
    }

    const unsub = onThread(contentType, contentId, (p: any) => {
      if (p.contentType === contentType && p.contentId === contentId) {
        dispatch(wsApplied({ contentType, contentId, threadCount: p.threadCount }));
        recordRunwayThread(currentThreadedRef.current, Number(p.threadCount) || 0, 'realtime');
        if (p.userId && me && ownerId && ownerId === me && p.userId !== me && p.threadCount > item.threadCount) {
          toast.info('Someone threaded your content!');
        }
      }
    });

    return () => {
      unsub();
      clearAnimationTimers();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    contentType,
    contentId,
    dispatch,
    isAuth,
    initialCount,
    initialThreaded,
    ownerId,
    recordRunwayThread,
    threadStatusQuery.data?.threaded,
    threadStatusQuery.error,
    threadStatusQuery.isLoading,
  ]);

  const runToggle = useCallback(
    async (desiredThreaded: boolean) => {
      if (initializing) return;

      if (!isAuth) {
        toast.info('Please sign in to thread items.');
        return;
      }

      if (busy) {
        queuedDesiredRef.current = desiredThreaded;
        return;
      }

      const actor = captureQueueActor();
      if (!actor || actor.ownerId.split(':')[0] !== me) return;
      const previousThreaded = currentThreadedRef.current;
      if (desiredThreaded === previousThreaded) {
        return;
      }

      const previousThreadCount = item.threadCount;

      setBusy(true);
      recordRunwayThread(desiredThreaded, Math.max(0, previousThreadCount + (desiredThreaded ? 1 : -1)), 'mutation');
      dispatch(
        optimisticToggle({
          contentType,
          contentId,
          nextThreaded: desiredThreaded,
        }),
      );

      if (contentType === 'COLLECTION_MEDIA' && parentCollectionId) {
        dispatch(
          adjustAggregatedCollectionThreads({
            collectionId: parentCollectionId,
            delta: desiredThreaded ? 1 : -1,
          }),
        );
      }

      playThreadAnimation(desiredThreaded);

      try {
        const res =
          contentType === 'COLLECTION'
            ? await ReactionsApi.toggleCollectionThread(contentId, queueRequest(actor))
            : await ReactionsApi.toggleCollectionMediaThread(contentId, queueRequest(actor));
        if (!isQueueActorCurrent(actor)) return;

        currentThreadedRef.current = res.threaded;
        recordRunwayThread(res.threaded, res.threads, 'mutation');
        dispatch(
          reconcile({
            contentType,
            contentId,
            threadCount: res.threads,
            threadedByMe: res.threaded,
          }),
        );

        if (contentType === 'COLLECTION_MEDIA' && parentCollectionId) {
          const delta = res.threads - previousThreadCount;
          const optimisticDelta = desiredThreaded ? 1 : -1;
          const correction = delta - optimisticDelta;
          if (correction !== 0) {
            dispatch(
              adjustAggregatedCollectionThreads({
                collectionId: parentCollectionId,
                delta: correction,
              }),
            );
          }
        }
      } catch {
        if (!isQueueActorCurrent(actor)) return;
        if (!navigator.onLine) {
          if (contentType === 'COLLECTION') {
            OfflineThreads.enqueueCollectionToggle(contentId);
          } else if (contentType === 'COLLECTION_MEDIA') {
            OfflineThreads.enqueueCollectionMediaToggle(contentId);
          }
        } else {
          recordRunwayThread(previousThreaded, previousThreadCount, 'mutation');
          dispatch(
            optimisticToggle({
              contentType,
              contentId,
              nextThreaded: previousThreaded,
            }),
          );

          if (contentType === 'COLLECTION_MEDIA' && parentCollectionId) {
            dispatch(
              adjustAggregatedCollectionThreads({
                collectionId: parentCollectionId,
                delta: desiredThreaded ? -1 : 1,
              }),
            );
          }

          triggerRevert();
          if (isCatalog) toast.error('Unable to update thread. Please try again.');
        }
      } finally {
        setBusy(false);

        const queuedDesired = queuedDesiredRef.current;
        queuedDesiredRef.current = null;

        const latestThreaded = currentThreadedRef.current;
        if (isQueueActorCurrent(actor) && typeof queuedDesired === 'boolean' && queuedDesired !== latestThreaded) {
          void runToggle(queuedDesired);
        }
      }
    },
    [
      busy,
      contentId,
      contentType,
      dispatch,
      initializing,
      isAuth,
      me,
      item.threadCount,
      parentCollectionId,
      playThreadAnimation,
      recordRunwayThread,
      triggerRevert,
      isCatalog,
    ],
  );

  const handleToggleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const desiredThreaded = !currentThreadedRef.current;
      if (busy) {
        queuedDesiredRef.current = desiredThreaded;
        return;
      }
      void runToggle(desiredThreaded);
    },
    [busy, runToggle],
  );

  const rootClassNames = ['thread-button-root', isRunway ? 'thread-button-root--runway' : '', isCatalog ? 'thread-button-root--catalog' : '', className ?? ''].filter(Boolean).join(' ');

  const buttonClassNames = [
    'thread-toggle-btn',
    busy ? 'thread-toggle-btn-pending' : '',
    revertNudge && !isRunway ? 'thread-toggle-btn-revert' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const countClassNames = ['thread-count-btn', isRunway ? '' : countAnimClass].filter(Boolean).join(' ');
  const threadCount = item.threadCount ?? 0;
  const threadCountWord = threadCount === 1 ? 'thread' : 'threads';

  return (
    <div className={rootClassNames}>
      <button
        type="button"
        onClick={handleToggleClick}
        disabled={initializing}
        aria-label={item.threadedByMe ? 'Unthread' : 'Thread'}
        aria-busy={busy}
        aria-pressed={scopedThread ? item.threadedByMe : undefined}
        data-threaded={item.threadedByMe ? 'true' : 'false'}
        data-thread-state={visualState}
        className={buttonClassNames}
      >
        <ThreadActivityIndicator
          active={item.threadedByMe}
          size={size}
          state={activityState}
          className={isRunway ? 'thread-activity-indicator--runway' : undefined}
        />
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        className={countClassNames}
        aria-label={`View ${threadCount} ${scopedThread ? threadCountWord : 'threads'}`}
      >
        {isRunway ? (
          <span className="thread-runway-count" aria-hidden="true">
            <span className="thread-runway-count__number">{threadCount}</span>
            {' '}
            <span className="thread-runway-count__word">{threadCountWord}</span>
          </span>
        ) : isCatalog ? `${formatCompactCount(threadCount)} ${threadCountWord}` : threadCount}
      </button>

      <ThreadListModal
        open={open}
        onClose={() => setOpen(false)}
        contentId={contentId}
        contentType={contentType}
      />
    </div>
  );
};

export default ThreadButton;
