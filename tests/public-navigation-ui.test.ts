import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PublicNav from "../app/components/PublicNav";
import { SiteBrandProvider } from "../app/SiteBrandProvider";
import { SiteLanguageProvider } from "../app/useSiteLanguage";
import type { Brand } from "../lib/types";
import { companyHomeHref, siteHomeHref } from "../lib/public-site";

const flatBrand: Brand = {
  name: "Platform Talent",
  company: "Platform Corp",
  siteId: "primary",
  locale: "zh",
  shortMark: "PT",
  logoSrc: "/site/flat-logo.png",
  logoAlt: "Platform Corp",
  logoStyle: "flat",
  companyHomeUrl: "https://corp.example.test/",
  talentHomeUrl: "https://talent.example.test/",
  hideAccountOnCompanyNav: true,
};

const cropBrand: Brand = {
  name: "Partner Talent",
  company: "Partner Org",
  siteId: "partner",
  locale: "en",
  shortMark: "PO",
  logoSrc: "/site/crop-logo.jpg",
  logoAlt: "Partner Org",
  logoStyle: "crop",
  companyHomeUrl: "/",
  talentHomeUrl: "/talent",
  hideAccountOnCompanyNav: false,
};

function navigation(brand: Brand, variant: "company" | "talent", language: "en" | "zh") {
  return renderToStaticMarkup(
    createElement(SiteBrandProvider, {
      brand,
      children: createElement(SiteLanguageProvider, {
        language,
        children: createElement(PublicNav, { variant }),
      }),
    }),
  );
}

for (const brand of [flatBrand, cropBrand]) {
  for (const variant of ["company", "talent"] as const) {
    test(`${brand.siteId} ${variant} navigation retains brand asset, destination and pending account state`, () => {
      const markup = navigation(brand, variant, "en");
      const company = companyHomeHref(brand);
      const talent = siteHomeHref(brand);
      assert.match(markup, /<header\b/);
      assert.match(markup, /<nav\b/);
      assert.ok(markup.includes(`href="${company}"`));
      assert.ok(markup.includes(`href="${talent}"`));
      const logo = markup.match(/<a[^>]+class="rb-public-brand"[^>]*>/)?.[0];
      assert.ok(logo?.includes(`href="${company}"`), "company logo returns to the company home");
      assert.ok(markup.includes(brand.logoSrc!));
      if (brand.hideAccountOnCompanyNav && variant === "company") {
        assert.doesNotMatch(markup, /rb-public-account|rb-account-skeleton|aria-busy="true"/);
      } else {
        assert.match(markup, /aria-busy="true"/);
        assert.match(markup, /rb-account-skeleton/);
      }
      assert.doesNotMatch(markup, /href="\/login"/, "unknown session is not rendered as signed out");
      assert.doesNotMatch(markup, /undefined/);
    });
  }
}

test("public navigation language controls and pending account labels follow the active language", () => {
  const chinese = navigation(flatBrand, "talent", "zh");
  assert.match(chinese, /主导航/);
  assert.match(chinese, /选择语言/);
  assert.match(chinese, /正在加载账户状态/);
  const english = navigation(cropBrand, "talent", "en");
  assert.match(english, /Main navigation/);
  assert.match(english, /Choose language/);
  assert.match(english, /Loading account status/);
});
