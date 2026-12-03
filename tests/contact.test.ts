import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';

const PASSWORD='Secure-test-only-423!';

test('contact: public form stores messages; staff inbox is protected, validated and audited',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-contact-'));
 const saved:{[k:string]:string|undefined}={};
 for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])saved[k]=process.env[k];
 process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='test';process.env.NC_APP_URL='http://localhost:3002';
 delete process.env.NC_DEV_MAIL;delete process.env.NC_SEED_SAMPLES;Object.assign(process.env,{NODE_ENV:'test'});
 async function call(path:string,body?:unknown,cookie='',method?:string,expected=200){
  const response=await platform(new Request(`http://localhost:3002/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:'http://localhost:3002','content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
  const text=await response.text();assert.equal(response.status,expected,`${method??'GET'} ${path}: ${text}`);
  return {data:text?JSON.parse(text):{},cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const valid=(over:Record<string,unknown>={})=>({name:'Asha Rai',email:'asha@example.test',topic:'projects',subject:'Question about training',message:'When is the next training session for M034?',...over});
 try{
  await call('/me');
  const adminId=id(),managerId=id(),qaId=id(),candId=id();
  const email=(role:string,uid:string)=>`${role}-${uid.slice(0,6)}@example.test`;
  for(const [uid,role] of [[adminId,'admin'],[managerId,'manager'],[qaId,'qa'],[candId,'candidate']] as [string,string][])
   getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,role,email(role,uid),hashPassword(PASSWORD),role,1,now());
  const login=async(role:string,uid:string)=>(await call('/auth/login',{email:email(role,uid),password:PASSWORD})).cookie;
  const admin=await login('admin',adminId),manager=await login('manager',managerId),qa=await login('qa',qaId),cand=await login('candidate',candId);

  // Visitors need no account; cross-site posts are still refused by the platform
  await call('/contact',valid(),'', 'POST',201);
  const cross=await platform(new Request('http://localhost:3002/api/platform/contact',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:JSON.stringify(valid())}),['contact']);
  assert.equal(cross.status,403);
  await call('/contact',undefined,'','GET',405);

  // Validation
  for(const bad of [{name:''},{name:'x'.repeat(101)},{email:'not-an-email'},{email:'a b@c.de'},{topic:'hack'},{subject:'hi'},{message:'short'},{message:'x'.repeat(3001)},{name:5}])
   await call('/contact',valid(bad),'', 'POST',400);

  // Honeypot: looks successful, nothing is stored
  await call('/contact',valid({website:'http://spam.example'}),'','POST',201);

  // Same sender is limited to 3 messages per window
  await call('/contact',valid({subject:'Second question'}),'','POST',201);
  await call('/contact',valid({subject:'Third question'}),'','POST',201);
  await call('/contact',valid({subject:'Fourth question'}),'','POST',429);

  // Staff only
  await call('/admin/messages',undefined,'','GET',401);
  await call('/admin/messages',undefined,cand,'GET',403);
  await call('/admin/messages',undefined,qa,'GET',403);
  const list=(await call('/admin/messages',undefined,manager)).data.messages as {id:string;status:string;email:string;subject:string}[];
  assert.equal(list.length,3);assert.ok(list.every(m=>m.status==='new'&&m.email==='asha@example.test'));
  assert.ok(!list.some(m=>m.subject==='Fourth question'));

  // Status changes and delete
  const target=list[0].id;
  await call(`/admin/messages/${target}`,{status:'nope'},manager,'PATCH',400);
  await call(`/admin/messages/${target}`,{status:'read'},cand,'PATCH',403);
  await call('/admin/messages/missing',{status:'read'},manager,'PATCH',404);
  const read=(await call(`/admin/messages/${target}`,{status:'read'},manager,'PATCH')).data.message;
  assert.equal(read.status,'read');assert.equal(read.handledBy,managerId);assert.ok(read.handledAt);
  const reopened=(await call(`/admin/messages/${target}`,{status:'new'},admin,'PATCH')).data.message;
  assert.equal(reopened.handledBy,null);
  await call(`/admin/messages/${target}`,undefined,cand,'DELETE',403);
  assert.equal((await call(`/admin/messages/${target}`,undefined,admin,'DELETE')).data.removed,true);
  assert.equal((await call(`/admin/messages/${target}`,undefined,admin,'DELETE')).data.removed,false);
  assert.equal(((await call('/admin/messages',undefined,admin)).data.messages as unknown[]).length,2);
  const actions=(getDb().prepare("SELECT action FROM audit WHERE action LIKE 'contact.%'").all() as {action:string}[]).map(r=>r.action);
  for(const a of ['contact.received','contact.status','contact.deleted'])assert.ok(actions.includes(a),a);
 }finally{
  closeDb();rmSync(folder,{recursive:true,force:true});
  for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});