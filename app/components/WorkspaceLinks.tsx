'use client';
import { usePathname } from 'next/navigation';
import { useSiteBrand } from '../SiteBrandProvider';
import { useSiteLanguage } from '../useSiteLanguage';
import { companyHomeHref, siteHomeHref } from '../../lib/public-site';

export default function WorkspaceLinks({ footer = false }: { footer?: boolean }) {
  const brand = useSiteBrand();
  const { language } = useSiteLanguage('en');
  const pathname = usePathname() || '';
  const zh = language === 'zh';
  if (!brand.showWorkspaceBrandLinks) return null;
  return (
    <nav
      className={footer ? 'rb-workspace-footer' : 'rb-workspace-links'}
      aria-label={zh ? '品牌链接' : 'Brand links'}
    >
      <a href={companyHomeHref(brand)}>{zh ? '公司官网' : 'Company'}</a>
      <a href={siteHomeHref(brand)}>{zh ? '人才首页' : 'Talent home'}</a>
      <a
        href="/opportunities"
        aria-current={pathname.startsWith('/opportunities') ? 'page' : undefined}
      >
        {zh ? '招募机会' : 'Opportunities'}
      </a>
    </nav>
  );
}
