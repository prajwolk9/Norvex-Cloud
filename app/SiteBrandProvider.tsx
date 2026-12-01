'use client';
import { createContext, useContext, type ReactNode } from 'react';
import type { Brand } from '../lib/types';
import { resolveBrand } from '../lib/brand';

const SiteBrandContext = createContext<Brand>(resolveBrand());

export function SiteBrandProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
  return <SiteBrandContext.Provider value={brand}>{children}</SiteBrandContext.Provider>;
}

export function useSiteBrand(): Brand {
  return useContext(SiteBrandContext);
}
