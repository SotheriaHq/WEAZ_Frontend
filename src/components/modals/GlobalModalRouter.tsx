import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';

import type { RootState } from '@/store';
import { setUser } from '@/features/userSlice';
import { brandApi } from '@/api/BrandApi';
import type { BrandProfileDto } from '@/types/profile';
import { invalidateStoreSetupStatusCache } from '@/hooks/useStoreSetupStatus';
import { fetchBrandProfileQuery } from '@/query/queries';
import { queryKeys } from '@/query/queryKeys';
import { getActiveBrandId, hasActiveBrandMembership } from '@/lib/brandAccess';
import { toInternalPath } from '@/utils/internalPath';

const EditProfileModal = lazy(() => import('@/components/profile/EditProfileModal'));

const BRAND_SETUP_DISMISS_KEY = 'wiez.brandProfileSetup.dismissedUntil';

function clearModalSearchParams(searchParams: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  next.delete('modal');
  next.delete('modalOrigin');
  next.delete('next');
  return next;
}

function sanitizeNextPath(raw: string): string | null {
  const path = toInternalPath(raw);
  if (!path) return null;

  const [pathAndQuery, hash = ''] = path.split('#', 2);
  const [pathname, query = ''] = pathAndQuery.split('?', 2);
  const params = new URLSearchParams(query);
  params.delete('modal');
  params.delete('modalOrigin');
  params.delete('next');
  const nextQuery = params.toString();
  const nextHash = hash ? `#${hash}` : '';

  return `${pathname}${nextQuery ? `?${nextQuery}` : ''}${nextHash}`;
}

export const GlobalModalRouter: React.FC = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useSelector((state: RootState) => state.user.profile);
  const { loading, restoring } = useAuth();
  const authPending = loading || restoring;
  const [searchParams, setSearchParams] = useSearchParams();
  const modal = searchParams.get('modal');
  const modalOrigin = searchParams.get('modalOrigin');
  const nextPath = useMemo(
    () => sanitizeNextPath(searchParams.get('next')?.trim() ?? ''),
    [searchParams],
  );

  const [suppressCarriedInPromptModal, setSuppressCarriedInPromptModal] = useState(
    () =>
      searchParams.get('modal') === 'brand-setup' &&
      searchParams.get('modalOrigin') === 'prompt',
  );

  const isBrandSetupOpen = modal === 'brand-setup' && !suppressCarriedInPromptModal && !authPending;
  const showSkip = modalOrigin === 'prompt';

  const activeBrandId = user && hasActiveBrandMembership(user) ? (getActiveBrandId(user) ?? user.id) : null;
  const scope = user?.id && activeBrandId ? JSON.stringify([user.id, activeBrandId]) : null;
  const [profileState, setProfileState] = useState<{ scope: string; data: BrandProfileDto } | null>(() => {
    if (!scope || !activeBrandId) return null;
    const cached = queryClient.getQueryData<BrandProfileDto>(queryKeys.brand.profile(activeBrandId));
    return cached ? { scope, data: cached } : null;
  });
  const brandProfile = scope && profileState?.scope === scope ? profileState.data : null;

  const clearCurrentModalParams = useCallback(() => {
    setSearchParams((prev) => clearModalSearchParams(prev), { replace: true });
  }, [setSearchParams]);

  useEffect(() => {
    if (!suppressCarriedInPromptModal) return;
    if (modal === 'brand-setup' && modalOrigin === 'prompt') {
      setSearchParams(prev => clearModalSearchParams(prev), { replace: true });
    } else {
      // Initial carried prompt cleanup is one-shot. A subsequent explicit
      // setup click must stay open in the same recovered document.
      setSuppressCarriedInPromptModal(false);
    }
  }, [modal, modalOrigin, suppressCarriedInPromptModal, setSearchParams]);

  useEffect(() => {
    if (!isBrandSetupOpen) return;
    if (!scope || !user || !hasActiveBrandMembership(user)) return;

    const brandId = getActiveBrandId(user) ?? user.id;
    let cancelled = false;
    brandApi
      .getBrandProfile(brandId)
      .then((profile) => {
        if (!cancelled && profile) {
          queryClient.setQueryData(queryKeys.brand.profile(brandId), profile);
          setProfileState(current => {
            if (current?.scope === scope && JSON.stringify(current.data) === JSON.stringify(profile)) return current;
            return { scope, data: profile };
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProfileState(current => current?.scope === scope ? current : null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isBrandSetupOpen, user, queryClient, scope]);

  useEffect(() => {
    if (!isBrandSetupOpen) {
      setProfileState(null);
    }
  }, [isBrandSetupOpen]);

  useEffect(() => {
    if (!modal || authPending) return;
    if (modal === 'brand-setup' && hasActiveBrandMembership(user)) return;
    clearCurrentModalParams();
  }, [authPending, clearCurrentModalParams, modal, user]);

  const closeModal = useCallback((opts?: { dismissPrompt?: boolean }) => {
    if (opts?.dismissPrompt && showSkip) {
      const until = Date.now() + 7 * 24 * 60 * 60 * 1000;
      localStorage.setItem(BRAND_SETUP_DISMISS_KEY, String(until));
    }
    clearCurrentModalParams();
  }, [clearCurrentModalParams, showSkip]);

  if (!modal || suppressCarriedInPromptModal || authPending) return null;

  if (modal === 'brand-setup') {
    if (!user || !hasActiveBrandMembership(user)) {
      return null;
    }

    return (
      <Suspense fallback={<div role="status" className="fixed inset-x-4 bottom-6 z-50 rounded-2xl bg-[color:var(--surface-primary)] p-4 text-theme shadow-lg">Loading profile…</div>}>
      <EditProfileModal
        isOpen={true}
        user={user}
        brandProfile={brandProfile}
        showSkip={showSkip}
        onSkip={() => closeModal({ dismissPrompt: true })}
        onClose={() => closeModal({ dismissPrompt: true })}
        onSaved={async (updatedUser) => {
          dispatch(setUser(updatedUser));
          invalidateStoreSetupStatusCache();
          localStorage.removeItem(BRAND_SETUP_DISMISS_KEY);
          try {
            await fetchBrandProfileQuery(
              queryClient,
              getActiveBrandId(updatedUser) ?? updatedUser.id,
              { forceRefresh: true },
            );
          } catch {
            // Non-fatal — the modal must still close after a successful save.
          }
          closeModal();
          if (nextPath) {
            navigate(nextPath, { replace: true });
            return;
          }
        }}
      />
      </Suspense>
    );
  }

  return null;
};
