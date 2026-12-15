import { useLayoutEffect } from 'react';

import { postStudioNativeEvent } from '@/utils/studioNativeBridge';

const SETTLE_MS = 60;
const MAX_HOLD_MS = 8_000;

let holds = 0;
let announced = false;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let deadlineTimer: ReturnType<typeof setTimeout> | null = null;

const clearTimers = () => {
  if (settleTimer) clearTimeout(settleTimer);
  if (deadlineTimer) clearTimeout(deadlineTimer);
  settleTimer = null;
  deadlineTimer = null;
};

const deliver = () => {
  clearTimers();
  if (!announced) return;
  announced = false;
  postStudioNativeEvent({ type: 'READY' });
};

const settle = () => {
  if (!announced || holds > 0) return;
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    settleTimer = null;
    if (holds === 0) deliver();
  }, SETTLE_MS);
};

export function announceStudioReady(): void {
  announced = true;
  if (!deadlineTimer) deadlineTimer = setTimeout(deliver, MAX_HOLD_MS);
  settle();
}

export function holdStudioReady(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    settle();
  };
}

export function useHoldStudioReady(): void {
  useLayoutEffect(() => holdStudioReady(), []);
}

export function resetStudioReadySignal(): void {
  clearTimers();
  holds = 0;
  announced = false;
}
