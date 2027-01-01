import { cartLineQuantityBlocked, cartLineQuantityLimit } from '@/features/cartQuantity';
import { formatMoney } from '@/utils/moneyFormatting';
import { QueuePriceDisclosure } from '@/components/custom-orders/QueueCheckoutDisclosure';
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Minus, Plus, Trash2, Lock, ArrowLeft, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSmartBack } from '@/hooks/useSmartBack';
import type { AppDispatch, RootState } from '@/store';
import {
  BAG_UPDATE_FAILED,
  closeCartDrawer,
  fetchCart,
  updateCartItem,
  removeFromCart,
  setCustomBagCount,
  selectCartItems,
  selectCartSubtotal,
  selectCartTotalQuantity,
  selectCartCurrency,
  selectCartIsDrawerOpen,
  selectCartIsLoading,
  selectCartRemovedItemNotices,
  selectCartPriceChangeNotices,
  clearCartNotices,
} from '@/features/cartSlice';
import { FrostedButton } from '@/components/ui/FrostedButton';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import AuthRequiredPrompt from '@/components/auth/AuthRequiredPrompt';
import useSignedFileUrl from '@/hooks/useSignedFileUrl';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import {
  customOrdersBuyerApi,
  type CustomOrderCheckoutBagLine,
} from '@/api/CustomOrderApi';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { bagIconDef } from '@/components/icons/definitions/bag';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import MediaRenderer from '@/components/media/MediaRenderer';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { ChargeCurrencyNotice } from '@/currency/PriceEstimate';
import { formatDayTime } from '@/lib/dayTime';
import { useCurrentPriceLocks } from '@/features/orders/priceLock';

const CheckoutPage = lazy(() => import('@/pages/checkout/CheckoutPage'));


const CartItemThumbnail: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const { url, loading } = useSignedFileUrl(undefined, src);
  if (loading) {
    return <div className="w-full h-full animate-pulse bg-gray-200 dark:bg-gray-700 rounded-lg" />;
  }
  return (
    <MediaRenderer
      kind="image"
      src={url || src}
      alt={alt}
      fit="cover"
      className="h-full w-full rounded-lg"
      loading="eager"
    />
  );
};

// Two sizes of one piece are two lines, so the buttons name the size and color too.
const bagLineName = (item: { product: { name: string }; selectedSize?: string | null; selectedColor?: string | null }) =>
  [item.product.name, item.selectedSize && `size ${item.selectedSize}`, item.selectedColor && `color ${item.selectedColor}`]
    .filter(Boolean)
    .join(', ');

const bagBins = (panel: HTMLElement | null) =>
  Array.from(panel?.querySelectorAll<HTMLElement>('[data-bag-remove]') ?? []);

