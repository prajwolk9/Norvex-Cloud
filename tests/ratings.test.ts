import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {platform} from '../lib/server/service';
import {getDb,closeDb,id,now} from '../lib/server/store';
import {hashPassword} from '../lib/server/auth';
import {overallScore,summarizeRatings,projectAverage,matchesMinRating,isValidScore,type ProjectRating} from '../lib/ratings';

const PASSWORD='Secure-test-only-423!';

test('rating helpers: overall, per-person summaries, project average and thresholds',()=>{
 const base={id:'x',note:'',ratedBy:'a',createdAt:'',updatedAt:''};
 const ratings:ProjectRating[]=[
  {...base,userId:'u1',opportunityId:'p1',quality:5,accuracy:4,reliability:5,communication:4},
  {...base,userId:'u1',opportunityId:'p2',quality:3,accuracy:3,reliability:4,communication:4},
  {...base,userId:'u2',opportunityId:'p1',quality:2,accuracy:2,reliability:3,communication:3},
 ];
 assert.equal(overallScore(ratings[0]),4.5);
 const s=summarizeRatings(ratings);
 assert.equal(s.u1.projects,2);assert.equal(s.u1.overall,4);assert.equal(s.u1.quality,4);assert.equal(s.u1.reliability,4.5);
 assert.equal(s.u2.overall,2.5);
 assert.deepEqual(projectAverage(ratings,'p1'),{count:2,overall:3.5});
 assert.equal(projectAverage(ratings,'none'),null);
 assert.deepEqual(summarizeRatings(undefined),{});
 assert.equal(matchesMinRating(s.u1,'4'),true);assert.equal(matchesMinRating(s.u2,'4'),false);
 assert.equal(matchesMinRating(undefined,'any'),true);assert.equal(matchesMinRating(undefined,'4'),false);
 assert.equal(matchesMinRating(undefined,'unrated'),true);assert.equal(matchesMinRating(s.u1,'unrated'),false);
 for(const bad of [0,6,3.5,'4',NaN,null,undefined])assert.equal(isValidScore(bad),false);
 assert.equal(isValidScore(1),true);assert.equal(isValidScore(5),true);
});

