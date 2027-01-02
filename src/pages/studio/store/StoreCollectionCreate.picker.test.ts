import { describe, expect, it } from 'vitest';
import source from './StoreCollectionCreate.tsx?raw';

describe('collection product picker layout contracts', () => {
  it('pins existing links without moving cards when selection or primary changes', () => {
    const order = source.slice(source.indexOf('const displayedProducts'), source.indexOf('const queuedDraftProductsByTempId'));
    expect(order).toContain('new Set(existingLinkedProductIds)');
    expect(order).toContain('[existingLinkedProductIds, visibleProducts]');
    expect(order).not.toContain('selectedProductIds');
    expect(order).not.toContain('primaryProductId');
  });

  it('keeps selection, primary, preview and edit on distinct accessible controls', () => {
    const card = source.slice(source.indexOf('const renderProductSelectionCard'), source.indexOf('aria-label="Collection editor"'));
    expect(card).toContain('aria-pressed={selected}');
    expect(card).toContain('aria-pressed={isPrimary}');
    expect(card).toContain('disabled={!selected || !readySelectedProductIds.includes(product.id)}');
    expect(card).toContain('setPreviewProduct(product)');
    expect(card).toContain('openCollectionProductEditor(product.id)');
    expect(card).not.toContain('role="button"');
    expect(card).not.toMatch(/scrollIntoView|\.focus\(/);
  });

  it('uses neutral card depth without selection-dependent outlines, separators or scale', () => {
    const card = source.slice(source.indexOf('const renderProductSelectionCard'), source.indexOf('aria-label="Collection editor"'));
    const article = card.slice(card.indexOf('<article'), card.indexOf('>\n        <div'));
    expect(article).toContain('bg-[var(--surface-card)]');
    expect(article).toContain('transition-shadow');
    expect(article).toContain('hover:shadow-');
    expect(article).toContain('dark:shadow-');
    expect(article).toContain('motion-reduce:transition-none');
    expect(article).not.toMatch(/selected|border|ring-|surface-card\s|scale-|translate-/);
    expect(card).not.toMatch(/(?:^|\s)border-t(?:\s|")|border-purple|ring-inset/);
    expect(card).toContain('bg-[color:var(--text-primary)] text-[color:var(--surface-primary)]');
    expect(card).not.toMatch(/bg-purple-700|hover:bg-purple-600/);
    expect(card).toContain('focus-visible:ring-2');
    expect(card).toContain('min-h-11 w-full');
  });

  it('keeps the primary and pending guidance together above independently scrolling cards', () => {
    expect(source).toContain('hasPendingSelectedProducts || (readySelectedProductIds.length > 0 && !hasPrimarySelection)');
    expect(source).not.toContain('aria-hidden={!hasPendingSelectedProducts');
    expect(source.match(/overflow-y-auto overscroll-y-contain p-0.5 md:grid-cols-2/g)).toHaveLength(2);
  });
});
