import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import type {Assessment,Attempt,DashboardResponse,Invitation,Project,Qualification,Role,User} from '../lib/types';

const PW='Secure-test-only-423!';

interface Harness{
 call(path:string,body?:unknown,cookie?:string,method?:string,expected?:number,origin?:string):Promise<{status:number;data:any;cookie:string;text?:string}>;
 addUser(email:string,role?:Role,verified?:number):string;
 login(email:string):Promise<string>;
 assessment(admin:string,o:{kind:Assessment['kind'];skill?:string;published?:boolean;materials?:boolean}):Promise<Assessment>;
 auditCount(action:string,targetId?:string):number;
 attempts(userId:string):number;
 folder:string;
}

function parseCsv(raw:string):string[][]{
 const text=raw.replace(/^\uFEFF/,'');
 return text.split('\r\n').filter(l=>l.length>0).map(line=>{
  const cells:string[]=[];let cur='',quoted=false,i=0;
  while(i<line.length){const c=line[i];
   if(quoted){if(c==='"'){if(line[i+1]==='"'){cur+='"';i+=2;continue;}quoted=false;i++;continue;}cur+=c;i++;continue;}
   if(c==='"'){quoted=true;i++;continue;}
   if(c===','){cells.push(cur);cur='';i++;continue;}
   cur+=c;i++;}
  cells.push(cur);return cells;});
}

