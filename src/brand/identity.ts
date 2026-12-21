
export const PRODUCT_NAME = 'ARU';

export const PRODUCT_SLOGAN = 'Just wear';

export const PRODUCT_TAGLINE = 'When you think WEARS, you think ARU.';

export const PRODUCT_CATEGORY = 'African fashion social commerce marketplace';

export const LOGO_ACCESSIBILITY_LABEL = `${PRODUCT_NAME} logo`;

export const BRAND_COLORS = {
  primary: '#6015e2',
  primaryStrong: '#4e11b8',
  onDark: '#af87f4',
  soft: '#a97ef3',
  ink: '#0c0b11',
} as const;

export const BRAND_ASSETS = {
  wordmarkLight: '/brand/aru-wordmark-light.png',
  wordmarkDark: '/brand/aru-wordmark-dark.png',
  wordmarkLight160: '/brand/aru-wordmark-light-160.png',
  wordmarkLight320: '/brand/aru-wordmark-light-320.png',
  wordmarkDark160: '/brand/aru-wordmark-dark-160.png',
  wordmarkDark320: '/brand/aru-wordmark-dark-320.png',
  wordmarkSloganLight: '/brand/aru-wordmark-slogan-light.png',
  wordmarkSloganDark: '/brand/aru-wordmark-slogan-dark.png',
  markLight: '/brand/aru-mark-light.png',
  markDark: '/brand/aru-mark-dark.png',
  loaderMarkLight: '/brand/aru-loader-mark-light.png',
  loaderMarkDark: '/brand/aru-loader-mark-dark.png',
  markNeutral: '/brand/aru-mark.png',
  favicon: '/brand/aru-favicon-48.png',
  openGraph: '/brand/aru-og.png',
  emailLogo: '/brand/aru-email-logo.png',
} as const;

export const PUBLIC_WEB_URL = import.meta.env.VITE_APP_URL || '';

export const LEGAL_ROUTE_LABELS = {
  legalIndex: 'Legal',
  terms: 'Terms and Conditions',
  privacy: 'Privacy Policy',
  cookies: 'Cookie and Tracking Policy',
  communityGuidelines: 'Community Guidelines',
  sellerTerms: 'Seller and Brand Terms',
  buyerPolicy: 'Buyer Marketplace Policy',
  paymentPolicy: 'Payment, Billing, and Subscription Policy',
  copyrightPolicy: 'Content, IP, and Copyright Policy',
  accountDeletion: 'Account and Data Deletion Policy',
} as const;
