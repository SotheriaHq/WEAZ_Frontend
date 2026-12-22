import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { useParams } from 'react-router-dom';
import { publicLinkApi } from '@/api/PublicLinkApi';
import { ProfileRouteProvider } from '@/context/ProfileRouteContext';
import { ProfileLayout } from '@/components/catalog/ProfileLayout';
import { Layout } from '@/components/Layout';

type Resolution =
  | { slug: string; ownerId: string }
  | { slug: string; error: 'not-found' | 'unavailable' };

const BrandCanonicalPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (!slug) return;

    void publicLinkApi.resolveStorefrontBySlug(slug).then((store) => {
      if (!active) return;
      if (typeof store?.ownerId !== 'string' || !store.ownerId.trim()) {
        setResolution({ slug, error: 'not-found' });
        return;
      }
      setResolution({ slug, ownerId: store.ownerId });
    }).catch((error: unknown) => {
      if (active) {
        setResolution({
          slug,
          error: isAxiosError(error) && error.response?.status === 404 ? 'not-found' : 'unavailable',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [slug, attempt]);

  const resolved = resolution?.slug === slug ? resolution : null;
  const error = !slug ? 'not-found' : resolved && 'error' in resolved ? resolved.error : null;

  if (error) {
    return (
      <Layout>
        <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 px-4 text-center" role="status">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {error === 'not-found' ? 'Storefront not found.' : 'Storefront unavailable. Please try again.'}
          </p>
          {error === 'unavailable' && (
            <button type="button" className="rounded-full bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white" onClick={() => {
              setResolution(null);
              setAttempt((value) => value + 1);
            }}>Try again</button>
          )}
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
    <ProfileRouteProvider key={resolved.ownerId} profileId={resolved.ownerId} defaultTab="Store">
      <ProfileLayout />
    </ProfileRouteProvider>
  );
};

export default BrandCanonicalPage;
