import React from 'react';
import { useNavigate } from 'react-router-dom';

import { AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import { DropdownDivider, DropdownItem } from '@/components/ui/Dropdown';
import { useBrandCommerceAccess } from '@/hooks/useBrandCommerceAccess';
import { preloadSearchPage } from '@/lib/preloadSearch';

type StudioQuickMenuItemsProps = {
  onClose: () => void;
  onOpenStoreQr: () => void;
};

export const StudioQuickMenuItems: React.FC<StudioQuickMenuItemsProps> = ({ onClose, onOpenStoreQr }) => {
  const navigate = useNavigate();
  const commerce = useBrandCommerceAccess();

  const open = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div className="xl:hidden">
      {commerce.data?.canUpgrade ? (
        <DropdownItem leftIcon="⚡" onClick={() => open('/settings/subscriptions')}>
          Upgrade
        </DropdownItem>
      ) : null}
      <DropdownItem
        leftIcon={<AruIconGlyph def={searchIconDef} size={18} />}
        onPointerEnter={preloadSearchPage}
        onFocus={preloadSearchPage}
        onClick={() => open('/search')}
      >
        Search
      </DropdownItem>
      <DropdownItem
        leftIcon="🪪"
        onClick={() => {
          onClose();
          onOpenStoreQr();
        }}
      >
        Store QR code
      </DropdownItem>
      <DropdownDivider />
    </div>
  );
};

export default StudioQuickMenuItems;
