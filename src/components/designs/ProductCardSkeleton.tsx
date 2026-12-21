import React from 'react';
import { ProductTile } from '@/components/commerce/ProductTile';

interface ProductCardSkeletonProps {
  count?: number;
  viewMode?: 'grid' | 'list';
  proportion?: 'catalog' | 'studio';
}

const ProductCardSkeleton: React.FC<ProductCardSkeletonProps> = ({ 
  count, 
  viewMode: _viewMode = 'grid',
  proportion: _proportion = 'catalog',
}) => {
  const SkeletonCard = ({ index }: { index: number }) => (
    <ProductTile.Root aria-hidden="true">
      <ProductTile.Media className="bg-gray-200 dark:bg-white/10">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
        <div className="absolute right-2.5 top-2.5 h-8 w-8 rounded-full bg-gray-100/70 dark:bg-zinc-700/50" />
        {index % 3 === 0 ? (
          <div className="absolute left-2.5 top-2.5 h-5 w-12 rounded-full bg-gray-100/70 dark:bg-zinc-700/50" />
        ) : null}
      </ProductTile.Media>
      <ProductTile.Body>
        <div className="flex flex-col gap-1.5">
          <div className="h-3.5 w-11/12 rounded-md bg-gray-200 dark:bg-white/10" />
          <div className="h-3.5 w-2/3 rounded-md bg-gray-200 dark:bg-white/10" />
          <div className="h-3 w-1/2 rounded-md bg-gray-100 dark:bg-white/[0.06]" />
          <div className="h-4 w-20 rounded-md bg-gray-200 dark:bg-white/10" />
        </div>
        <div className="mt-1.5 h-9 w-full rounded-xl bg-gray-200 dark:bg-white/10" />
      </ProductTile.Body>
    </ProductTile.Root>
  );

  if (count && count > 1) {
    return (
      <>
        {Array.from({ length: count }).map((_, i) => (
          <SkeletonCard key={i} index={i} />
        ))}
      </>
    );
  }

  return <SkeletonCard index={0} />;
};

export default ProductCardSkeleton;
