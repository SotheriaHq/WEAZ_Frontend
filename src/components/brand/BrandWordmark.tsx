import React from 'react';

import AruMark from '@/brand/AruMark';
import AruWordmark from '@/brand/AruWordmark';
import { PRODUCT_NAME } from '@/brand/identity';


type BrandWordmarkProps = {
  className?: string;
  logoSize?: number;
  logoClassName?: string;
  showName?: boolean;
};

const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  className = '',
  logoSize = 28,
  logoClassName = '',
  showName = true,
}) => (
  <span className={`inline-flex items-center ${className}`.trim()}>
    {showName ? (
      <AruWordmark height={logoSize} className={logoClassName} />
    ) : (
      <AruMark height={logoSize} className={logoClassName} title={PRODUCT_NAME} />
    )}
  </span>
);

export default BrandWordmark;
