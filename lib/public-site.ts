import { SITE_BRAND } from '@/site/config';
import type { Brand } from './types';

/**
 * Keep the persisted deployment identity separate from the public brand.
 *
 * When a public site override is provided, require a safe identifier format so
 * legacy deployments continue working without embedding another brand's IDs.
 */
export function resolvePublicSiteId(
  dataSiteId: string | undefined,
  publicSiteId: string | undefined,
): string {
  const requested = publicSiteId?.trim();
  if (requested) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(requested)) {
      throw new Error('NC_PUBLIC_SITE_ID must be a safe site identifier.');
    }
    return requested;
  }
  return dataSiteId?.trim() || SITE_BRAND.id;
}

export function siteHomeHref(brandOrSiteId?: Brand | string): string {
  if (brandOrSiteId && typeof brandOrSiteId === 'object' && brandOrSiteId.talentHomeUrl) {
    return brandOrSiteId.talentHomeUrl;
  }
  return SITE_BRAND.talentHomeUrl;
}

export function companyHomeHref(brandOrSiteId?: Brand | string): string {
  if (brandOrSiteId && typeof brandOrSiteId === 'object' && brandOrSiteId.companyHomeUrl) {
    return brandOrSiteId.companyHomeUrl;
  }
  return SITE_BRAND.companyHomeUrl;
}

export function safeReturnPath(value: string | null): string | null {
  if (!value || value.length > 500 || !/^\/opportunities(?:[?#]|$)/.test(value) || /[\\\\\u0000-\u0020]/.test(value)) return null;
  const parsed = new URL(value, 'https://local.invalid');
  return parsed.origin === 'https://local.invalid' ? parsed.pathname + parsed.search + parsed.hash : null;
}
