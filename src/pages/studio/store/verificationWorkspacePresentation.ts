export function getVisitAppointmentState(data: object | null, loading: boolean, error: boolean) {
  if (data) return 'ready';
  if (error) return 'error';
  if (loading) return 'loading';
  return 'empty';
}

export function getBrandBadgeDisplay(status?: string, visibility?: boolean) {
  const approved = status === 'APPROVED';
  const visible = approved && visibility === true;
  return {
    approved, visible,
    label: visible ? 'Verified Badge Visible' : approved ? 'Verified Badge Hidden' : 'Verification Incomplete',
    body: visible ? 'Your badge is visible on eligible public ARU surfaces.'
      : approved ? 'Your brand is verified, but the badge is not currently visible. Badge visibility also requires an open store and an active owner account.'
      : 'Complete verification to earn your official ARU verification badge.',
  };
}
