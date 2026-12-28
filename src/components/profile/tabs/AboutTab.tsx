import React from 'react';
import { Building2, MapPin, Tag, Mail, Phone } from 'lucide-react';
import Card from '../../ui/Card';
import BrandOutboundLinks, { getBrandOutboundLinks } from '@/components/profile/BrandOutboundLinks';
import MediaRenderer from '@/components/media/MediaRenderer';

interface AboutTabProps {
  compact?: boolean;
  brandData: {
    brandName: string;
    description: string;
    businessType?: string;
    country?: string | null;
    state?: string | null;
    city?: string | null;
    tags: string[];
    socialLinks: {
      instagram?: string;
      facebook?: string;
      twitter?: string;
      website?: string;
    };
    contactInfo: {
      email?: string | null;
      phone?: string | null;
    };
    bannerImage?: string | null;
    established?: string;
  };
}

const AboutTab: React.FC<AboutTabProps> = ({ brandData, compact = false }) => {
  const location = [brandData.city, brandData.state, brandData.country]
    .filter(Boolean)
    .join(', ');

  const socialLinks = getBrandOutboundLinks(brandData.socialLinks);

  if (compact) return (
    <article data-mobile-about className="mx-auto w-full min-w-0 max-w-2xl divide-y divide-[color:var(--border-default)] rounded-xl border border-theme bg-[color:var(--surface-base)]">
      <header className="space-y-0.5 p-3">
        <h2 className="break-words text-base font-bold text-theme">{brandData.brandName}</h2>
        <p className="break-words text-xs text-theme-secondary">{brandData.businessType || 'Fashion Brand'}</p>
      </header>
      <section className="space-y-2 p-3">
        <h3 className="text-sm font-semibold text-theme">Our Story</h3>
        <p className="break-words whitespace-pre-wrap text-sm leading-relaxed text-theme">{brandData.description || 'No story added yet'}</p>
      </section>
      <details className="p-3">
        <summary className="cursor-pointer text-sm font-semibold text-theme">Brand details</summary>
        <dl className="mt-3 grid gap-2 text-sm">
          <div className="grid min-w-0 grid-cols-[minmax(80px,auto)_1fr] gap-2"><dt className="text-xs text-theme-secondary">Business type</dt><dd className="min-w-0 break-words text-right">{brandData.businessType || 'Fashion Brand'}</dd></div>
          {brandData.established && <div className="grid min-w-0 grid-cols-[minmax(80px,auto)_1fr] gap-2"><dt className="text-xs text-theme-secondary">Established</dt><dd className="min-w-0 break-words text-right">{brandData.established}</dd></div>}
          <div className="grid min-w-0 grid-cols-[minmax(80px,auto)_1fr] gap-2"><dt className="text-xs text-theme-secondary">Location</dt><dd className="min-w-0 break-words text-right">{location || 'Not specified'}</dd></div>
        </dl>
        <div className="mt-3 space-y-1">
          <h4 className="text-xs font-semibold text-theme-secondary">Specialties</h4>
          {brandData.tags.length > 0 ? <div className="flex min-w-0 flex-wrap gap-1">{brandData.tags.map(tag=><span key={tag} className="max-w-full break-all rounded-full bg-[color:var(--surface-muted)] px-2 py-1 text-xs font-medium text-theme">{tag}</span>)}</div> : <p className="text-xs text-theme-secondary">No tags yet</p>}
        </div>
      </details>
      {socialLinks.length > 0 && <section className="space-y-2 p-3">
        <h3 className="text-sm font-semibold text-theme">Connect with us</h3>
        <BrandOutboundLinks links={socialLinks}/>
      </section>}
      {(brandData.contactInfo.email || brandData.contactInfo.phone) && <section className="space-y-2 p-3">
        <h3 className="text-sm font-semibold text-theme">Contact</h3>
        {brandData.contactInfo.email && <div className="min-w-0"><p className="text-xs text-theme-secondary">Email</p><a href={`mailto:${brandData.contactInfo.email}`} className="break-all text-sm text-theme">{brandData.contactInfo.email}</a></div>}
        {brandData.contactInfo.phone && <div className="min-w-0"><p className="text-xs text-theme-secondary">Phone</p><a href={`tel:${brandData.contactInfo.phone}`} className="break-all text-sm text-theme">{brandData.contactInfo.phone}</a></div>}
      </section>}
    </article>
  );

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Hero Section */}
      {brandData.bannerImage && (
        <section className="relative rounded-2xl overflow-y-auto shadow-lg">
          <MediaRenderer
            kind="image"
            src={brandData.bannerImage}
            alt={brandData.brandName}
            maxHeightClassName="max-h-80"
            className="rounded-2xl"
            mediaClassName="rounded-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-end p-8">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold text-white mb-2">
                {brandData.brandName}
              </h1>
              <p className="text-xl text-white/90">
                {brandData.businessType || 'Fashion Brand'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Brand Story */}
      <section className="bg-white dark:bg-gray-900 rounded-2xl p-8 shadow-sm border border-gray-200 dark:border-gray-700">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
          <span className="w-1 h-8 bg-gradient-to-b from-purple-600 to-pink-600 rounded-full"></span>
          Our Story
        </h2>
        <div className="prose prose-lg max-w-none dark:prose-invert">
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            {brandData.description || 'No story added yet'}
          </p>
        </div>
      </section>

      {/* Info Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Business Type Card */}
        <Card variant="elevated" padding="lg" className="hover:shadow-xl transition-shadow">
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-500 rounded-2xl flex items-center justify-center mb-4">
              <Building2 className="w-8 h-8 text-white" />
            </div>
            <h3 className="font-semibold text-gray-900 dark:text-white text-lg mb-2">
              Business Type
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              {brandData.businessType || 'Fashion Brand'}
            </p>
            {brandData.established && (
              <p className="text-sm text-gray-500 dark:text-gray-500 mt-2">
                Since {brandData.established}
              </p>
            )}
          </div>
        </Card>

        {/* Location Card */}
        <Card variant="elevated" padding="lg" className="hover:shadow-xl transition-shadow">
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-2xl flex items-center justify-center mb-4">
              <MapPin className="w-8 h-8 text-white" />
            </div>
            <h3 className="font-semibold text-gray-900 dark:text-white text-lg mb-2">
              Location
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              {location || 'Not specified'}
            </p>
          </div>
        </Card>

        {/* Specialties Card */}
        <Card variant="elevated" padding="lg" className="hover:shadow-xl transition-shadow">
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-green-500 to-emerald-500 rounded-2xl flex items-center justify-center mb-4">
              <Tag className="w-8 h-8 text-white" />
            </div>
            <h3 className="font-semibold text-gray-900 dark:text-white text-lg mb-2">
              Specialties
            </h3>
            <div className="flex flex-wrap gap-2 justify-center mt-2">
              {brandData.tags.length > 0 ? (
                brandData.tags.map((tag) => (
                  // Neutral tag that reads in light and dark, the same as on phones.
                  <span key={tag} className="max-w-full break-all rounded-full bg-[color:var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-theme">
                    {tag}
                  </span>
                ))
              ) : (
                <p className="text-gray-500 text-sm">No tags yet</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Social Links Section */}
      {socialLinks.length > 0 && (
        <section className="text-center py-12 bg-gradient-to-r from-neutral-50 via-pink-50 to-indigo-50 dark:from-neutral-900/20 dark:via-pink-900/20 dark:to-indigo-900/20 rounded-2xl border border-calm-border">
          <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">
            Connect With Us
          </h3>
          <p className="text-gray-600 dark:text-gray-400 mb-8">
            Follow us on social media for the latest updates
          </p>
          <BrandOutboundLinks links={socialLinks} centered />
        </section>
      )}

      {/* Contact Information — omit empty/redacted fields (public QR viewers
          never receive account email from the brand profile API). */}
      {(brandData.contactInfo.email || brandData.contactInfo.phone) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {brandData.contactInfo.email ? (
            <Card variant="bordered" padding="lg" className="hover:shadow-lg transition-shadow">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-calm-tint rounded-xl flex items-center justify-center flex-shrink-0">
                  <Mail className="w-6 h-6 text-calm-text" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Email Address
                  </p>
                  <a
                    href={`mailto:${brandData.contactInfo.email}`}
                    className="text-lg font-medium text-gray-900 dark:text-white hover:text-link transition-colors break-all"
                  >
                    {brandData.contactInfo.email}
                  </a>
                </div>
              </div>
            </Card>
          ) : null}

          {brandData.contactInfo.phone ? (
            <Card variant="bordered" padding="lg" className="hover:shadow-lg transition-shadow">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-green-100 dark:bg-green-900/30 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Phone className="w-6 h-6 text-green-600 dark:text-green-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Phone Number
                  </p>
                  <a
                    href={`tel:${brandData.contactInfo.phone}`}
                    className="text-lg font-medium text-gray-900 dark:text-white hover:text-green-600 dark:hover:text-green-400 transition-colors"
                  >
                    {brandData.contactInfo.phone}
                  </a>
                </div>
              </div>
            </Card>
          ) : null}
        </section>
      )}
    </div>
  );
};

export default AboutTab;
