import { cookies } from 'next/headers';
export async function generateMetadata(){return {title:(await cookies()).get('site-language')?.value==='zh'?'登录与注册':'Sign in and register'};}
export default function LoginLayout({children}:{children:React.ReactNode}){return children;}
