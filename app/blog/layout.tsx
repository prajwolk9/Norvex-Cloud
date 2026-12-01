import type { Metadata } from "next";
import { cookies } from 'next/headers';

export async function generateMetadata():Promise<Metadata>{
 const zh=(await cookies()).get('site-language')?.value==='zh';
 return {title:zh?'博客':'Blog',description:zh?'来自团队的新闻、指南和更新。':'News, guides and updates from our team.'};
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
