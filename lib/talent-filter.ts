import type{Profile,Qualification,User}from'./types';

export interface TalentFilters{search?:string;country?:string;language?:string;skill?:string;qualification?:'any'|'qualified'|'needs_improvement'|'unassessed';profile?:'any'|'complete'|'incomplete';engagement?:'part_time'|'full_time'|'flexible'|'project'|'unspecified'}

const QUALIFICATIONS=new Set(['any','qualified','needs_improvement','unassessed']);
const PROFILES=new Set(['any','complete','incomplete']);
const ENGAGEMENTS=new Set(['part_time','full_time','flexible','project','unspecified']);
const ci=(v:string)=>v.toLowerCase();
const has=(v:string|undefined)=>v!==undefined&&v!==null&&String(v).length>0;
const completeProfile=(p:Profile|null)=>!!p&&has(p.country)&&has(p.city)&&has(p.languages)&&has(p.device)&&has(p.availability)&&p.consent===true;

export function parseTalentFilters(q:URLSearchParams):TalentFilters{
  const f:TalentFilters={};
  const text=(k:string)=>{const v=q.get(k);if(v===null)return;if(v.length>200)throw new Error(k);return v;};
  const search=text('search');if(search!==undefined)f.search=search;
  const country=text('country');if(country!==undefined)f.country=country;
  const language=text('language');if(language!==undefined)f.language=language;
  const skill=text('skill');if(skill!==undefined)f.skill=skill;
  const qv=q.get('qualification');if(qv!==null){if(!QUALIFICATIONS.has(qv))throw new Error('qualification');f.qualification=qv as TalentFilters['qualification'];}
  const pv=q.get('profile');if(pv!==null){if(!PROFILES.has(pv))throw new Error('profile');f.profile=pv as TalentFilters['profile'];}
  const engagement=q.get('engagement');if(engagement!==null){if(!ENGAGEMENTS.has(engagement))throw new Error('engagement');f.engagement=engagement as TalentFilters['engagement'];}
  return f;
}

export function filterTalent<T extends User&{profile:Profile|null;qualifications:Qualification[]}>(people:T[],filters:TalentFilters):T[]{
  return people.filter(u=>{
    if(u.role!=='candidate')return false;
    const p=u.profile,qs=u.qualifications||[];
    if(filters.engagement==='unspecified'&&p?.workPreferences?.engagement)return false;
    if(filters.engagement&&filters.engagement!=='unspecified'&&p?.workPreferences?.engagement!==filters.engagement)return false;
    if(filters.search){
      const s=ci(filters.search);
      const hay=[u.name,u.email,p?.country,p?.city,p?.languages,...qs.map(q=>q.skill)].filter(x=>has(x)).some(x=>ci(String(x)).includes(s));
      if(!hay)return false;
    }
    if(filters.country&&(!p||ci(p.country)!==ci(filters.country)))return false;
    if(filters.language&&(!p||!ci(p.languages).includes(ci(filters.language))))return false;
    if(filters.skill&&filters.qualification!=='unassessed'&&!qs.some(q=>q.skill===filters.skill))return false;
    const qf=filters.qualification;
    if(qf){
      const entries=filters.skill?qs.filter(q=>q.skill===filters.skill):qs;
      if(qf==='unassessed'){if(entries.length>0)return false;}
      else if(qf==='any'){if(filters.skill&&entries.length===0)return false;}
      else if(!entries.some(e=>e.status===qf))return false;
    }
    const pf=filters.profile;
    if(pf==='complete'&&!completeProfile(p))return false;
    if(pf==='incomplete'&&completeProfile(p))return false;
    return true;
  });
}
