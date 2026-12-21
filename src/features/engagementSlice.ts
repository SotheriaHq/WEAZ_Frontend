import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

type Key = string; // `${contentType}:${contentId}`

interface RunwayThreadSnapshot {
  threadedByMe: boolean;
  threadCount: number;
  locallyUpdated: boolean;
}

interface ItemState {
  threadedByMe: boolean;
  threadCount: number;
  commentCount: number;
  collabCount: number;
  runwayThreads?: Record<string, RunwayThreadSnapshot>;
}

interface EngagementState { items: Record<Key, ItemState>; }

const initialState: EngagementState = { items: {} };

function key(t: string, id: string) { return `${t}:${id}`; }

function ensureItem(state: EngagementState, k: Key): ItemState {
  if (!state.items[k]) {
    state.items[k] = { threadedByMe: false, threadCount: 0, commentCount: 0, collabCount: 0 };
  }
  return state.items[k];
}

export const engagementSlice = createSlice({
  name: 'engagement',
  initialState,
  reducers: {
    setEngagementState: (state, action: PayloadAction<{
      contentType: string;
      contentId: string;
      threadedByMe?: boolean;
      threadCount?: number;
      commentCount?: number;
      collabCount?: number;
    }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      if (action.payload.threadedByMe !== undefined) item.threadedByMe = action.payload.threadedByMe;
      if (action.payload.threadCount !== undefined) item.threadCount = action.payload.threadCount;
      if (action.payload.commentCount !== undefined) item.commentCount = action.payload.commentCount;
      if (action.payload.collabCount !== undefined) item.collabCount = action.payload.collabCount;
    },

    setThreadState: (state, action: PayloadAction<{ contentType: string; contentId: string; threadedByMe: boolean; threadCount: number }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.threadedByMe = action.payload.threadedByMe;
      item.threadCount = action.payload.threadCount;
    },

    syncRunwayThread: (state, action: PayloadAction<{
      contentType: string;
      contentId: string;
      viewerScope: string;
      threadedByMe: boolean;
      threadCount: number;
      source: 'feed' | 'mutation' | 'realtime';
    }>) => {
      const { contentType, contentId, viewerScope, threadedByMe, threadCount, source } = action.payload;
      const item = ensureItem(state, key(contentType, contentId));
      const byViewer = (item.runwayThreads ??= {});
      const previous = byViewer[viewerScope];

      // A returning card may still have the pre-toggle feed snapshot. Prefer
      // the viewer's reconciled interaction over those props; live counts
      // can still advance, without changing whether this viewer threaded it.
      if (source === 'feed' && previous?.locallyUpdated) return;
      byViewer[viewerScope] = {
        threadedByMe: source === 'realtime' && previous ? previous.threadedByMe : threadedByMe,
        threadCount,
        locallyUpdated: source === 'mutation' || Boolean(previous?.locallyUpdated),
      };
    },

    optimisticToggle: (state, action: PayloadAction<{ contentType: string; contentId: string; nextThreaded: boolean }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      const delta = action.payload.nextThreaded ? 1 : -1;
      item.threadedByMe = action.payload.nextThreaded;
      item.threadCount = Math.max(0, item.threadCount + delta);
    },

    reconcile: (state, action: PayloadAction<{ contentType: string; contentId: string; threadedByMe?: boolean; threadCount?: number }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);

      if (typeof action.payload.threadedByMe === 'boolean') {
        item.threadedByMe = action.payload.threadedByMe;
      }

      if (typeof action.payload.threadCount === 'number') {
        item.threadCount = action.payload.threadCount;
      }
    },

    wsApplied: (state, action: PayloadAction<{ contentType: string; contentId: string; threadCount: number }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.threadCount = Number(action.payload.threadCount) || 0;
    },

    adjustAggregatedCollectionThreads: (state, action: PayloadAction<{ collectionId: string; delta: number }>) => {
      const k = key('COLLECTION', action.payload.collectionId);
      const item = ensureItem(state, k);
      item.threadCount = Math.max(0, item.threadCount + action.payload.delta);
    },

    updateCommentCount: (state, action: PayloadAction<{ contentType: string; contentId: string; commentCount: number }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.commentCount = action.payload.commentCount;
    },

    incrementCommentCount: (state, action: PayloadAction<{ contentType: string; contentId: string }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.commentCount += 1;
    },

    decrementCommentCount: (state, action: PayloadAction<{ contentType: string; contentId: string }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.commentCount = Math.max(0, item.commentCount - 1);
    },

    updateCollabCount: (state, action: PayloadAction<{ contentType: string; contentId: string; collabCount: number }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.collabCount = action.payload.collabCount;
    },

    incrementCollabCount: (state, action: PayloadAction<{ contentType: string; contentId: string }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.collabCount += 1;
    },

    decrementCollabCount: (state, action: PayloadAction<{ contentType: string; contentId: string }>) => {
      const k = key(action.payload.contentType, action.payload.contentId);
      const item = ensureItem(state, k);
      item.collabCount = Math.max(0, item.collabCount - 1);
    },
  },
});

export const {
  setEngagementState,
  setThreadState,
  syncRunwayThread,
  optimisticToggle,
  reconcile,
  wsApplied,
  adjustAggregatedCollectionThreads,
  updateCommentCount,
  incrementCommentCount,
  decrementCommentCount,
  updateCollabCount,
  incrementCollabCount,
  decrementCollabCount,
} = engagementSlice.actions;

export const selectEngagementItem = (state: { engagement: EngagementState }, contentType: string, contentId: string): ItemState => {
  const k = key(contentType, contentId);
  return state.engagement.items[k] ?? { threadedByMe: false, threadCount: 0, commentCount: 0, collabCount: 0 };
};

export const selectThreadState = (state: { engagement: EngagementState }, contentType: string, contentId: string) => {
  const item = selectEngagementItem(state, contentType, contentId);
  return { threadedByMe: item.threadedByMe, threadCount: item.threadCount };
};

export const selectCommentCount = (state: { engagement: EngagementState }, contentType: string, contentId: string): number => {
  return selectEngagementItem(state, contentType, contentId).commentCount;
};

export const selectCollabCount = (state: { engagement: EngagementState }, contentType: string, contentId: string): number => {
  return selectEngagementItem(state, contentType, contentId).collabCount;
};

export default engagementSlice.reducer;

