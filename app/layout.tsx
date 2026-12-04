import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { SiteLanguageProvider } from './useSiteLanguage';
import { SiteBrandProvider } from './SiteBrandProvider';
import SkipLink from './components/SkipLink';
import WorkspaceMetrics from './components/WorkspaceMetrics';
import { resolveBrand } from '../lib/brand';
import { resolvePublicSiteId } from '../lib/public-site';
import { getSiteMetadata, SITE_BRAND } from '@/site/config';
import "./globals.css";
import "./platform-theme.css";
import "./workspace-theme.css";
import "./public-nav.css";
import "./product-polish.css";
import "./workspace-system.css";
import "./site-shell.css";
import "./profile-review.css";
import "@/site/theme.css";

export async function generateMetadata(): Promise<Metadata> {
  const zh = (await cookies()).get('site-language')?.value === 'zh';
  const requestHeaders = await headers();
  const host = requestHeaders.get('x-forwarded-host') || requestHeaders.get('host');
  const base = new URL(process.env.NC_APP_URL || 'http://localhost:3002');
  const meta = getSiteMetadata(host, zh, base, process.env.NC_TALENT_HOST);
  // Pages that set their own title become "Page | Company"; pages without one keep the default.
  return { ...meta, title: { default: String(meta.title ?? ''), template: `%s | ${SITE_BRAND.company}` } };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const saved = (await cookies()).get('site-language')?.value;
  const dataSiteId = process.env.NC_SITE_ID || (process.env.NODE_ENV === 'production' ? '' : 'local');
  if (process.env.NODE_ENV === 'production' && !/^[a-z][a-z0-9_-]{1,63}$/.test(dataSiteId)) {
    throw new Error('NC_SITE_ID must be set to a safe site identifier in production.');
  }
  const publicSiteId = resolvePublicSiteId(dataSiteId, process.env.NC_PUBLIC_SITE_ID);
  const brand = resolveBrand(publicSiteId, {
    name: process.env.NC_BRAND_NAME,
    company: process.env.NC_COMPANY_NAME,
    locale: process.env.NC_DEFAULT_LOCALE,
    supportEmail: process.env.NC_SUPPORT_EMAIL,
  });
  const language = saved === 'zh' || saved === 'en' ? saved : brand.locale === 'zh' ? 'zh' : 'en';
  return (
    <html lang={language === 'zh' ? 'zh-CN' : 'en'} data-site-id={publicSiteId} data-platform-theme="modern">
      <body>
        <SiteBrandProvider brand={brand}>
          <SiteLanguageProvider language={language}><SkipLink /><WorkspaceMetrics />{children}</SiteLanguageProvider>
        </SiteBrandProvider>
      </body>
    </html>
  );
}