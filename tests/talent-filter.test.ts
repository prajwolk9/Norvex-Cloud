import test from'node:test';
import assert from'node:assert/strict';
import{filterTalent,parseTalentFilters}from'../lib/talent-filter';
import type{Profile,Qualification,User}from'../lib/types';

type Person=User&{profile:Profile|null;qualifications:Qualification[]};
const P=(o:Partial<Profile>={}):Profile=>({country:'DE',city:'Berlin',languages:'German, English',timezone:'CET',device:'laptop',experience:'5y',availability:'full-time',consent:true,...o});
const Q=(skill:string,status:Qualification['status']):Qualification=>({skill,status,score:80,assessmentId:'a',attemptId:'b',updatedAt:'t'});
const U=(o:Partial<Person>={}):Person=>({id:'1',name:'Ada',email:'ada@x.de',role:'candidate',emailVerified:true,profile:P(),qualifications:[Q('rust','qualified')],...o});
const clone=<T,>(v:T):T=>structuredClone(v);

const people:Person[]=[
  U({id:'1'}),
  U({id:'2',name:'Bob',email:'bob@x.fr',profile:P({country:'FR',city:'Paris',languages:'French',consent:false}),qualifications:[]}),
  U({id:'3',name:'Cara',email:'cara@x.de',profile:null,qualifications:[Q('go','needs_improvement')]}),
  U({id:'4',name:'Dan',email:'dan@x.de',role:'manager'}),
];

test('filters to candidates only by default',()=>{
  assert.deepEqual(filterTalent(people,{}).map(u=>u.id),['1','2','3']);
});

test('search is case-insensitive across fields',()=>{
  assert.deepEqual(filterTalent(people,{search:'ADA'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{search:'french'}).map(u=>u.id),['2']);
  assert.deepEqual(filterTalent(people,{search:'RUST'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{search:'berlin'}).map(u=>u.id),['1']);
});

test('country exact and language contains',()=>{
  assert.deepEqual(filterTalent(people,{country:'de'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{country:'FRANCE'}).map(u=>u.id),[]);
  assert.deepEqual(filterTalent(people,{language:'eng'}).map(u=>u.id),['1']);
});

test('skill exact match',()=>{
  assert.deepEqual(filterTalent(people,{skill:'rust'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{skill:'rus'}).map(u=>u.id),[]);
});

test('qualification applies to selected skill; unassessed means no entry for that skill',()=>{
  assert.deepEqual(filterTalent(people,{skill:'rust',qualification:'unassessed'}).map(u=>u.id),['2','3']);
  assert.deepEqual(filterTalent(people,{skill:'rust',qualification:'qualified'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{skill:'rust',qualification:'any'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{qualification:'unassessed'}).map(u=>u.id),['2']);
  assert.deepEqual(filterTalent(people,{qualification:'needs_improvement'}).map(u=>u.id),['3']);
});

test('profile completeness',()=>{
  assert.deepEqual(filterTalent(people,{profile:'complete'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{profile:'incomplete'}).map(u=>u.id),['2','3']);
});

test('combinations intersect',()=>{
  assert.deepEqual(filterTalent(people,{country:'DE',qualification:'qualified'}).map(u=>u.id),['1']);
  assert.deepEqual(filterTalent(people,{search:'ada',profile:'incomplete'}).map(u=>u.id),[]);
});

test('parse rejects invalid enums and oversize values, ignores unknown keys',()=>{
  assert.throws(()=>parseTalentFilters(new URLSearchParams('qualification=nope')));
  assert.throws(()=>parseTalentFilters(new URLSearchParams('profile=all')));
  assert.throws(()=>parseTalentFilters(new URLSearchParams('search='+('a'.repeat(201)))));
  assert.deepEqual(parseTalentFilters(new URLSearchParams('search=ada&qualification=qualified&foo=bar')),{search:'ada',qualification:'qualified'});
  assert.deepEqual(parseTalentFilters(new URLSearchParams('search='+('a'.repeat(200)))),{search:'a'.repeat(200)});
});

test('does not mutate inputs',()=>{
  const ps=clone(people),fs={search:'ada',country:'DE',skill:'rust',qualification:'qualified' as const,profile:'complete'as const};
  const fsCopy=clone(fs);
  filterTalent(ps,fs);
  assert.deepEqual(ps,people);
  assert.deepEqual(fs,fsCopy);
  const q=new URLSearchParams('search=ada');
  parseTalentFilters(q);
  assert.equal(q.get('search'),'ada');
});
