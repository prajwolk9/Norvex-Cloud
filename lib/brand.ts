import type { Brand } from './types';
import { SITE_BRAND } from '@/site/config';

export interface ResolvedBrand extends Brand {
  shortMark: string;
  logoSrc: string;
  logoAlt: string;
  logoStyle: 'flat' | 'crop';
  logoWidth: number;
  logoHeight: number;
  supportEmail: string;
  companyHomeUrl: string;
  talentHomeUrl: string;
  showWorkspaceBrandLinks: boolean;
  hideAccountOnCompanyNav: boolean;
}

export function resolveBrand(
  siteId?: string,
  overrides: {
    name?: string;
    company?: string;
    locale?: string;
    supportEmail?: string;
    companyHomeUrl?: string;
    talentHomeUrl?: string;
  } = {},
): ResolvedBrand {
  const cleanId = siteId?.trim();
  const locale =
    overrides.locale === 'en' || overrides.locale === 'zh'
      ? overrides.locale
      : SITE_BRAND.defaultLocale;

  return {
    name: overrides.name?.trim() || SITE_BRAND.name,
    company: overrides.company?.trim() || SITE_BRAND.company,
    locale,
    siteId: cleanId || SITE_BRAND.id,
    shortMark: SITE_BRAND.shortMark,
    logoSrc: SITE_BRAND.logo.src,
    logoAlt: SITE_BRAND.logo.alt,
    logoStyle: SITE_BRAND.logo.style,
    logoWidth: SITE_BRAND.logo.width,
    logoHeight: SITE_BRAND.logo.height,
    supportEmail: overrides.supportEmail?.trim() || SITE_BRAND.supportEmail,
    companyHomeUrl: overrides.companyHomeUrl?.trim() || SITE_BRAND.companyHomeUrl,
    talentHomeUrl: overrides.talentHomeUrl?.trim() || SITE_BRAND.talentHomeUrl,
    showWorkspaceBrandLinks: SITE_BRAND.showWorkspaceBrandLinks,
    hideAccountOnCompanyNav: SITE_BRAND.hideAccountOnCompanyNav,
  };
}
