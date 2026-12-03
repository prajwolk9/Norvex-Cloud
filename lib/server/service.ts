import { isRole, type AdminResponse, type Assessment, type Attempt, type Profile, type Project, type Invitation, type Qualification, type User, type Role, type Question } from '../types';
import { parseProfileExtensions, ProfileFieldError, type ProfileExtensions } from '../profile-fields';
import { languageSummary, availabilitySummary } from '../profile-catalog';
import { getDb, transaction, id, now, audit, notify } from './store';
import { getSession, handleAuth, hasCurrentSessionAccess } from './auth';
import { handleUpload, downloadFile } from './files';
import { sampleAssessments } from './seeds';
import { filterTalent, parseTalentFilters, type TalentFilters } from '../talent-filter';
import { handleOpportunities, myApplications } from './opportunities';
import { handleRatings } from './ratings';
import { handleContact } from './contact';
import { participantAttempt } from './views';
import { canReview, qaAttempt, qaReviewComments, submittedReviewScope } from './review';
import { resolveBrand } from '../brand';
import { resolvePublicSiteId } from '../public-site';
import { SITE_BRAND } from '../../site/config';
import { isAllowedRequestOrigin } from '../http-origin';
import { m034AnswerId, isRetiredM034Demo } from '../m034/protocol';
import { M034_COMMENT_LIMIT, M034_COMMENT_MAX_LENGTH, validM034CommentTarget } from '../m034/review-comments';
import { prepareM034, normalizeM034Answer, validateM034AnswerStructure, validateM034CandidateAnswer, sealM034Answer, formatM034Errors, projectM034Definition, sha256Content, m034Title, readM034KpopAudio, M034_KPOP_VERSION, M034_ANSWER_MAX_BYTES } from './m034';

