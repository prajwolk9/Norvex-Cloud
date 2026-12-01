import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import type {AdminResponse,DashboardResponse} from '../lib/types';

const PASSWORD='Secure-test-only-423!';
const BASE='http://localhost:3002';
test('participant responses never expose reviewerId; admin views and raw history keep it',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-views-'));
 const env:{[k:string]:string|undefined}={};for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])env[k]=process.env[k];
 try{
  process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='views';process.env.NC_APP_URL=BASE;delete process.env.NC_DEV_MAIL;delete process.env.NC_SEED_SAMPLES;Object.assign(process.env,{NODE_ENV:'test'});
  await platform(new Request(`${BASE}/api/platform/me`),['me']);
  const adminId=id(),reviewerId=id(),candId=id();
  for(const [uid,role] of [[adminId,'admin'],[reviewerId,'manager'],[candId,'candidate']] as [string,string][])
   getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,`${role}-${uid.slice(0,6)}@example.test`,`${role}-${uid.slice(0,6)}@example.test`,hashPassword(PASSWORD),role,1,now());
  getDb().prepare('INSERT INTO profiles VALUES(?,?)').run(candId,JSON.stringify({country:'Nepal',city:'Kathmandu',languages:'English',timezone:'Asia/Kathmandu',device:'Computer',experience:'',availability:'Weekdays',consent:true}));
  const call=async(path:string,body?:unknown,cookie='',method?:string,expected=200)=>{
   const response=await platform(new Request(`${BASE}/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:BASE,'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
   const text=await response.text();assert.equal(response.status,expected,`${path}: ${text}`);
   return {data:JSON.parse(text),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
  };
  const login=async(role:string,uid:string)=>(await call('/auth/login',{email:`${role}-${uid.slice(0,6)}@example.test`,password:PASSWORD})).cookie;
  const admin=await login('admin',adminId),reviewer=await login('manager',reviewerId),cand=await login('candidate',candId);
  const assessmentId=(await call('/admin/assessments',{title:'Views check',description:'desc',kind:'basic',passScore:1,maxAttempts:3,published:true,questions:[
   {id:'q1',prompt:'Pick',type:'choice',options:['a','b'],answerKey:'a',maxPoints:50},
   {id:'q2',prompt:'Write',type:'text',maxPoints:50}
  ]},admin,undefined,201)).data.assessment.id;
  const attemptId=(await call('/attempts',{assessmentId},cand)).data.attempt.id;

  // Upload response: authoritative committed attempt, no staff identifier.
  const form=new FormData();form.append('file',new File(['notes for review'],'note.txt',{type:'text/plain'}));
  const up=await platform(new Request(`${BASE}/api/platform/attempts/${attemptId}/files`,{method:'POST',headers:{origin:BASE,cookie:cand},body:form}),['attempts',attemptId,'files']);
  const upload=JSON.parse(await up.text());
  assert.equal(up.status,200);
  assert.ok(!('reviewerId'in upload.attempt));
  assert.equal(upload.attempt.files.length,1);assert.equal(upload.attempt.files[0].name,'note.txt');
  const persisted=()=>JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(attemptId) as {data:string}).data);
  assert.equal(upload.attempt.revision,persisted().revision,'revision matches persisted draft');

  await call(`/attempts/${attemptId}`,{answers:{q1:'a',q2:'essay text'},revision:upload.attempt.revision},cand,'PATCH');
  await call(`/attempts/${attemptId}/submit`,{},cand);
  await call(`/admin/attempts/${attemptId}/assign`,{reviewerId},admin);

  // Candidate dashboard hides reviewerId; admin view retains it.
  const dash=(await call('/dashboard',undefined,cand)).data as DashboardResponse;
  const submitted=dash.attempts.find(a=>a.id===attemptId)!;
  assert.equal(submitted.status,'submitted');assert.ok(!('reviewerId'in submitted));
  const adminView=(await call('/admin',undefined,admin)).data as unknown as AdminResponse;
  const assigned=adminView.attempts.find(a=>a.id===attemptId)!;
  assert.equal(assigned.reviewerId,reviewerId);

  // Grade as the assigned reviewer, then candidate repeats submit/dashboard: still hidden.
  await call(`/admin/attempts/${attemptId}/review`,{feedback:'solid work',scores:{q2:45}},reviewer||admin);
  const repeat=(await call(`/attempts/${attemptId}/submit`,{},cand)).data.attempt;
  assert.equal(repeat.status,'graded');assert.ok(!('reviewerId'in repeat),'idempotent graded repeat submit hides reviewerId');
  const dash2=(await call('/dashboard',undefined,cand)).data as DashboardResponse;
  assert.ok(!('reviewerId'in dash2.attempts.find(a=>a.id===attemptId)!));
  assert.equal(persisted().reviewerId,reviewerId,'raw DB history retains reviewerId');
 }finally{
  closeDb();
  for(const[k,v]of Object.entries(env))v===undefined?delete(process.env as{[k:string]:string|undefined})[k]:((process.env as{[k:string]:string|undefined})[k]=v);
  rmSync(folder,{recursive:true,force:true});
 }
});
