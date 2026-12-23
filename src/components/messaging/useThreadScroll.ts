import { useCallback, useLayoutEffect, useRef } from 'react';

const BOTTOM_ZONE_PX = 72;
const bottomGap = (node: HTMLElement) => node.scrollHeight - node.clientHeight - node.scrollTop;
const rows = (node: HTMLElement) => node.querySelectorAll<HTMLElement>('[data-chat-message-id]');
const rowOffset = (node: HTMLElement, row: HTMLElement) =>
  row.getBoundingClientRect().top - node.getBoundingClientRect().top;

type Snapshot = { anchor?: HTMLElement; offset: number; follow: boolean };

export function useThreadScroll(threadId: string | null, messageIds: readonly string[], highlightedId: string | null, highlightMs: number) {
  const ref = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const position = useRef({ threadId, mounted: false, follow: true, highlightedId: null as string | null });
  const pending = useRef<Snapshot | null>(null);
  const ownSend = useRef(false);
  const highlightCleanup = useRef<(() => void) | null>(null);

  const snapshot = useCallback(() => {
    const node = ref.current;
    if (!node || !position.current.mounted) return;
    const follow = bottomGap(node) <= BOTTOM_ZONE_PX;
    const anchor = follow ? undefined : Array.from(rows(node)).find((row) => row.getBoundingClientRect().bottom > node.getBoundingClientRect().top);
    pending.current = { anchor, offset: anchor ? rowOffset(node, anchor) : 0, follow };
  }, []);

  const prepareUpdate = useCallback((sentByMe = false) => {
    if (sentByMe) ownSend.current = true;
    if (!pending.current) snapshot();
  }, [snapshot]);

  const onScroll = useCallback(() => {
    if (ref.current) position.current.follow = bottomGap(ref.current) <= BOTTOM_ZONE_PX;
    if (pending.current) snapshot();
  }, [snapshot]);

  useLayoutEffect(() => {
    const node = ref.current;
    const state = position.current;
    if (state.threadId !== threadId) {
      state.threadId = threadId;
      state.mounted = false;
      state.follow = true;
      state.highlightedId = null;
      ownSend.current = false;
      pending.current = null;
      highlightCleanup.current?.();
    }
    if (!highlightedId) state.highlightedId = null;
    if (!node || !threadId || messageIds.length === 0) return;

    const target = highlightedId && state.highlightedId !== highlightedId
      ? Array.from(rows(node)).find((row) => row.dataset.chatMessageId === highlightedId)
      : undefined;
    const saved = pending.current;
    pending.current = null;
    if (target && highlightedId) {
      node.scrollTop += rowOffset(node, target) - (node.clientHeight - target.offsetHeight) / 2;
      state.highlightedId = highlightedId;
      highlightCleanup.current?.();
      target.classList.add('wiez-message-jump');
      const timeout = window.setTimeout(() => target.classList.remove('wiez-message-jump'), highlightMs);
      highlightCleanup.current = () => {
        window.clearTimeout(timeout);
        target.classList.remove('wiez-message-jump');
      };
    } else if (!state.mounted || ownSend.current || saved?.follow) {
      node.scrollTop = node.scrollHeight;
    } else if (saved?.anchor && node.contains(saved.anchor)) {
      node.scrollTop += rowOffset(node, saved.anchor) - saved.offset;
    }
    ownSend.current = false;
    state.mounted = true;
    state.follow = !target && bottomGap(node) <= BOTTOM_ZONE_PX;
  }, [threadId, messageIds, highlightedId, highlightMs]);

  useLayoutEffect(() => {
    const node = ref.current;
    const content = contentRef.current;
    if (!node || !content || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (position.current.mounted && position.current.follow) node.scrollTop = node.scrollHeight;
    });
    observer.observe(node);
    observer.observe(content);
    return () => observer.disconnect();
  }, [threadId]);

  useLayoutEffect(() => () => highlightCleanup.current?.(), []);

  return { ref, contentRef, prepareUpdate, onScroll };
}

export function readThreadViewport(view: Pick<Window, 'innerHeight' | 'visualViewport'>, top: number) {
  const visual = view.visualViewport;
  const visualTop = visual?.offsetTop ?? 0;
  const threadTop = Math.max(top, visualTop);
  return { top: threadTop, height: Math.max(0, (visual ? visualTop + visual.height : view.innerHeight) - threadTop) };
}