test('ratings API: staff-only, validated, one rating per contributor per project, audited',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'nc-ratings-'));
 const saved:{[k:string]:string|undefined}={};
 for(const k of ['NC_DATA_DIR','NC_SITE_ID','NC_APP_URL','NC_DEV_MAIL','NC_SEED_SAMPLES','NODE_ENV'])saved[k]=process.env[k];
 process.env.NC_DATA_DIR=folder;process.env.NC_SITE_ID='test';process.env.NC_APP_URL='http://localhost:3002';
 delete process.env.NC_DEV_MAIL;delete process.env.NC_SEED_SAMPLES;Object.assign(process.env,{NODE_ENV:'test'});
 async function call(path:string,body?:unknown,cookie='',method?:string,expected=200){
  const response=await platform(new Request(`http://localhost:3002/api/platform${path}`,{method:method??(body===undefined?'GET':'POST'),headers:{origin:'http://localhost:3002','content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
  const text=await response.text();assert.equal(response.status,expected,`${method??'GET'} ${path}: ${text}`);
  return {data:text?JSON.parse(text):{},cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
 }
 const scores={quality:5,accuracy:4,reliability:5,communication:4};
 try{
  await call('/me');
  const adminId=id(),managerId=id(),qaId=id(),aId=id(),bId=id(),noAppId=id();
  const email=(role:string,uid:string)=>`${role}-${uid.slice(0,6)}@example.test`;
  for(const [uid,role] of [[adminId,'admin'],[managerId,'manager'],[qaId,'qa'],[aId,'candidate'],[bId,'candidate'],[noAppId,'candidate']] as [string,string][])
   getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid,role,email(role,uid),hashPassword(PASSWORD),role,1,now());
  const login=async(role:string,uid:string)=>(await call('/auth/login',{email:email(role,uid),password:PASSWORD})).cookie;
  const admin=await login('admin',adminId),manager=await login('manager',managerId),qa=await login('qa',qaId),candA=await login('candidate',aId);
  const opp=(await call('/admin/opportunities',{title:'Project One',summary:'s',description:'d',requirements:'r',skill:'music',location:'Remote',languages:'English',commitment:'c',compensation:'k',status:'open'},admin,'POST',201)).data.opportunity.id as string;
  const opp2=(await call('/admin/opportunities',{title:'Project Two',summary:'s',description:'d',requirements:'r',skill:'music',location:'Remote',languages:'English',commitment:'c',compensation:'k',status:'open'},admin,'POST',201)).data.opportunity.id as string;
  const apply=(oppId:string,uid:string)=>getDb().prepare('INSERT INTO opportunity_applications(id,user_id,opportunity_id,created_at) VALUES(?,?,?,?)').run(id(),uid,oppId,now());
  apply(opp,aId);apply(opp2,aId);apply(opp,bId);

  // Access control
  await call('/admin/ratings',undefined,'',undefined,401);
  await call('/admin/ratings',undefined,candA,undefined,403);
  await call('/admin/ratings',undefined,qa,undefined,403);
  await call(`/admin/ratings/${opp}/${aId}`,scores,candA,'PUT',403);
  await call(`/admin/ratings/${opp}/${aId}`,scores,qa,'PUT',403);
  assert.deepEqual((await call('/admin/ratings',undefined,manager)).data,{ratings:[]});

  // Validation
  for(const bad of [{...scores,quality:0},{...scores,accuracy:6},{...scores,reliability:3.5},{...scores,communication:'5'},{quality:5,accuracy:5,reliability:5}])
   await call(`/admin/ratings/${opp}/${aId}`,bad,manager,'PUT',400);
  await call(`/admin/ratings/${opp}/${aId}`,{...scores,note:'x'.repeat(1001)},manager,'PUT',400);
  await call(`/admin/ratings/${opp}/${aId}`,{...scores,note:5},manager,'PUT',400);

  // Only people who applied, only candidates
  await call(`/admin/ratings/${opp2}/${bId}`,scores,manager,'PUT',409);
  await call(`/admin/ratings/${opp}/${noAppId}`,scores,manager,'PUT',409);
  await call(`/admin/ratings/${opp}/${managerId}`,scores,manager,'PUT',404);
  await call(`/admin/ratings/${opp}/missing-user`,scores,manager,'PUT',404);

  // Create, then update in place (one rating per person per project)
  const created=(await call(`/admin/ratings/${opp}/${aId}`,{...scores,note:'  Careful and fast.  '},manager,'PUT')).data.rating;
  assert.equal(created.note,'Careful and fast.');assert.equal(created.ratedBy,managerId);assert.equal(created.quality,5);
  const updated=(await call(`/admin/ratings/${opp}/${aId}`,{quality:3,accuracy:3,reliability:3,communication:3},admin,'PUT')).data.rating;
  assert.equal(updated.id,created.id);assert.equal(updated.quality,3);assert.equal(updated.ratedBy,adminId);assert.equal(updated.note,'');
  await call(`/admin/ratings/${opp2}/${aId}`,scores,manager,'PUT');
  await call(`/admin/ratings/${opp}/${bId}`,{quality:2,accuracy:2,reliability:2,communication:2},manager,'PUT');
  const list=(await call('/admin/ratings',undefined,admin)).data.ratings as ProjectRating[];
  assert.equal(list.length,3);
  const s=summarizeRatings(list);assert.equal(s[aId].projects,2);assert.equal(s[aId].overall,3.75);assert.equal(s[bId].overall,2);

  // Contributors never see ratings through their own workspace data
  const dash=JSON.stringify((await call('/dashboard',undefined,candA)).data);
  assert.equal(dash.includes('communication'),false);assert.equal(dash.includes('Careful and fast'),false);

  // Delete is idempotent and audited
  assert.equal((await call(`/admin/ratings/${opp}/${bId}`,undefined,manager,'DELETE')).data.removed,true);
  assert.equal((await call(`/admin/ratings/${opp}/${bId}`,undefined,manager,'DELETE')).data.removed,false);
  assert.equal(((await call('/admin/ratings',undefined,admin)).data.ratings as unknown[]).length,2);
  const actions=(getDb().prepare("SELECT action FROM audit WHERE action LIKE 'rating.%'").all() as {action:string}[]).map(r=>r.action);
  for(const a of ['rating.created','rating.updated','rating.removed'])assert.ok(actions.includes(a),a);
 }finally{
  closeDb();rmSync(folder,{recursive:true,force:true});
  for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});