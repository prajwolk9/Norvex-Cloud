import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,transaction,audit} from '../lib/server/store';
import {getSession,hashPassword} from '../lib/server/auth';
import {filterTalent,parseTalentFilters} from '../lib/talent-filter';
import type {AdminResponse,Profile,Qualification,Role} from '../lib/types';

const PASSWORD='Secure-test-only-423!';
const P=(o:Partial<Profile>):Profile=>({country:'',city:'',languages:'',timezone:'',device:'',experience:'',availability:'',consent:true,...o});
const Q=(skill:string,status:Qualification['status']):Qualification=>({skill,status,score:80,assessmentId:'fa',attemptId:'fb',updatedAt:'2026-01-01T00:00:00Z'});
function parseCsv(csv:string):string[][]{ // full RFC4180: quoted commas, doubled quotes, embedded newlines
 const body=csv.charCodeAt(0)===0xFEFF?csv.slice(1):csv;
 const rows:string[][]=[];let row:string[]=[];let cur='';let quoted=false;
 for(let i=0;i<body.length;i++){const c=body[i];
  if(quoted){if(c==='"'){if(body[i+1]==='"'){cur+='"';i++;}else quoted=false;}else cur+=c;continue;}
  if(c==='"'){quoted=true;continue;}
  if(c===','){row.push(cur);cur='';continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&body[i+1]==='\n')i++;row.push(cur);cur='';rows.push(row);row=[];continue;}
  cur+=c;}
 if(cur.length>0||row.length>0){row.push(cur);rows.push(row);}
 return rows;
}
async function call(path:string,body?:unknown,cookie='',method?:string,expected=200){
 const [p,q]=path.split('?');
 const response=await platform(new Request(`http://localhost:3002/api/platform${p}${q?'?'+q:''}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:'http://localhost:3002','content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)}),p.slice(1).split('/'));
 const text=await response.text();let data:unknown={};try{data=JSON.parse(text);}catch{data={raw:text};}
 assert.equal(response.status,expected,`${path}: ${text.slice(0,200)}`);
 return {data:data as Record<string,unknown>,cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
}
async function login(email:string){return (await call('/auth/login',{email,password:PASSWORD})).cookie;}

test('CSV export matches shared talent filters and neutralizes formulas',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-export-'));
 const env:{[k:string]:string|undefined}={};for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])env[k]=process.env[k];
 try{
  process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='export';process.env.NC_APP_URL='http://localhost:3002';process.env.NC_DEV_MAIL='0';process.env.NC_SEED_SAMPLES='0';Object.assign(process.env,{NODE_ENV:'test'});
  const db=getDb();
  const ins=(uid:string,name:string,email:string,role:Role,at:string)=>db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,name,email,hashPassword(PASSWORD),role,1,at);
  const staffOp=id(),cA=id(),cB=id(),cC=id(),cD=id();
  ins(id(),'Root Admin','admin@example.test','admin','2025-12-01T00:00:00Z');
  ins(id(),'Op Handler','operator@example.test','manager','2025-12-02T00:00:00Z');
  ins(id(),'Rev Person','reviewer@example.test','manager','2025-12-03T00:00:00Z');
  ins(staffOp,'Nepal Staff','staff@example.test','manager','2025-12-04T00:00:00Z');
  ins(cA,'=Eval','a@example.test','candidate','2026-01-03T00:00:00Z');
  ins(cB,'Bob "B" Char, Jr','b@example.test','candidate','2026-01-02T00:00:00Z');
  ins(cC,'Cara Dev','c@example.test','candidate','2026-01-01T00:00:00Z');
  ins(cD,'Multi\nLine','d@example.test','candidate','2025-12-31T00:00:00Z');
  const prof=(uid:string,p:Profile)=>db.prepare('INSERT INTO profiles(user_id,data) VALUES(?,?)').run(uid,JSON.stringify(p));
  prof(staffOp,P({country:'Nepal',city:'Lalitpur',languages:'Nepali, English',device:'laptop',availability:'full-time'}));
  prof(cA,P({country:'Nepal',city:'Kathmandu',languages:'English',device:'Computer',availability:'Weekdays'}));
  prof(cB,P({country:'India',city:'Delhi',languages:'English',device:'Phone',availability:'Nights'}));
  prof(cC,P({country:'Nepal',city:'Pokhara',languages:'Nepali',device:'Tablet',availability:'Weekends'}));
  prof(cD,P({country:'Nepal',city:'Biratnagar',languages:'Nepali',device:'Laptop',availability:' =BAD(1)'})); // seeded raw, bypasses API trimming
  const qual=(uid:string,q:Qualification)=>db.prepare('INSERT INTO qualifications(id,user_id,skill,data) VALUES(?,?,?,?)').run(id(),uid,q.skill,JSON.stringify(q));
  qual(cA,Q('text-classification','qualified'));
  qual(cC,Q('text-classification','needs_improvement'));
  const admin=await login('admin@example.test');
  const operator=await login('operator@example.test');
  const reviewer=await login('reviewer@example.test');
  const candidate=await login('a@example.test');
  const adminData=(await call('/admin',undefined,admin)).data as unknown as AdminResponse;
  assert.equal(adminData.users.length,8);
  assert.ok(adminData.users.some(u=>u.id===staffOp));
  const staffUsers=adminData.users.map(u=>({...u}));
  const csvOf=async(qs:string)=>{
   const res=await platform(new Request(`http://localhost:3002/api/platform/admin/export${qs?'?'+qs:''}`,{headers:{cookie:operator,origin:'http://localhost:3002'}}),['admin','export']);
   return {status:res.status,text:await res.text()};
  };
  await call('/admin/export',undefined,candidate,undefined,403);
  await call('/admin/export',undefined,reviewer,undefined,200);
  const first=await csvOf('');
  assert.equal(first.status,200);
  const rowsAll=parseCsv(first.text);
  assert.deepEqual(rowsAll[0],['ID','Name','Email','Country','Languages','Device','Availability','Qualified skills']);
  assert.deepEqual(rowsAll.slice(1).map(r=>r[0]),[cA,cB,cC,cD]);
  assert.ok(!first.text.includes('staff@example.test'));
  assert.ok(!first.text.includes('admin@example.test'));
  assert.equal(rowsAll[1][1],"'=Eval");
  assert.equal(rowsAll[2][1],'Bob "B" Char, Jr');
  assert.equal(rowsAll[1][7],'text-classification');
  assert.equal(rowsAll[3][7],'');
  assert.equal(rowsAll[4].length,8,'eight columns');
  assert.equal(rowsAll[4][1],'Multi\nLine','embedded newline preserved exactly');
  assert.equal(rowsAll[4][6],"' =BAD(1)",'whitespace-prefixed formula escaped with apostrophe, raw text kept');
  const combos=['','country=nepal','country=NEPAL','language=english','skill=text-classification&qualification=unassessed','qualification=qualified','country=Nepal&language=English','qualification=needs_improvement'];
  for(const qs of combos){
   const {status,text}=await csvOf(qs);
   assert.equal(status,200,qs);
   const exported=parseCsv(text).slice(1).map(r=>r[0]);
   const expected=filterTalent(staffUsers,parseTalentFilters(new URLSearchParams(qs))).map(u=>u.id);
   assert.deepEqual(exported,expected,qs);
  }
  assert.equal((await csvOf('qualification=nope')).status,400);
  assert.equal((await csvOf('search='+('a'.repeat(201)))).status,400);
 }finally{closeDb();for(const[k,v]of Object.entries(env))v===undefined?delete (process.env as{[k:string]:string|undefined})[k]:((process.env as{[k:string]:string|undefined})[k]=v);rmSync(folder,{recursive:true,force:true});}
});

