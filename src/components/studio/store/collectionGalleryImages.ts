type GalleryMedia = {
  id: string;
  url: string;
  type: string;
  isPrimary?: boolean;
  fileUploadId?: string | null;
  sourceUrl?: string | null;
};

type GalleryProduct = {
  id: string;
  name: string;
  publicationStatus?: string | null;
  isActive?: boolean;
  thumbnail?: string | null;
  images?: string[];
  media?: GalleryMedia[];
};

type GalleryCollection = {
  id: string;
  name: string;
  coverImage?: string;
  coverFileId?: string;
};

export interface CollectionGalleryImage {
  id: string;
  src: string | null;
  fileId: string | null;
  alt: string;
  productId?: string;
  productName?: string;
}

function toImageSource(value: string) {
  return /^(https?:\/\/|\/|data:)/i.test(value)
    ? { src: value, fileId: null }
    : { src: null, fileId: value };
}

export function buildCollectionGalleryImages(products: GalleryProduct[], collection: GalleryCollection): CollectionGalleryImage[] {
  const covers = new Set([collection.coverFileId, collection.coverImage].filter(Boolean));
  const candidates = products.flatMap((product) => {
    const media = (product.media ?? []).filter((item) => !item.type?.toLowerCase().includes('video') && (item.url || item.fileUploadId));
    const sources = media.length > 0
      ? media.map((item) => {
          const fileId = item.fileUploadId || (item.id !== item.url && item.id !== item.sourceUrl && !toImageSource(item.id).src ? item.id : null);
          return {
            src: item.url || null,
            fileId,
            aliases: [fileId, item.url, item.sourceUrl].filter((value): value is string => Boolean(value)),
            primary: Boolean(item.isPrimary || (product.thumbnail && [item.url, item.sourceUrl].includes(product.thumbnail))),
          };
        })
      : (product.images?.filter(Boolean).length ? product.images.filter(Boolean) : [product.thumbnail].filter((value): value is string => Boolean(value)))
          .map((value) => ({ ...toImageSource(value), aliases: [value], primary: value === product.thumbnail }));

    return sources.map((source, index) => ({
      ...source,
      id: `${product.id}-${index}`,
      alt: `${product.name} image ${index + 1}`,
      productId: product.id,
      productName: product.name,
      publishRank: product.publicationStatus === 'PUBLISHED' || (!product.publicationStatus && product.isActive) ? 0 : 1,
      coverRank: source.aliases.some((alias) => covers.has(alias)) ? 0 : 1,
      primaryRank: source.primary ? 0 : 1,
    })).sort((left, right) => left.coverRank - right.coverRank || left.primaryRank - right.primaryRank);
  });
  candidates.sort((left, right) => left.publishRank - right.publishRank || left.coverRank - right.coverRank);

  const seen = new Set<string>();
  const results: CollectionGalleryImage[] = [];
  for (const { aliases, id, src, fileId, alt, productId, productName } of candidates) {
    if (aliases.some((alias) => seen.has(alias))) {
      aliases.forEach((alias) => seen.add(alias));
      continue;
    }
    aliases.forEach((alias) => seen.add(alias));
    results.push({ id, src, fileId, alt, productId, productName });
  }
  if (results.length === 0 && (collection.coverImage || collection.coverFileId)) {
    results.push({ id: `${collection.id}-cover`, src: collection.coverImage ?? null, fileId: collection.coverFileId ?? null,
      alt: `${collection.name} cover image`, productName: collection.name });
  }
  return results;
}
