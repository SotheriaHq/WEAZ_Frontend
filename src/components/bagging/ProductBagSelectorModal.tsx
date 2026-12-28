import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useBagging } from '@/hooks/useBagging';
import Button from '@/components/ui/Button';
import type { BagStatus } from '@/api/StoreApi';
import { productApi, type ProductDto } from '@/api/ProductApi';
import { getApiSessionScope } from '@/api/httpClient';
import { getBagSelectorQuantityLimit, getExistingSelectionQuantity, boundAdditionalQuantity, isBagStockRejection } from '@/features/bagging/bagSelectorInventory';

// Selected options show bold text and a slight scale with no fill, like
// selected chips elsewhere. Other options sit on the quiet field fill.
const SELECTED_OPTION = 'aru-selected border-transparent text-theme';
const AVAILABLE_OPTION = 'border-transparent bg-[color:var(--aru-field-bg)] text-theme-secondary';

type BagProductInput = {
  id: string;
  name?: string;
  selectedSize?: string | null;
  selectedColor?: string | null;
  quantity?: number;
};

type ProductBagSelectorModalProps = {
  isOpen: boolean;
  product: BagProductInput | null;
  status: BagStatus | null;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  onRequireFittings?: (product: BagProductInput, status: BagStatus) => void;
  onRequireStaleConfirmation?: (product: BagProductInput, status: BagStatus) => void;
};

