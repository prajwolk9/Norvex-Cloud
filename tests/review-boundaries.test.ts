import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {platform} from '../lib/server/service';
import {getDb,id,now,closeDb} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import type {AdminResponse,Attempt,DashboardResponse,Assessment} from '../lib/types';

test('independent review boundaries and strict material validation',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-review-'));
 process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='test';process.env.NC_APP_URL='http://localhost:3002';process.env.NC_DEV_MAIL='1';process.env.NC_SEED_SAMPLES='1';
 Object.assign(process.env,{NODE_ENV:'test'});
 async function call(path:string,body?:unknown,cookie='',method?:string,expected=200){
  const response=await platform(new Request(`http://localhost:3002/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:'http://localhost:3002','content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
  const data=await response.json();assert.equal(response.status,expected,`${path}: ${JSON.stringify(data)}`);return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const base={kind:'professional',skill:'review-test',passScore:70,maxAttempts:1,published:true,questions:[{id:'q1',prompt:'Explain.',type:'text',maxPoints:100}]};
 try{
  await call('/me');
  const adminId=id(),reviewerId=id(),unverifiedId=id();
  for(const [uid,role,verified] of [[adminId,'admin',1],[reviewerId,'manager',1],[unverifiedId,'manager',0]])getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,role,`${role}${verified}@example.test`,hashPassword('Secure-test-only-423!'),role,verified,now());
  const admin=(await call('/auth/login',{email:'admin1@example.test',password:'Secure-test-only-423!'})).cookie;
  const reviewer=(await call('/auth/login',{email:'manager1@example.test',password:'Secure-test-only-423!'})).cookie;
  const registered=await call('/auth/register',{name:'Grow Reviewer',email:'grow@example.test',password:'Secure-test-only-423!',consent:true,source:'test'});
  let grow=(await call('/auth/login',{email:'grow@example.test',password:'Secure-test-only-423!'})).cookie;
  const growId=registered.data.user.id as string;
  await call('/auth/verify',{token:new URL(registered.data.verificationUrl).searchParams.get('verify'),password:'Secure-test-only-423!'});
  grow=(await call('/auth/login',{email:'grow@example.test',password:'Secure-test-only-423!'})).cookie;
  await call('/profile',{country:'Nepal',city:'Kathmandu',languages:'English',timezone:'UTC',device:'Computer',experience:'',availability:'Weekdays',consent:true},grow,'PATCH');
  const basic=(await call('/attempts',{assessmentId:'sample-basic-v1'},grow)).data.attempt as Attempt;
  const questions=(await call('/assessments/sample-basic-v1',undefined,grow)).data.assessment.questions as Assessment['questions'];
  await call(`/attempts/${basic.id}`,{answers:Object.fromEntries(questions.map(q=>[q.id,q.options![0]])),revision:0},grow,'PATCH');
  await call(`/attempts/${basic.id}/submit`,{},grow);
  const professional=(await call('/attempts',{assessmentId:'sample-text-v1'},grow)).data.attempt as Attempt;
  await call(`/attempts/${professional.id}`,{answers:{t1:'Negative reasoning.',t2:'Neutral facts.'},revision:0},grow,'PATCH');
  await call(`/attempts/${professional.id}/submit`,{},grow);
  await call(`/admin/users/${growId}/role`,{role:'manager'},admin);
  const growLogin=(await call('/auth/login',{email:'grow@example.test',password:'Secure-test-only-423!'})).cookie;
  // Self-assignment is rejected at assignment time.
  const self=await call(`/admin/attempts/${professional.id}/assign`,{reviewerId:growId},admin,undefined,400);
  assert.equal(self.data.error,'A different reviewer must assess this work.');
  // Unverified staff cannot be assigned.
  const unv=await call(`/admin/attempts/${professional.id}/assign`,{reviewerId:unverifiedId},admin,undefined,400);
  assert.equal(unv.data.error,'Choose an authorized reviewer.');
  // Legacy self-assignment (pre-existing data) still cannot be self-graded.
  const row=getDb().prepare('SELECT data FROM attempts WHERE id=?').get(professional.id) as {data:string};
  const legacy=JSON.parse(row.data) as Attempt;legacy.reviewerId=growId;
  getDb().prepare('UPDATE attempts SET data=? WHERE id=?').run(JSON.stringify(legacy),professional.id);
  const denied=await call(`/admin/attempts/${professional.id}/review`,{scores:{t1:50,t2:50},feedback:'Self grade'},growLogin,undefined,403);
  assert.equal(denied.data.error,'A different reviewer must assess this work.');
  const afterDeny=(await call('/dashboard',undefined,grow)).data as DashboardResponse;
  assert.equal(afterDeny.qualifications.length,0);
  assert.equal((afterDeny.attempts.find(a=>a.id===professional.id) as Attempt).status,'submitted');
  // Admin cannot self-grade a legacy assignment either; another verified reviewer grades it.
  await call(`/admin/users/${growId}/role`,{role:'admin'},admin);
  await call(`/admin/attempts/${professional.id}/review`,{scores:{t1:50,t2:50},feedback:'No self grading'},growLogin,undefined,403);
  await call(`/admin/attempts/${professional.id}/assign`,{reviewerId},admin);
  const seen=(await call('/admin',undefined,reviewer)).data as AdminResponse;
  assert.ok(seen.attempts.some(a=>a.id===professional.id));
  const graded=await call(`/admin/attempts/${professional.id}/review`,{scores:{t1:50,t2:50},feedback:'Solid reasoning.'},reviewer);
  assert.equal((graded.data.attempt as Attempt).passed,true);
  // Material validation: malformed arrays, elements, sizes and URLs are rejected.
  const count=()=>Number(getDb().prepare('SELECT COUNT(*) AS n FROM assessments').get()?.n);
  const before=count();
  for(const materials of [null,[null],[[]],[5],'nope',Array.from({length:21},()=>({title:'T',body:'b'})),[{title:'T',body:'x'.repeat(20001)}],[{title:'T',body:'ok',url:'http://files.example.test/a'},{title:'T',body:'ok',url:'ftp://files.example.test/a'}],[{title:'T',body:'ok',url:'not a url'}]]){
   const res=await call('/admin/assessments',{...base,title:'Bad materials',description:'Invalid material payloads',materials},admin,undefined,400);
   if(res.data.error!=='Invalid material.')assert.equal(res.data.error,'Material links must use HTTPS.');
  }
  assert.equal(count(),before);
  const valid=await call('/admin/assessments',{...base,title:'Valid materials',description:'Checks material handling',materials:[{title:'Guide',body:'Read carefully.',url:'https://example.test/guide'}]},admin,undefined,201);
  assert.deepEqual((valid.data.assessment.materials as {title:string;body:string;url?:string}[])[0],{title:'Guide',body:'Read carefully.',url:'https://example.test/guide'});
  const omitted=await call('/admin/assessments',{title:'Optional material',description:'Materials may be omitted.',kind:'basic',skill:'basic',passScore:70,maxAttempts:1,published:true,questions:[{id:'q1',prompt:'Pick.',type:'choice',options:['a','b'],answerKey:'a',maxPoints:100}]},admin,undefined,201);
  assert.deepEqual((omitted.data.assessment.materials as unknown[]),[]);
 }finally{Object.assign(process.env,{NODE_ENV:'test'});closeDb();rmSync(folder,{recursive:true,force:true});}
});
