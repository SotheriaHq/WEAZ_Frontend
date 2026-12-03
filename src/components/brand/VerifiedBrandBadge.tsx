import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AruIcon } from '@/components/icons/AruIcon';

interface Props {
  /** Destination for the verification explanation page, or null for non-interactive render. */
  linkTo?: string | null;
  /** Accessible label and tooltip. */
  label?: string;
  /** Edge length in px. Enforced at >= 20px so seal detail stays legible. */
  size?: number;
  /** Active/positive visual emphasis. Default true for public verified seals. */
  active?: boolean;
  className?: string;
}

/** Minimum edge length keeping seal needle detail legible across screens. */
export const MIN_LEGIBLE_SEAL_SIZE = 20;

export const VerifiedBrandBadge: React.FC<Props> = ({
  linkTo = '/help/verified-badge',
  label = 'Verified brand',
  size = 20,
  active = true,
  className = '',
}) => {
  const location = useLocation();
  const renderedSize = Math.max(MIN_LEGIBLE_SEAL_SIZE, size);

  if (linkTo === null) {
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className={`inline-flex flex-shrink-0 items-center justify-center align-middle ${className}`.trim()}
      >
        <AruIcon name="verification-seal" size={renderedSize} active={active} />
      </span>
    );
  }

  const returnTo = `${location.pathname}${location.search}${location.hash}` || '/studio/store';

  return (
    <Link
      to={linkTo}
      state={{ from: returnTo }}
      title={label}
      aria-label={label}
      className={`inline-flex flex-shrink-0 items-center justify-center align-middle transition-transform hover:scale-105 ${className}`.trim()}
    >
      <AruIcon name="verification-seal" size={renderedSize} active={active} />
    </Link>
  );
};

export default VerifiedBrandBadge;
