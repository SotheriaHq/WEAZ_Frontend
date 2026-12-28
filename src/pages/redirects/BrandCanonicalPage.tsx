import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { isAxiosError } from 'axios';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useAuth } from '@/context/AuthContext';
import { getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import type { RootState } from '@/store';
import { publicLinkApi } from '@/api/PublicLinkApi';
import { ProfileRouteProvider } from '@/context/ProfileRouteContext';
import { isRateLimited, TOO_MANY_REQUESTS_MESSAGE } from '@/utils/errorMessage';
import { ProfileLayout } from '@/components/catalog/ProfileLayout';
import { Layout } from '@/components/Layout';
import { usePageTitleOverride } from '@/components/seo/SeoHead';
import { PRODUCT_NAME } from '@/brand/identity';

type Resolution =
  | { key: string; ownerId: string; name?: string }
  | { key: string; error: 'not-found' | 'busy' | 'unavailable' };

const BrandCanonicalPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { loading, restoring, sessionUnconfirmed, retrySession } = useAuth();
  const viewer = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const ready = !loading && !restoring && !sessionUnconfirmed;
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [attempt, setAttempt] = useState(0);

  const key = JSON.stringify([slug, viewer, scope, attempt]);
  useEffect(() => {
    if (!ready || !slug) return;
    let active = true;
    setResolution(null);

    void publicLinkApi.resolveStorefrontBySlug(slug).then((store) => {
      if (!active) return;
      if (typeof store?.ownerId !== 'string' || !store.ownerId.trim()) {
        setResolution({ key, error: 'not-found' });
        return;
      }
      setResolution({ key, ownerId: store.ownerId, name: store.displayName?.trim() });
    }).catch((error: unknown) => {
      if (active) {
        setResolution({
          key,
          error: isRateLimited(error) ? 'busy' : isAxiosError(error) && error.response?.status === 404 ? 'not-found' : 'unavailable',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [slug, key, ready]);

  const resolved = ready && resolution?.key === key ? resolution : null;
  // The page already knows the brand, so its title doesn't wait for the search details to load.
  const brandName = resolved && 'ownerId' in resolved ? resolved.name : undefined;
  usePageTitleOverride(brandName ? `${brandName} on ${PRODUCT_NAME}` : null);
  if (sessionUnconfirmed) {
    return (
      <Layout>
        <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 px-4 text-center" role="status">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">Unable to confirm your session. Try again to open the storefront.</p>
          <button type="button" className="rounded-full bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white" onClick={retrySession}>Try again</button>
        </div>
      </Layout>
    );
  }
  const error = !slug ? 'not-found' : resolved && 'error' in resolved ? resolved.error : null;

  if (error) {
    return (
      <Layout>
        <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 px-4 text-center" role="status">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {error === 'not-found' ? 'Storefront not found.' : error === 'busy' ? TOO_MANY_REQUESTS_MESSAGE : 'Storefront unavailable. Please try again.'}
          </p>
          {error !== 'not-found' && (
            <button type="button" className="rounded-full bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white" onClick={() => {
              setResolution(null);
              setAttempt((value) => value + 1);
            }}>Try again</button>
          )}
          <Link to="/market" className="text-sm font-semibold text-primary hover:underline">Go to Market</Link>
        </div>
      </Layout>
    );
  }

  if (!resolved || !('ownerId' in resolved)) {
    return (
      <Layout>
        <div className="mx-auto flex min-h-[50vh] max-w-xl items-center justify-center px-4 text-center" role="status">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300">Opening storefront...</p>
        </div>
      </Layout>
    );
  }

  return (
    <ProfileRouteProvider key={key} profileId={resolved.ownerId} defaultTab="Store">
      <ProfileLayout />
    </ProfileRouteProvider>
  );
};

export default BrandCanonicalPage;
