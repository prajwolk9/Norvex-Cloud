import type { Metadata } from "next";
import { cookies } from 'next/headers';

export async function generateMetadata():Promise<Metadata>{
 const zh=(await cookies()).get('site-language')?.value==='zh';
 return {title:zh?'招募机会':'Open opportunities',description:zh?'浏览当前开放的数据采集与标注招募机会，提交报名意向。':'Browse open data collection and annotation opportunities and submit your interest.'};
}

export default function OpportunitiesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
