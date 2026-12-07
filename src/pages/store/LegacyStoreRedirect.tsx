import { Navigate, useParams } from 'react-router-dom';

export default function LegacyStoreRedirect() {
  const { brandId } = useParams<{ brandId: string }>();
  const safeBrandId = brandId ? encodeURIComponent(brandId) : '';
  const to = safeBrandId ? `/profile/${safeBrandId}?tab=Store` : '/profile?tab=Store';
  return <Navigate to={to} replace />;
}
