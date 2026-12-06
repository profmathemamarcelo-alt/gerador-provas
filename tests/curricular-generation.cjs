'use strict';
// GP-2.2-B1-R3A: deterministic curriculum generation, capacity and legacy isolation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),catalog=JSON.parse(read('curriculum/bncc-ef.json')),matrix=JSON.parse(read('curriculum/model-alignments.json'));
const {createCurriculum}=require('../curriculum/curriculum-core.js'),{createGeneration}=require('../curriculum/generation-core.js');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const env=vm.createContext({window:{}});
for(const marker of ['core.js - motor','core-v2:','core-v21:','geometry-svg:','GP-2.2-B1-R1 — consulta por ano','GP-2.2-B1-R3A — motor curricular']){
  const s=scripts.find(s=>s.includes(marker));assert.ok(s,marker);vm.runInContext(s,env);
}
assert.ok(scripts.find(s=>s.includes('GP-2.2-B1-R3A — motor curricular')).includes(read('curriculum/generation-core.js')));
const core=env.window.GeradorVisualCore,api=createCurriculum(catalog,matrix),gen=createGeneration(core,api);
const browser=env.window.GeradorCurricularGeneration.createGeneration(core,api),serial=JSON.stringify;
assert.equal(serial(gen.variantIds),serial(matrix.models.flatMap(m=>m.variants.map(v=>m.modelId+'.'+v.key))));
assert.equal(new Set(gen.variantIds).size,34);
let exams=0,questions=0,eligibleCases=0,emptyCases=0,capacityRejected=0;
const seen=new Set();
for(const grade of [4,5,6,7,8,9])for(const criterion of ['recommended','official'])for(const l of [1,2,3]){
  const opts={grade,criterion,l};
  const eligible=gen.eligible(opts);
  const matches=matrix.models.filter(m=>m.difficulty===l&&(criterion!=='recommended'||m.recommendedGrades.includes(grade))).flatMap(m=>m.variants.filter(v=>criterion!=='official'||v.associations.some(a=>catalog.skills.find(s=>s.code===a.skillId).grade===grade)).map(v=>m.modelId+'.'+v.key));
  assert.equal(serial(eligible.variantIds),serial(matches));
  const expectedMask=matches.reduce((mask,id)=>mask|(1<<core.TOPICS.findIndex(t=>t.gens[l].some(g=>g.id===id.split('.')[0]))),0);
  assert.equal(eligible.mask,expectedMask);
  if(!eligible.mask){emptyCases++;assert.throws(()=>gen.selectByGrade({...opts,mask:1,n:6,v:2,seed:1}));continue;}
  eligibleCases++;
  for(let mask=1;mask<64;mask++)if((mask&eligible.mask)===mask)for(const [n,v,seed] of [[2,1,1],[30,4,20261206]]){
    let c=gen.selectByGrade({...opts,mask,n,v,seed});
    const cap=gen.capacity(c);
    if(n>cap){assert.throws(()=>gen.buildExam(c));assert.throws(()=>gen.encodeCode(c));capacityRejected++;c={...c,n:cap};}
    const code=gen.encodeCode(c),recovered=gen.decodeCode('#'+code.toUpperCase());
    assert.equal(serial(c),serial(recovered));
    assert.equal(browser.encodeCode(c),code);
    const e=gen.buildExam(c),before=serial(e);
    assert.equal(serial(gen.buildExam(recovered)),before);
    assert.equal(serial(browser.buildExam(c)),before);
    const classification=gen.classifyExam(e,c);
    assert.equal(serial(e),before);
    assert.equal(e.versions.length,v);assert.equal(e.plan.length,c.n);
    for(const ver of e.versions){assert.equal(ver.qs.length,c.n);assert.equal(new Set(ver.qs.map(q=>q.q)).size,c.n);}
    for(let j=0;j<c.n;j++){
      const key=e.plan[j].variantId;
      assert.ok(matches.includes(key));seen.add(key);
      assert.ok(mask&(1<<core.TOPICS.findIndex(t=>t.id===e.plan[j].t.id)));
      assert.equal(new Set(e.versions.map(x=>x.qs[j].q)).size,v);
      for(let i=0;i<v;i++){
        const q=e.versions[i].qs[j],r=classification[i].questions[j];
        assert.equal(r.variantId,key);
        assert.equal(r.modelId,q.gid);
        assert.equal(r.visualSupport,!!q.figure);
        if(q.gid==='ar1a'||q.gid==='ar1b')assert.equal(key.endsWith('.area'),q.a.endsWith('cm²'));
        if(q.gid==='eq1a')assert.equal(key.endsWith('.addition'),q.q.includes('x + '));
      }
    }
    exams++;questions+=c.n*v;
  }
}
assert.equal(exams,568);assert.equal(questions,34640);assert.equal(eligibleCases,24);assert.equal(emptyCases,12);
assert.equal(capacityRejected,1);assert.equal(seen.size,34);
// Exact small-bank limits; reject rather than repeat or substitute a different model.
const limits={'ar1b.perimeter':23,'ar1b.area':23,'ar2b.default':28,'ar3a.default':24,'pc3b.default':30};
for(const [id,max] of Object.entries(limits)){
  const m=matrix.models.find(m=>m.modelId===id.split('.')[0]);
  const c={engine:22,mask:1<<core.TOPICS.findIndex(t=>t.id===m.topicId),n:max,v:4,l:m.difficulty,seed:123,grade:8,criterion:'official',pool:2**gen.variantIds.indexOf(id)};
  assert.equal(gen.capacity(c),max);
  const e=gen.buildExam(c);
  for(const v of e.versions)assert.equal(new Set(v.qs.map(q=>q.q)).size,max);
  if(max<30){assert.throws(()=>gen.buildExam({...c,n:max+1}));assert.throws(()=>gen.encodeCode({...c,n:max+1}));}
}
const bad=['prova-v22-0-6-41-1-r7','prova-v22-zzzzzzz-6-41-1-r7','prova-v22-1-1-41-1-r7','prova-v22-1-6-42-1-r7','prova-v22-01-6-41-1-r7','prova-v22-1-6-41-zzzzzz-r7','prova-v22-1-6-41-1-r3','prova-v22-3-6-41-1-x7','prova-v2-8-6-41-20zrah'];
for(const c of bad)assert.equal(gen.decodeCode(c),null);
assert.throws(()=>gen.selectByGrade({grade:9,criterion:'recommended',l:1,mask:1,n:6,v:1,seed:1}));
// Recovery uses the saved pool, not a future re-evaluation of the grade filter.
const c=gen.selectByGrade({grade:9,criterion:'recommended',l:3,mask:1,n:6,v:4,seed:20261206});
const altered=JSON.parse(serial(matrix));altered.models.find(m=>m.modelId==='pc3a').recommendedGrades=[8];
const changed=createGeneration(core,createCurriculum(catalog,altered));
const saved=gen.encodeCode(c);
assert.equal(serial(changed.buildExam(changed.decodeCode(saved))),serial(gen.buildExam(c)));
assert.ok(changed.selectByGrade(c).pool!==c.pool);
// Legacy core still owns all four old prefixes.
let legacy=0;
for(const engine of [1,2,21,211])for(const mask of [1,2,4,8,16,32,63])for(const l of [1,2,3]){
  const c={engine,mask,l,n:6,v:4,seed:20261206},code=core.encodeCode(c);
  const e=core.buildExam(c);
  assert.equal(serial(core.buildExam(core.decodeCode(code))),serial(e));
  assert.equal(gen.decodeCode(code),null);legacy++;
}
assert.equal(legacy,84);
console.log(JSON.stringify({exams,questions,eligibleCases,emptyCases,capacityRejected,variants:seen.size,limitCases:5,invalidCodes:bad.length,legacyRoundTrips:legacy,savedPoolStable:true,browserExport:true,status:'PASS'},null,2));
