import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import type {AdminResponse,Assessment,Attempt,DashboardResponse,Invitation,Project,Qualification} from '../lib/types';

const PW='Secure-test-only-423!';
const BASE='http://localhost:3002';

async function setup(){
 const folder=mkdtempSync(join(tmpdir(),'nc-reliability-'));
 const env:Record<string,string|undefined>={};
 for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])env[k]=process.env[k];
 process.env.NC_DATA_DIR=folder;
 process.env.NC_SITE_ID='rel'+Math.random().toString(36).slice(2,8);
 process.env.NC_APP_URL=BASE;
 process.env.NC_DEV_MAIL='1';
 process.env.NC_SEED_SAMPLES='0';
 Object.assign(process.env,{NODE_ENV:'test'});
 getDb();
 return {folder,env};
}

function restore(folder:string,env:Record<string,string|undefined>){
 closeDb();
 for(const[k,v] of Object.entries(env))v===undefined?delete process.env[k]:(process.env[k]=v);
 rmSync(folder,{recursive:true,force:true});
}

async function call(path:string,body?:unknown,cookie='',method?:string,expected=200){
 const response=await platform(new Request(`${BASE}/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:BASE,'content-type':'application/json',...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
 const text=await response.text();let data:any={};try{data=JSON.parse(text);}catch{}
 assert.equal(response.status,expected,`${method||(body===undefined?'GET':'POST')} ${path}: ${text}`);
 return {status:response.status,data,cookie:response.headers.get('set-cookie')?.split(';')[0]||'',text};
}

function addUser(email:string,role:'candidate'|'manager'|'admin'='candidate',verified=1){
 const uid=id();
 getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,email.split('@')[0],email,hashPassword(PW),role,verified,now());
 if(role==='candidate')getDb().prepare('INSERT INTO profiles(user_id,data) VALUES(?,?)').run(uid,JSON.stringify({country:'Testland',city:'Testville',languages:'English',timezone:'UTC',device:'Laptop',experience:'',availability:'Weekdays',consent:true}));
 return uid;
}

async function login(email:string){return (await call('/auth/login',{email,password:PW})).cookie;}

async function createAssessment(admin:string,kind:Assessment['kind'],skill:string,extra?:Partial<Assessment>){
 const questions=kind==='basic'
  ?[{id:'b1',prompt:'Is this a test?',type:'choice' as const,options:['Yes','No'],maxPoints:100,answerKey:'Yes'}]
  :kind==='professional'&&extra?.questions
   ?extra.questions
   :[{id:'t1',prompt:'Explain the classification.',type:'text' as const,maxPoints:100}];
 return (await call('/admin/assessments',{title:`${kind} ${skill}`,description:'Invented reliability fixture',kind,skill,passScore:60,maxAttempts:3,materials:[],questions,published:true,...extra},admin,undefined,201)).data.assessment as Assessment;
}

async function passChoice(cookie:string,assessmentId:string){
 const started=(await call('/attempts',{assessmentId},cookie)).data.attempt as Attempt;
 const test=(await call(`/assessments/${assessmentId}`,undefined,cookie)).data.assessment as Assessment;
 await call(`/attempts/${started.id}`,{answers:Object.fromEntries(test.questions.map(q=>[q.id,q.options![0]])),revision:started.revision},cookie,'PATCH');
 return (await call(`/attempts/${started.id}/submit`,{},cookie)).data.attempt as Attempt;
}

async function submitText(cookie:string,assessmentId:string,answer:string,invitationId?:string){
 const started=(await call('/attempts',{assessmentId,...(invitationId?{invitationId}:{})},cookie)).data.attempt as Attempt;
 const test=(await call(`/assessments/${assessmentId}`,undefined,cookie)).data.assessment as Assessment;
 const answers=Object.fromEntries(test.questions.map(q=>[q.id,q.type==='choice'?q.options![0]:answer]));
 await call(`/attempts/${started.id}`,{answers,revision:started.revision},cookie,'PATCH');
 return (await call(`/attempts/${started.id}/submit`,{},cookie)).data.attempt as Attempt;
}

async function uploadNote(cookie:string,attemptId:string,body='attachment notes'){
 const form=new FormData();form.append('file',new File([body],'note.txt',{type:'text/plain'}));
 const response=await platform(new Request(`${BASE}/api/platform/attempts/${attemptId}/files`,{method:'POST',headers:{origin:BASE,cookie},body:form}),['attempts',attemptId,'files']);
 const text=await response.text();let data:any={};try{data=JSON.parse(text);}catch{}
 return {status:response.status,data,text};
}

async function download(cookie:string,fileId:string){
 return platform(new Request(`${BASE}/api/platform/files/${fileId}`,{headers:{cookie}}),['files',fileId]);
}

test('manager admin payload mirrors admin data visibility',async()=>{
 const {folder,env}=await setup();
 try{
  const adminId=addUser('admin@example.test','admin');
  const revId=addUser('reviewer@example.test','manager');
  addUser('reviewer2@example.test','manager');
  const c1=addUser('c1@example.test');
  const c2=addUser('c2@example.test');
  const admin=await login('admin@example.test');
  const reviewer=await login('reviewer@example.test');
  const c1c=await login('c1@example.test');
  const c2c=await login('c2@example.test');
  const basic=await createAssessment(admin,'basic','basic');
  const mixed=await createAssessment(admin,'professional','key-skill',{questions:[
   {id:'q1',prompt:'Pick the label.',type:'choice',options:['A','B'],answerKey:'A',maxPoints:40},
   {id:'t1',prompt:'Explain.',type:'text',maxPoints:60}
  ]});
  const other=await createAssessment(admin,'professional','other-skill');
  await passChoice(c1c,basic.id);await passChoice(c2c,basic.id);
  const sub1=await submitText(c1c,mixed.id,'Candidate one written answer.');
  await submitText(c2c,other.id,'Unrelated skill answer.');
  await call(`/admin/attempts/${sub1.id}/assign`,{reviewerId:revId},admin);

  const asManager=(await call('/admin',undefined,reviewer)).data as AdminResponse;
  const assignedAssessment=asManager.assessments.find(a=>a.id===mixed.id);
  assert.ok(assignedAssessment,'assessment is visible to the manager');
  assert.equal(assignedAssessment.questions.find(q=>q.id==='q1')?.answerKey,'A','manager sees answer keys');
  assert.ok(asManager.assessments.some(a=>a.id===other.id),'manager sees all assessments');
  const managerC1=asManager.users.find(u=>u.id===c1);
  assert.ok(managerC1,'manager sees all users');
  assert.equal(managerC1.email,'c1@example.test');
  assert.ok(managerC1.profile,'manager sees profiles');
  assert.ok(asManager.attempts.some(a=>a.id===sub1.id),'manager sees all submitted attempts');
  assert.equal(asManager.projects.length,0);
  assert.equal(asManager.invitations.length,0);

  const direct=(await call(`/assessments/${mixed.id}`,undefined,reviewer)).data.assessment as Assessment;
  assert.equal(direct.questions.find(q=>q.id==='q1')?.answerKey,'A');
  await call(`/assessments/${other.id}`,undefined,reviewer);

  const asAdmin=(await call('/admin',undefined,admin)).data as AdminResponse;
  const adminMixed=asAdmin.assessments.find(a=>a.id===mixed.id)!;
  assert.equal(adminMixed.questions.find(q=>q.id==='q1')?.answerKey,'A');
  void adminId;
 }finally{restore(folder,env);}
});

test('attachment access follows owner and verified staff',async()=>{
 const {folder,env}=await setup();
 try{
  addUser('admin@example.test','admin');
  const unverifiedAdminId=addUser('unv-admin@example.test','admin',0);
  const revId=addUser('reviewer@example.test','manager');
  const rev2Id=addUser('reviewer2@example.test','manager');
  addUser('operator@example.test','manager');
  const c1=addUser('c1@example.test');
  addUser('c2@example.test');
  const admin=await login('admin@example.test');
  const unvAdmin=await login('unv-admin@example.test');
  const reviewer=await login('reviewer@example.test');
  const reviewer2=await login('reviewer2@example.test');
  const operator=await login('operator@example.test');
  const c1c=await login('c1@example.test');
  const c2c=await login('c2@example.test');
  const basic=await createAssessment(admin,'basic','basic');
  const prof=await createAssessment(admin,'professional','file-skill');
  await passChoice(c1c,basic.id);
  const draft=(await call('/attempts',{assessmentId:prof.id},c1c)).data.attempt as Attempt;
  const uploaded=await uploadNote(c1c,draft.id,'private written work');
  assert.equal(uploaded.status,200);
  const fileId=uploaded.data.file.id as string;

  assert.equal((await download(c1c,fileId)).status,200);
  assert.equal((await download(c2c,fileId)).status,404);
  assert.equal((await download(reviewer,fileId)).status,200,'verified manager can read files');
  assert.equal((await download(operator,fileId)).status,200,'verified manager can read files');
  assert.equal((await download(unvAdmin,fileId)).status,404,'unverified admin must not read another person\'s file');
  assert.equal((await download(admin,fileId)).status,200);

  await call(`/attempts/${draft.id}`,{answers:{t1:'Finished written answer.'},revision:uploaded.data.attempt.revision},c1c,'PATCH');
  const submitted=(await call(`/attempts/${draft.id}/submit`,{},c1c)).data.attempt as Attempt;
  await call(`/admin/attempts/${submitted.id}/assign`,{reviewerId:revId},admin);
  assert.equal((await download(reviewer,fileId)).status,200);
  assert.equal((await download(reviewer2,fileId)).status,200,'any verified manager can read submitted files');

  await call(`/admin/attempts/${submitted.id}/review`,{scores:{t1:80},feedback:'Clear explanation.'},reviewer2);
  assert.equal((await download(reviewer2,fileId)).status,200,'manager keeps graded history files');
  assert.equal((await download(c1c,fileId)).status,200,'owner keeps access after submit');
  await call(`/admin/users/${rev2Id}/role`,{role:'candidate'},admin);
  const demoted=await login('reviewer2@example.test');
  assert.equal((await download(demoted,fileId)).status,404,'demoted candidate cannot keep attachment access');
  void c1;void unverifiedAdminId;
 }finally{restore(folder,env);}
});

test('draft revision conflicts, withdrawn assessments, and closed projects keep independent outcomes',async()=>{
 const {folder,env}=await setup();
 try{
  addUser('admin@example.test','admin');
  const revId=addUser('reviewer@example.test','manager');
  const c1=addUser('c1@example.test');
  addUser('c2@example.test');
  const admin=await login('admin@example.test');
  const reviewer=await login('reviewer@example.test');
  const c1c=await login('c1@example.test');
  const c2c=await login('c2@example.test');
  const basic=await createAssessment(admin,'basic','basic');
  const prof=await createAssessment(admin,'professional','life-skill');
  const trial=await createAssessment(admin,'trial','life-skill');
  await passChoice(c1c,basic.id);await passChoice(c2c,basic.id);

  const draft=(await call('/attempts',{assessmentId:prof.id},c1c)).data.attempt as Attempt;
  assert.equal((await call('/attempts',{assessmentId:prof.id},c1c)).data.attempt.id,draft.id);
  const first=(await call(`/attempts/${draft.id}`,{answers:{t1:'First saved draft.'},revision:draft.revision},c1c,'PATCH')).data.attempt as Attempt;
  await call(`/attempts/${draft.id}`,{answers:{t1:'Stale overwrite.'},revision:draft.revision},c1c,'PATCH',409);
  const persisted=JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(draft.id) as {data:string}).data) as Attempt;
  assert.equal(persisted.answers.t1,'First saved draft.');
  assert.equal(persisted.revision,first.revision);

  await call(`/admin/assessments/${prof.id}/state`,{published:false},admin);
  await call('/attempts',{assessmentId:prof.id},c2c,undefined,403);
  const saved=(await call(`/attempts/${draft.id}`,{answers:{t1:'Continuing after withdrawal.'},revision:first.revision},c1c,'PATCH')).data.attempt as Attempt;
  const submitted=(await call(`/attempts/${draft.id}/submit`,{},c1c)).data.attempt as Attempt;
  assert.equal(submitted.status,'submitted');
  const again=(await call(`/attempts/${draft.id}/submit`,{},c1c)).data.attempt as Attempt;
  assert.deepEqual(again,submitted);
  await call(`/attempts/${draft.id}`,{answers:{t1:'No edits after submit.'},revision:saved.revision+1},c1c,'PATCH',409);

  await call(`/admin/attempts/${submitted.id}/assign`,{reviewerId:revId},admin);
  await call(`/admin/attempts/${submitted.id}/review`,{scores:{t1:100},feedback:'Qualified on the skill.'},reviewer);
  const skillBefore=JSON.parse((getDb().prepare('SELECT data FROM qualifications WHERE user_id=? AND skill=?').get(c1,'life-skill') as {data:string}).data) as Qualification;
  await call(`/admin/attempts/${submitted.id}/review`,{scores:{t1:0},feedback:'Duplicate grade.'},reviewer,undefined,409);
  const skillAfter=JSON.parse((getDb().prepare('SELECT data FROM qualifications WHERE user_id=? AND skill=?').get(c1,'life-skill') as {data:string}).data) as Qualification;
  assert.deepEqual(skillAfter,skillBefore);

  const project=(await call('/admin/projects',{title:'Lifecycle project',description:'Fixture',skill:'life-skill',language:'English',slots:2,incentive:'Practice only.',trialAssessmentId:trial.id},admin,undefined,201)).data.project as Project;
  const inv=(await call(`/admin/projects/${project.id}/invite`,{userId:c1},admin)).data.invitation as Invitation;
  await call(`/invitations/${inv.id}/respond`,{accept:true},c1c);
  const trialDraft=(await call('/attempts',{assessmentId:trial.id,invitationId:inv.id},c1c)).data.attempt as Attempt;
  const withFile=await uploadNote(c1c,trialDraft.id,'trial evidence');
  assert.equal(withFile.status,200);
  await call(`/attempts/${trialDraft.id}`,{answers:{t1:'Trial draft before close.'},revision:withFile.data.attempt.revision},c1c,'PATCH');
  await call(`/admin/projects/${project.id}/state`,{status:'closed'},admin);
  await call(`/admin/projects/${project.id}/invite`,{userId:addUser('c3@example.test')},admin,undefined,404);
  await call('/attempts',{assessmentId:trial.id,invitationId:inv.id},c1c,undefined,409);
  await call(`/attempts/${trialDraft.id}/submit`,{},c1c,undefined,409);
  const stillDraft=JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(trialDraft.id) as {data:string}).data) as Attempt;
  assert.equal(stillDraft.status,'draft');

  await call(`/admin/projects/${project.id}/state`,{status:'open'},admin);
  const trialSubmitted=(await call(`/attempts/${trialDraft.id}/submit`,{},c1c)).data.attempt as Attempt;
  assert.equal(trialSubmitted.status,'submitted');
  await call(`/admin/projects/${project.id}/state`,{status:'closed'},admin);
  await call(`/admin/attempts/${trialDraft.id}/assign`,{reviewerId:revId},admin);
  assert.equal((await download(reviewer,withFile.data.file.id)).status,200);
  const graded=(await call(`/admin/attempts/${trialDraft.id}/review`,{scores:{t1:0},feedback:'Trial failed after close.'},reviewer)).data.attempt as Attempt;
  assert.equal(graded.passed,false);
  const dash=(await call('/dashboard',undefined,c1c)).data as DashboardResponse;
  assert.equal(dash.invitations[0].status,'needs_improvement');
  assert.equal(dash.invitations[0].projectStatus,'closed');
  assert.deepEqual(dash.qualifications.find(q=>q.skill==='life-skill'),skillBefore);
 }finally{restore(folder,env);}
});