const ProductBagSelectorModal: React.FC<ProductBagSelectorModalProps> = ({
  isOpen,
  product,
  status,
  onClose,
  restoreFocusTo,
  onRequireFittings,
  onRequireStaleConfirmation,
}) => {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const restoreFocusRef = React.useRef<HTMLElement | null>(null);
  restoreFocusRef.current = restoreFocusTo ?? null;
  const { addStandard, loadingByProductId } = useBagging();
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submissionUnconfirmed, setSubmissionUnconfirmed] = useState(false);
  const [inventory, setInventory] = useState<{ productId: string; data: ProductDto; scope: number } | null>(null);
  const [stockRejection, setStockRejection] = useState<{ key: string; limit: number; message: string } | null>(null);
  const pendingSubmission = React.useRef(false);
  const submissionGeneration = React.useRef(0);

  useEffect(() => {
    submissionGeneration.current += 1;
    setSubmissionUnconfirmed(false);
    setStockRejection(null);
    return () => { submissionGeneration.current += 1; };
  }, [isOpen, product?.id]);

  useEffect(() => {
    const id = product?.id;
    setInventory(null);
    if (!isOpen || !id) return;
    let active = true;
    const scope = getApiSessionScope();
    void productApi.getProduct(id, { freshInventory: true }).then(data => {
      if (active && data?.id === id && getApiSessionScope() === scope) setInventory({ productId: id, data, scope });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [isOpen, product?.id]);

  useFocusTrap({
    containerRef: dialogRef,
    active: Boolean(isOpen && product && status),
    onEscape: onClose,
    restoreFocusTo: restoreFocusRef,
    preventFocusScroll: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    const available = (preferred: string | null | undefined, fallback: string | null | undefined, options: string[] = []) =>
      preferred && options.includes(preferred) ? preferred : fallback && options.includes(fallback) ? fallback : null;
    setSelectedSize(available(product?.selectedSize, status?.standard.selectedSize, status?.standard.sizes));
    setSelectedColor(available(product?.selectedColor, status?.standard.selectedColor, status?.standard.colors));
    setQuantity(1);
  }, [isOpen, product, status]);

  const isLoading = submitting || Boolean(product && loadingByProductId[product.id]);

  const requiresSize = Boolean(status?.standard.requiresSize);
  const requiresColor = Boolean(status?.standard.requiresColor);

  const selectionKey = JSON.stringify([selectedSize, selectedColor]);
  const currentInventory = inventory && inventory.productId === product?.id && inventory.scope === getApiSessionScope() ? inventory.data : null;
  const exactLimit = getBagSelectorQuantityLimit(currentInventory, status, selectedSize, selectedColor);
  const alreadyInBag = getExistingSelectionQuantity(status, selectedSize, selectedColor);
  const rejectionForSelection = stockRejection?.key === selectionKey ? stockRejection : null;
  const quantityLimit = rejectionForSelection
    ? Math.min(exactLimit ?? 1, rejectionForSelection.limit)
    : exactLimit ?? 1;

  useEffect(() => {
    setQuantity(current => Math.min(current, Math.max(1, quantityLimit)));
  }, [quantityLimit]);

  const canSubmit = useMemo(() => {
    if (!status?.standard.available || !product) return false;
    if (requiresSize && !selectedSize) return false;
    if (requiresColor && !selectedColor) return false;
    return quantity <= quantityLimit && !isLoading && !submissionUnconfirmed;
  }, [isLoading, product, requiresColor, requiresSize, selectedColor, selectedSize, status, submissionUnconfirmed, quantity, quantityLimit]);

  const handleSubmit = async () => {
    if (!product || !status || !canSubmit || pendingSubmission.current) return;
    if (status.custom.fittingState === 'MISSING' || status.custom.fittingState === 'PARTIAL') {
      onRequireFittings?.(product, status);
      return;
    }
    if (
      status.custom.requiresStaleConfirmation ||
      status.custom.freshnessState === 'STALE' ||
      status.custom.freshnessState === 'VERY_STALE'
    ) {
      onRequireStaleConfirmation?.(
        { ...product, selectedSize, selectedColor, quantity },
        status,
      );
      return;
    }
    const generation = submissionGeneration.current;
    pendingSubmission.current = true;
    setSubmitting(true);
    try {
      const result = await addStandard(product.id, {
        size: selectedSize,
        color: selectedColor,
        quantity,
        classifyStockRejection: true,
      });
      if (submissionGeneration.current !== generation) return;
      if (result) onClose();
      else setSubmissionUnconfirmed(true);
    } catch (error) {
      if (submissionGeneration.current !== generation) return;
      if (isBagStockRejection(error)) {
        const limit = boundAdditionalQuantity(error.available, getExistingSelectionQuantity(status, selectedSize, selectedColor));
        setStockRejection({ key: selectionKey, limit, message: error.message });
        setQuantity(current => Math.min(current, Math.max(1, limit)));
      } else {
        setSubmissionUnconfirmed(true);
      }
    } finally {
      pendingSubmission.current = false;
      setSubmitting(false);
    }
  };

  const sizeOptions = status?.standard.sizes ?? [];
  const colorOptions = status?.standard.colors ?? [];

  return (
    <AnimatePresence>
      {isOpen && product && status && (
        <OverlayPortal>
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-layer-overlay bg-black/55 backdrop-blur-sm"
              onClick={onClose}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="fixed inset-0 z-layer-modal flex items-center justify-center p-4"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={`Select options for ${product.name || 'this item'}`}
            >
              <div
                ref={dialogRef}
                tabIndex={-1}
                className="relative w-full max-w-2xl overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-950"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-500" />
                <button
                  type="button"
                  onClick={onClose}
                  className="absolute right-4 top-4 rounded-full p-2 transition-colors hover:bg-slate-100 dark:hover:bg-white/10"
                  aria-label="Close selector"
                >
                  <span aria-hidden="true" className="text-lg leading-none text-slate-500">x</span>
                </button>

                <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-8">
                  <div className="mb-6 space-y-2 pr-10">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-600">
                      Bag options
                    </p>
                    <h2 className="text-2xl font-semibold text-slate-950 dark:text-white">
                      Select options for {product.name || 'this item'}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {status.ui.disabledReason || 'Choose the right size and color before adding this item to your bag.'}
                    </p>
                  </div>

                  <div className="space-y-5">
                    {requiresSize && (
                      <section className="space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                            Size
                          </h3>
                          <span className="text-xs text-slate-500">Required</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {sizeOptions.length > 0 ? (
                            sizeOptions.map((size) => {
                              const selected = selectedSize === size;
                              return (
                                <button
                                  key={size}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => setSelectedSize(size)}
                                  className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                                    selected
                                      ? SELECTED_OPTION
                                      : AVAILABLE_OPTION
                                  }`}
                                >
                                  {size}
                                </button>
                              );
                            })
                          ) : (
                            <p className="text-sm text-rose-600">No size options are available for this item.</p>
                          )}
                        </div>
                      </section>
                    )}

                    {requiresColor && (
                      <section className="space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                            Color
                          </h3>
                          <span className="text-xs text-slate-500">Required</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {colorOptions.length > 0 ? (
                            colorOptions.map((color) => {
                              const selected = selectedColor === color;
                              return (
                                <button
                                  key={color}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => setSelectedColor(color)}
                                  className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                                    selected
                                      ? SELECTED_OPTION
                                      : AVAILABLE_OPTION
                                  }`}
                                >
                                  {color}
                                </button>
                              );
                            })
                          ) : (
                            <p className="text-sm text-rose-600">No color options are available for this item.</p>
                          )}
                        </div>
                      </section>
                    )}

                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-4">
                        <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
                          Quantity
                        </h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          aria-label="Decrease quantity"
                        >
                          <span aria-hidden="true">-</span>
                        </button>
                        <span className="min-w-12 text-center text-base font-bold aru-price-current tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity((current) => Math.min(quantityLimit, current + 1))}
                          disabled={quantity >= quantityLimit || isLoading || submissionUnconfirmed}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          aria-label="Increase quantity"
                        >
                          <span aria-hidden="true">+</span>
                        </button>
                      </div>
                    </section>
                  </div>

                  {alreadyInBag > 0 && !rejectionForSelection && !submissionUnconfirmed && (
                    <p role="status" className="mt-4 text-sm text-slate-700 dark:text-slate-300">
                      {quantityLimit < 1
                        ? 'This choice is already in your bag, and there are no more in stock. Choose another.'
                        : `You already have ${alreadyInBag} of this choice in your bag.`}
                    </p>
                  )}
                  {rejectionForSelection && !submissionUnconfirmed && (
                    <p role="alert" className="mt-4 text-sm text-slate-700 dark:text-slate-300">{rejectionForSelection.message}</p>
                  )}
                  {submissionUnconfirmed && (
                    <p role="alert" className="mt-4 text-sm text-slate-700 dark:text-slate-300">
                      We could not confirm this bag update. Close and check your Bag before trying again.
                    </p>
                  )}
                  <div className="mt-8 flex items-center gap-3 border-t border-[var(--wiez-border-subtle,#e5e7eb)] pt-5 dark:border-white/10">
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={onClose}
                      className="flex-1"
                    >
                      ← Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="brand"
                      size="lg"
                      disabled={!canSubmit}
                      loading={isLoading}
                      onClick={() => void handleSubmit()}
                      className="flex-1"
                    >
                      Add to bag →
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        </OverlayPortal>
      )}
    </AnimatePresence>
  );
};

export default ProductBagSelectorModal;
