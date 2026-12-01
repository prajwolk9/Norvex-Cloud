import { test } from 'node:test';
import assert from 'node:assert/strict';
import ReactDOMServer from 'react-dom/server';
import { createElement } from 'react';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SITE_BRAND, getSiteMetadata, resolveSiteHomeKind } from '../site/config';
import { getSiteRedirects } from '../site/redirects';
import { resolveBrand } from '../lib/brand';
import { resolvePublicSiteId, siteHomeHref, companyHomeHref, safeReturnPath } from '../lib/public-site';
import { SiteBrandProvider } from '../app/SiteBrandProvider';
import { SiteLanguageProvider } from '../app/useSiteLanguage';
import BrandLogo from '../app/components/BrandLogo';
import PublicNav from '../app/components/PublicNav';
import WorkspaceLinks from '../app/components/WorkspaceLinks';
import { getDb, closeDb } from '../lib/server/store';
import { codeMailContent } from '../lib/server/mail';

test('site brand defaults match Norvex Cloud configuration', () => {
  const brand = resolveBrand('np');
  assert.equal(SITE_BRAND.id, 'nc');
  assert.equal(brand.name, 'NC Talent');
  assert.equal(brand.company, 'Norvex Cloud');
  assert.equal(brand.logoSrc, '/site/logo.jpg');
  assert.equal(brand.logoStyle, 'crop');
  assert.equal(brand.supportEmail, 'support@norvexcloud.com');
  assert.equal(resolveSiteHomeKind(), 'talent');
  assert.deepEqual(getSiteRedirects(), []);
});

test('public routing and return path validation stay local to site', () => {
  assert.equal(resolvePublicSiteId('np-live', undefined), 'np-live');
  assert.equal(resolvePublicSiteId('np-live', 'nc-preview'), 'nc-preview');
  assert.throws(() => resolvePublicSiteId('np-live', '../bad'), /NC_PUBLIC_SITE_ID/);
  assert.equal(siteHomeHref(resolveBrand('np')), '/talent');
  assert.equal(companyHomeHref(resolveBrand('np')), '/');
  assert.equal(safeReturnPath('/opportunities#opportunity-1'), '/opportunities#opportunity-1');
  assert.equal(safeReturnPath('https://evil.test'), null);
});

test('NC BrandLogo, PublicNav, metadata and WorkspaceLinks render cleanly', () => {
  const brand = resolveBrand('np');
  const logoHtml = ReactDOMServer.renderToString(
    createElement(SiteBrandProvider, { brand, children: createElement(BrandLogo) }),
  );
  assert.ok(logoHtml.includes('/site/logo.jpg'));
  assert.ok(logoHtml.includes('nc-logo-crop'));

  const navMarkup = ReactDOMServer.renderToString(
    createElement(SiteBrandProvider, {
      brand,
      children: createElement(SiteLanguageProvider, {
        language: 'en',
        children: createElement(PublicNav, { variant: 'talent' }),
      }),
    }),
  );
  assert.ok(navMarkup.includes('/site/logo.jpg'));
  assert.ok(navMarkup.includes('href="/talent"'));

  const linksMarkup = ReactDOMServer.renderToString(
    createElement(SiteBrandProvider, { brand, children: createElement(WorkspaceLinks) }),
  );
  assert.equal(linksMarkup, '');

  const meta = getSiteMetadata('talent.example.test', false, new URL('https://talent.example.test'));
  assert.equal(meta.title, 'Talent recruitment');
});

test('NC verification email renders Norvex Cloud branding and support address', () => {
  const saved = { locale: process.env.NC_DEFAULT_LOCALE, brand: process.env.NC_BRAND_NAME };
  try {
    process.env.NC_DEFAULT_LOCALE = 'en';
    delete process.env.NC_BRAND_NAME;
    const mail = codeMailContent({ to: 'person@example.test', code: '654321' });
    assert.match(mail.subject, /NC Talent/);
    assert.match(mail.html, /Norvex/);
    assert.match(mail.html, /Cloud/);
    assert.match(mail.html, /#1179be/);
    assert.match(mail.html, /support@norvexcloud\.com/);
  } finally {
    saved.locale === undefined ? delete process.env.NC_DEFAULT_LOCALE : (process.env.NC_DEFAULT_LOCALE = saved.locale);
    saved.brand === undefined ? delete process.env.NC_BRAND_NAME : (process.env.NC_BRAND_NAME = saved.brand);
  }
});

test('production requires an explicit safe site identity before creating data', () => {
  const folder = mkdtempSync(join(tmpdir(), 'nc-site-config-'));
  const old = { NC_DATA_DIR: process.env.NC_DATA_DIR, NC_SITE_ID: process.env.NC_SITE_ID, NODE_ENV: process.env.NODE_ENV };
  try {
    process.env.NC_DATA_DIR = folder;
    Reflect.deleteProperty(process.env, 'NC_SITE_ID');
    Object.assign(process.env, { NODE_ENV: 'production' });
    assert.throws(() => getDb(), /NC_SITE_ID/);
    process.env.NC_SITE_ID = '../invalid';
    assert.throws(() => getDb(), /NC_SITE_ID/);
    assert.equal(existsSync(join(folder, 'site-id')), false);
    assert.equal(existsSync(join(folder, 'platform.sqlite')), false);
  } finally {
    closeDb();
    for (const [k, v] of Object.entries(old)) v === undefined ? Reflect.deleteProperty(process.env, k) : (process.env[k] = v);
    rmSync(folder, { recursive: true, force: true });
  }
});
