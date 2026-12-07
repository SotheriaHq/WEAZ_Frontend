
export const RUNWAY_FILL_MAX_ASPECT = 0.72;

export const RUNWAY_SAFE_COVER_CROP_TOLERANCE = 0.12;

export const RUNWAY_MAX_FILL_CROP = 0.45;

const isPositiveFinite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

export function getCoverCropFraction(imageAspect: number, viewportAspect: number): number {
  if (!isPositiveFinite(imageAspect) || !isPositiveFinite(viewportAspect)) return 1;
  return imageAspect >= viewportAspect
    ? 1 - viewportAspect / imageAspect
    : 1 - imageAspect / viewportAspect;
}

export function shouldRunwayMediaFill(aspect: number | null | undefined): boolean {
  return isPositiveFinite(aspect) && aspect < RUNWAY_FILL_MAX_ASPECT;
}

export type RunwayMediaFit = {
  fit: 'cover' | 'contain';
  objectClass: 'object-cover' | 'object-contain';
};

const FILL: RunwayMediaFit = { fit: 'cover', objectClass: 'object-cover' };
const PAD: RunwayMediaFit = { fit: 'contain', objectClass: 'object-contain' };

export function resolveRunwayMediaFit(
  aspect: number | null | undefined,
  viewportAspect?: number | null,
): RunwayMediaFit {
  if (!isPositiveFinite(aspect)) return PAD;

  const fillsByShape = shouldRunwayMediaFill(aspect);
  if (!isPositiveFinite(viewportAspect)) return fillsByShape ? FILL : PAD;

  const crop = getCoverCropFraction(aspect, viewportAspect);
  const fills =
    crop <= RUNWAY_SAFE_COVER_CROP_TOLERANCE || (fillsByShape && crop <= RUNWAY_MAX_FILL_CROP);
  return fills ? FILL : PAD;
}
