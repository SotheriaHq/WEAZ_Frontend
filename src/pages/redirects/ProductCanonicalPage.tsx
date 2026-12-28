import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useAuth } from '@/context/AuthContext';
import { getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import type { RootState } from '@/store';
import { publicLinkApi } from '@/api/PublicLinkApi';
import ProductDetailsPage from '@/pages/catalog/ProductDetailsPage';

type Resolution = { key: string; productId?: string; error?: 'missing' | 'unavailable' };
const ProductCanonicalPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const { loading, restoring, sessionUnconfirmed, retrySession } = useAuth();
  const viewer = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const ready = !loading && !restoring && !sessionUnconfirmed;
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [attempt, setAttempt] = useState(0);

  const key = JSON.stringify([slug, viewer, scope, attempt]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setResolution(null);
    if (!slug) { setResolution({ key, error: 'missing' }); return; }
    void publicLinkApi.resolveProductBySlug(slug).then(product => {
      if (!active) return;
      if (typeof product?.id !== 'string' || !product.id || product.slug !== slug) {
        setResolution({ key, error: 'unavailable' }); return;
      }
      setResolution({ key, productId: product.id });
    }).catch(error => {
      if (active) setResolution({ key, error: error?.response?.status === 404 ? 'missing' : 'unavailable' });
    });
    return () => { active = false; };
  }, [slug, key, ready]);

  const current = ready && resolution?.key === key ? resolution : null;
  if (sessionUnconfirmed) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col gap-3 items-center justify-center px-4 text-center">
        <p role="status" className="text-sm font-medium text-gray-700 dark:text-gray-200">Unable to confirm your session. Try again to open the product.</p>
        <button type="button" onClick={retrySession} className="text-purple-600 underline">Try again</button>
      </div>
    );
  }
  if (current?.error) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col gap-3 items-center justify-center px-4 text-center">
        <p role="status" className="text-sm font-medium text-gray-700 dark:text-gray-200">{current.error === 'missing' ? 'Product not found.' : 'Unable to load product.'}</p>
        {current.error !== 'missing' && <button type="button" onClick={() => { setResolution(null); setAttempt(value => value + 1); }} className="text-purple-600 underline">Try again</button>}
        <Link to="/market" className="text-sm font-semibold text-primary hover:underline">Go to Market</Link>
      </div>
    );
  }
  if (!current?.productId) {
    return <div className="mx-auto flex min-h-[50vh] max-w-xl items-center justify-center px-4 text-center"><p role="status" className="text-sm font-medium text-gray-600 dark:text-gray-300">Opening product...</p></div>;
  }
  return <ProductDetailsPage key={key} resolvedProductId={current.productId} />;
};
export default ProductCanonicalPage;
