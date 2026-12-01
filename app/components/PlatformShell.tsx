'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useSiteLanguage } from '../useSiteLanguage';
import { api } from '../../lib/client';
import type { MeResponse } from '../../lib/types';
import { useSiteBrand } from '../SiteBrandProvider';
import { siteHomeHref } from '../../lib/public-site';
import '../platform.css';
export default function PlatformShell({children,title,subtitle}:{children:ReactNode;title?:string;subtitle?:string}) {
 const {language,setLanguage}=useSiteLanguage('en');
 const brand=useSiteBrand();
 const [me,setMe]=useState<MeResponse|null>(null);
 useEffect(()=>{api<MeResponse>('/me').then(setMe).catch(()=>{});},[]);
 const activeBrand = me?.brand ?? brand;
 return <div className="nc-app"><header className="nc-top"><a href={siteHomeHref(activeBrand)} className="nc-brand"><span className="nc-symbol">{activeBrand.shortMark || 'PL'}</span><span>{activeBrand.name}<small>{activeBrand.company}</small></span></a><nav><a href="/talent">{language==='zh'?'参与方式':'How it works'}</a><Link href="/portal">{language==='zh'?'人员中心':'My workspace'}</Link>{me?.user && me.user.role!=='candidate' && <a href="/admin">{language==='zh'?'管理后台':'Admin'}</a>}<button onClick={()=>setLanguage(language==='zh'?'en':'zh')}>{language==='zh'?'EN':'中文'}</button>{me?.user?<button onClick={async()=>{await api('/auth/logout',{});window.location.href='/login';}}>{language==='zh'?'退出':'Sign out'}</button>:<a className="nc-button" href="/login">{language==='zh'?'登录':'Sign in'}</a>}</nav></header><main className="nc-main">{title&&<div className="nc-heading"><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>}{children}</main><footer className="nc-footer">{activeBrand.company} · {language==='zh'?'学习技能，准备项目机会。入池不保证获得任务。':'Build skills. Be ready for opportunities. Joining the pool does not guarantee work.'}</footer></div>
}
