import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { closeDb, getDb, id, now } from '../lib/server/store';
import { platform } from '../lib/server/service';
import type { AdminResponse, Assessment, Attempt, DashboardResponse, Role } from '../lib/types';

test('assessment editor protects unfinished drafts and published versions and keeps reviewed submissions attached', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'platform-assessment-editor-'));
  const origin = 'http://localhost:3002';
  const env = { NC_DATA_DIR: folder, NC_SITE_ID: 'assessment-editor-test', NC_APP_URL: origin, NC_SEED_SAMPLES: '0', NODE_ENV: 'test' };
  const previous = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    const db = getDb();
    function account(role: Role) {
      const uid = id(), token = randomBytes(32).toString('base64url');
      db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid, role, role+'@example.test', 'fixture-hash', role, 1, now());
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'), uid, Date.now()+60000);
      return {uid, cookie:'nc_session='+token};
    }
    const manager = account('manager'), qa = account('qa'), candidate = account('candidate');
    const call = async <T>(path: string, cookie: string, code: number, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> => {
      const response = await platform(new Request(origin+'/api/platform'+path, {method, headers:{origin,cookie,'Content-Type':'application/json'}, body:body===undefined?undefined:JSON.stringify(body)}),path.slice(1).split('/'));
      const data = await response.json();
      assert.equal(response.status, code, path+': '+JSON.stringify(data));
      return data as T;
    };
    const editor = '/admin/assessment-editor';
    const incomplete = {title:'Revision test', description:'', kind:'basic', skill:'basic', passScore:75, maxAttempts:1, published:false, materials:[], questions:[]};
    await call(editor, qa.cookie, 403, incomplete);
    await call(editor, candidate.cookie, 403, incomplete);
    const {assessment: draft} = await call<{assessment:Assessment}>(editor,manager.cookie,201,incomplete);
    assert.equal(draft.draftRevision,1);
    await call('/assessments/'+draft.id, candidate.cookie,404);
    await call('/assessments/'+draft.id, qa.cookie,404);
    await call('/profile',candidate.cookie,200,{country:'Nepal',city:'Kathmandu',languages:'English',timezone:'Asia/Kathmandu',device:'Computer',experience:'',availability:'Weekdays',consent:true},'PATCH');
    await call('/attempts', candidate.cookie,403,{assessmentId:draft.id});
    assert(!(await call<DashboardResponse>('/dashboard',candidate.cookie,200)).assessments.some(a=>a.id===draft.id));
    await call('/admin/assessments/'+draft.id+'/state',manager.cookie,409,{published:true});
    await call(editor+'/'+draft.id,manager.cookie,400,{...incomplete,published:true,draftRevision:1});
    await call(editor+'/'+draft.id,manager.cookie,409,{...incomplete,draftRevision:0});
    const completed = {...incomplete, description:'A real assessment', questions:[
      {id:'q1',type:'choice',prompt:'Select a label',maxPoints:30,options:['Yes','No'],answerKey:'Yes'},
      {id:'q2',type:'text',prompt:'Explain your reasoning',maxPoints:70,scoringGuide:'Private reviewer criteria'},
    ]};
    const {assessment: original} = await call<{assessment:Assessment}>(editor+'/'+draft.id,manager.cookie,200,{...completed,published:true,draftRevision:1});
    assert.equal(original.id,draft.id);
    assert.equal(original.version,1);
    assert.equal(original.draftRevision,undefined);
    const participant = await call<{assessment:Assessment}>('/assessments/'+original.id,candidate.cookie,200);
    assert(participant.assessment.questions.every(q=>q.answerKey===undefined && q.scoringGuide===undefined));
    const candidateView = await call<DashboardResponse>('/dashboard',candidate.cookie,200);
    assert(candidateView.assessments.find(a=>a.id===original.id)!.questions.every(q=>q.answerKey===undefined && q.scoringGuide===undefined));
    const {attempt} = await call<{attempt:Attempt}>('/attempts',candidate.cookie,200,{assessmentId:original.id});
    await call('/attempts/'+attempt.id,candidate.cookie,200,{answers:{q1:'Yes',q2:'My answer'},revision:attempt.revision},'PATCH');
    await call('/attempts/'+attempt.id+'/submit',candidate.cookie,200,{});
    const qaView=await call<AdminResponse>('/admin',qa.cookie,200);
    assert.equal(qaView.assessments.find(a=>a.id===original.id)?.questions[1].scoringGuide,'Private reviewer criteria');
    assert(!qaView.assessments.find(a=>a.id===original.id)?.questions[0].answerKey);
    await call(editor+'/'+original.id,manager.cookie,409,{...completed,published:false,draftRevision:1});
    const {assessment: copy} = await call<{assessment:Assessment}>(editor,manager.cookie,201,{...completed,published:true,copiedFrom:original.id,title:'Second version'});
    assert.deepEqual([copy.version,copy.copiedFrom,copy.versionFamily],[2,original.id,original.id]);
    assert.notEqual(copy.id,original.id);
    const admin = await call<AdminResponse>('/admin',manager.cookie,200);
    assert.deepEqual(admin.assessments.find(a=>a.id===original.id),original);
    assert.equal(admin.attempts.find(a=>a.id===attempt.id)?.assessmentId,original.id);
  } finally {
    closeDb();
    for(const [key,value] of Object.entries(previous)) if(value===undefined) delete process.env[key]; else process.env[key]=value;
    rmSync(folder,{recursive:true,force:true});
  }
});
