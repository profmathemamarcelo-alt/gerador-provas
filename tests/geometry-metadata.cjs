'use strict';
// GP-2.1-A2 — metadata and versioned codes, without activating the UI.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const env=vm.createContext({window:{}});
for(const marker of ['core.js - motor matemático','core-v2: mantém core v1','core-v21: dados geométricos']) {
  const s=scripts.find(x=>x.includes(marker)); assert.ok(s); vm.runInContext(s,env);
}
const base=env.window.GeradorCore, core=env.window.GeradorVisualCore;
const serial=JSON.stringify;
let exams=0,questions=0,figures=0,inverse=0,legacy=0;
const mapping={ar1a:['rectangle','base','height'],ar1b:['square','side'],ar2a:['triangle','base','height'],ar2b:['square','area'],ar3a:['circle','radius'],ar3b:['trapezoid','majorBase','minorBase','height']};
for(let mask=1;mask<64;mask++) for(let l=1;l<=3;l++)
for(const n of [2,6,15,30]) for(const v of [1,2,3,4])
for(const seed of [20261205,12345,1,1073741823]) {
  const c={mask,l,n,v,seed,engine:21};
  const e=core.buildExam(c), old=base.buildExam({...c,engine:2});
  const code=core.encodeCode(c);
  assert.ok(code.startsWith('prova-v21-'));
  assert.equal(serial(e),serial(core.buildExam(core.decodeCode(code))));
  for(const engine of [1,2]) {
    const cfg={...c,engine}; const code=base.encodeCode(cfg);
    assert.equal(core.encodeCode(core.decodeCode(code)),code);
    assert.equal(serial(core.buildExam(core.decodeCode(code))),serial(base.buildExam(cfg)));
    legacy++;
  }
  for(const ver of e.versions) for(const q of ver.qs) {
    questions++;
    const spec=mapping[q.gid];
    if(!spec) {assert.ok(!Object.hasOwn(q,'figure'));continue;}
    figures++;
    const f=q.figure;
    assert.equal(f.schema,1);assert.equal(f.kind,spec[0]);assert.equal(f.unit,'cm');
    assert.equal(serial(Object.keys(f.measures)),serial(spec.slice(1)));
    const vals=[...q.q.matchAll(/<b>(\d+) (cm²?)<\/b>/g)].map(m=>+m[1]);
    assert.equal(serial(Object.values(f.measures)),serial(vals));
    assert.ok(Object.values(f.measures).every(x=>Number.isSafeInteger(x)&&x>0));
    if(q.gid==='ar2b') {
      inverse++;assert.ok(!Object.hasOwn(f.measures,'side'));assert.ok(Number.isInteger(Math.sqrt(f.measures.area)));
    }
    delete q.figure;
  }
  assert.equal(serial(e),serial(old));
  exams++;
}
for(const bad of ['prova-v21-0-6-32-abc','prova-v21-7-6-32-zzzzzzzzzzzz','prova-v3-7-6-32-abc']) assert.equal(core.decodeCode(bad),null);
assert.equal(exams,12096);assert.equal(questions,400680);assert.equal(figures,68280);assert.equal(inverse,11810);assert.equal(legacy,24192);
console.log(JSON.stringify({exams,questions,figures,inverse,legacy,status:'PASS'},null,2));