test('transaction: auto-aborted transaction keeps original error, rolls back, recovers',()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-txn-fault-'));
 const env:{[k:string]:string|undefined}={};for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_SEED_SAMPLES'])env[k]=process.env[k];
 try{
  process.env.NC_SEED_SAMPLES='0';process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='txnfault';
  const db=getDb();
  const uid=id();
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,'Fault User','fault@example.test','x','candidate',1,'2026-01-01T00:00:00Z');
  db.exec("CREATE TRIGGER fault BEFORE INSERT ON audit BEGIN SELECT RAISE(ROLLBACK,'synthetic rollback'); END;");
  let caught:unknown;
  try{transaction(()=>{db.prepare('INSERT INTO notifications VALUES(?,?,?,?)').run(id(),uid,'note','2026-01-01T00:00:00Z');audit(uid,'fault.insert','t');});}
  catch(error){caught=error;}
  assert.ok(caught instanceof Error&&/synthetic rollback/.test(caught.message),'original error retained, not masked by ROLLBACK failure');
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM notifications').get() as {n:number}).n,0,'zero committed rows');
  db.exec('DROP TRIGGER fault');
  transaction(()=>db.prepare('INSERT INTO notifications VALUES(?,?,?,?)').run(id(),uid,'ok','2026-01-02T00:00:00Z'));
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM notifications').get() as {n:number}).n,1,'subsequent transaction works');
 }finally{closeDb();for(const[k,v]of Object.entries(env))v===undefined?delete(process.env as{[k:string]:string|undefined})[k]:((process.env as{[k:string]:string|undefined})[k]=v);rmSync(folder,{recursive:true,force:true});}
});

