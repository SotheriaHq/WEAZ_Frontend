let deferredIdentity: string | null = null;

export function deferDashboardReadPrompt(identity: string) {
  deferredIdentity = identity;
}

export function dashboardReadPromptDeferred(identity: string) {
  return identity === deferredIdentity;
}

export function clearDashboardReadPromptDeferral(identity: string) {
  if (identity === deferredIdentity) deferredIdentity = null;
}
