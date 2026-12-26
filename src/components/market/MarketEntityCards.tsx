import { formatMoney } from '@/utils/moneyFormatting';
import ImageWithFallback from '@/components/ImageWithFallback';
import type { MarketSectionItem } from '@/api/MarketApi';
import { ProductTile, PRODUCT_TILE_IMAGE_CLASS } from '@/components/commerce/ProductTile';
import { INTRINSIC_MEDIA_IMAGE_CLASS, IntrinsicMediaFrame } from '@/components/media/IntrinsicMediaFrame';


const formatAmount = (amount: number, currency: string) => formatMoney(amount, currency);

export function formatMarketItemPrice(item: MarketSectionItem): string | null {
  const currency = item.price?.currency || item.priceRange?.currency || 'NGN';
  const amount = item.price?.effectiveAmount ?? item.price?.amount ?? null;
  if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
    return formatAmount(amount, currency);
  }
  const min = item.priceRange?.min;
  const max = item.priceRange?.max;
  if (typeof min === 'number' && min > 0 && typeof max === 'number' && max > min) {
    return `${formatAmount(min, currency)} – ${formatAmount(max, currency)}`;
  }
  if (typeof min === 'number' && min > 0) return `From ${formatAmount(min, currency)}`;
  return null;
}

const piecesLabel = (count?: number | null) =>
  typeof count === 'number' && count > 0 ? `${count} piece${count === 1 ? '' : 's'}` : null;

const itemImage = (item: MarketSectionItem) => ({
  src: item.media?.thumbnailUrl || item.media?.url || null,
  fileId: item.media?.fileId ?? null,
});

interface CardProps {
  item: MarketSectionItem;
  onOpen: (item: MarketSectionItem) => void;
  className?: string;
}

export function MarketItemTile({ item, onOpen, className = '' }: CardProps) {
  const image = itemImage(item);
  const price = formatMarketItemPrice(item);

  return (
    <ProductTile.Root
      naturalFlow
      className={`cursor-pointer ${className}`}
      onClick={() => onOpen(item)}
      data-entity-type={item.entityType}
    >
      <ProductTile.Media intrinsic={{ sourceKey: JSON.stringify([item.id, image.src, image.fileId]), imageAlt: item.media?.alt || item.title, metadata: item.media ?? undefined }}>
        <ImageWithFallback
          src={image.src}
          fileId={image.fileId}
          alt={item.media?.alt || item.title}
          fit="contain"
          rounded="none"
          containerClassName="h-full w-full"
          className={INTRINSIC_MEDIA_IMAGE_CLASS}
          maxHeightClassName="max-h-none"
          fallbackName={item.title}
        />
      </ProductTile.Media>
      <ProductTile.Body naturalFlow>
        <div className="min-w-0">
          <ProductTile.Title wrap naturalFlow>{item.title}</ProductTile.Title>
          <ProductTile.Meta className="mt-0.5">
            <span className="break-words [overflow-wrap:anywhere]">{item.brand?.name || item.subtitle || 'ARU brand'}</span>
          </ProductTile.Meta>
          {price ? <ProductTile.Price className="mt-1" price={price} /> : null}
        </div>
        <div className="flex items-center pt-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen(item);
            }}
            className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-bold text-gray-800 transition-colors hover:bg-gray-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
          >
            <span>View</span>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </ProductTile.Body>
    </ProductTile.Root>
  );
}

export interface MarketCollectionCardProps extends CardProps {
  productImages?: ReadonlyArray<{ src: string | null; fileId?: string | null }>;
}