const CartDrawer: React.FC<{pageMode?: boolean}> = ({pageMode = false}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const drawerOpen = useSelector(selectCartIsDrawerOpen);
  const isOpen = pageMode || drawerOpen;
  // The bag opened from the header is a modal panel: keep keyboard focus
  // inside it, close it on Escape and return focus to the bag button.
  const drawerRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap({ active: drawerOpen && !pageMode, containerRef: drawerRef, onEscape: () => dispatch(closeCartDrawer()), preventFocusScroll: true });
  const goBack = useSmartBack('/market');
  const items = useSelector(selectCartItems) || []; // Defensive: default to empty array
  const subtotal = useSelector(selectCartSubtotal) || 0;
  const totalQuantity = useSelector(selectCartTotalQuantity) || 0;
  const currency = useSelector(selectCartCurrency);
  const isLoading = useSelector(selectCartIsLoading);
  const cartError = useSelector((state: RootState) => state.cart.error);
  const removedItemNotices = useSelector(selectCartRemovedItemNotices);
  const priceChangeNotices = useSelector(selectCartPriceChangeNotices);
  const user = useSelector((state: RootState) => state.user.profile);
  const isAuthenticated = !!user;
  const userId = user?.id ?? null;

  const [loadedCustomBagItems, setCustomBagItems] = useState<CustomOrderCheckoutBagLine[]>([]);
  const [customBagOwner, setCustomBagOwner] = useState<string | null>(null);
  const currentCustomBagItems = useCurrentPriceLocks(loadedCustomBagItems);
  const customBagItems = customBagOwner === userId && userId ? currentCustomBagItems : [];
  const [customBagLoading, setCustomBagLoading] = useState(pageMode);
  const [customBagError, setCustomBagError] = useState(false);
  const bagRequestGeneration = useRef(0);
  const [updatingCustomLineId, setUpdatingCustomLineId] = useState<string | null>(null);
  const [drawerView, setDrawerView] = useState<'bag' | 'checkout'>('bag');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  // Which line's bin takes focus once a removal settles; null means the heading.
  const [focusRequest, setFocusRequest] = useState<{ lineId: string | null } | null>(null);

  const refreshCustomBag = useCallback(async () => {
    const generation = ++bagRequestGeneration.current;
    const isCurrent = () => bagRequestGeneration.current === generation;
    setCustomBagError(false);
    if (!userId) {
      setCustomBagItems([]);
      setCustomBagOwner(null);
      dispatch(setCustomBagCount(0));
      return;
    }

    setCustomBagLoading(true);
    try {
      const response = await customOrdersBuyerApi.listCheckoutBag();
      if (!isCurrent()) return;
      const nextItems = response.items || [];
      setCustomBagItems(nextItems);
      setCustomBagOwner(userId);
      dispatch(setCustomBagCount(nextItems.length));
    } catch {
      if (!isCurrent()) return;
      setCustomBagItems([]);
      setCustomBagError(true);
      dispatch(setCustomBagCount(0));
    } finally {
      if (isCurrent()) setCustomBagLoading(false);
    }
  }, [dispatch, userId]);

  useEffect(() => {
    if (!isOpen) {
      dispatch(clearCartNotices());
      setDrawerView('bag');
    }
  }, [isOpen, dispatch]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      void dispatch(fetchCart({force:true}));
      void refreshCustomBag();
    }
    return () => { bagRequestGeneration.current += 1; };
  }, [dispatch, isAuthenticated, isOpen, refreshCustomBag]);

  useEffect(() => {
    if (!focusRequest || isLoading || updatingCustomLineId) return;
    setFocusRequest(null);
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const bin = bagBins(panelRef.current).find((element) => element.dataset.bagRemove === focusRequest.lineId);
    (bin ?? headingRef.current)?.focus();
  }, [focusRequest, isLoading, updatingCustomLineId]);

  const lineAfter = (lineId: string): string | null => {
    const ids = bagBins(panelRef.current).map((element) => element.dataset.bagRemove ?? '');
    const index = ids.indexOf(lineId);
    return ids[index + 1] ?? ids[index - 1] ?? null;
  };

  const formatPrice = (price: number, preferredCurrency?: string) => {
    return formatMoney(price, preferredCurrency || currency || 'NGN');
  };

  const customSubtotal = customBagItems.reduce(
    (sum, item) => sum + Number(item?.buyerPriceSummary?.grandTotal ?? 0),
    0,
  );
  const combinedSubtotal = subtotal + customSubtotal;
  const total = combinedSubtotal;
  const combinedQuantity = totalQuantity + customBagItems.length;
  const hasBagItems = combinedQuantity > 0;
  const pageLoadFailed = pageMode && Boolean(cartError || customBagError);
  const blockedStandardCount = items.filter(cartLineQuantityBlocked).length;
  const blockedCustomCount = customBagItems.filter(
    (item) => !item.canProceedToPayment,
  ).length;

  // Expired custom lines stay in the bag; only disable navigation when none of
  // the displayed requests can be purchased and there are no store items.
  const expiredOnlyBag = items.length === 0 && customBagItems.length > 0 &&
    customBagItems.every(item => item.isPriceLockExpired && !item.canProceedToPayment);

  const handleQuantityChange = async (itemId: string, newQuantity: number) => {
    const line = items.find(item => item.id === itemId);
    const max = line ? cartLineQuantityLimit(line) : null;
    if (newQuantity < 1 || !line || (max !== null && newQuantity > max)) return;
    try {
      await dispatch(updateCartItem({ itemId, quantity: newQuantity })).unwrap();
    } catch (error: any) {
      toast.error(typeof error === 'string' && error ? error : BAG_UPDATE_FAILED);
      void dispatch(fetchCart({force:true}));
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    const next = lineAfter(itemId);
    try {
      await dispatch(removeFromCart(itemId)).unwrap();
      setFocusRequest({ lineId: next });
      toast.success('Item removed from bag');
    } catch (error: any) {
      setFocusRequest({ lineId: itemId });
      toast.error(typeof error === 'string' && error ? error : BAG_UPDATE_FAILED);
    }
  };

  const handleRemoveCustomLine = async (sessionId: string) => {
    const next = lineAfter(sessionId);
    setUpdatingCustomLineId(sessionId);
    try {
      await customOrdersBuyerApi.removeCheckoutBagLine(sessionId);
      setFocusRequest({ lineId: next });
      setCustomBagItems((current) => {
        const nextItems = current.filter((item) => item.sessionId !== sessionId);
        dispatch(setCustomBagCount(nextItems.length));
        return nextItems;
      });
      toast.success('Custom request removed from bag');
    } catch (error: any) {
      setFocusRequest({ lineId: sessionId });
      toast.error(error?.response?.data?.message || 'Failed to remove custom request');
    } finally {
      setUpdatingCustomLineId(null);
    }
  };

  const handleRelockCustomLine = async (sessionId: string) => {
    setUpdatingCustomLineId(sessionId);
    try {
      const updated = await customOrdersBuyerApi.relockCheckoutBagLine(sessionId);
      setCustomBagItems((current) =>
        current.map((item) => (item.sessionId === sessionId ? updated : item)),
      );
      toast.success('Price lock refreshed for this custom request');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to refresh this price lock');
    } finally {
      setUpdatingCustomLineId(null);
    }
  };

  const resolveCustomLineRoute = useCallback(
    (line: CustomOrderCheckoutBagLine): string => {
      const isBrandUser = hasActiveBrandMembership(user);

      if (line.customOrderId) {
        return isBrandUser
          ? `/studio/custom-orders/${line.customOrderId}`
          : `/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(line.customOrderId)}`;
      }

      const rawResumePath = String(line.resumePath ?? '').trim();
      if (rawResumePath) {
        try {
          const normalizedResumePath = /^https?:\/\//i.test(rawResumePath)
            ? (() => {
                const parsed = new URL(rawResumePath);
                return `${parsed.pathname}${parsed.search}${parsed.hash}`;
              })()
            : rawResumePath;

          const legacyResumeMatch = normalizedResumePath.match(
            /\/custom-orders\/checkout-sessions\/resume\/([^/?#]+)/i,
          );
          if (legacyResumeMatch?.[1]) {
            return `/custom-orders/resume/${legacyResumeMatch[1]}`;
          }

          return normalizedResumePath;
        } catch {
          return rawResumePath;
        }
      }

      if (!isBrandUser) {
        return '/profile?tab=orders&kind=custom';
      }

      return '/studio/custom-orders';
    },
    [user],
  );

  const handleOpenCustomLine = useCallback(
    (line: CustomOrderCheckoutBagLine) => {
      const targetRoute = resolveCustomLineRoute(line);
      dispatch(closeCartDrawer());
      navigate(targetRoute);
    },
    [dispatch, navigate, resolveCustomLineRoute],
  );

  const handleCheckout = () => {
    if (blockedStandardCount || cartError || isLoading || expiredOnlyBag) return;
    if (pageMode) navigate('/checkout');
    else setDrawerView('checkout');
  };

  const handleContinueShopping = () => {
    dispatch(closeCartDrawer());
    if (pageMode) goBack();
  };

  const isCheckoutView = drawerView === 'checkout';

  if (!isOpen) return null;

  if (!isAuthenticated) {
    return (
      <AuthRequiredPrompt
        isOpen={isOpen}
        onClose={() => dispatch(closeCartDrawer())}
        feature="cart"
      />
    );
  }

  const panel = (
              <div ref={panelRef} className={pageMode ? "rounded-xl border border-theme bg-[color:var(--surface-base)] min-h-[55vh] flex flex-col" : "h-full bg-white/[0.98] dark:bg-gray-950/[0.98] backdrop-blur-2xl wiez-lg-backdrop border-l border-white/30 dark:border-white/10 shadow-2xl flex flex-col"}>
              {drawerView === 'checkout' ? (
                <div className="h-full overflow-y-auto">
                  <Suspense
                    fallback={
                      <div className="h-full flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
                        Loading checkout…
                      </div>
                    }
                  >
                    <CheckoutPage
                      embedded
                      onClose={() => setDrawerView('bag')}
                    />
                  </Suspense>
                </div>
              ) : (
              <>
              {/* Header */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200/60 dark:border-gray-800/60">
                <div className="flex items-center gap-2">
                  <h2 ref={headingRef} tabIndex={-1} className="text-sm font-bold text-gray-900 outline-none dark:text-white">
                    Your Bag
                  </h2>
                  {combinedQuantity > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-calm-tint text-calm-text text-[10px]">
                      <strong className="font-bold aru-price-current tabular-nums">{combinedQuantity}</strong> {combinedQuantity === 1 ? 'item' : 'items'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleContinueShopping}
                  aria-label={pageMode ? "Back from bag" : "Close bag"}
                  className="wiez-lg-surface wiez-lg-subtle wiez-lg-interactive flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <span className="text-sm leading-none select-none font-bold">{pageMode ? "↩️" : "✖️"}</span>
                </button>
              </div>

              {/* Cart Items */}
              <div className="flex-1 overflow-y-auto">
                {(removedItemNotices.length > 0 || priceChangeNotices.length > 0) && (
                  <div className="p-4 pb-0">
                    <div className="rounded-2xl border border-amber-200/70 dark:border-amber-700/40 bg-amber-50/70 dark:bg-amber-900/20 p-4">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center flex-shrink-0">
                          <AlertCircle size={18} className="text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                              We updated your bag
                            </p>
                            <button
                              onClick={() => dispatch(clearCartNotices())}
                              className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-100"
                            >
                              Dismiss
                            </button>
                          </div>

                          {removedItemNotices.length > 0 && (
                            <div className="space-y-1">
                              {removedItemNotices.map((notice) => (
                                <p key={notice.itemId} className="text-xs text-amber-800 dark:text-amber-200">
                                  {notice.name} was removed because it is{' '}
                                  {notice.reason === 'out_of_stock' ? 'out of stock' : 'no longer available'}.
                                </p>
                              ))}
                            </div>
                          )}

                          {priceChangeNotices.length > 0 && (
                            <div className="space-y-1">
                              {priceChangeNotices.map((notice) => (
                                <p key={notice.itemId} className="text-xs text-amber-800 dark:text-amber-200">
                                  {notice.name} price changed from {formatPrice(notice.oldPrice)} to{' '}
                                  {formatPrice(notice.newPrice)}.
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                {pageLoadFailed && <div role="alert" className="m-3 rounded-lg border border-theme px-3 py-2 text-sm">Unable to load all bag items. <button type="button" className="font-semibold underline" onClick={() => {void dispatch(fetchCart({force:true})); void refreshCustomBag();}}>Retry</button></div>}
                {pageMode && !hasBagItems && (isLoading || customBagLoading) ? (
                  <p role="status" className="p-6 text-center text-sm text-theme-secondary">Loading your bag…</p>
                ) : pageLoadFailed && !hasBagItems ? null : !hasBagItems ? (
                  <div className="flex flex-col items-center justify-center h-full text-center p-6">
                    <div className="relative mb-6">
                      <div className="w-28 h-28 rounded-full bg-gradient-to-br from-neutral-100 to-neutral-50 dark:from-white/[0.06] dark:to-white/[0.02] flex items-center justify-center">
                        <AruIconGlyph def={bagIconDef} size={56} active label="Shopping bag" />
                      </div>
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                      Your bag is empty
                    </h3>
                    <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-xs leading-relaxed">
                      Discover amazing fashion from African designers and add items to your bag
                    </p>
                    <FrostedButton variant="primary" onClick={pageMode ? () => navigate('/market') : handleContinueShopping}>
                      Start Shopping
                    </FrostedButton>
                  </div>
                ) : (
                  <div className="p-3 space-y-2">
                    {items.map((item, index) => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.04 }}
                        className="group relative flex gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/80 border border-gray-200/80 dark:border-gray-700/60 shadow-sm hover:shadow-md transition-all duration-200"
                      >
                        {/* Delete button - top right */}
                        {cartLineQuantityLimit(item) !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={isLoading}
                          data-bag-remove={item.id}
                          aria-label={`Remove ${bagLineName(item)}`}
                          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center text-gray-500 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full shadow-sm hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-all duration-200 z-10 after:absolute after:-inset-2 after:content-[''] disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                        </button>
                        )}

                        {/* Thumbnail - fixed size */}
                        <div 
                          className="w-16 h-20 flex-shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 cursor-pointer"
                          onClick={() => {
                            dispatch(closeCartDrawer());
                            navigate(`/products/${item.productId}`);
                          }}
                        >
                          {item.product.thumbnail ? (
                            <CartItemThumbnail
                              src={item.product.thumbnail}
                              alt={item.product.name}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-600">
                              <AruIconGlyph def={bagIconDef} size={22} />
                            </div>
                          )}
                        </div>

                        {/* Details & Controls */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                          {/* Top: Name + Brand */}
                          <div 
                            className="cursor-pointer pr-8 group/link"
                            onClick={() => {
                              dispatch(closeCartDrawer());
                              navigate(`/products/${item.productId}`);
                            }}
                          >
                            <h4 className="text-xs font-semibold text-gray-900 dark:text-white break-words leading-tight group-hover/link:text-purple-600 dark:group-hover/link:text-purple-400 transition-colors">
                              {item.product.name}
                            </h4>
                            {item.brand?.name && (
                              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 break-words">
                                {item.brand.name}
                              </p>
                            )}
                            
                            {/* Variant info */}
                            {(item.selectedSize || item.selectedColor) && (
                              <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                                {[
                                  item.selectedSize && `Size: ${item.selectedSize}`,
                                  item.selectedColor && `Color: ${item.selectedColor}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>

                          {/* Bottom: Quantity + Price */}
                          <div className="flex items-center justify-between mt-1.5">
                            {/* Compact quantity stepper */}
                            <div className="flex items-center rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-900/80">
                              <button
                                onClick={() => handleQuantityChange(item.id, item.quantity - 1)}
                                disabled={item.quantity <= 1 || isLoading || cartLineQuantityBlocked(item)}
                                aria-label={`Decrease quantity for ${bagLineName(item)}`}
                                className="w-6 h-6 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              >
                                <Minus size={10} />
                              </button>
                              <span className="w-6 text-center text-xs font-bold aru-price-current tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => handleQuantityChange(item.id, item.quantity + 1)}
                                disabled={isLoading || cartLineQuantityBlocked(item) || (cartLineQuantityLimit(item) !== null && item.quantity >= cartLineQuantityLimit(item)!)}
                                aria-label={`Increase quantity for ${bagLineName(item)}`}
                                className="w-6 h-6 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
                              >
                                <Plus size={10} />
                              </button>
                            </div>

                            {/* Price */}
                            <div className="flex flex-col items-end">
                              {item.product.isOnSale && item.product.salePrice ? (
                                <>
                                  <span className="text-[10px] aru-price-former leading-none">
                                    {formatPrice(item.product.price * item.quantity)}
                                  </span>
                                  <span className="text-sm font-bold aru-price-current leading-tight">
                                    {formatPrice(item.product.effectivePrice * item.quantity)}
                                  </span>
                                </>
                              ) : (
                                <span className="text-sm font-bold aru-price-current">
                                  {formatPrice(item.product.effectivePrice * item.quantity)}
                                </span>
                              )}
                            </div>
                          </div>
                          {cartLineQuantityBlocked(item) && (
                            <div role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                              {cartLineQuantityLimit(item) === null ? (
                                <>Stock could not be confirmed. <button type="button" onClick={() => void dispatch(fetchCart({force:true}))} className="font-semibold underline">Refresh bag</button></>
                              ) : cartLineQuantityLimit(item) === 0 ? (
                                <>This selection is unavailable. <button type="button" data-bag-remove={item.id} aria-label={`Remove ${bagLineName(item)}`} disabled={isLoading} onClick={() => void handleRemoveItem(item.id)} className="font-semibold underline">Remove selection</button> before checkout.</>
                              ) : (
                                <>Only {cartLineQuantityLimit(item)} available for this selection. <button type="button" disabled={isLoading} onClick={() => void handleQuantityChange(item.id, cartLineQuantityLimit(item)!)} className="font-semibold underline">Reduce to {cartLineQuantityLimit(item)}</button></>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    ))}

                    {(customBagItems.length > 0 || customBagLoading) && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between px-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                            Custom requests
                          </p>
                          {blockedCustomCount > 0 && (
                            <p className="text-[10px] text-amber-600 dark:text-amber-300">
                              {blockedCustomCount} {blockedCustomCount === 1 ? 'price' : 'prices'} to refresh
                            </p>
                          )}
                        </div>

                        {customBagLoading ? (
                          <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/60 bg-gray-50 dark:bg-gray-900/70 p-3 text-xs text-gray-500 dark:text-gray-400">
                            Loading custom requests...
                          </div>
                        ) : (
                          customBagItems.map((customLine, index) => (
                            <motion.div
                              key={customLine.sessionId}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: index * 0.04 }}
                              className="relative min-w-0 space-y-2 p-2.5 rounded-xl bg-indigo-50/65 dark:bg-indigo-900/20 border border-indigo-200/70 dark:border-indigo-700/40"
                            >
                              <button
                                type="button"
                                data-bag-remove={customLine.sessionId}
                                aria-label={`Remove ${customLine.sourceTitle}`}
                                onClick={() => void handleRemoveCustomLine(customLine.sessionId)}
                                disabled={updatingCustomLineId === customLine.sessionId}
                                className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center text-gray-400 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full shadow-sm hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-all duration-200 z-10 disabled:opacity-50"
                              >
                                <Trash2 size={12} />
                              </button>

                              <button type="button" onClick={() => handleOpenCustomLine(customLine)} className="grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 pr-8 text-left rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`Open ${customLine.sourceTitle}`}>
                                <span className="block w-14 h-16 shrink-0 rounded-lg overflow-hidden bg-white dark:bg-gray-900 border border-indigo-100 dark:border-indigo-700/30">
                                  {customLine.sourcePrimaryMediaUrl ? (
                                    <CartItemThumbnail src={customLine.sourcePrimaryMediaUrl} alt={customLine.sourceTitle} />
                                  ) : (
                                    <span className="w-full h-full flex items-center justify-center text-lg">🧵</span>
                                  )}
                                </span>
                                <span className="block min-w-0 space-y-1">
                                  <span className="block break-words text-xs font-semibold text-gray-900 dark:text-white">{customLine.sourceTitle}</span>
                                  <span className="block break-words text-[10px] text-gray-500 dark:text-gray-400">{customLine.sourceBrandName || 'Custom order'} · Qty: <strong className="font-bold aru-price-current tabular-nums">1</strong> · <strong className="font-bold aru-price-current tabular-nums">{customLine.measurementCount}</strong> measurements{customLine.rushSelected ? ' · Rush' : ''}</span>
                                  <span className="block break-words text-sm font-bold aru-price-current tabular-nums">{formatPrice(customLine.buyerPriceSummary.grandTotal, customLine.buyerPriceSummary.currency)}</span>
                                </span>
                              </button>

                              {customLine.isPriceLockExpired ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-[10px] text-amber-700 dark:text-amber-300">The price lock has ended.</p>
                                  {customLine.canRelockPrice ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleRelockCustomLine(customLine.sessionId)}
                                      disabled={updatingCustomLineId === customLine.sessionId}
                                      className="h-6 px-2 rounded-md bg-amber-500 text-[10px] font-semibold text-black disabled:opacity-60"
                                    >
                                      {updatingCustomLineId === customLine.sessionId ? 'Refreshing...' : 'Refresh price'}
                                    </button>
                                  ) : (
                                    <p className="text-[10px] text-amber-700/80 dark:text-amber-300/80">Open this custom request to lock its price again.</p>
                                  )}
                                </div>
                              ) : (
                                <p className="break-words text-[10px] text-emerald-700 dark:text-emerald-300">Locked until {formatDayTime(customLine.priceLockExpiresAt)}</p>
                              )}

                              <QueuePriceDisclosure summary={customLine.buyerPriceSummary} mode="bag" />
                            </motion.div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer - only show when cart has items */}
              {hasBagItems && (
                <div className="wiez-lg-surface wiez-lg-regular border-0 border-t border-theme px-3 py-1.5">
                  {/* Order Summary */}
                  <div className="space-y-0.5 mb-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-700 dark:text-gray-300">Store items</span>
                      <span className="font-bold aru-price-current tabular-nums">{formatPrice(subtotal)}</span>
                    </div>

                    {customBagItems.length > 0 && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-700 dark:text-gray-300">Custom requests</span>
                        <span className="font-bold aru-price-current tabular-nums">{formatPrice(customSubtotal)}</span>
                      </div>
                    )}
                    
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-700 dark:text-gray-300">Shipping</span>
                      <span className="text-gray-600 dark:text-gray-300 text-[11px] font-medium">
                        Store items: at checkout
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between pt-1 border-t border-gray-200 dark:border-gray-800">
                      <span className="text-xs text-gray-900 dark:text-white">Total</span>
                      <span className="text-sm font-bold aru-price-current tabular-nums">{formatPrice(total)}</span>
                    </div>
                    <ChargeCurrencyNotice total={total} currency={currency} />
                  </div>

                  {blockedCustomCount > 0 && (
                    <div className="mb-1.5 rounded-md border border-amber-200 dark:border-amber-700/40 bg-amber-50 dark:bg-amber-900/20 px-2 py-1 text-[10px] text-amber-800 dark:text-amber-200">
                      {blockedCustomCount === 1 ? 'The price lock on 1 custom request has ended. Refresh its price to pay for it at checkout.' : `The price locks on ${blockedCustomCount} custom requests have ended. Refresh their prices to pay for them at checkout.`}
                    </div>
                  )}

                  {/* Checkout + Continue */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleContinueShopping}
                      className="flex-shrink-0 px-3 h-8 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:text-link text-[11px] font-medium transition-colors flex items-center gap-1"
                    >
                      <ArrowLeft size={11} />
                      Back
                    </button>
                    <button
                      onClick={handleCheckout}
                      disabled={isLoading || Boolean(cartError) || blockedStandardCount > 0 || expiredOnlyBag || (pageMode && customBagLoading) || pageLoadFailed}
                      className="flex-1 h-8 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1 shadow-md shadow-purple-500/25 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Lock size={12} />
                      Checkout
                    </button>
                  </div>

                  {/* Payment Methods */}
                  <div className="flex items-center justify-center gap-2 mt-1.5 pt-1 border-t border-gray-100 dark:border-gray-800/50">
                    <span className="text-[10px] text-gray-600 dark:text-gray-300">Secure payment</span>
                    <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800/80 text-[9px] font-bold text-gray-600 dark:text-gray-300">CARD</span>
                    <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800/80 text-[9px] font-bold text-gray-600 dark:text-gray-300">TRANSFER</span>
                    <div className="flex items-center gap-0.5">
                      <div className="w-6 h-3.5 rounded bg-gradient-to-r from-blue-600 to-blue-700 flex items-center justify-center">
                        <span className="text-[6px] font-bold text-white">VISA</span>
                      </div>
                      <div className="w-6 h-3.5 rounded bg-gradient-to-r from-red-500 to-orange-500 flex items-center justify-center">
                        <span className="text-[6px] font-bold text-white">MC</span>
                      </div>
                    </div>
                  </div>

                </div>
              )}
            </>
            )}
            </div>
  );

  if (pageMode) return <section aria-label="My Bag" className="mx-auto w-full max-w-2xl px-3 py-3">{panel}</section>;

  return (
    <OverlayPortal>
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop with gradient blur - matching the design */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-layer-overlay"
              onClick={() => dispatch(closeCartDrawer())}
            >
              {isCheckoutView ? (
                <>
                  <div className="absolute inset-0 backdrop-blur-md wiez-lg-backdrop" />
                  <div className="absolute inset-0 bg-slate-900/30 dark:bg-black/45" />
                </>
              ) : (
                <>
                  <div className="absolute inset-0 bg-gradient-to-br from-black/40 via-black/50 to-black/40" />
                  <div className="absolute inset-0 bg-gradient-to-tr from-black/10 via-transparent to-black/10" />
                  <div className="absolute inset-0 backdrop-blur-xl wiez-lg-backdrop" />
                  <div className="absolute inset-0 bg-black/30" />
                </>
              )}
            </motion.div>

            {/* Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className={`fixed right-0 top-0 bottom-0 z-layer-drawer w-full flex flex-col ${
                drawerView === 'checkout' ? '' : 'max-w-md'
              }`}
              ref={drawerRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="My Bag"
            >
              {panel}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </OverlayPortal>
  );
};

export default CartDrawer;
