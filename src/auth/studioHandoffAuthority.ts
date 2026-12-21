let handoffsInFlight = 0;

const urlCarriesHandoffCode = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).has('handoffCode');
  } catch {
    return false;
  }
};

export const beginStudioHandoff = (): void => {
  handoffsInFlight += 1;
};

export const endStudioHandoff = (): void => {
  handoffsInFlight = Math.max(0, handoffsInFlight - 1);
};

export const isStudioHandoffInFlight = (): boolean =>
  handoffsInFlight > 0 || urlCarriesHandoffCode();
