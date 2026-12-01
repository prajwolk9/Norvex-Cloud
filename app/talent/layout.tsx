import type { Metadata } from "next";
import { cookies } from 'next/headers';

export async function generateMetadata():Promise<Metadata>{
 const zh=(await cookies()).get('site-language')?.value==='zh';
 return {title:zh?'人才招募':'Talent recruitment',description:zh?'建立人才档案，完成技能测评，接收匹配项目的邀请。':'Build your talent profile, complete skill assessments, and receive matching project invitations.'};
}

export default function TalentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
