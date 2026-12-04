import type { Metadata } from 'next';
import rawBrand from './brand.json';

export interface SiteBrandConfig {
  id: string;
  name: string;
  company: string;
  shortMark: string;
  defaultLocale: 'en' | 'zh';
  supportEmail: string;
  companyHomeUrl: string;
  talentHomeUrl: string;
  talentHost: string;
  showWorkspaceBrandLinks: boolean;
  hideAccountOnCompanyNav: boolean;
  exportFilename: string;
  legacyLanguageStorageKey?: string;
  logo: {
    src: string;
    alt: string;
    style: 'flat' | 'crop';
    width: number;
    height: number;
  };
  icons: {
    faviconPng?: string;
    faviconSvg: string;
    appleIcon?: string;
    ogImage?: string;
  };
  mailTheme: {
    accentBar: string;
    primary: string;
    wordmarkPrimary: string;
    wordmarkAccent: string;
  };
  metadata: {
    corporateTitle: string;
    corporateDescription: string;
    talentTitle: string;
    talentDescription: string;
  };
}

function requireNonEmpty(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Missing required site brand configuration field: ${field}`);
  }
  return value.trim();
}

function validateBrandConfig(input: unknown): SiteBrandConfig {
  if (!input || typeof input !== 'object') {
    throw new Error('Missing required site/brand.json configuration object.');
  }
  const data = input as Record<string, unknown>;
  const logo = (data.logo || {}) as Record<string, unknown>;
  const icons = (data.icons || {}) as Record<string, unknown>;
  const mailTheme = (data.mailTheme || {}) as Record<string, unknown>;
  const metadata = (data.metadata || {}) as Record<string, unknown>;
  const locale = data.defaultLocale === 'en' || data.defaultLocale === 'zh' ? data.defaultLocale : null;
  if (!locale) throw new Error('Invalid site brand configuration field: defaultLocale');
  const style = logo.style === 'flat' || logo.style === 'crop' ? logo.style : null;
  if (!style) throw new Error('Invalid site brand configuration field: logo.style');

  return {
    id: requireNonEmpty(data.id, 'id'),
    name: requireNonEmpty(data.name, 'name'),
    company: requireNonEmpty(data.company, 'company'),
    shortMark: requireNonEmpty(data.shortMark, 'shortMark'),
    defaultLocale: locale,
    supportEmail: requireNonEmpty(data.supportEmail, 'supportEmail'),
    companyHomeUrl: requireNonEmpty(data.companyHomeUrl, 'companyHomeUrl'),
    talentHomeUrl: requireNonEmpty(data.talentHomeUrl, 'talentHomeUrl'),
    talentHost: typeof data.talentHost === 'string' ? data.talentHost.trim() : '',
    showWorkspaceBrandLinks: Boolean(data.showWorkspaceBrandLinks),
    hideAccountOnCompanyNav: Boolean(data.hideAccountOnCompanyNav),
    exportFilename: requireNonEmpty(data.exportFilename, 'exportFilename'),
    legacyLanguageStorageKey: typeof data.legacyLanguageStorageKey === 'string' ? data.legacyLanguageStorageKey.trim() : undefined,
    logo: {
      src: requireNonEmpty(logo.src, 'logo.src'),
      alt: requireNonEmpty(logo.alt, 'logo.alt'),
      style,
      width: Number(logo.width) || 1320,
      height: Number(logo.height) || 1241,
    },
    icons: {
      faviconPng: typeof icons.faviconPng === 'string' ? icons.faviconPng : undefined,
      faviconSvg: requireNonEmpty(icons.faviconSvg, 'icons.faviconSvg'),
      appleIcon: typeof icons.appleIcon === 'string' ? icons.appleIcon : undefined,
      ogImage: typeof icons.ogImage === 'string' ? icons.ogImage : undefined,
    },
    mailTheme: {
      accentBar: requireNonEmpty(mailTheme.accentBar, 'mailTheme.accentBar'),
      primary: requireNonEmpty(mailTheme.primary, 'mailTheme.primary'),
      wordmarkPrimary: requireNonEmpty(mailTheme.wordmarkPrimary, 'mailTheme.wordmarkPrimary'),
      wordmarkAccent: requireNonEmpty(mailTheme.wordmarkAccent, 'mailTheme.wordmarkAccent'),
    },
    metadata: {
      corporateTitle: requireNonEmpty(metadata.corporateTitle, 'metadata.corporateTitle'),
      corporateDescription: requireNonEmpty(metadata.corporateDescription, 'metadata.corporateDescription'),
      talentTitle: requireNonEmpty(metadata.talentTitle, 'metadata.talentTitle'),
      talentDescription: requireNonEmpty(metadata.talentDescription, 'metadata.talentDescription'),
    },
  };
}

export const SITE_BRAND: SiteBrandConfig = validateBrandConfig(rawBrand);

export type SiteHomeKind = 'talent';

export function resolveSiteHomeKind(
  _requestHost?: string | null,
  _talentHostOverride?: string,
): SiteHomeKind {
  return 'talent';
}

export function getSiteMetadata(
  _requestHost: string | null | undefined,
  zh: boolean,
  base: URL,
  _talentHostOverride?: string,
): Metadata {
  const title = zh ? '人才招募' : SITE_BRAND.metadata.talentTitle;
  const description = SITE_BRAND.metadata.talentDescription;
  const shareImage = SITE_BRAND.icons.ogImage || '/site/share.jpg';

  return {
    metadataBase: base,
    title,
    description,
    icons: {
      icon: [{ url: SITE_BRAND.icons.faviconSvg, type: 'image/svg+xml', sizes: 'any' }],
    },
    openGraph: {
      title,
      description,
      siteName: SITE_BRAND.company,
      type: 'website',
      images: [{ url: shareImage, width: 1200, height: 630, alt: SITE_BRAND.logo.alt }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [shareImage] },
  };
}