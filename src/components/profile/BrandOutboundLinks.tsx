import { Facebook, Globe, Instagram, Twitter } from 'lucide-react';
import { parseBrandOutboundLink, type BrandLinkPlatform, type BrandOutboundLink } from '@/utils/brandOutboundLink';

const items = [
  { platform: 'instagram', label: 'Instagram', Icon: Instagram },
  { platform: 'facebook', label: 'Facebook', Icon: Facebook },
  { platform: 'twitter', label: 'X', Icon: Twitter },
  { platform: 'website', label: 'Website', Icon: Globe },
] as const;

type Platform = typeof items[number]['platform'];
type Item = typeof items[number] & BrandOutboundLink;

export function getBrandOutboundLinks(values: Partial<Record<BrandLinkPlatform, unknown>>): Item[] {
  return items.flatMap((item) => {
    const link = parseBrandOutboundLink(item.platform, values[item.platform]);
    return link ? [{ ...item, ...link }] : [];
  });
}

export default function BrandOutboundLinks({ links, centered = false }: { links: Item[]; centered?: boolean }) {
  if (!links.length) return null;
  const labels: Record<Platform, string> = {
    instagram: 'Instagram', facebook: 'Facebook', twitter: 'X', website: 'External website',
  };
  return (
    <div className={centered ? 'flex flex-wrap items-center justify-center gap-4' : 'flex flex-wrap items-center gap-2'}>
      {links.map(({ platform, Icon, hostname, href }) => (
        <a
          key={platform}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={labels[platform] + ': ' + hostname + ' (opens outside ARu in a new tab)'}
          title={hostname + ' · Opens outside ARu'}
          className="inline-flex max-w-full items-center gap-2 rounded-full bg-gray-100 p-2 text-gray-600 transition hover:bg-gray-200 focus-visible:outline focus-visible:outline-2 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
          {platform === 'website' && <span className="break-all text-xs">{hostname} <span className="whitespace-nowrap">· External site</span></span>}
        </a>
      ))}
    </div>
  );
}
