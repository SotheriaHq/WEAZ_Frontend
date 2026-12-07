import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AruIcon } from '@/components/icons/AruIcon';

interface Props {
  linkTo?: string | null;
  label?: string;
  size?: number;
  active?: boolean;
  className?: string;
}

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
