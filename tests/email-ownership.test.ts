import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {handleAuth,getSession,hashPassword} from '../lib/server/auth';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';

test('email owner finalizes credentials and revokes every pre-verification session',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-email-owner-'));
 const keys=['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_MAIL_TRANSPORT_URL','NC_MAIL_TRANSPORT_TOKEN','NC_MAIL_FROM','NODE_ENV'] as const;
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const previousFetch=globalThis.fetch,base='https://ownership.example.test';
 const mail:string[]=[];
 Object.assign(process.env,{NC_DATA_DIR:folder,NC_SITE_ID:'ownership-test',NC_APP_URL:base,NC_MAIL_TRANSPORT_URL:'https://mail.example.test/send',NC_MAIL_TRANSPORT_TOKEN:'fictional-transport',NC_MAIL_FROM:'no-reply@example.test',NODE_ENV:'production'});
 Reflect.deleteProperty(process.env,'NC_DEV_MAIL');
 globalThis.fetch=(async(input,init)=>{assert.equal(String(input),'https://mail.example.test/send');mail.push(JSON.parse(String(init?.body)).text);return new Response('{}',{status:200});}) as typeof fetch;
 const call=async(action:string,body:unknown,cookie='',status=200)=>{
  const r=await handleAuth(new Request(base+'/api/platform/auth/'+action,{method:'POST',headers:{origin:base,'content-type':'application/json',cookie},body:JSON.stringify(body)}),action);
  const data=await r.json();assert.equal(r.status,status,`${action}: ${JSON.stringify(data)}`);
  return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]||''};
 };
 const token=(n:number)=>new URL(mail[n].match(/https:\/\/\S+/)![0]).searchParams.get('verify')!;
 const email='owner@example.test',untrusted='Untrusted-password-423!',chosen='Owner-chosen-password-852!';
 try{
  const registration=await call('register',{name:'Unverified name',email,password:untrusted,consent:true});
  assert.equal(registration.data.verificationUrl,undefined,'production never exposes email links');
  const firstToken=token(0);
  const attacker=await call('login',{email,password:untrusted});
  const uid=getSession(new Request(base,{headers:{cookie:attacker.cookie}}))!.id;
  const legacy={country:'Nepal',city:'Unconfirmed city',languages:'English',timezone:'UTC',device:'Computer',experience:'Legacy entry',availability:'Weekdays',consent:true};
  getDb().prepare('INSERT INTO profiles VALUES(?,?)').run(uid,JSON.stringify(legacy));
  const profileResponse=await platform(new Request(base+'/api/platform/profile',{method:'PATCH',headers:{origin:base,'content-type':'application/json',cookie:attacker.cookie},body:JSON.stringify(legacy)}),['profile']);
  assert.equal(profileResponse.status,403,'unverified sessions cannot write a profile');
  await call('register',{name:'Asha Owner',email,password:chosen,consent:true});
  const ownerToken=token(1);
  await call('verify',{token:firstToken,password:chosen},'',400);
  await call('verify',{token:ownerToken},'',400);
  await call('verify',{token:ownerToken,password:'short'},'',400);
  assert.equal(getSession(new Request(base,{headers:{cookie:attacker.cookie}}))!.emailVerified,false,'invalid setup did not activate the account');
  const otherId=id();
  getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(otherId,'Other person','other@example.test',hashPassword(chosen),'candidate',1,now());
  const other=await call('login',{email:'other@example.test',password:chosen});
  await call('verify',{token:ownerToken,password:chosen,name:'Asha Owner'});
  assert.equal(getSession(new Request(base,{headers:{cookie:attacker.cookie}})),null,'all previous sessions revoked');
  assert.equal(getSession(new Request(base,{headers:{cookie:other.cookie}}))!.id,otherId,'other accounts remain signed in');
  await call('login',{email,password:untrusted},'',401);
  const owner=await call('login',{email,password:chosen});
  assert.equal(owner.data.user.emailVerified,true);
  assert.equal(owner.data.user.name,'Asha Owner');
  const profile=JSON.parse(String(getDb().prepare('SELECT data FROM profiles WHERE user_id=?').get(uid)?.data));
  assert.deepEqual(profile,{...legacy,consent:false},'old fields are retained for owner review, not silently trusted');
  await call('verify',{token:ownerToken,password:untrusted},'',400);
  const count=mail.length;
  await call('register',{name:'Another attempt',email,password:untrusted,consent:true});
  assert.equal(mail.length,count,'verified accounts cannot be re-registered or sent activation links');
  assert.equal((await call('login',{email,password:chosen})).data.user.id,uid);
  assert.ok(mail.every(text=>!text.includes(untrusted)&&!text.includes(chosen)),'passwords are never mailed');
 }finally{
  globalThis.fetch=previousFetch;closeDb();for(const[k,v]of Object.entries(old))v===undefined?Reflect.deleteProperty(process.env,k):process.env[k]=v;rmSync(folder,{recursive:true,force:true});
 }
});