class ApiError extends Error { constructor(public status:number,message:string){super(message);} }
function fail(status:number,message:string):never {throw new ApiError(status,message);}
function text(value:unknown,name:string,max=3000):string {
 if(typeof value!=='string'||value.trim().length===0||value.length>max)fail(400,`Please check ${name}. / 请检查${name}。`);
 return value.trim();
}
function integer(value:unknown,name:string,min:number,max:number){if(!Number.isInteger(value)||Number(value)<min||Number(value)>max)fail(400,`Invalid ${name}.`);return Number(value);}
type JsonRow={id?:string;user_id?:string;project_id?:string;data:string};
function json<T>(row:unknown):T|null {return row?JSON.parse((row as JsonRow).data) as T:null;}
function rows<T>(sql:string,...args:(string|number|null)[]):T[]{return getDb().prepare(sql).all(...args).map(r=>json<T>(r)!);}
function assessment(assessmentId:string){const a=json<Assessment>(getDb().prepare('SELECT data FROM assessments WHERE id=?').get(assessmentId));if(!a)fail(404,'Assessment not found. / 测评不存在。');return a;}
function projectQuestion(q:Question):Question {if(q.type!=='m034'||!q.m034)return q;return {...q,m034:{...q.m034,definition:projectM034Definition(q.m034.definition)}};}
function projectAssessment(a:Assessment):Assessment {return {...a,questions:a.questions.map(projectQuestion)};}
function sanitized(a:Assessment, reviewer=false):Assessment {
 return {...a,questions:a.questions.map(q=>{
  const question=projectQuestion({...q});
  delete question.answerKey;
  if(!reviewer)delete question.scoringGuide;
  return question;
 })};
}
type AttemptRow = { id: string; user_id: string; assessment_id: string; invitation_id: string | null; data: string };
function attemptFromRow(row: AttemptRow): Attempt {
 return {...json<Attempt>(row)!,id:row.id,userId:row.user_id,assessmentId:row.assessment_id,invitationId:row.invitation_id??undefined};
}
function attempt(attemptId:string,reviewer?:User):Attempt {
 const db=getDb();
 const row=reviewer?.role==='qa'
  ? db.prepare(`SELECT a.* FROM attempts a WHERE a.id=? AND ${submittedReviewScope}
      AND json_extract(a.data,'$.reviewerId')=? AND a.user_id<>?`).get(attemptId,reviewer.id,reviewer.id)
  : db.prepare('SELECT * FROM attempts WHERE id=?').get(attemptId);
 if(!row)fail(404,'Attempt not found.');
 return attemptFromRow(row as unknown as AttemptRow);
}
function qaDashboard(user:User):AdminResponse {
 const submissions=getDb().prepare(`
  SELECT a.*, s.data AS assessment_data FROM attempts a JOIN assessments s ON s.id=a.assessment_id
  WHERE ${submittedReviewScope}
 `).all() as unknown as (AttemptRow & {assessment_data:string})[];
 const assessments=new Map<string,Assessment>();
 const attempts=submissions.map(row=>{
  let test=assessments.get(row.assessment_id);
  if(!test){
   test=sanitized(JSON.parse(row.assessment_data) as Assessment,true);
   assessments.set(row.assessment_id,test);
  }
  return qaAttempt(attemptFromRow(row),test.questions,user.id);
 });
 return {user,users:[],attempts,assessments:[...assessments.values()],projects:[],invitations:[],audit:[],
  stats:{participants:0,pendingReviews:attempts.filter(a=>a.status==='submitted').length,qualified:0,projects:0}};
}
function allowQaEndpoint(user:User,path:string[],method:string):void {
 const [area,resource,,action]=path;
 const allowedRead=method==='GET'&&(
  (area==='admin'&&path.length===1)||
  (area==='files'&&path.length===2)||
  (area==='assessments'&&(path.length===2||(path.length===4&&path[2]==='m034-audio')))
 );
 const allowedReview=method==='POST'&&area==='admin'&&resource==='attempts'&&path.length===4&&
  (action==='review'||action==='m034-comments');
 if(!allowedRead&&!allowedReview)fail(403,'You do not have permission. / 没有操作权限。');
 verified(user);
}
function saveAttempt(a:Attempt){getDb().prepare('UPDATE attempts SET data=? WHERE id=?').run(JSON.stringify(a),a.id);}
function invitation(invitationId:string){const row=getDb().prepare('SELECT * FROM invitations WHERE id=?').get(invitationId) as unknown as JsonRow|undefined;if(!row)fail(404,'Invitation not found.');return {...json<Invitation>(row)!,userId:row.user_id!};}
function saveInvitation(i:Invitation){getDb().prepare('UPDATE invitations SET data=? WHERE id=?').run(JSON.stringify(i),i.id);}
function withProjectStatus(i:Invitation):Invitation {const p=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(i.projectId));const trial=json<Assessment>(getDb().prepare('SELECT data FROM assessments WHERE id=?').get(i.trialAssessmentId));return {...i,projectStatus:p?.status==='open'?'open' as const:'closed' as const,trialPublished:trial?.published===true,trialMaxAttempts:trial?.maxAttempts};}
function profile(userId:string){return json<Profile>(getDb().prepare('SELECT data FROM profiles WHERE user_id=?').get(userId));}
function qualifications(userId:string){return rows<Qualification>('SELECT data FROM qualifications WHERE user_id=?',userId);}
function basicPassed(userId:string){return rows<Attempt>('SELECT data FROM attempts WHERE user_id=?',userId).some(a=>a.kind==='basic'&&a.status==='graded'&&a.passed===true);}
function complete(p:Profile|null){return !!p&&!!(p.country&&p.city&&p.languages&&p.device&&p.availability&&p.consent);}
function allow(user:User,roles:Role[]){if(!roles.includes(user.role))fail(403,'You do not have permission. / 没有操作权限。');}
function verified(user:User){if(!user.emailVerified)fail(403,'Verify your email before continuing. / 请先验证邮箱。');}
function own(a:Attempt,user:User){if(a.userId!==user.id)fail(403,'This attempt belongs to another participant.');}
function csrf(request:Request){
 const origin=request.headers.get('origin');
 if(!isAllowedRequestOrigin(origin)||request.headers.get('sec-fetch-site')==='cross-site')fail(403,'Invalid request origin.');
}
async function body(request:Request,maxBytes=65536):Promise<Record<string,unknown>> {
 if(!request.headers.get('content-type')?.includes('application/json'))fail(415,'JSON required.');
 if(Number(request.headers.get('content-length')||0)>maxBytes)fail(413,'Request too large.');
 const reader=request.body?.getReader();let total=0;const chunks:Uint8Array[]=[];
 if(reader){for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>maxBytes){await reader.cancel();fail(413,'Request too large.');}chunks.push(value);}}
 let parsed:unknown;try{parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid JSON.');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))fail(400,'Invalid request.');return parsed as Record<string,unknown>;
}
function seed(){if(process.env.NC_SEED_SAMPLES!=='1'||process.env.NODE_ENV==='production')return;transaction(()=>{for(const a of sampleAssessments)getDb().prepare('INSERT OR IGNORE INTO assessments(id,data) VALUES(?,?)').run(a.id,JSON.stringify(a));});}
function cleanM034Answer(v:string,q:Question,user:User,current:Attempt,language:'en'|'zh'):string{
 if(new TextEncoder().encode(v).byteLength>M034_ANSWER_MAX_BYTES)fail(413,'M034 answer is too large.');
 let parsed:unknown;try{parsed=JSON.parse(v);}catch{fail(400,'Invalid M034 answer.');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))fail(400,'Invalid M034 answer.');
 const spec=q.m034!;
 if((parsed as Record<string,unknown>).attemptId!==m034AnswerId(current.id)||(parsed as Record<string,unknown>).questionVersionId!==spec.questionVersionId)fail(409,'M034 attempt or question version mismatch. Reload the matching saved attempt. / 作答ID或题目版本不匹配，请重新打开对应实训。');
 const normalized=normalizeM034Answer(parsed as Record<string,unknown>,{attemptId:current.id,questionVersionId:spec.questionVersionId,userName:user.name,role:user.role,createdAt:current.createdAt});
 const check=validateM034AnswerStructure(normalized,spec.definition);
 if(!check.ok)fail(400,formatM034Errors(check.errors,check.errors.length,language));
 return JSON.stringify(normalized);
}
function cleanAnswers(value:unknown,a:Assessment,user:User,current:Attempt,language:'en'|'zh'){
 if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'Invalid answers.');const out:Record<string,string>={};
 for(const q of a.questions){const v=(value as Record<string,unknown>)[q.id];if(v===undefined)continue;if(typeof v!=='string')fail(400,'Invalid answers.');if(q.type==='m034'){out[q.id]=cleanM034Answer(v,q,user,current,language);continue;}if(v.length>10000)fail(400,'Answer is too long.');if(q.type==='choice'&&v!==''&&!q.options?.includes(v))fail(400,'Invalid choice.');out[q.id]=v;}
 return out;
}
function sealM034Submission(raw:string,q:Question,user:User,current:Attempt,submittedAt:string,language:'en'|'zh'):string{
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{fail(400,'Invalid M034 answer.');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))fail(400,'Invalid M034 answer.');
 const spec=q.m034!;
 const normalized=normalizeM034Answer(parsed as Record<string,unknown>,{attemptId:current.id,questionVersionId:spec.questionVersionId,userName:user.name,role:user.role,createdAt:current.createdAt});
 const check=validateM034CandidateAnswer(normalized,spec.definition);
 if(!check.ok)fail(400,formatM034Errors(check.errors,check.errors.length,language));
 normalized.submittedAt=submittedAt;
 const start=Date.parse(current.createdAt),end=Date.parse(submittedAt);
 normalized.durationMs=Number.isFinite(start)&&Number.isFinite(end)?Math.max(0,Math.min(86400000,end-start)):0;
 return JSON.stringify(sealM034Answer(normalized));
}
function result(a:Attempt,test:Assessment,scores:Record<string,number>,feedback:string,user:User,automatic=false){
 const score=Object.values(scores).reduce((s,n)=>s+n,0);const graded:Attempt={...a,scores,score,passed:score>=test.passScore,status:'graded',feedback,revision:a.revision+1};
 saveAttempt(graded);
 if(test.kind==='professional'){
  const previous=qualifications(a.userId!).find(q=>q.skill===test.skill);
  // Never downgrade an existing qualification just because another assessment was failed.
  if(graded.passed||!previous||previous.status!=='qualified'){
   const q:Qualification={skill:test.skill,status:graded.passed?'qualified':'needs_improvement',score,assessmentId:test.id,attemptId:a.id,updatedAt:now()};
   getDb().prepare('INSERT INTO qualifications(id,user_id,skill,data) VALUES(?,?,?,?) ON CONFLICT(user_id,skill) DO UPDATE SET data=excluded.data').run(id(),a.userId!,test.skill,JSON.stringify(q));
  }
 }
 if(test.kind==='trial'){
  if(!a.invitationId)fail(409,'Missing project invitation.');const inv=invitation(a.invitationId);
  const project=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(inv.projectId));
  if(!project)fail(404,'Project not found.');
  if(inv.status!=='qualified'){
   const simulation=inv.directAssigned===true;
   if(graded.passed&&!simulation){
    // Earlier admissions can carry directAssigned. Only finalized simulation results are exempt.
    const occupied=rows<Invitation>('SELECT data FROM invitations WHERE project_id=?',project.id)
     .filter(i=>i.status==='qualified'&&i.simulationResult!==true).length;
    if(occupied>=project.slots)fail(409,'Project places are full. Review capacity before grading.');
   }
   saveInvitation({...inv,status:graded.passed?'qualified':'needs_improvement',simulationResult:simulation?true:undefined});
  }
 }
 notify(a.userId!,`${test.title}: ${graded.passed?'Passed / 已通过':'Feedback available / 查看反馈'}. ${feedback}`);
 audit(user.id,'attempt.graded',a.id,{score,passed:graded.passed,assessmentVersion:test.version,scoringMethod:automatic?'automatic':'manual'});return graded;
}
function validateAssessment(data:Record<string,unknown>, draft=false):Assessment {
 const field=(value:unknown,name:string,max:number)=>{
  if(!draft)return text(value,name,max);
  if(typeof value!=='string'||value.length>max)fail(400,`Please check ${name}. / 请检查${name}。`);
  return value.trim();
 };
 const kind=data.kind;if(!['basic','professional','trial'].includes(String(kind)))fail(400,'Invalid assessment kind.');
 if(!Array.isArray(data.questions)||(!draft&&!data.questions.length)||data.questions.length>30)fail(400,'Add 1–30 questions.');
 const seen=new Set<string>();
 const questions=data.questions.map((raw:unknown,index:number)=>{
  if(!raw||typeof raw!=='object')fail(400,'Invalid question.');const q=raw as Record<string,unknown>;
  const qid=typeof q.id==='string'?q.id:`q${index+1}`;if(!/^[a-zA-Z0-9_-]{1,64}$/.test(qid)||['__proto__','constructor','prototype'].includes(qid)||seen.has(qid))fail(400,'Question IDs must be unique and non-reserved.');seen.add(qid);
  const type=q.type;if(type==='m034')fail(400,'M034 questions must be published through the dedicated preview and review flow. / M034 题目须通过专用预览审核发布入口。');if(type!=='choice'&&type!=='text')fail(400,'Invalid question type.');
  const clean={id:qid,prompt:field(q.prompt,'question',2000),type,maxPoints:integer(q.maxPoints,'points',1,100)};
  if(type==='choice'){
   if(!Array.isArray(q.options)||(!draft&&q.options.length<2)||q.options.length>8)fail(400,'Add 2–8 choices.');
   const options=q.options.map((s:unknown)=>field(s,'choice',500));
   const answerKey=q.answerKey===undefined?'':field(q.answerKey,'answer key',500);
   if(!draft&&(new Set(options).size!==options.length||!options.includes(answerKey)))fail(400,'Choose a valid answer key and unique options.');
   return {...clean,type:'choice' as const,options,answerKey};
  }
  const scoringGuide=q.scoringGuide===undefined||q.scoringGuide===''?undefined:field(q.scoringGuide,'scoring guide',2000);
  return {...clean,type:'text' as const,...(scoringGuide?{scoringGuide}:{})};
 });
 if(!draft&&questions.reduce((s,q)=>s+q.maxPoints,0)!==100)fail(400,'Question points must total 100. / 题目总分须为100。');
 let materials:Assessment['materials']=[];
 if(data.materials!==undefined){
  if(!Array.isArray(data.materials)||data.materials.length>20)fail(400,'Invalid material.');
  materials=data.materials.map((m:unknown)=>{
   if(!m||typeof m!=='object'||Array.isArray(m))fail(400,'Invalid material.');
   const v=m as Record<string,unknown>;
   if(v.body!==undefined&&typeof v.body!=='string'||v.url!==undefined&&typeof v.url!=='string')fail(400,'Invalid material.');
   if(typeof v.body==='string'&&v.body.length>20000)fail(400,'Invalid material.');
   const rawUrl=typeof v.url==='string'?v.url.trim():undefined;let url:string|undefined;
   if(rawUrl){let parsed:URL;try{parsed=new URL(rawUrl);}catch{fail(400,'Material links must use HTTPS.');}if(parsed.protocol!=='https:'||!parsed.hostname)fail(400,'Material links must use HTTPS.');url=parsed.toString();}
   return {title:field(v.title,'material title',200),body:typeof v.body==='string'?v.body:'',...(url?{url}:{})};
  });
 }
 return {id:id(),title:field(data.title,'title',180),description:field(data.description,'description',3000),kind:kind as Assessment['kind'],skill:kind==='basic'?'basic':field(data.skill,'skill',100),version:1,passScore:integer(data.passScore,'pass score',1,100),maxAttempts:integer(data.maxAttempts??3,'attempt limit',1,10),materials,questions,published:data.published===true,isSample:false};
}
function exportCsv(user:User,request:Request){
 allow(user,['admin','manager']);
 let filters:TalentFilters;
 try{filters=parseTalentFilters(new URL(request.url).searchParams);}catch{fail(400,'Invalid talent filters.');}
 const candidates=getDb().prepare('SELECT id,name,email FROM users WHERE role=? ORDER BY created_at DESC').all('candidate') as unknown as {id:string;name:string;email:string}[];
 const people=candidates.map(person=>({...person,role:'candidate' as const,emailVerified:false,profile:profile(person.id),qualifications:qualifications(person.id)}));
 const all=filterTalent(people,filters);
 const cell=(value:unknown)=>{
  const raw=String(value??''),prefix=raw.replace(/^[\uFEFF\s]+/,'');
  const dangerous=/^[\t\r\n]/.test(raw)||/^[=+\-@]/.test(prefix);
  return '"'+(dangerous?"'"+raw:raw).replace(/"/g,'""')+'"';
 };
 const lines=[['ID','Name','Email','Country','Languages','Device','Availability','Qualified skills'],...all.map(person=>[
  person.id,person.name,person.email,person.profile?.country,person.profile?.languages,person.profile?.device,person.profile?.availability,
  person.qualifications.filter(q=>q.status==='qualified').map(q=>q.skill).join('; ')
 ])];
 audit(user.id,'talent.export','all',{count:all.length,filters:Object.keys(filters)});
 const exportName = /^[a-zA-Z0-9._-]{1,64}\.csv$/.test(SITE_BRAND.exportFilename) ? SITE_BRAND.exportFilename : 'talent-export.csv';
 return new Response('\uFEFF'+lines.map(line=>line.map(cell).join(',')).join('\r\n'),{headers:{
  'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="${exportName}"`,'Cache-Control':'no-store'
 }});
}

export async function platform(request:Request,path:string[]):Promise<Response>{
 try{
  if(!['GET','HEAD'].includes(request.method))csrf(request);
  const method=request.method,key=path.join('/');
  const language=/(?:^|;\s*)site-language=en(?:;|$)/.test(request.headers.get('cookie')||'')?'en':'zh';
  if(process.env.NODE_ENV==='production'&&rows<Assessment>('SELECT data FROM assessments').some(a=>a.isSample))fail(503,'Production requires a clean data directory without development samples.');
  if(path[0]==='auth'){if(method!=='POST')fail(405,'Method not allowed.');return await handleAuth(request,path[1]||'');}
  seed();const user=getSession(request);
  if(key==='me'&&method==='GET')return Response.json({user,brand:resolveBrand(resolvePublicSiteId(process.env.NC_SITE_ID,process.env.NC_PUBLIC_SITE_ID),{name:process.env.NC_BRAND_NAME,company:process.env.NC_COMPANY_NAME,locale:process.env.NC_DEFAULT_LOCALE}),development:process.env.NC_DEV_MAIL==='1'&&process.env.NODE_ENV!=='production'});
  if(user?.role==='qa')allowQaEndpoint(user,path,method);
  if(path[0]==='contact'||(path[0]==='admin'&&path[1]==='messages')){
   const contactResponse=await handleContact(request,path,user);
   if(contactResponse)return contactResponse;
  }
  if(path[0]==='admin'&&path[1]==='ratings'){
   const ratingResponse=await handleRatings(request,path,user);
   if(ratingResponse)return ratingResponse;
  }
  if(path[0]==='opportunities'||(path[0]==='admin'&&path[1]==='opportunities')){
   const opportunityResponse=await handleOpportunities(request,path,user);
   if(opportunityResponse)return opportunityResponse;
  }
  if(!user)fail(401,'Sign in to continue. / 请先登录。');
  const write=<T>(operation:()=>T):T=>transaction(()=>{
   if(!hasCurrentSessionAccess(request,user))fail(403,'You do not have permission. / 没有操作权限。');
   return operation();
  });
  if(key==='dashboard'&&method==='GET'){
   const p=profile(user.id);return Response.json({user,profile:p,profileComplete:complete(p),basicPassed:basicPassed(user.id),assessments:rows<Assessment>('SELECT data FROM assessments').filter(a=>a.published&&a.kind!=='trial').map(a=>sanitized(a)),attempts:rows<Attempt>('SELECT data FROM attempts WHERE user_id=?',user.id).map(participantAttempt),qualifications:qualifications(user.id),invitations:rows<Invitation>('SELECT data FROM invitations WHERE user_id=?',user.id).map(withProjectStatus),learningProgress:getDb().prepare('SELECT assessment_id AS assessmentId,version,completed_at AS completedAt FROM learning_progress WHERE user_id=?').all(user.id),notifications:getDb().prepare('SELECT id,message,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50').all(user.id),applications:myApplications(user.id)});
  }
  if(key==='profile'&&method==='PATCH'){
   verified(user);
   const data=await body(request);if(data.consent!==true)fail(400,'Please confirm consent.');
   const previous=profile(user.id);
   const base:Profile={country:text(data.country,'country',100),city:text(data.city,'city',100),languages:text(data.languages,'languages',300),timezone:text(data.timezone,'timezone',100),device:text(data.device,'device',200),experience:typeof data.experience==='string'?data.experience.slice(0,5000):'',availability:text(data.availability,'availability',300),consent:true};
   // Validate extension fields only after the existing base-field checks so the
   // original error precedence (and the completeness gate) is unchanged. Unknown
   // top-level fields such as `role`/`qualifications` are still ignored here.
   let extensions:ProfileExtensions;
   try{extensions=parseProfileExtensions(data,previous);}catch(error){if(error instanceof ProfileFieldError)fail(400,error.message);throw error;}
   if(Object.prototype.hasOwnProperty.call(data,'languageSkills')&&extensions.languageSkills?.length)base.languages=languageSummary(extensions.languageSkills);
   if(Object.prototype.hasOwnProperty.call(data,'workPreferences')&&extensions.workPreferences?.engagement)base.availability=availabilitySummary(extensions.workPreferences,extensions.weeklyHours);
   if(Object.prototype.hasOwnProperty.call(data,'workExperience')&&extensions.workExperience?.length)base.experience=extensions.workExperience.map(item=>[item.role,item.organization,item.description].filter(Boolean).join(' — ')).join('\n').slice(0,5000);
   if(data.experienceStatus==='none')base.experience='';
   const p:Profile={...base,...extensions};
   write(()=>{getDb().prepare('INSERT INTO profiles(user_id,data) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data').run(user.id,JSON.stringify(p));audit(user.id,'profile.updated',user.id,{consentVersion:'2026-11-v1'});});return Response.json({profile:p});
  }
  if(path[0]==='assessments'&&method==='GET'&&(path.length===2||(path.length===4&&path[2]==='m034-audio'))){
   const qa=user.role==='qa';
   const staff=user.role==='admin'||user.role==='manager';
   const a=qa
    ? json<Assessment>(getDb().prepare(`
       SELECT s.data FROM assessments s WHERE s.id=? AND EXISTS (
        SELECT 1 FROM attempts a WHERE a.assessment_id=s.id AND ${submittedReviewScope}
       )`).get(path[1]))
    : assessment(path[1]);
   if(!a)fail(404,'Assessment not found. / 测评不存在。');
   if(!staff&&!qa){
    const hasAttempt=rows<Attempt>('SELECT data FROM attempts WHERE user_id=?',user.id).some(t=>t.assessmentId===a.id);
    if(a.kind==='trial'){
     const hasInvitation=rows<Invitation>('SELECT data FROM invitations WHERE user_id=?',user.id).some(i=>i.trialAssessmentId===a.id&&['accepted','qualified','needs_improvement'].includes(i.status));
     if(!hasAttempt&&!hasInvitation)fail(403,'A project invitation is required.');
    }else if(!a.published&&!hasAttempt)fail(404,'Assessment not available.');
   }
   if(path.length===2)return Response.json({assessment:staff?projectAssessment(a):sanitized(a,qa)});
   verified(user);
   const question=a.questions.find(q=>q.type==='m034'&&q.m034?.questionVersionId===M034_KPOP_VERSION);
   if(!question)fail(404,'Audio not found. / 找不到音频。');
   const bytes=readM034KpopAudio(path[3]);
   if(!bytes)fail(404,'Audio not found. / 找不到音频。');
   return new Response(bytes,{headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(key==='attempts'&&method==='POST'){
   allow(user,['candidate']);verified(user);
   const data=await body(request),assessmentId=text(data.assessmentId,'assessment ID',100);
   const created=write(()=>{
    const test=assessment(assessmentId);
    const requestedInvitationId=typeof data.invitationId==='string'?data.invitationId.trim():'';
    const matching=test.kind==='trial'&&requestedInvitationId
     ? json<Invitation>(getDb().prepare('SELECT data FROM invitations WHERE id=? AND user_id=?').get(requestedInvitationId,user.id))
     : null;
    const inv=matching&&matching.trialAssessmentId===test.id&&['accepted','needs_improvement'].includes(matching.status)
     ? matching : null;
    if(inv?.directAssigned!==true&&!complete(profile(user.id)))fail(400,'Complete your profile first. / 请先完善资料。');
    if(test.isSample&&process.env.NODE_ENV==='production')fail(403,'Sample assessments are only available in development.');
    if(inv?.directAssigned!==true&&test.kind!=='basic'&&!basicPassed(user.id))fail(403,'Complete the basic assessment first. / 请先通过基础测评。');
    if(test.kind==='trial'){
     text(data.invitationId,'invitation ID',100);
     if(!inv)fail(403,'Accept the matching project invitation first.');
     const project=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(inv.projectId));
     if(project?.status!=='open')fail(409,'Project is closed.');
    }
    const all=rows<Attempt>('SELECT data FROM attempts WHERE user_id=? AND assessment_id=? AND invitation_id IS ?',user.id,test.id,inv?.id??null);
    const draft=all.find(a=>a.status==='draft');if(draft)return draft;
    if(!test.published)fail(403,'Assessment is not published.');
    if(all.some(a=>a.status==='submitted'))fail(409,'Your submission is awaiting review.');
    if(all.some(a=>a.passed))fail(409,'You have already passed this assessment.');
    if(all.length>=test.maxAttempts)fail(409,'Attempt limit reached. Contact the coordinator for review. / 已达到次数上限，请联系协调员。');
    const a:Attempt={id:id(),userId:user.id,assessmentId:test.id,assessmentTitle:test.title,kind:test.kind,skill:test.skill,...(inv?{invitationId:inv.id}:{}),status:'draft',answers:{},score:null,passed:null,feedback:'',createdAt:now(),files:[],revision:0};
    getDb().prepare('INSERT INTO attempts(id,user_id,assessment_id,invitation_id,data) VALUES(?,?,?,?,?)').run(a.id,user.id,test.id,inv?.id||null,JSON.stringify(a));audit(user.id,'attempt.started',a.id);return a;
   });return Response.json({attempt:participantAttempt(created)});
  }
  if(path[0]==='attempts'&&path.length>=2){
   verified(user);const a=attempt(path[1]);own(a,user);
   if(path[2]==='files'&&method==='POST')return await handleUpload(request,user,a.id);
   if(path.length===2&&method==='PATCH'){
    const requestLimit=assessment(a.assessmentId).questions.some(q=>q.type==='m034')?524288:65536;
    const data=await body(request,requestLimit);const saved=write(()=>{const current=attempt(a.id);if(current.status!=='draft')fail(409,'Submitted answers cannot be edited.');if(data.revision!==current.revision)fail(409,'Revision conflict: a newer draft was saved. Reload before saving. / 存在更新版本，请重新加载。');const answers=cleanAnswers(data.answers,assessment(current.assessmentId),user,current,language);const updated={...current,answers,revision:current.revision+1};saveAttempt(updated);return updated;});return Response.json({attempt:participantAttempt(saved)});
   }
   if(path[2]==='submit'&&method==='POST'){
    const submitted=write(()=>{const current=attempt(a.id);if(current.status!=='draft')return current;const test=assessment(current.assessmentId);
    if(test.kind==='trial'){if(!current.invitationId)fail(409,'Missing project invitation.');const inv=invitation(current.invitationId);const project=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(inv.projectId));if(project?.status!=='open')fail(409,'Project is closed.');}
    const m034Q=test.questions.find(q=>q.type==='m034');
    if(m034Q){const raw=current.answers[m034Q.id];if(!raw||!raw.trim())fail(400,'Please answer every question before submitting. / 请完成所有题目。');const submittedAt=now();const sealed=sealM034Submission(raw,m034Q,user,current,submittedAt,language);const ready:Attempt={...current,answers:{...current.answers,[m034Q.id]:sealed},status:'submitted',submittedAt,revision:current.revision+1};saveAttempt(ready);audit(user.id,'attempt.submitted',a.id);notify(user.id,'Submission received. Your work is awaiting review. / 已收到提交，等待审核。');return ready;}
    if(test.questions.some(q=>!current.answers[q.id]?.trim()))fail(400,'Please answer every question before submitting. / 请完成所有题目。');
    const ready:Attempt={...current,status:'submitted',submittedAt:now(),revision:current.revision+1};saveAttempt(ready);audit(user.id,'attempt.submitted',a.id);
    if(test.questions.every(q=>q.type==='choice'))return result(ready,test,Object.fromEntries(test.questions.map(q=>[q.id,ready.answers[q.id]===q.answerKey?q.maxPoints:0])),'Automatic scoring / 客观题自动评分',user,true);
    notify(user.id,'Submission received. Your work is awaiting review. / 已收到提交，等待审核。');return ready;});return Response.json({attempt:participantAttempt(submitted)});
   }
  }
  if(path[0]==='files'&&path.length===2&&method==='GET')return downloadFile(request,user,path[1]);
  if(path[0]==='learning'&&path[2]==='complete'&&method==='POST'){
   allow(user,['candidate']);verified(user);
   const data=await body(request),test=assessment(path[1]),version=integer(data.version,'version',1,1000000);
   if(test.isSample&&process.env.NODE_ENV==='production')fail(403,'Sample assessments are only available in development.');
   if(version!==test.version)fail(409,'Assessment version mismatch. Reload the materials. / 内容已更新，请重新加载。');
   if(!test.materials.length)fail(400,'This assessment has no learning materials.');
   const ownAttempt=rows<Attempt>('SELECT data FROM attempts WHERE user_id=?',user.id).some(t=>t.assessmentId===test.id);
   if(test.kind==='trial'){
    if(!ownAttempt&&!rows<Invitation>('SELECT data FROM invitations WHERE user_id=?',user.id).some(i=>i.trialAssessmentId===test.id&&['accepted','qualified','needs_improvement'].includes(i.status)))fail(403,'A project invitation is required.');
   }else if(!test.published&&!ownAttempt)fail(404,'Assessment not available.');
   const progress=write(()=>{
    const existing=getDb().prepare('SELECT completed_at FROM learning_progress WHERE user_id=? AND assessment_id=? AND version=?').get(user.id,test.id,version) as {completed_at:string}|undefined;
    if(existing)return {assessmentId:test.id,version,completedAt:existing.completed_at};
    const completedAt=now();getDb().prepare('INSERT OR IGNORE INTO learning_progress(user_id,assessment_id,version,completed_at) VALUES(?,?,?,?)').run(user.id,test.id,version,completedAt);
    audit(user.id,'learning.completed',test.id,{version});return {assessmentId:test.id,version,completedAt};
   });
   return Response.json({progress});
  }
  if(path[0]==='invitations'&&path[2]==='respond'&&method==='POST'){
   allow(user,['candidate']);verified(user);
   const data=await body(request);if(typeof data.accept!=='boolean')fail(400,'Invalid response.');
   const updated=write(()=>{const inv=invitation(path[1]);if(inv.userId!==user.id)fail(403,'Not your invitation.');if(inv.status!=='invited')fail(409,'Invitation already answered.');const project=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(inv.projectId));if(project?.status!=='open')fail(409,'Project is closed.');const next={...inv,status:data.accept?'accepted' as const:'declined' as const};saveInvitation(next);audit(user.id,'invitation.responded',inv.id,{accepted:data.accept});return next;});return Response.json({invitation:updated});
  }
  if(path[0]==='admin'){
   allow(user,['admin','manager','qa']);verified(user);
   if(key==='admin'&&method==='GET'&&user.role==='qa')return Response.json(qaDashboard(user));
   if(key==='admin/export'&&method==='GET')return exportCsv(user,request);
   if(key==='admin'&&method==='GET'){
    const attempts=rows<Attempt>('SELECT data FROM attempts');
    const users=(getDb().prepare('SELECT id,name,email,role,email_verified FROM users ORDER BY created_at DESC').all() as unknown as {id:string;name:string;email:string;role:Role;email_verified:number}[]).map(u=>({id:u.id,name:u.name,email:u.email,role:u.role,emailVerified:!!u.email_verified,profile:profile(u.id),qualifications:qualifications(u.id)}));
    const names=new Map(users.map(u=>[u.id,u.name]));
    const assessments=rows<Assessment>('SELECT data FROM assessments').map(projectAssessment);
    const projects=rows<Project>('SELECT data FROM projects');
    return Response.json({user,users,attempts:attempts.map(a=>({...a,userName:names.get(a.userId!)||'Participant'})),assessments,projects,invitations:rows<Invitation>('SELECT data FROM invitations').map(withProjectStatus),audit:user.role==='admin'?getDb().prepare('SELECT id,action,actor_id AS actorId,created_at AS createdAt FROM audit ORDER BY created_at DESC LIMIT 50').all():[],stats:{participants:users.filter(u=>u.role==='candidate').length,pendingReviews:attempts.filter(a=>a.status==='submitted').length,qualified:users.filter(u=>u.qualifications.some(q=>q.status==='qualified')).length,projects:projects.filter(p=>p.status==='open').length}});
   }
   if(key==='admin/assessments'&&method==='POST'){allow(user,['admin','manager']);const a=validateAssessment(await body(request));write(()=>{getDb().prepare('INSERT INTO assessments(id,data) VALUES(?,?)').run(a.id,JSON.stringify(a));audit(user.id,'assessment.created',a.id,{published:a.published});});return Response.json({assessment:a},{status:201});}
   if(path[1]==='assessment-editor'&&(path.length===2||path.length===3)&&method==='POST'){
    allow(user,['admin','manager']);
    const data=await body(request);
    if(typeof data.published!=='boolean')fail(400,'Choose whether to save a draft or publish. / 请选择保存草稿或发布。');
    const draft=data.published===false;
    const form=validateAssessment(data,draft);
    if(form.kind==='trial')fail(400,'Use the simulation training editor. / 请使用模拟培训编辑器。');
    const saved=write(()=>{
     const existing=path[2]?assessment(path[2]):undefined;
     if(existing&&(existing.kind==='trial'||existing.published||existing.draftRevision===undefined||existing.isSample||
      getDb().prepare('SELECT 1 FROM attempts WHERE assessment_id=? LIMIT 1').get(existing.id))){
      fail(409,'This version cannot be edited. Copy it to start a new version. / 此版本不可编辑，请复制为新版本。');
     }
     if(existing&&existing.draftRevision!==data.draftRevision)fail(409,'This draft was changed elsewhere. Reopen it before saving. / 此草稿已在其他位置更新，请重新打开。');
     const copiedFrom=existing?.copiedFrom??(!existing&&data.copiedFrom!==undefined?text(data.copiedFrom,'source assessment',100):undefined);
     const source=copiedFrom?assessment(copiedFrom):undefined;
     if(source&&(source.kind==='trial'||source.draftRevision!==undefined||
      (!draft&&(source.kind!==form.kind||source.skill!==form.skill))))fail(400,'Choose a published-version source of the same type and skill. / 新版本须沿用原测评的类型和技能。');
     const family=source?.versionFamily??source?.id;
     let version=existing?.version??1;
     if(family){
      const last=getDb().prepare(`SELECT MAX(CAST(json_extract(data,'$.version') AS INTEGER)) AS version
       FROM assessments WHERE (id=? OR json_extract(data,'$.versionFamily')=?) AND json_extract(data,'$.draftRevision') IS NULL`).get(family,family);
      version=Math.max(Number(last?.version??0),source?.version??1)+1;
     }
     const next:Assessment={...form,id:existing?.id??form.id,version,
      ...(family?{versionFamily:family,copiedFrom}:{}),
      ...(draft?{draftRevision:(existing?.draftRevision??0)+1}:{})};
     if(existing)getDb().prepare('UPDATE assessments SET data=? WHERE id=?').run(JSON.stringify(next),next.id);
     else getDb().prepare('INSERT INTO assessments(id,data) VALUES(?,?)').run(next.id,JSON.stringify(next));
     audit(user.id,draft?'assessment.draft.saved':'assessment.version.published',next.id,{version,copiedFrom});
     return next;
    });
    return Response.json({assessment:saved},{status:path.length===3?200:201});
   }
   if(path[1]==='assessments'&&path[3]==='state'&&method==='POST'){
    allow(user,['admin','manager']);const data=await body(request);
    if(typeof data.published!=='boolean')fail(400,'Invalid published value.');
    write(()=>{const a=assessment(path[2]);if(a.draftRevision!==undefined)fail(409,'Use the editor to check and publish this draft. / 请在编辑器内检查并发布草稿。');if(data.published&&a.questions.some(q=>isRetiredM034Demo(q.m034?.questionVersionId)))fail(409,'This M034 demo has been retired. / 此 M034 旧演示题已归档。');if(a.published===data.published)return;getDb().prepare('UPDATE assessments SET data=? WHERE id=?').run(JSON.stringify({...a,published:data.published as boolean}),a.id);audit(user.id,'assessment.publish.changed',a.id,{from:a.published,to:data.published});});return Response.json({ok:true});
   }
   if(path.length===4&&path[1]==='attempts'&&path[3]==='assign'&&method==='POST'){
    allow(user,['admin','manager']);const data=await body(request);const reviewerId=text(data.reviewerId,'reviewer',100);
    write(()=>{
     const reviewer=getDb().prepare('SELECT role,email_verified FROM users WHERE id=?').get(reviewerId);
     if(!reviewer||!isRole(reviewer.role)||!canReview({role:reviewer.role})||!reviewer.email_verified)fail(400,'Choose an authorized reviewer.');
     const a=attempt(path[2]);
     if(a.status!=='submitted')fail(409,'Only submitted work can be assigned.');
     if(a.userId===reviewerId)fail(400,'A different reviewer must assess this work.');
     saveAttempt({...a,reviewerId,revision:a.revision+1});
     audit(user.id,'attempt.assigned',a.id,{reviewerId});
    });
    return Response.json({ok:true});
   }
   if(path.length===4&&path[1]==='attempts'&&path[3]==='m034-comments'&&method==='POST'){
    const input=await body(request);
    const commentText=text(input.text,'annotation',M034_COMMENT_MAX_LENGTH);
    const comments=write(()=>{
     const a=attempt(path[2],user);
     if(a.userId===user.id)fail(403,'A different reviewer must assess this work. / 不能批注自己的答卷。');
     if(a.status!=='submitted'&&a.status!=='graded')fail(409,'Only submitted work can be annotated. / 只可批注已交卷的答卷。');
     const test=assessment(a.assessmentId);
     const q=test.questions.find(item=>item.type==='m034'&&item.m034);
     if(!q?.m034)fail(400,'This is not an M034 answer. / 这不是 M034 答卷。');
     const target=validM034CommentTarget(input.target,q.m034);
     if(!target)fail(400,'Select a valid annotation location. / 请选择有效的批注位置。');
     const existing=a.m034Comments??[];
     if(existing.length>=M034_COMMENT_LIMIT)fail(409,'The annotation limit has been reached. / 批注数量已达上限。');
     const next=[...existing,{...target,id:id(),text:commentText,reviewerName:user.name,createdAt:now()}];
     saveAttempt({...a,m034Comments:next});
     audit(user.id,'attempt.m034_comment_added',a.id,{commentId:next.at(-1)!.id,...target});
     return next;
    });
    return Response.json({comments:user.role==='qa'?qaReviewComments(comments):comments},{status:201});
   }
   if(path.length===4&&path[1]==='attempts'&&path[3]==='review'&&method==='POST'){
    const data=await body(request);
    const feedback=text(data.feedback,'feedback',3000);
    const graded=write(()=>{
     const a=attempt(path[2],user);
     if(a.userId===user.id)fail(403,'A different reviewer must assess this work.');
     if(a.status!=='submitted')fail(409,'This work is not pending review.');
     const test=assessment(a.assessmentId),manual=data.scores as Record<string,unknown>|undefined;
     const scores:Record<string,number>={};
     for(const q of test.questions)scores[q.id]=q.type==='choice'?(a.answers[q.id]===q.answerKey?q.maxPoints:0):integer(manual?.[q.id],'score',0,q.maxPoints);
     const reviewed=result(a,test,scores,feedback,user);
     return user.role==='qa'?qaAttempt(reviewed,test.questions,user.id):reviewed;
    });
    return Response.json({attempt:graded});
   }
   if(key==='admin/projects'&&method==='POST'){
    allow(user,['admin','manager']);const data=await body(request);const test=assessment(text(data.trialAssessmentId,'trial',100));const skill=text(data.skill,'skill',100);if(test.kind!=='trial'||!test.published||test.skill!==skill)fail(400,'Select a published trial for the same skill.');
    const p:Project={id:id(),title:text(data.title,'title',180),description:text(data.description,'description',3000),skill,language:typeof data.language==='string'?data.language.slice(0,100):'',slots:integer(data.slots,'places',1,10000),incentive:text(data.incentive,'incentive terms',1000),trialAssessmentId:test.id,status:'open'};
    write(()=>{getDb().prepare('INSERT INTO projects(id,data) VALUES(?,?)').run(p.id,JSON.stringify(p));audit(user.id,'project.created',p.id);});return Response.json({project:p},{status:201});
   }
   if(path.length===4&&path[1]==='m034'&&path[2]==='audio'&&method==='GET'){
    const bytes=readM034KpopAudio(path[3]);
    if(!bytes)fail(404,'Audio not found. / 找不到音频。');
    return new Response(bytes,{headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
   }
   if(key==='admin/m034/preview'&&method==='POST'){
    allow(user,['admin','manager']);
    const data=await body(request,524288);
    if(!hasCurrentSessionAccess(request,user))fail(403,'You do not have permission. / 没有操作权限。');
    const prepared=prepareM034(data.definition);
    if(!prepared.ok)fail(400,formatM034Errors(prepared.errors, prepared.errors.length, data.language==='en'?'en':'zh'));
    return Response.json({previewHash:prepared.hash,spec:prepared.spec,summary:prepared.summary,summaryEn:prepared.summaryEn});
   }
   if(key==='admin/m034/publish'&&method==='POST'){
    allow(user,['admin','manager']);
    const data=await body(request,524288);
    const prepared=prepareM034(data.definition);
    if(!prepared.ok)fail(400,formatM034Errors(prepared.errors, prepared.errors.length, data.language==='en'?'en':'zh'));
    if(data.previewHash!==prepared.hash)fail(409,'The preview no longer matches this definition. Re-run validation. / 预览校验与提交内容不一致，请重新校验预览。');
    const reviewNote=text(data.reviewNote,'review note',3000);
    const projectId=text(data.projectId,'project',100);
    const title=text(data.title,'title',180);
    const description=text(data.description,'description',3000);
    if(data.maxAttempts!==1)fail(400,'M034 project trial allows exactly one attempt. / M034 项目实训仅允许 1 次作答。');
    const questionVersionId=prepared.questionVersionId!;
    const published=write(()=>{
     const project=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(projectId));
     if(!project||project.status!=='open')fail(404,'Open project not found.');
     const skill=project.skill;
     const existing=rows<Assessment>('SELECT data FROM assessments').filter(a=>a.kind==='trial'&&a.questions.some(q=>q.type==='m034'&&q.m034?.questionVersionId===questionVersionId));
     for(const e of existing){const eq=e.questions.find(q=>q.type==='m034');if(!eq?.m034)continue;if(sha256Content(eq.m034.definition)!==prepared.hash)fail(409,'The same question version already exists with different content. / 同一题版本ID已存在不同内容，拒绝覆盖旧题。');}
     const already=existing.find(e=>e.id===project.trialAssessmentId);
     if(already){if(!already.published)fail(409,'This training was withdrawn. Use its existing availability control. / 本实训已下架，请使用原题的上架入口。');if(already.title!==title||already.description!==description||already.skill!==skill)fail(409,'Published settings differ. Create a new question version. / 已发布设置不同，请使用新题目版本。');return {assessment:already,created:false};}
     const q:Question={id:'m034_task',prompt:m034Title(prepared.definition),type:'m034',maxPoints:100,m034:{runtimeVersion:'m034-v6',questionVersionId,definition:prepared.definition!}};
     const a:Assessment={id:id(),title,description,kind:'trial',skill,version:1,passScore:70,maxAttempts:1,materials:[],questions:[q],published:true,isSample:false};
     getDb().prepare('INSERT INTO assessments(id,data) VALUES(?,?)').run(a.id,JSON.stringify(a));
     getDb().prepare('UPDATE projects SET data=? WHERE id=?').run(JSON.stringify({...project,trialAssessmentId:a.id}),project.id);
     audit(user.id,'m034.published',a.id,{reviewNote,questionVersionId,hash:prepared.hash,projectId,skill,actor:user.id});
     return {assessment:a,created:true};
    });
    return Response.json({assessment:projectAssessment(published.assessment),created:published.created},{status:published.created?201:200});
   }
   if(path[1]==='projects'&&path[3]==='state'&&method==='POST'){
    allow(user,['admin','manager']);const data=await body(request);
    const status=data.status;if(status!=='open'&&status!=='closed')fail(400,'Invalid project status.');
    write(()=>{const p=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(path[2]));if(!p)fail(404,'Project not found.');if(p.status===status)return;getDb().prepare('UPDATE projects SET data=? WHERE id=?').run(JSON.stringify({...p,status}),p.id);audit(user.id,'project.state.changed',p.id,{from:p.status,to:status});});return Response.json({ok:true});
   }
   if(path[1]==='projects'&&path[3]==='invite'&&method==='POST'){
    allow(user,['admin','manager']);const data=await body(request),userId=text(data.userId,'person',100);
    if(data.directAssign!==undefined&&typeof data.directAssign!=='boolean')fail(400,'Invalid request.');
    const directAssign=data.directAssign===true;
    const invited=write(()=>{const p=json<Project>(getDb().prepare('SELECT data FROM projects WHERE id=?').get(path[2]));if(!p||p.status!=='open')fail(404,'Open project not found.');const person=getDb().prepare('SELECT role,email_verified FROM users WHERE id=?').get(userId);if(person?.role!=='candidate'||!person.email_verified)fail(400,'Choose a verified participant.');
    const old=json<Invitation>(getDb().prepare('SELECT data FROM invitations WHERE user_id=? AND project_id=?').get(userId,p.id));
    if(!directAssign){
     if(!qualifications(userId).some(q=>q.skill===p.skill&&q.status==='qualified'))fail(400,'The person is not qualified for this skill.');
     if(old)return old;
     const i:Invitation={id:id(),userId,projectId:p.id,projectTitle:p.title,description:p.description,incentive:p.incentive,skill:p.skill,trialAssessmentId:p.trialAssessmentId,status:'invited',createdAt:now()};getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(i.id,userId,p.id,JSON.stringify(i));notify(userId,`Project invitation / 项目邀请: ${p.title}`);audit(user.id,'project.invited',i.id,{userId,projectId:p.id});return i;
    }
    const trial=json<Assessment>(getDb().prepare('SELECT data FROM assessments WHERE id=?').get(p.trialAssessmentId));
    if(!trial||trial.kind!=='trial'||!trial.published||trial.skill!==p.skill)fail(400,'Select a published trial for the same skill.');
    if(!old){
     const i:Invitation={id:id(),userId,projectId:p.id,projectTitle:p.title,description:p.description,incentive:p.incentive,skill:p.skill,trialAssessmentId:p.trialAssessmentId,status:'accepted',directAssigned:true,assignedBy:user.id,createdAt:now()};getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(i.id,userId,p.id,JSON.stringify(i));notify(userId,`Direct trial assigned / 已直接分配项目测试: ${p.title}`);audit(user.id,'project.direct_assigned',i.id,{userId,projectId:p.id,trialAssessmentId:p.trialAssessmentId,bypassPrerequisites:true});return i;
    }
    if(old.status==='qualified')return old;
    const hasAttempts=getDb().prepare('SELECT 1 FROM attempts WHERE user_id=? AND invitation_id=? LIMIT 1').get(userId,old.id);
    if(!hasAttempts){
     if(old.directAssigned===true&&old.status==='accepted'&&old.trialAssessmentId===p.trialAssessmentId)return old;
     const updated:Invitation={...old,projectTitle:p.title,description:p.description,incentive:p.incentive,trialAssessmentId:p.trialAssessmentId,status:'accepted',directAssigned:true,assignedBy:user.id};
     saveInvitation(updated);notify(userId,`Direct trial assigned / 已直接分配项目测试: ${p.title}`);audit(user.id,'project.direct_assigned',updated.id,{userId,projectId:p.id,trialAssessmentId:p.trialAssessmentId,upgradedExistingInvitation:true,bypassPrerequisites:true});return updated;
    }
    if(!old.directAssigned){
     const updated:Invitation={...old,directAssigned:true,assignedBy:old.assignedBy??user.id};
     saveInvitation(updated);audit(user.id,'project.direct_assigned',updated.id,{userId,projectId:p.id,trialAssessmentId:old.trialAssessmentId,preservedExistingAttempts:true,bypassPrerequisites:true});return updated;
    }
    return old;});return Response.json({invitation:invited});
   }
   if(path.length===4&&path[1]==='users'&&path[3]==='role'&&method==='POST'){
    allow(user,['admin']);
    const {role}=await body(request);
    if(!isRole(role))fail(400,'Invalid role.');
    write(()=>{
     const db=getDb();
     const target=db.prepare('SELECT role,email_verified FROM users WHERE id=?').get(path[2]);
     if(!target)fail(404,'Account not found.');
     if(target.role==='admin'&&role!=='admin'&&!db.prepare(`
      SELECT 1 FROM users WHERE role='admin' AND id<>? AND (?=0 OR email_verified<>0) LIMIT 1
     `).get(path[2],target.email_verified))fail(409,'The last administrator cannot be removed.');
     // Pending work can be reassigned. Graded history retains its reviewer.
     let reassigned=0;
     if(isRole(target.role)&&canReview({role:target.role})&&!canReview({role})){
      const pending=db.prepare(`SELECT a.* FROM attempts a
       WHERE json_extract(a.data,'$.reviewerId')=? AND json_extract(a.data,'$.status')='submitted'`).all(path[2]) as unknown as AttemptRow[];
      for(const row of pending){
       const item=attemptFromRow(row);
       saveAttempt({...item,reviewerId:undefined,revision:item.revision+1});
       reassigned++;
      }
     }
     db.prepare('UPDATE users SET role=? WHERE id=?').run(role,path[2]);
     audit(user.id,'user.role.changed',path[2],{role,reassignedReviews:reassigned});
    });
    return Response.json({ok:true});
   }
  }
  fail(404,'Endpoint not found.');
 }catch(error){
  if(error instanceof ApiError)return Response.json({error:error.message},{status:error.status});
  console.error('NC API error',error instanceof Error?error.message:'unknown');
  return Response.json({error:'The request could not be completed. Please try again. / 操作未完成，请稍后重试。'},{status:500});
 }
}