test('failed migration releases the write lock and recovers on retry',()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-migrate-fail-'));
 const env:{[k:string]:string|undefined}={};for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_SEED_SAMPLES'])env[k]=process.env[k];
 try{
  process.env.NC_SEED_SAMPLES='0';process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='migratefail';
  const raw=new DatabaseSync(join(folder,'platform.sqlite'));
  raw.exec('CREATE TABLE users(id TEXT PRIMARY KEY);'); // user_version stays 0, so the v1 CREATE TABLE users collides
  raw.close();
  assert.throws(()=>getDb(),/already exists/);
  // The failed getDb() must not leave a transaction or lock open on the file.
  const cleaner=new DatabaseSync(join(folder,'platform.sqlite'));
  cleaner.exec('BEGIN IMMEDIATE; DROP TABLE users; COMMIT;');
  cleaner.close();
  const db=getDb();
  assert.equal(Number((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version),6);
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','learning_progress','opportunities')").all().length===3);
 }finally{closeDb();for(const[k,v]of Object.entries(env))v===undefined?delete (process.env as{[k:string]:string|undefined})[k]:((process.env as{[k:string]:string|undefined})[k]=v);rmSync(folder,{recursive:true,force:true});}
});

test('migration v1 -> v6 preserves records, enforces FKs, rejects newer schema',()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-migrate-'));
 const env:{[k:string]:string|undefined}={};for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_SEED_SAMPLES'])env[k]=process.env[k];
 try{
  process.env.NC_SEED_SAMPLES='0';
  const raw=new DatabaseSync(join(folder,'platform.sqlite'));
  raw.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('candidate','reviewer','operator','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
  CREATE TABLE profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),data TEXT NOT NULL);
  CREATE TABLE assessments(id TEXT PRIMARY KEY,data TEXT NOT NULL);
  CREATE TABLE attempts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),invitation_id TEXT,data TEXT NOT NULL);
  CREATE TABLE qualifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),skill TEXT NOT NULL,data TEXT NOT NULL,UNIQUE(user_id,skill));
  PRAGMA user_version=1;`);
  const uid=id(),aid=id(),attid=id();
  raw.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,'Legacy Person','legacy@example.test','pw','candidate',1,'2025-11-01T00:00:00Z');
  raw.prepare('INSERT INTO profiles VALUES(?,?)').run(uid,JSON.stringify(P({country:'Nepal',languages:'English'})));
  raw.prepare('INSERT INTO assessments VALUES(?,?)').run(aid,JSON.stringify({title:'Legacy test'}));
  raw.prepare('INSERT INTO attempts VALUES(?,?,?,?,?)').run(attid,uid,aid,null,JSON.stringify({status:'graded'}));
  raw.prepare('INSERT INTO qualifications VALUES(?,?,?,?)').run(id(),uid,'legacy-skill',JSON.stringify(Q('legacy-skill','qualified')));
  raw.close();
  process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='migrate1';
  const db=getDb();
  assert.equal(Number((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version),6);
  const user=db.prepare('SELECT name,email,role FROM users WHERE id=?').get(uid) as {name:string;email:string;role:string};
  assert.deepEqual({...user},{name:'Legacy Person',email:'legacy@example.test',role:'candidate'});
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM profiles').get() as {n:number}).n,1);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM assessments').get() as {n:number}).n,1);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM attempts').get() as {n:number}).n,1);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM qualifications').get() as {n:number}).n,1);
  assert.deepEqual(Object.keys(JSON.parse((db.prepare('SELECT data FROM qualifications WHERE user_id=?').get(uid) as {data:string}).data) as Qualification),['skill','status','score','assessmentId','attemptId','updatedAt']);
  db.prepare('INSERT INTO learning_progress VALUES(?,?,?,?)').run(uid,aid,1,'2026-01-01T00:00:00Z');
  assert.throws(()=>db.prepare('INSERT INTO learning_progress VALUES(?,?,?,?)').run(uid,'missing-assessment',1,'2026-01-01T00:00:00Z'));
  assert.throws(()=>db.prepare('INSERT INTO learning_progress VALUES(?,?,?,?)').run('missing-user',aid,1,'2026-01-01T00:00:00Z'));
  const folder2=mkdtempSync(join(tmpdir(),'nc-migrate-newer-'));
  try{
   const raw2=new DatabaseSync(join(folder2,'platform.sqlite'));
   raw2.exec('CREATE TABLE users(id TEXT PRIMARY KEY); PRAGMA user_version=7;');raw2.close();
   process.env.NC_DATA_DIR=folder2;process.env.NC_SITE_ID='migrate2';
   assert.throws(()=>getDb(),/newer than this application/);
  }finally{rmSync(folder2,{recursive:true,force:true});}
 }finally{closeDb();for(const[k,v]of Object.entries(env))v===undefined?delete (process.env as{[k:string]:string|undefined})[k]:((process.env as{[k:string]:string|undefined})[k]=v);rmSync(folder,{recursive:true,force:true});}
});

test('v5 role migration rolls back orphaned data and preserves identities, references and active sessions on retry', t => {
 const folder=mkdtempSync(join(tmpdir(),'nc-role-v5-'));
 const file=join(folder,'platform.sqlite');
 const savedDir=process.env.NC_DATA_DIR;
 const savedSite=process.env.NC_SITE_ID;
 process.env.NC_DATA_DIR=folder;
 process.env.NC_SITE_ID='role-migration';
 t.after(()=>{
  closeDb();
  rmSync(folder,{recursive:true,force:true});
  if(savedDir===undefined)delete process.env.NC_DATA_DIR;else process.env.NC_DATA_DIR=savedDir;
  if(savedSite===undefined)delete process.env.NC_SITE_ID;else process.env.NC_SITE_ID=savedSite;
 });
 const date='2026-11-19T00:00:00.000Z';
 const sessionToken='a'.repeat(43);
 const tokenHash=createHash('sha256').update(sessionToken).digest('hex');
 const v5=new DatabaseSync(file,{enableForeignKeyConstraints:false});
 v5.exec(`
  CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('candidate','manager','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
  CREATE TABLE profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),data TEXT NOT NULL);
  CREATE TABLE assessments(id TEXT PRIMARY KEY,data TEXT NOT NULL);
  CREATE TABLE projects(id TEXT PRIMARY KEY,data TEXT NOT NULL);
  CREATE TABLE invitations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),project_id TEXT NOT NULL REFERENCES projects(id),data TEXT NOT NULL,UNIQUE(user_id,project_id));
  CREATE TABLE attempts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),invitation_id TEXT REFERENCES invitations(id),data TEXT NOT NULL);
  CREATE TABLE files(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL REFERENCES attempts(id),name TEXT NOT NULL,path TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,created_at TEXT NOT NULL);
  CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
  CREATE TABLE tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),expires_at INTEGER NOT NULL);
  CREATE INDEX attempts_user ON attempts(user_id);
  PRAGMA user_version=5;
 `);
 const insert=v5.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)');
 insert.run('owner','Owner','owner@example.test','owner-hash','admin',1,date);
 insert.run('manager','Manager','manager@example.test','manager-hash','manager',1,date);
 insert.run('annotator','Annotator','annotator@example.test','annotator-hash','candidate',1,date);
 insert.run('other-admin','Unverified admin','other@example.test','other-hash','admin',0,date);
 v5.exec(`
  INSERT INTO profiles VALUES('annotator','{"city":"Kathmandu"}');
  INSERT INTO assessments VALUES('assessment','{"kind":"trial"}');
  INSERT INTO projects VALUES('project','{"trialAssessmentId":"assessment"}');
  INSERT INTO invitations VALUES('invitation','annotator','project','{"directAssigned":true}');
  INSERT INTO attempts VALUES('attempt','annotator','assessment','invitation','{"status":"submitted","reviewerId":"manager"}');
  INSERT INTO sessions VALUES('orphan-session','missing-user',0);
 `);
 v5.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run('file','annotator','attempt','work.txt','/fixture','text/plain',9,date);
 v5.prepare('INSERT INTO sessions VALUES(?,?,?)').run(tokenHash,'manager',Date.now()+60000);
 v5.prepare('INSERT INTO tokens VALUES(?,?,?,?)').run('reset-hash','annotator','reset',Date.now()+60000);
 const snapshot=(db:DatabaseSync)=>['users','profiles','assessments','projects','invitations','attempts','files','sessions','tokens']
  .map(table=>db.prepare(`SELECT * FROM ${table} ${table==='sessions'?"WHERE token_hash<>'orphan-session'":''} ORDER BY 1`).all());
 const before=snapshot(v5);
 v5.close();

 assert.throws(()=>getDb(),/Foreign key check failed during schema migration/);
 const repair=new DatabaseSync(file);
 try{
  assert.equal(repair.prepare('PRAGMA user_version').get()?.user_version,5);
  assert.deepEqual(snapshot(repair),before);
  assert.equal(repair.prepare("SELECT name FROM sqlite_schema WHERE name='users_role_migration' OR type='trigger'").get(),undefined);
  assert.throws(()=>repair.prepare("UPDATE users SET role='qa' WHERE id='manager'").run(),/CHECK constraint/);
  repair.prepare("DELETE FROM sessions WHERE token_hash='orphan-session'").run();
 }finally{repair.close();}

 const db=getDb();
 assert.equal(db.prepare('PRAGMA user_version').get()?.user_version,6);
 assert.equal(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.deepEqual(snapshot(db),before);
 assert.ok(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='attempts_user'").get());
 const session=new Request('http://localhost:3002',{headers:{cookie:'nc_session='+sessionToken}});
 assert.equal(getSession(session)?.role,'manager');
 assert.throws(()=>db.prepare("INSERT INTO profiles VALUES('unknown','{}')").run(),/FOREIGN KEY/);
 assert.throws(()=>db.prepare("UPDATE users SET email='owner@example.test' WHERE id='manager'").run(),/UNIQUE/);
 assert.throws(()=>db.prepare("UPDATE users SET role='unknown' WHERE id='manager'").run(),/CHECK constraint/);
 assert.throws(()=>db.prepare("UPDATE users SET role='qa' WHERE id='owner'").run(),/last administrator/);
 assert.throws(()=>db.prepare("UPDATE users SET email_verified=0 WHERE id='owner'").run(),/last administrator/);
 assert.throws(()=>db.prepare("DELETE FROM users WHERE id='owner'").run(),/last administrator/);
 assert.throws(()=>db.prepare("INSERT OR REPLACE INTO users VALUES('owner','Replacement','owner@example.test','x','qa',1,?)").run(date),/last administrator/);
 db.prepare("UPDATE users SET role='qa' WHERE id='manager'").run();
 assert.equal(getSession(session)?.role,'qa');
 assert.equal(getSession(session)?.id,'manager');
 closeDb();
 assert.equal(getDb().prepare('PRAGMA user_version').get()?.user_version,6);
 assert.equal(getSession(session)?.role,'qa');
});
