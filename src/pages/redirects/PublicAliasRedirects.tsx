import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { isAxiosError } from 'axios';
import { useSelector } from 'react-redux';
import { useAuth } from '@/context/AuthContext';
import { getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import type { RootState } from '@/store';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { publicLinkApi } from '@/api/PublicLinkApi';

const withIncomingQuery = (path: string, search: string, hash: string): string => {
  const [base, ownSearch = ''] = path.split('?');
  const merged = new URLSearchParams(search);
  new URLSearchParams(ownSearch).forEach((value, key) => merged.set(key, value));
  const serialized = merged.toString();
  return `${base}${serialized ? `?${serialized}` : ''}${hash}`;
};

const AliasRedirectShell: React.FC<{ label: string }> = ({ label }) => {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-xl items-center justify-center px-4 text-center">
      <div>
        <div className="text-4xl">🧭</div>
        <p className="mt-3 text-sm font-medium text-gray-600 dark:text-gray-300">{label}</p>
      </div>
    </div>
  );
};

const AliasRedirectError: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-xl items-center justify-center px-4 text-center">
      <div>
        <div className="text-4xl">⚠️</div>
        <p className="mt-3 text-sm font-medium text-gray-700 dark:text-gray-200">{message}</p>
        {onRetry ? <button type="button" className="mt-3 rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:underline" onClick={onRetry}>Try again</button> : null}
        <div className="mt-3"><Link to="/market" className="text-sm font-semibold text-primary hover:underline">Go to Market</Link></div>
      </div>
    </div>
  );
};

export const ProfileAliasRedirect: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { search, hash } = useLocation();
  const { loading, restoring, sessionUnconfirmed, retrySession } = useAuth();
  const viewer = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const sessionScope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([username, viewer, sessionScope, retry]);
  const [result, setResult] = useState<{ key: string; target?: string; notFound?: boolean } | null>(null);
  const ready = !loading && !restoring && !sessionUnconfirmed;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    if (!username) {
      setResult({ key, notFound: true });
      return;
    }

    // A cold signed-in navigation must wait for its confirmed bearer. The
    // public lookup intentionally treats an unauthenticated viewer differently.
    void publicLinkApi.resolveProfileByUsername(username).then(
      (profile) => {
        if (!active) return;
        setResult(typeof profile?.id === 'string' && profile.id.trim()
          ? { key, target: `/profile/${encodeURIComponent(profile.id)}` }
          : { key, notFound: false });
      },
      (error: unknown) => {
        if (active) setResult({ key, notFound: isAxiosError(error) && error.response?.status === 404 });
      },
    );
    return () => {
      active = false;
    };
  }, [username, key, ready]);

  if (sessionUnconfirmed) return <AliasRedirectError message="Unable to confirm your session. Try again to open the profile." onRetry={retrySession} />;
  if (!ready || result?.key !== key) return <AliasRedirectShell label="Opening profile..." />;
  if (result.target) return <Navigate to={withIncomingQuery(result.target, search, hash)} replace />;
  return result.notFound
    ? <AliasRedirectError message="Profile not found." />
    : <AliasRedirectError message="Unable to open this profile right now." onRetry={() => setRetry((value) => value + 1)} />;
};

export const StorefrontAliasRedirect: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { search, hash } = useLocation();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!slug) {
        setError('Storefront not found.');
        return;
      }

      try {
        const store = await publicLinkApi.resolveStorefrontBySlug(slug);
        if (!active) return;
        setTarget(`/profile/${encodeURIComponent(store.ownerId)}?tab=Store`);
      } catch {
        if (active) setError('Storefront not found.');
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [slug]);

  if (target) return <Navigate to={withIncomingQuery(target, search, hash)} replace />;
  if (error) return <AliasRedirectError message={error} />;
  return <AliasRedirectShell label="Opening storefront..." />;
};

export const ProductAliasRedirect: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { search, hash } = useLocation();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!slug) {
        setError('Product not found.');
        return;
      }

      try {
        const product = await publicLinkApi.resolveProductBySlug(slug);
        if (!active) return;
        setTarget(`/products/${encodeURIComponent(product.id)}`);
      } catch {
        if (active) setError('Product not found.');
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [slug]);

  if (target) return <Navigate to={withIncomingQuery(target, search, hash)} replace />;
  if (error) return <AliasRedirectError message={error} />;
  return <AliasRedirectShell label="Opening product..." />;
};
