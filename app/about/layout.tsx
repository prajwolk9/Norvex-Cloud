import type { Metadata } from "next";
import { cookies } from 'next/headers';

export async function generateMetadata():Promise<Metadata>{
 const zh=(await cookies()).get('site-language')?.value==='zh';
 return {title:zh?'关于我们':'About us',description:zh?'了解我们的公司和人才库如何运作。':'Learn about our company and how the talent pool works.'};
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
