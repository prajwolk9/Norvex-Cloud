import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import type {DashboardResponse} from '../lib/types';

const PASSWORD='Secure-test-only-423!';

test('opportunity lifecycle: public visibility, manager access control, candidate applications, audit trail',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-opportunities-'));
 const saved:{[k:string]:string|undefined}={};
 for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])saved[k]=process.env[k];
 process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='test';process.env.NC_APP_URL='http://localhost:3002';
 delete process.env.NC_DEV_MAIL;delete process.env.NC_SEED_SAMPLES;Object.assign(process.env,{NODE_ENV:'test'});
 const count=(sql:string,...a:(string|number)[])=>Number((getDb().prepare(sql).get(...a) as {n:number}).n);
 async function call(path:string,body?:unknown,cookie='',method?:string,expected=200,headers:Record<string,string>={}){
  const response=await platform(new Request(`http://localhost:3002/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:'http://localhost:3002','content-type':'application/json',cookie,...headers},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
  const text=await response.text();assert.equal(response.status,expected,`${path}: ${text}`);
  return {data:JSON.parse(text),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const payload=(over:Record<string,unknown>={})=>({title:'Support Specialist',summary:'Answer customer messages',description:'Full description of the support role.',requirements:'Empathy and clear writing.',skill:'support',location:'Remote',languages:'English',commitment:'20 hours per week',compensation:'Competitive monthly stipend.',...over});
 const completeProfile={country:'Nepal',city:'Kathmandu',languages:'English',timezone:'Asia/Kathmandu',device:'Computer',experience:'',availability:'Weekdays',consent:true};
 try{
  await call('/me');
  const adminId=id(),operatorId=id(),operatorUnverifiedId=id(),reviewerId=id(),candAId=id(),candBId=id(),candIncompleteId=id(),candUnverifiedId=id();
  for(const [uid,role,verified] of [[adminId,'admin',1],[operatorId,'manager',1],[operatorUnverifiedId,'manager',0],[reviewerId,'manager',1],[candAId,'candidate',1],[candBId,'candidate',1],[candIncompleteId,'candidate',1],[candUnverifiedId,'candidate',0]] as [string,string,number][]){
   getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,`${role}-${uid.slice(0,6)}@example.test`,`${role}-${uid.slice(0,6)}@example.test`,hashPassword(PASSWORD),role,verified,now());
  }
  for(const uid of [candAId,candBId,candUnverifiedId])getDb().prepare('INSERT INTO profiles VALUES(?,?)').run(uid,JSON.stringify(completeProfile));
  const login=async(email:string)=>(await call('/auth/login',{email,password:PASSWORD})).cookie;
  const admin=await login(`admin-${adminId.slice(0,6)}@example.test`);
  const operator=await login(`manager-${operatorId.slice(0,6)}@example.test`);
  const operatorUnverified=await login(`manager-${operatorUnverifiedId.slice(0,6)}@example.test`);
  const reviewer=await login(`manager-${reviewerId.slice(0,6)}@example.test`);
  const candA=await login(`candidate-${candAId.slice(0,6)}@example.test`);
  const candB=await login(`candidate-${candBId.slice(0,6)}@example.test`);
  const candIncomplete=await login(`candidate-${candIncompleteId.slice(0,6)}@example.test`);
  const candUnverified=await login(`candidate-${candUnverifiedId.slice(0,6)}@example.test`);

  // Open opportunities are public: anyone can view them, only signed-in candidates can apply.
  assert.deepEqual((await call('/opportunities')).data,{opportunities:[]});
  const emptyList=await call('/opportunities',undefined,candA);
  assert.deepEqual(emptyList.data,{opportunities:[]});
  assert.ok(!('applications'in emptyList.data),'list must not include applications');

  // Access control on creation.
  await call('/admin/opportunities',payload(),'',undefined,401);
  await call('/admin/opportunities',payload(),candA,undefined,403);
  await call('/admin/opportunities',payload(),operatorUnverified,undefined,403);
  const crossOrigin=await platform(new Request('http://localhost:3002/api/platform/admin/opportunities',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json',cookie:admin},body:JSON.stringify(payload())}),['admin','opportunities']);
  assert.equal(crossOrigin.status,403);
  await call('/admin/opportunities',payload(),admin,undefined,415,{'content-type':'text/plain'});
  await call('/admin/opportunities',payload({status:'hidden'}),admin,undefined,400);
  await call('/admin/opportunities',payload({title:'a'.repeat(181)}),admin,undefined,400);
  await call('/admin/opportunities',payload({summary:'s'.repeat(501)}),admin,undefined,400);
  await call('/admin/opportunities',payload({title:''}),admin,undefined,400);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunities'),0,'rejected creates must not persist');

  // Creation defaults to draft; client-supplied id/createdAt/userId are ignored.
  const fakeId=id(),fakeCreated='2000-01-01T00:00:00.000Z';
  const created=(await call('/admin/opportunities',payload({id:fakeId,createdAt:fakeCreated,userId:candBId}),admin,undefined,201)).data.opportunity;
  assert.equal(created.status,'draft');
  assert.notEqual(created.id,fakeId);assert.notEqual(created.createdAt,fakeCreated);
  assert.ok(!('userId'in created));assert.ok(created.createdAt>fakeCreated);

  // Draft is invisible publicly; unknown id 404.
  const listDraft=await call('/opportunities',undefined,candA);assert.equal(listDraft.data.opportunities.length,0);
  await call(`/opportunities/${created.id}`,undefined,candA,undefined,404);
  await call('/opportunities/does-not-exist',undefined,candA,undefined,404);

  // Apply to a draft is hidden too.
  await call(`/opportunities/${created.id}/apply`,{},candA,undefined,404);

  // Publish via operator PATCH; full payload validation with XSS-like literal title.
  const xssTitle='<script>alert("x")</script> Support';
  const updated=(await call(`/admin/opportunities/${created.id}`,payload({title:xssTitle,status:'open',skill:'  support  '}),operator,'PATCH')).data.opportunity;
  assert.equal(updated.status,'open');assert.equal(updated.title,xssTitle);assert.equal(updated.skill,'support');
  assert.equal(updated.createdAt,created.createdAt,'PATCH keeps createdAt');
  assert.ok(updated.updatedAt>=created.updatedAt);

  // Public list/detail show only open jobs and safe fields.
  const openList=await call('/opportunities',undefined,candA);
  assert.equal(openList.data.opportunities.length,1);
  const listed=openList.data.opportunities[0];
  assert.equal(listed.id,updated.id);assert.equal(listed.title,xssTitle);
  assert.deepEqual(Object.keys(listed).sort(),['commitment','compensation','createdAt','description','id','languages','location','requirements','skill','status','summary','title','updatedAt']);
  const detail=await call(`/opportunities/${updated.id}`,undefined,candA);
  assert.equal(detail.data.opportunity.title,xssTitle);
  assert.ok(!('user'in detail.data)&&!('applications'in detail.data)&&!('answerKey'in detail.data.opportunity));

  // Idempotent PATCH: no-op change returns current and writes no extra audit row.
  const auditsBefore=count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.updated' AND target_id=?",updated.id);
  const again=(await call(`/admin/opportunities/${updated.id}`,payload({title:xssTitle,status:'open'}),admin,'PATCH')).data.opportunity;
  assert.equal(again.updatedAt,updated.updatedAt);assert.equal(again.createdAt,created.createdAt);
  assert.equal(count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.updated' AND target_id=?",updated.id),auditsBefore);
  assert.equal(count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.created' AND target_id=?",updated.id),1);

  // PATCH without status preserves the published status; explicit invalid status is rejected.
  const edited=(await call(`/admin/opportunities/${created.id}`,payload({title:'Support Lead',summary:'Updated summary text.',description:'Updated role description.',requirements:'Updated requirements text.',skill:'support',location:'Hybrid Kathmandu',languages:'English, Nepali',commitment:'25 hours per week',compensation:'Improved monthly stipend.'}),operator,'PATCH')).data.opportunity;
  assert.equal(edited.status,'open','missing status must keep current open status');
  assert.equal(edited.title,'Support Lead');assert.equal(edited.compensation,'Improved monthly stipend.');
  await call(`/admin/opportunities/${created.id}`,payload({title:xssTitle,status:null}),admin,'PATCH',400);
  await call(`/admin/opportunities/${created.id}`,payload({title:xssTitle,status:'hidden'}),admin,'PATCH',400);
  assert.equal((await call('/opportunities',undefined,candA)).data.opportunities.length,1,'still visible to signed-in talent after status-less edit');

  // Application preconditions.
  await call(`/opportunities/${updated.id}/apply`,{},'',undefined,401);
  await call(`/opportunities/${updated.id}/apply`,{},operator,undefined,403);
  await call(`/opportunities/${updated.id}/apply`,{},candUnverified,undefined,403);
  await call(`/opportunities/${updated.id}/apply`,{},candIncomplete,undefined,400);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunity_applications'),0);

  // Successful apply: exactly one application row, audit written, no side tables touched.
  const attempts0=count('SELECT COUNT(*) AS n FROM attempts'),quals0=count('SELECT COUNT(*) AS n FROM qualifications'),invs0=count('SELECT COUNT(*) AS n FROM invitations'),learn0=count('SELECT COUNT(*) AS n FROM learning_progress'),notes0=count('SELECT COUNT(*) AS n FROM notifications');
  const app=(await call(`/opportunities/${updated.id}/apply`,{userId:candBId},candA)).data.application;
  assert.equal(app.opportunityId,updated.id);assert.equal(app.opportunityStatus,'open');assert.ok(app.id&&app.createdAt);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunity_applications'),1);
  assert.equal(count("SELECT COUNT(*) AS n FROM opportunity_applications WHERE user_id=? AND opportunity_id=?",candAId,updated.id),1);
  assert.equal(count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.applied' AND actor_id=?",candAId),1);
  assert.equal(count('SELECT COUNT(*) AS n FROM attempts'),attempts0);
  assert.equal(count('SELECT COUNT(*) AS n FROM qualifications'),quals0);
  assert.equal(count('SELECT COUNT(*) AS n FROM invitations'),invs0);
  assert.equal(count('SELECT COUNT(*) AS n FROM learning_progress'),learn0);
  assert.equal(count('SELECT COUNT(*) AS n FROM notifications'),notes0);

  // Retry is idempotent with the same id and timestamp; body spoofing cannot create a second row.
  const retry=(await call(`/opportunities/${updated.id}/apply`,{userId:candBId},candA)).data.application;
  assert.equal(retry.id,app.id);assert.equal(retry.createdAt,app.createdAt);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunity_applications'),1);
  assert.equal(count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.applied'"),1);
  assert.notEqual((getDb().prepare('SELECT user_id FROM opportunity_applications WHERE id=?').get(app.id) as {user_id:string}).user_id,candBId);

  // Close: hidden publicly, existing applicant keeps same id, new applicant 409, records retained.
  const closed=(await call(`/admin/opportunities/${updated.id}`,payload({title:xssTitle,status:'closed'}),operator,'PATCH')).data.opportunity;
  assert.equal(closed.status,'closed');
  await call(`/opportunities/${updated.id}`,undefined,candA,undefined,404);
  assert.equal((await call('/opportunities',undefined,candA)).data.opportunities.length,0);
  const afterClose=(await call(`/opportunities/${updated.id}/apply`,{},candA)).data.application;
  assert.equal(afterClose.id,app.id);
  await call(`/opportunities/${updated.id}/apply`,{},candB,undefined,409);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunity_applications'),1,'close keeps application records');
  const dash=(await call('/dashboard',undefined,candA)).data as DashboardResponse;
  assert.equal(dash.applications.length,1);assert.equal(dash.applications[0].id,app.id);
  assert.equal(dash.applications[0].opportunityStatus,'closed');assert.equal(dash.applications[0].title,xssTitle);
  assert.deepEqual((await call('/dashboard',undefined,candB)).data.applications,[]);

  // Manager list: manager-only, includes userId per application; candidates denied.
  await call('/admin/opportunities',undefined,reviewer,undefined,200);
  await call('/admin/opportunities',undefined,candB,undefined,403);
  await call('/admin/opportunities',undefined,'',undefined,401);
  const adminList=(await call('/admin/opportunities',undefined,admin)).data;
  assert.equal(adminList.opportunities.length,1);assert.equal(adminList.opportunities[0].status,'closed');
  assert.equal(adminList.applications.length,1);
  assert.equal((adminList.applications[0] as {userId:string}).userId,candAId);
  const opList=(await call('/admin/opportunities',undefined,operator)).data;
  assert.equal(opList.applications.length,1);

  // Reopen: publicly visible again.
  const reopened=(await call(`/admin/opportunities/${updated.id}`,payload({title:xssTitle,status:'open'}),admin,'PATCH')).data.opportunity;
  assert.equal(reopened.status,'open');
  assert.equal((await call('/opportunities',undefined,candA)).data.opportunities.length,1);
  await call(`/admin/opportunities/${updated.id}`,payload({title:'Newer colleague title',status:'open'}),admin,'PATCH');
  const statusOnly=(await call(`/admin/opportunities/${updated.id}/state`,{status:'closed',title:'Stale rendered title'},operator)).data.opportunity;
  assert.equal(statusOnly.title,'Newer colleague title','status actions never overwrite newer content');
  assert.equal(statusOnly.createdAt,created.createdAt);
  await call(`/admin/opportunities/${updated.id}/state`,{status:'invalid'},operator,undefined,400);
  const stateAudit=count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.updated' AND target_id=?",updated.id);
  await call(`/admin/opportunities/${updated.id}/state`,{status:'closed'},operator);
  assert.equal(count("SELECT COUNT(*) AS n FROM audit WHERE action='opportunity.updated' AND target_id=?",updated.id),stateAudit);
  await call(`/admin/opportunities/${updated.id}/state`,{status:'open'},operator);

  // No hard delete and no accidental mutations from odd requests.
  const oppRows0=count('SELECT COUNT(*) AS n FROM opportunities'),appRows0=count('SELECT COUNT(*) AS n FROM opportunity_applications');
  await call(`/admin/opportunities/${updated.id}`,undefined,admin,'DELETE',404);
  await call(`/opportunities/${'x'.repeat(500)}`,undefined,candA,undefined,404);
  await call(`/opportunities/${encodeURIComponent('../..%2f')}`,undefined,candA,undefined,404);
  await call('/opportunities/a/b/c/apply',{},'',undefined,401);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunities'),oppRows0);
  assert.equal(count('SELECT COUNT(*) AS n FROM opportunity_applications'),appRows0);

  // Server errors stay generic: no stack traces or SQL details leak in any message.
  const messages=[emptyList.data,listDraft.data,openList.data,detail.data,adminList].map(r=>JSON.stringify(r));
  for(const m of messages)assert.ok(!/sqlite|INSERT|SELECT|at \w+ \(/i.test(m),'leaked internals');
 }finally{
  closeDb();
  for(const[k,v]of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  rmSync(folder,{recursive:true,force:true});
 }
});

test('migration v2 to v6 preserves learning rows and adds opportunity tables with FKs',()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-migrate-'));
 const saved:{[k:string]:string|undefined}={};
 for(const k of ['NC_DATA_DIR','NC_SITE_ID'])saved[k]=process.env[k];
 const raw=new DatabaseSync(join(folder,'platform.sqlite'));
 raw.exec(`PRAGMA user_version=2;
 CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL,email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
 CREATE TABLE assessments(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE learning_progress(user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),version INTEGER NOT NULL,completed_at TEXT NOT NULL,PRIMARY KEY(user_id,assessment_id,version));`);
 const uid=id(),aid=id(),completedAt='2026-11-01T10:00:00.000Z';
 raw.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,'Legacy','legacy@example.test','x','candidate',1,'2026-10-01T00:00:00.000Z');
 raw.prepare('INSERT INTO assessments VALUES(?,?)').run(aid,JSON.stringify({title:'Legacy materials'}));
 raw.prepare('INSERT INTO learning_progress VALUES(?,?,?,?)').run(uid,aid,2,completedAt);
 raw.close();
 writeFileSync(join(folder,'site-id'),'np',{mode:0o600});
 try{
  process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='np';
  const db=getDb();
  assert.equal(Number((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version),6);
  const row=db.prepare('SELECT user_id,assessment_id,version,completed_at FROM learning_progress').get() as {user_id:string;assessment_id:string;version:number;completed_at:string};
  assert.deepEqual({...row},{user_id:uid,assessment_id:aid,version:2,completed_at:completedAt});
  const oid=id();
  db.prepare('INSERT INTO opportunities VALUES(?,?)').run(oid,JSON.stringify({title:'Post-migration job',status:'open'}));
  assert.throws(()=>db.prepare('INSERT INTO opportunity_applications VALUES(?,?,?,?)').run(id(),id(),oid,now()),/FOREIGN KEY/);
  assert.throws(()=>db.prepare('INSERT INTO opportunity_applications VALUES(?,?,?,?)').run(id(),uid,id(),now()),/FOREIGN KEY/);
  closeDb();
  // Reopening the migrated database keeps the same rows (no re-migration, no loss).
  const again=getDb();
  assert.deepEqual({...again.prepare('SELECT user_id,assessment_id,version FROM learning_progress').get()},{user_id:uid,assessment_id:aid,version:2});
 }finally{
  closeDb();
  for(const[k,v]of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  rmSync(folder,{recursive:true,force:true});
 }
});