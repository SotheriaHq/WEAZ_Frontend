import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { publicLinkApi } from '@/api/PublicLinkApi';
import ProductDetailsPage from '@/pages/catalog/ProductDetailsPage';

type Resolution = { slug: string; productId?: string; error?: 'missing' | 'unavailable' };
const ProductCanonicalPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setResolution(null);
    if (!slug) { setResolution({ slug, error: 'missing' }); return; }
    void publicLinkApi.resolveProductBySlug(slug).then(product => {
      if (!active) return;
      if (typeof product?.id !== 'string' || !product.id || product.slug !== slug) {
        setResolution({ slug, error: 'unavailable' }); return;
      }
      setResolution({ slug, productId: product.id });
    }).catch(error => {
      if (active) setResolution({ slug, error: error?.response?.status === 404 ? 'missing' : 'unavailable' });
    });
    return () => { active = false; };
  }, [slug, attempt]);

  const current = resolution?.slug === slug ? resolution : null;
  if (current?.error) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col gap-3 items-center justify-center px-4 text-center">
        <p role="status" className="text-sm font-medium text-gray-700 dark:text-gray-200">{current.error === 'missing' ? 'Product not found.' : 'Unable to load product.'}</p>
        {current.error !== 'missing' && <button type="button" onClick={() => { setResolution(null); setAttempt(value => value + 1); }} className="text-purple-600 underline">Try again</button>}
      </div>
    );
  }
  if (!current?.productId) {
    return <div className="mx-auto flex min-h-[50vh] max-w-xl items-center justify-center px-4 text-center"><p role="status" className="text-sm font-medium text-gray-600 dark:text-gray-300">Opening product...</p></div>;
  }
  return <ProductDetailsPage key={current.productId} resolvedProductId={current.productId} />;
};
export default ProductCanonicalPage;