export function MarketCollectionCard({ item, onOpen, productImages, className = '' }: MarketCollectionCardProps) {
  const covers = (productImages && productImages.length > 0 ? productImages : [itemImage(item)])
    .filter((entry) => Boolean(entry.src || entry.fileId))
    .slice(0, 3);
  const price = formatMarketItemPrice(item);
  const pieces = piecesLabel(item.stats?.products);
  const facts = [item.brand?.name || item.subtitle, pieces].filter(Boolean).join(' · ');

  return (
    <article
      onClick={() => onOpen(item)}
      data-entity-type="COLLECTION"
      className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-white shadow-md shadow-purple-950/5 transition-shadow hover:shadow-xl hover:shadow-purple-500/15 dark:bg-zinc-900 dark:shadow-purple-950/30 ${className}`}
    >
      <div className="relative w-full overflow-hidden rounded-2xl">
        {covers.length === 0 ? (
          <div className="flex aspect-[4/5] items-center justify-center bg-gray-100 text-3xl dark:bg-zinc-800/50" aria-hidden="true">🧵</div>
        ) : (
          <div className="flex w-full items-start gap-0.5">
            {covers.map((cover, index) => (
              <IntrinsicMediaFrame key={`${cover.fileId ?? cover.src ?? 'cover'}-${index}`}
                sourceKey={JSON.stringify([item.id, cover.src, cover.fileId, index])} imageAlt={index === 0 ? item.title : ''}
                metadata={!productImages?.length && index === 0 ? item.media ?? undefined : undefined}
                className={`relative min-w-0 overflow-hidden rounded-lg ${index === 0 ? 'flex-[2]' : 'flex-1'}`}>
                <ImageWithFallback src={cover.src} fileId={cover.fileId ?? null}
                  alt={index === 0 ? item.title : ''} fit="contain" rounded="none"
                  containerClassName="h-full w-full" className={INTRINSIC_MEDIA_IMAGE_CLASS}
                  maxHeightClassName="max-h-none" fallbackName={item.title} />
              </IntrinsicMediaFrame>
            ))}
          </div>
        )}
        {pieces ? (
          <span className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage absolute bottom-2 right-2 rounded-full px-2.5 py-1 text-[11px] font-bold">
            {pieces}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-0.5 p-3">
        <h3 className="break-words [overflow-wrap:anywhere] text-sm font-bold text-gray-900 dark:text-white">{item.title}</h3>
        {facts ? (
          <p className="break-words [overflow-wrap:anywhere] text-xs font-semibold text-gray-500 dark:text-zinc-400">{facts}</p>
        ) : null}
        {price ? (
          <p className="mt-0.5 text-sm font-black tracking-tight aru-price-current">{price}</p>
        ) : null}
      </div>
    </article>
  );
}

export function MarketBrandTile({ item, onOpen, className = '' }: CardProps) {
  const logo = item.brand?.logoUrl || item.media?.thumbnailUrl || item.media?.url || null;
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`group flex flex-col items-center gap-2 rounded-2xl p-2 text-center transition-colors hover:bg-gray-100/70 dark:hover:bg-white/5 ${className}`}
    >
      <div className="h-20 w-20 overflow-hidden rounded-2xl bg-gray-100 shadow-md shadow-purple-950/10 dark:bg-zinc-800 sm:h-24 sm:w-24">
        <ImageWithFallback
          src={logo}
          fileId={logo ? null : item.media?.fileId ?? null}
          alt={item.title}
          fit="cover"
          rounded="none"
          containerClassName="h-full w-full"
          className="h-full w-full object-cover"
          maxHeightClassName="max-h-full"
          fallbackName={item.title}
        />
      </div>
      <span className="line-clamp-2 text-xs font-bold leading-snug text-gray-900 dark:text-white">{item.title}</span>
    </button>
  );
}

export function MarketCategoryTile({ item, onOpen, className = '' }: CardProps) {
  const image = itemImage(item);

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-gray-100 text-left shadow-md shadow-purple-950/5 dark:bg-zinc-800 ${className}`}
    >
      <ImageWithFallback
        src={image.src}
        fileId={image.fileId}
        alt=""
        fit="cover"
        rounded="none"
        containerClassName="absolute inset-0 h-full w-full"
        className={PRODUCT_TILE_IMAGE_CLASS}
        maxHeightClassName="max-h-full"
        fallbackName={item.title}
      />
      {/* A band under the label only — the rest of the photo stays clear. */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8">
        <span className="line-clamp-1 text-sm font-extrabold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">
          {item.title}
        </span>
      </div>
    </button>
  );
}
