'use client';
import { useState } from 'react';
import { useSiteBrand } from '../SiteBrandProvider';

export default function BrandLogo({ name }: { name?: string }) {
  const brand = useSiteBrand();
  const [failedSource, setFailedSource] = useState('');
  const label = name || brand.name;
  const source = brand.logoSrc || '';
  const alt = brand.logoAlt || brand.company || label;
  if (!source || failedSource === source) {
    return <span className="nc-brand-lockup nc-brand-fallback">{brand.company || label}</span>;
  }
  if (brand.logoStyle === 'flat') {
    return (
      <span className="nc-brand-lockup">
        <span className="rb-logo-flat">
          <img
            src={source}
            alt={alt}
            width={brand.logoWidth || 740}
            height={brand.logoHeight || 240}
            onError={() => setFailedSource(source)}
          />
        </span>
      </span>
    );
  }
  return (
    <span className="nc-brand-lockup">
      <span className="nc-logo-crop">
        <img
          src={source}
          alt={alt}
          width={brand.logoWidth || 1320}
          height={brand.logoHeight || 1241}
          onError={() => setFailedSource(source)}
        />
      </span>
    </span>
  );
}
