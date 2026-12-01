import type { Metadata } from "next";
import { cookies } from 'next/headers';

export async function generateMetadata():Promise<Metadata>{
 const zh=(await cookies()).get('site-language')?.value==='zh';
 return {title:zh?'用户评价':'Testimonials',description:zh?'听听大家对我们的评价。':'What people say about working with us.'};
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
