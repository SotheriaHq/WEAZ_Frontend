import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  getActiveBrandMembership,
} from '@/lib/brandAccess';

import { useQueryClient } from '@tanstack/react-query';
import { switchStudioWorkspace } from '@/auth/studioWorkspaceSwitch';

const roleLabel = (role: string) => role.replace(/_/g, ' ').toLowerCase();

export default function BrandSwitcher() {
  const user = useSelector((state: RootState) => state.user.profile);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(false);
  const client = useQueryClient();
  const activeMemberships = useMemo(
    () =>
      (user?.brandMemberships ?? []).filter(
        (membership) => membership.status === 'ACTIVE',
      ),
    [user?.brandMemberships],
  );
  const selected =
    getActiveBrandMembership(user) ?? activeMemberships[0] ?? null;

  if (activeMemberships.length <= 1 || !selected) {
    return null;
  }

  const handleSelect = async (brandId: string) => {
    if (switching) return;
    if (brandId === selected.brandId) { setOpen(false); return; }
    setSwitching(true); setSwitchError(false);
    const result = await switchStudioWorkspace(user, brandId, client);
    if (result === 'unavailable') { setSwitchError(true); setSwitching(false); }
    else setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex max-w-[240px] items-center gap-2 rounded-lg border border-[color:var(--border-primary)] bg-[color:var(--surface-secondary)] px-3 py-2 text-left text-sm text-[color:var(--text-primary)] shadow-sm transition hover:bg-[color:var(--surface-tertiary)]"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={switching}
      >
        <span className="min-w-0 flex-1">
          <span className="block [overflow-wrap:anywhere] font-semibold">{selected.brandName || 'Brand workspace'}</span>
          <span className="block [overflow-wrap:anywhere] text-xs capitalize text-[color:var(--text-secondary)]">
            {roleLabel(selected.role)}
          </span>
        </span>
        <span aria-hidden="true" className="text-xs text-[color:var(--text-secondary)]">
          v
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-[min(18rem,calc(100vw-1rem))] overflow-hidden rounded-lg border border-[color:var(--border-primary)] bg-[color:var(--surface-primary)] shadow-xl"
        >
          {activeMemberships.map((membership) => {
            const isSelected = membership.brandId === selected.brandId;
            return (
              <button
                key={membership.brandId}
                type="button"
                role="menuitem"
                disabled={switching}
                onClick={() => void handleSelect(membership.brandId)}
                className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left text-sm transition hover:bg-[color:var(--surface-secondary)]"
              >
                <span className="min-w-0">
                  <span className="block [overflow-wrap:anywhere] font-semibold text-[color:var(--text-primary)]">
                    {membership.brandName || 'Brand workspace'}
                  </span>
                  <span className="block text-xs capitalize text-[color:var(--text-secondary)]">
                    {roleLabel(membership.role)}
                  </span>
                </span>
                {isSelected ? (
                  <span className="text-xs font-semibold text-[color:var(--accent-primary)]">
                    Active
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      {switchError ? <p role="alert" className="max-w-64 break-words p-2 text-xs text-theme-secondary">The server could not confirm this workspace. Your current store is unchanged.</p> : null}
    </div>
  );
}