async function harness():Promise<Harness>{
 const folder=mkdtempSync(join(tmpdir(),'nc-ops-'));
 process.env.NC_DATA_DIR=folder;
 process.env.NC_SITE_ID='ops'+Math.random().toString(36).slice(2,8);
 process.env.NC_APP_URL='http://localhost:3002';
 process.env.NC_DEV_MAIL='1';
 process.env.NC_SEED_SAMPLES='0';
 Object.assign(process.env,{NODE_ENV:'test'});
 getDb();
 async function call(path:string,body?:unknown,cookie='',method?:string,expected=200,origin='http://localhost:3002'){
  const response=await platform(new Request(`http://localhost:3002/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
  const text=await response.text();let data:any={};try{data=JSON.parse(text);}catch{}
  assert.equal(response.status,expected,`${method||'GET'} ${path}: ${text}`);
  return {status:response.status,data,cookie:response.headers.get('set-cookie')?.split(';')[0]||'',text};
 }
 function addUser(email:string,role:Role='candidate',verified=1){
  const uid=id();const db=getDb();
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,email.split('@')[0],email,hashPassword(PW),role,verified,now());
  if(role==='candidate')db.prepare('INSERT INTO profiles(user_id,data) VALUES(?,?)').run(uid,JSON.stringify({country:'Testland',city:'Testville',languages:'English',timezone:'UTC',device:'Laptop',experience:'',availability:'Weekdays',consent:true}));
  return uid;}
 async function login(email:string){return (await call('/auth/login',{email,password:PW})).cookie;}
 async function assessment(admin:string,o:{kind:Assessment['kind'];skill?:string;published?:boolean;materials?:boolean}){
  const questions=o.kind==='basic'
   ?[{id:'b1',prompt:'Is this a test?',type:'choice' as const,options:['Yes','No'],maxPoints:100,answerKey:'Yes'}]
   :[{id:'t1',prompt:'Explain the classification.',type:'text' as const,maxPoints:100}];
  const materials=o.materials===false?[]:[{title:'Guide',body:'Read the guide carefully.',url:'https://materials.example.test/guide'}];
  return (await call('/admin/assessments',{title:`${o.kind} integration`,description:'Invented integration fixture',kind:o.kind,skill:o.skill||'basic',passScore:60,maxAttempts:3,materials,questions,published:o.published!==false},admin,undefined,201)).data.assessment as Assessment;
 }
 function auditCount(action:string,targetId?:string){const row=targetId?getDb().prepare('SELECT COUNT(*) n FROM audit WHERE action=? AND target_id=?').get(action,targetId):getDb().prepare('SELECT COUNT(*) n FROM audit WHERE action=?').get(action);return Number((row as{n:number}).n);}
 function attempts(userId:string){return Number((getDb().prepare('SELECT COUNT(*) n FROM attempts WHERE user_id=?').get(userId) as{n:number}).n);}
 return {call,addUser,login,assessment,auditCount,attempts,folder};
}

function cleanup(folder:string){
 closeDb();
 rmSync(folder,{recursive:true,force:true});
}

async function passText(h:Harness,admin:string,cookie:string,assessmentId:string,pass=true):Promise<Attempt>{
 const started=(await h.call('/attempts',{assessmentId},cookie)).data.attempt as Attempt;
 const test=(await h.call(`/assessments/${assessmentId}`,undefined,cookie)).data.assessment as Assessment;
 await h.call(`/attempts/${started.id}`,{answers:Object.fromEntries(test.questions.map(q=>[q.id,q.type==='choice'?q.options![0]:'A careful invented answer.'])),revision:started.revision},cookie,'PATCH');
 const submitted=(await h.call(`/attempts/${started.id}/submit`,{},cookie)).data.attempt as Attempt;
 if(submitted.status==='graded')return submitted;
 return (await h.call(`/admin/attempts/${started.id}/review`,{scores:Object.fromEntries(test.questions.map(q=>[q.id,pass?q.maxPoints:0])),feedback:'Integration review.'},admin)).data.attempt as Attempt;
}

test('A. withdrawal: roles, idempotence, and existing draft access',async()=>{
 const h=await harness();
 try{
  h.addUser('admin@example.test','admin');h.addUser('reviewer@example.test','manager');h.addUser('operator@example.test','manager');
  const c1Id=h.addUser('c1@example.test'),c2Id=h.addUser('c2@example.test'),c3Id=h.addUser('c3@example.test'),c4Id=h.addUser('c4@example.test');
  const admin=await h.login('admin@example.test'),reviewer=await h.login('reviewer@example.test'),operator=await h.login('operator@example.test');
  const c1=await h.login('c1@example.test'),c2=await h.login('c2@example.test'),c3=await h.login('c3@example.test'),c4=await h.login('c4@example.test');
  const basic=await h.assessment(admin,{kind:'basic'});
  const prof=await h.assessment(admin,{kind:'professional',skill:'withdraw-skill'});
  const reviewerId=getDb().prepare("SELECT id FROM users WHERE email='reviewer@example.test'").get() as {id:string};
  // c1 keeps a live draft; c2 already passed; c3/c4 have nothing.
  await passText(h,admin,c1,basic.id);
  const draft=(await h.call('/attempts',{assessmentId:prof.id},c1)).data.attempt as Attempt;
  await h.call(`/attempts/${draft.id}`,{answers:{t1:'Partial'},revision:draft.revision},c1,'PATCH');
  await passText(h,admin,c2,basic.id);
  const graded=await passText(h,admin,c2,prof.id,true);
  const qualsBefore=JSON.parse((getDb().prepare('SELECT data FROM qualifications WHERE user_id=?').get(c2Id) as{data:string}).data) as Qualification;
 // c3 passes basic before withdrawal so the later POST hits the unpublished gate, not the basic gate.
 await passText(h,admin,c3,basic.id);
  // Published access before withdrawal.
  const opBefore=(await h.call(`/assessments/${prof.id}`,undefined,operator)).data.assessment as Assessment;
  assert.ok(opBefore.questions.every(q=>!('answerKey'in q)));
  await h.call(`/assessments/${prof.id}`,undefined,reviewer,undefined,200);
  // Auth and CSRF on the state endpoint.
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},'',undefined,401);
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},admin,undefined,403,'https://evil.example');
  // Roles and validation.
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},reviewer,undefined,200);
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},operator,undefined,200);
  await h.call(`/admin/assessments/${prof.id}/state`,{published:'nope'},admin,undefined,400);
  // Withdraw once, then idempotently: audit is not duplicated.
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},admin);
  await h.call(`/admin/assessments/${prof.id}/state`,{published:false},admin);
  assert.equal(h.auditCount('assessment.publish.changed',prof.id),1);
  const after=(await h.call(`/assessments/${prof.id}`,undefined,admin)).data.assessment as Assessment;
  assert.equal(after.version,prof.version);
  assert.deepEqual(after.questions.map(q=>q.id),prof.questions.map(q=>q.id));
  // Previous grades and qualifications untouched.
  const c2Dash=(await h.call('/dashboard',undefined,c2)).data as DashboardResponse;
  assert.equal(c2Dash.attempts.find(a=>a.assessmentId===prof.id)!.status,'graded');
  assert.equal(c2Dash.attempts.find(a=>a.assessmentId===prof.id)!.score,graded.score);
  const qualsAfter=JSON.parse((getDb().prepare('SELECT data FROM qualifications WHERE user_id=?').get(c2Id) as{data:string}).data) as Qualification;
  assert.deepEqual(qualsAfter,qualsBefore);
  // Draft holder keeps working: sanitized GET, same draft returned, save + submit.
  const seen=(await h.call(`/assessments/${prof.id}`,undefined,c1)).data.assessment as Assessment;
  assert.ok(seen.questions.every(q=>!('answerKey'in q)));
  assert.equal((await h.call('/attempts',{assessmentId:prof.id},c1)).data.attempt.id,draft.id);
  const saved=(await h.call(`/attempts/${draft.id}`,{answers:{t1:'Full answer after withdrawal.'},revision:draft.revision+1},c1,'PATCH')).data.attempt as Attempt;
  assert.equal(saved.status,'draft');
  const submitted=(await h.call(`/attempts/${draft.id}/submit`,{},c1)).data.attempt as Attempt;
  assert.equal(submitted.status,'submitted');
  // New candidate without an attempt is locked out; own history stays readable.
  await h.call(`/assessments/${prof.id}`,undefined,c3,undefined,404);
  await h.call('/attempts',{assessmentId:prof.id},c3,undefined,403);
  await h.call(`/assessments/${prof.id}`,undefined,c4,undefined,404);
  const history=(await h.call(`/assessments/${prof.id}`,undefined,c2)).data.assessment as Assessment;
  assert.equal(history.id,prof.id);
  // A manager keeps full access even after withdrawal.
  await h.call(`/assessments/${prof.id}`,undefined,operator,undefined,200);
  // A manager sees assessments with full authoring access.
  await h.call(`/admin/attempts/${submitted.id}/assign`,{reviewerId:reviewerId.id},admin);
  const assigned=(await h.call(`/assessments/${prof.id}`,undefined,reviewer)).data.assessment as Assessment;
  assert.ok(assigned.questions.every(q=>!('answerKey'in q)));
  await h.call(`/assessments/${basic.id}`,undefined,reviewer,undefined,200);
  // Trial GET requires an accepted invitation even while published.
  const trial=await h.assessment(admin,{kind:'trial',skill:'trial-skill',materials:false});
  const project=(await h.call('/admin/projects',{title:'Withdraw trial project',description:'Fixture project',skill:'trial-skill',language:'English',slots:2,incentive:'Practice only.',trialAssessmentId:trial.id},admin,undefined,201)).data.project as Project;
  await passText(h,admin,c3,(await h.assessment(admin,{kind:'professional',skill:'trial-skill'})).id,true);
  const inv=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c3Id},admin)).data.invitation as Invitation;
  await h.call(`/assessments/${trial.id}`,undefined,c3,undefined,403);
  await h.call(`/invitations/${inv.id}/respond`,{accept:true},c3);
  const trialSeen=(await h.call(`/assessments/${trial.id}`,undefined,c3)).data.assessment as Assessment;
  assert.ok(trialSeen.questions.every(q=>!('answerKey'in q)));
  // Unverified candidates are rejected before any fixture logic runs.
  h.addUser('unv-a@example.test','candidate',0);
  const unvA=await h.login('unv-a@example.test');
  await h.call('/attempts',{assessmentId:basic.id},unvA,undefined,403);
 }finally{cleanup(h.folder);}
});

test('D. reviewer demotion: pending assignments cleared, graded history kept, last admin protected',async()=>{
 const h=await harness();
 try{
  const adminId=h.addUser('admin@example.test','admin');
  const revId=h.addUser('reviewer@example.test','manager');
  h.addUser('operator@example.test','manager');
  h.addUser('c1@example.test');h.addUser('c2@example.test');
  const admin=await h.login('admin@example.test');
  const rev=await h.login('reviewer@example.test');
  const c1=await h.login('c1@example.test'),c2=await h.login('c2@example.test');
  const prof=await h.assessment(admin,{kind:'professional',skill:'demote-skill'});
  const basic=await h.assessment(admin,{kind:'basic'});
  await passText(h,admin,c1,basic.id);
  await passText(h,admin,c2,basic.id);
  const submit=async(cookie:string,answer:string)=>{
   const a=(await h.call('/attempts',{assessmentId:prof.id},cookie)).data.attempt as Attempt;
   await h.call(`/attempts/${a.id}`,{answers:{t1:answer},revision:a.revision},cookie,'PATCH');
   return (await h.call(`/attempts/${a.id}/submit`,{},cookie)).data.attempt as Attempt;
  };
  // One work graded by the reviewer, another candidate's work assigned but pending.
  const sub1=await submit(c1,'First candidate answer.');
  await h.call(`/admin/attempts/${sub1.id}/assign`,{reviewerId:revId},admin);
  const graded=(await h.call(`/admin/attempts/${sub1.id}/review`,{scores:{t1:100},feedback:'Reviewed before demotion.'},rev)).data.attempt as Attempt;
  const sub2=await submit(c2,'Second candidate answer.');
  await h.call(`/admin/attempts/${sub2.id}/assign`,{reviewerId:revId},admin);
  const row=(aid:string)=>JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(aid) as{data:string}).data) as Attempt;
  assert.equal(row(sub2.id).reviewerId,revId);
  // Demotion to candidate strips only pending assignments by reviewerId, not by attempt owner.
  await h.call(`/admin/users/${revId}/role`,{role:'candidate'},admin);
  const pendingAfter=row(sub2.id);
  assert.equal(pendingAfter.reviewerId,undefined);
  assert.equal(pendingAfter.revision,sub2.revision+2); // assignment and demotion each bump once
  assert.equal(pendingAfter.status,'submitted');
  // Graded history keeps its reviewerId for the audit trail.
  assert.equal(row(graded.id).reviewerId,revId);
  // A fresh session carries the new role and cannot grade.
  const demoted=await h.login('reviewer@example.test');
  await h.call(`/admin/attempts/${sub2.id}/review`,{scores:{t1:100},feedback:'Forbidden.'},demoted,undefined,403);
  // Admin can reassign the orphaned review to another reviewer.
  const rev2Id=h.addUser('reviewer2@example.test','manager');
  await h.call(`/admin/attempts/${sub2.id}/assign`,{reviewerId:rev2Id},admin);
  const done=(await h.call(`/admin/attempts/${sub2.id}/review`,{scores:{t1:100},feedback:'Reassigned after demotion.'},await h.login('reviewer2@example.test'))).data.attempt as Attempt;
  assert.equal(done.status,'graded');
  assert.equal(done.passed,true);
  // The last administrator cannot be demoted.
  await h.call(`/admin/users/${adminId}/role`,{role:'manager'},admin,undefined,409);
  assert.equal((getDb().prepare("SELECT role FROM users WHERE id=?").get(adminId) as{role:string}).role,'admin');
 }finally{cleanup(h.folder);}
});

test('E. capacity: a rejected passing grade rolls back attempt, invitation, and audit',async()=>{
 const h=await harness();
 try{
  h.addUser('admin@example.test','admin');
  const c1Id=h.addUser('c1@example.test'),c2Id=h.addUser('c2@example.test');
  const admin=await h.login('admin@example.test');
  const c1=await h.login('c1@example.test'),c2=await h.login('c2@example.test');
  const basic=await h.assessment(admin,{kind:'basic'});
  const prof=await h.assessment(admin,{kind:'professional',skill:'cap-skill'});
  const trial=await h.assessment(admin,{kind:'trial',skill:'cap-skill',materials:false});
  for(const cookie of [c1,c2]){await passText(h,admin,cookie,basic.id);await passText(h,admin,cookie,prof.id,true);}
  const project=(await h.call('/admin/projects',{title:'Single-slot project',description:'Fixture project',skill:'cap-skill',language:'English',slots:1,incentive:'Practice only.',trialAssessmentId:trial.id},admin,undefined,201)).data.project as Project;
  const inv1=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c1Id},admin)).data.invitation as Invitation;
  const inv2=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c2Id},admin)).data.invitation as Invitation;
  await h.call(`/invitations/${inv1.id}/respond`,{accept:true},c1);
  await h.call(`/invitations/${inv2.id}/respond`,{accept:true},c2);
  const submitTrial=async(cookie:string,inv:Invitation)=>{
   const a=(await h.call('/attempts',{assessmentId:trial.id,invitationId:inv.id},cookie)).data.attempt as Attempt;
   await h.call(`/attempts/${a.id}`,{answers:{t1:'Trial work while open.'},revision:a.revision},cookie,'PATCH');
   return (await h.call(`/attempts/${a.id}/submit`,{},cookie)).data.attempt as Attempt;
  };
  const first=await submitTrial(c1,inv1),second=await submitTrial(c2,inv2);
  // First pass fills the only slot.
  await h.call(`/admin/attempts/${first.id}/review`,{scores:{t1:100},feedback:'Takes the slot.'},admin);
  assert.equal((await h.call('/dashboard',undefined,c1)).data.invitations[0].status,'qualified');
  const rawAttempt=getDb().prepare('SELECT data FROM attempts WHERE id=?').get(second.id) as{data:string};
  const rawInv=getDb().prepare('SELECT data FROM invitations WHERE id=?').get(inv2.id) as{data:string};
  // Second pass overflows capacity; the whole grade must roll back.
  await h.call(`/admin/attempts/${second.id}/review`,{scores:{t1:100},feedback:'No room.'},admin,undefined,409);
  assert.equal((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(second.id) as{data:string}).data,rawAttempt.data);
  assert.equal((getDb().prepare('SELECT data FROM invitations WHERE id=?').get(inv2.id) as{data:string}).data,rawInv.data);
  assert.equal(h.auditCount('attempt.graded',second.id),0);
  // A failing grade still delivers feedback without touching capacity.
  const failed=(await h.call(`/admin/attempts/${second.id}/review`,{scores:{t1:0},feedback:'Feedback without a slot.'},admin)).data.attempt as Attempt;
  assert.equal(failed.status,'graded');
  assert.equal(failed.passed,false);
  assert.equal((await h.call('/dashboard',undefined,c2)).data.invitations[0].status,'needs_improvement');
  assert.equal(h.auditCount('attempt.graded',second.id),1);
 }finally{cleanup(h.folder);}
});

test('B. project closure: permissions, idempotent audit, and preserved drafts',async()=>{
 const h=await harness();
 try{
  h.addUser('admin@example.test','admin');h.addUser('operator@example.test','manager');h.addUser('reviewer@example.test','manager');
  const c1Id=h.addUser('c1@example.test'),c2Id=h.addUser('c2@example.test'),c3Id=h.addUser('c3@example.test'),c4Id=h.addUser('c4@example.test'),c5Id=h.addUser('c5@example.test'),c6=h.addUser('c6@example.test');
  const admin=await h.login('admin@example.test'),operator=await h.login('operator@example.test'),reviewer=await h.login('reviewer@example.test');
  const c1=await h.login('c1@example.test'),c2=await h.login('c2@example.test'),c3=await h.login('c3@example.test'),c4=await h.login('c4@example.test'),c5=await h.login('c5@example.test'),c6c=await h.login('c6@example.test');
  const basic=await h.assessment(admin,{kind:'basic'});
  const prof=await h.assessment(admin,{kind:'professional',skill:'ops-skill'});
  const trial=await h.assessment(admin,{kind:'trial',skill:'ops-skill',materials:false});
  // c1/c3/c4/c5 qualify for the skill; c1 accepts and saves a draft; c3 accepts without starting; c5 stays pending.
  for(const cookie of [c1,c3,c4,c5])await passText(h,admin,await Promise.resolve(cookie),basic.id);
  for(const cookie of [c1,c3,c4,c5])await passText(h,admin,cookie,prof.id,true);
  const project=(await h.call('/admin/projects',{title:'Closure project',description:'Fixture project',skill:'ops-skill',language:'English',slots:3,incentive:'Practice only.',trialAssessmentId:trial.id},admin,undefined,201)).data.project as Project;
  const inv1=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c1Id},admin)).data.invitation as Invitation;
  const inv3=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c3Id},admin)).data.invitation as Invitation;
  const inv5=(await h.call(`/admin/projects/${project.id}/invite`,{userId:c5Id},admin)).data.invitation as Invitation;
  await h.call(`/invitations/${inv1.id}/respond`,{accept:true},c1);
  await h.call(`/invitations/${inv3.id}/respond`,{accept:true},c3);
  const draft=(await h.call('/attempts',{assessmentId:trial.id,invitationId:inv1.id},c1)).data.attempt as Attempt;
  const savedDraft=(await h.call(`/attempts/${draft.id}`,{answers:{t1:'Drafted answer before closure.'},revision:draft.revision},c1,'PATCH')).data.attempt as Attempt;
  // Permissions and validation.
  await h.call(`/admin/projects/${project.id}/state`,{status:'paused'},admin,undefined,400);
  await h.call(`/admin/projects/${project.id}/state`,{status:'closed'},reviewer,undefined,200);
  await h.call(`/admin/projects/${project.id}/state`,{status:'closed'},c1,undefined,403);
  await h.call(`/admin/projects/${project.id}/state`,{status:'closed'},operator);
  await h.call(`/admin/projects/${project.id}/state`,{status:'closed'},admin);
  assert.equal(h.auditCount('project.state.changed',project.id),1);
  // Closed status surfaces on the invitation dashboard.
  assert.equal((await h.call('/dashboard',undefined,c1)).data.invitations[0].projectStatus,'closed');
  const trialContext=(await h.call('/dashboard',undefined,c1)).data.invitations[0];
  assert.equal(trialContext.trialMaxAttempts,trial.maxAttempts);
  assert.equal(trialContext.trialPublished,true);
  // New invites, responses, and attempts are blocked.
  await h.call(`/admin/projects/${project.id}/invite`,{userId:c4Id},admin,undefined,404);
  await h.call(`/invitations/${inv5.id}/respond`,{accept:true},c5,undefined,409);
  await h.call('/attempts',{assessmentId:trial.id,invitationId:inv3.id},c3,undefined,409);
  // Submitting an existing draft fails before any mutation or audit.
  await h.call(`/attempts/${draft.id}/submit`,{},c1,undefined,409);
  const rawDraft=JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(draft.id) as{data:string}).data) as Attempt;
  assert.equal(rawDraft.status,'draft');
  assert.equal(rawDraft.revision,savedDraft.revision);
  assert.equal(rawDraft.answers.t1,'Drafted answer before closure.');
  assert.equal(h.auditCount('attempt.submitted',draft.id),0);
  // Patching the preserved draft is still permitted.
  const patched=(await h.call(`/attempts/${draft.id}`,{answers:{t1:'Updated draft while closed.'},revision:rawDraft.revision},c1,'PATCH')).data.attempt as Attempt;
  assert.equal(patched.revision,rawDraft.revision+1);
  // Reopen: status flips, submission succeeds, trial outcomes leave general skill qualifications alone.
  await h.call(`/admin/projects/${project.id}/state`,{status:'open'},admin);
  assert.equal((await h.call('/dashboard',undefined,c1)).data.invitations[0].projectStatus,'open');
  const submitted=(await h.call(`/attempts/${draft.id}/submit`,{},c1)).data.attempt as Attempt;
  assert.equal(submitted.status,'submitted');
  const profQual=()=>JSON.parse((getDb().prepare('SELECT data FROM qualifications WHERE user_id=? AND skill=?').get(c1Id,'ops-skill') as{data:string}).data) as Qualification;
  const beforeFail=profQual();
  await h.call(`/admin/attempts/${draft.id}/review`,{scores:{t1:0},feedback:'Failed trial attempt.'},admin);
  assert.equal((await h.call('/dashboard',undefined,c1)).data.invitations[0].status,'needs_improvement');
  assert.deepEqual(profQual(),beforeFail);
  const retry=(await h.call('/attempts',{assessmentId:trial.id,invitationId:inv1.id},c1)).data.attempt as Attempt;
  assert.notEqual(retry.id,draft.id);
  await h.call(`/attempts/${retry.id}`,{answers:{t1:'Passing retry answer.'},revision:retry.revision},c1,'PATCH');
  await h.call(`/attempts/${retry.id}/submit`,{},c1);
  // Policy: work submitted while the project was open can still be graded after closure.
  await h.call(`/admin/projects/${project.id}/state`,{status:'closed'},operator);
  await h.call(`/admin/attempts/${retry.id}/review`,{scores:{t1:100},feedback:'Passed trial attempt.'},admin);
  const closedDash=(await h.call('/dashboard',undefined,c1)).data as DashboardResponse;
  assert.equal(closedDash.invitations[0].status,'qualified');
  assert.equal(closedDash.invitations[0].projectStatus,'closed');
  assert.deepEqual(profQual(),beforeFail);
  // Basic gates remain for unrelated candidates.
  await h.call('/attempts',{assessmentId:prof.id},c6c,undefined,403);
 }finally{cleanup(h.folder);}
});

test('C. learning acknowledgment: access, idempotence, and scope',async()=>{
 const h=await harness();
 try{
  h.addUser('admin@example.test','admin');h.addUser('reviewer@example.test','manager');h.addUser('operator@example.test','manager');
  const cA=h.addUser('ca@example.test'),cB=h.addUser('cb@example.test'),cC=h.addUser('cc@example.test');
  const admin=await h.login('admin@example.test'),reviewer=await h.login('reviewer@example.test'),operator=await h.login('operator@example.test');
  const ca=await h.login('ca@example.test'),cb=await h.login('cb@example.test'),cc=await h.login('cc@example.test');
  const withMat=await h.assessment(admin,{kind:'professional',skill:'learn-skill'});
  const noMat=await h.assessment(admin,{kind:'professional',skill:'learn-skill-nomat',materials:false});
  const unpub=await h.assessment(admin,{kind:'professional',skill:'learn-skill-unpub',published:false});
  const trial=await h.assessment(admin,{kind:'trial',skill:'learn-trial'});
  // Auth, roles, and CSRF.
  await h.call(`/learning/${withMat.id}/complete`,{version:1},'',undefined,401);
  await h.call(`/learning/${withMat.id}/complete`,{version:1},reviewer,undefined,403);
  await h.call(`/learning/${withMat.id}/complete`,{version:1},operator,undefined,403);
  await h.call(`/learning/${withMat.id}/complete`,{version:1},ca,undefined,403,'https://evil.example');
  // Unverified candidates cannot acknowledge learning materials.
  h.addUser('unv@example.test','candidate',0);
  const unv=await h.login('unv@example.test');
  await h.call(`/learning/${withMat.id}/complete`,{version:1},unv,undefined,403);
  // Wrong version conflicts; a no-material assessment is rejected.
  await h.call(`/learning/${withMat.id}/complete`,{version:2},ca,undefined,409);
  await h.call(`/learning/${noMat.id}/complete`,{version:1},ca,undefined,400);
  // Unpublished without an own attempt is hidden.
  await h.call(`/learning/${unpub.id}/complete`,{version:1},ca,undefined,404);
  // Trial requires an accepted invitation, not a pending one.
  const project=(await h.call('/admin/projects',{title:'Learning trial',description:'Fixture',skill:'learn-trial',language:'English',slots:2,incentive:'Practice only.',trialAssessmentId:trial.id},admin,undefined,201)).data.project as Project;
  await passText(h,admin,cb,(await h.assessment(admin,{kind:'basic'})).id);
  await passText(h,admin,cb,(await h.assessment(admin,{kind:'professional',skill:'learn-trial'})).id,true);
  const inv=(await h.call(`/admin/projects/${project.id}/invite`,{userId:cB},admin)).data.invitation as Invitation;
  await h.call(`/learning/${trial.id}/complete`,{version:1},cb,undefined,403);
  await h.call(`/invitations/${inv.id}/respond`,{accept:true},cb);
  const trialProgress=(await h.call(`/learning/${trial.id}/complete`,{version:1},cb)).data.progress;
  assert.equal(trialProgress.assessmentId,trial.id);
  // Successful acknowledgment is idempotent with one row and one audit entry.
  const first=(await h.call(`/learning/${withMat.id}/complete`,{version:1},ca)).data.progress;
  const again=(await h.call(`/learning/${withMat.id}/complete`,{version:1},ca)).data.progress;
  assert.equal(again.completedAt,first.completedAt);
  assert.equal(Number((getDb().prepare('SELECT COUNT(*) n FROM learning_progress WHERE user_id=? AND assessment_id=?').get(cA,withMat.id)as{n:number}).n),1);
  assert.equal(h.auditCount('learning.completed',withMat.id),1);
  // No attempt or qualification is created, and no gate is granted.
  assert.equal(h.attempts(cA),0);
  const dash=(await h.call('/dashboard',undefined,ca)).data as DashboardResponse;
  assert.equal(dash.qualifications.length,0);
  assert.equal(dash.basicPassed,false);
  assert.equal(dash.learningProgress.length,1);
  // Dashboard progress is scoped to the signed-in person only.
  const dashB=(await h.call('/dashboard',undefined,cb)).data as DashboardResponse;
  assert.deepEqual(dashB.learningProgress.map(p=>p.assessmentId),[trial.id]);
  // A draft attempt on a withdrawn assessment still allows old materials.
  await passText(h,admin,cc,(await h.assessment(admin,{kind:'basic'})).id);
  const own=(await h.call('/attempts',{assessmentId:withMat.id},cc)).data.attempt as Attempt;
  await h.call(`/admin/assessments/${withMat.id}/state`,{published:false},admin);
  await h.call(`/learning/${withMat.id}/complete`,{version:1},cc);
  // An accepted trial still allows acknowledgment after withdrawal.
  await h.call(`/admin/assessments/${trial.id}/state`,{published:false},admin);
  const withdrawnTrial=(await h.call(`/learning/${trial.id}/complete`,{version:1},cb)).data.progress;
  assert.equal(withdrawnTrial.completedAt,trialProgress.completedAt);
  const withdrawnContext=(await h.call('/dashboard',undefined,cb)).data.invitations[0];
  assert.equal(withdrawnContext.trialPublished,false);
  assert.equal(withdrawnContext.trialMaxAttempts,trial.maxAttempts);
  await h.call('/attempts',{assessmentId:trial.id,invitationId:inv.id},cb,undefined,403);
  // Another person cannot acknowledge an assessment they cannot access.
  await h.call(`/learning/${unpub.id}/complete`,{version:1},cb,undefined,404);
 }finally{cleanup(h.folder);}
});
