import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import type { AppDispatch, RootState } from '@/store';
import { closeCartDrawer } from '@/features/cartSlice';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import CartDrawer from '@/components/designs/CartDrawer';

export default function BagPage() {
  const user = useSelector((state: RootState) => state.user.profile);
  const dispatch = useDispatch<AppDispatch>();
  const isShopper = Boolean(user && user.role !== 'Admin' && user.role !== 'SuperAdmin' && !hasActiveBrandMembership(user));

  useEffect(() => {
    dispatch(closeCartDrawer());
  }, [dispatch]);

  if (!isShopper) return (
    <section className="mx-auto max-w-md p-6 text-center">
      <h1 className="text-lg font-semibold">Your Bag</h1>
      <p className="mt-2 text-sm text-theme-secondary">Bag is available to shopper accounts.</p>
      <Link to="/market" className="mt-4 inline-block text-sm font-semibold text-link">↩️ Back to Market</Link>
    </section>
  );
  return <CartDrawer pageMode />;
}
