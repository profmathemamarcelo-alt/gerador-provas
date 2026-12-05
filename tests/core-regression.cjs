'use strict';
// Execute: node tests/core-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g), m=>m[1]);
const legacyScript = scripts.find(s=>s.includes('core.js - motor matemático'));
const versionScript = scripts.find(s=>s.includes('core-v2: mantém core v1'));
assert.ok(legacyScript && versionScript);
const browser = vm.createContext({window:{}});
vm.runInContext(legacyScript, browser);
const legacy = browser.window.GeradorCore;
vm.runInContext(versionScript, browser);
const core = browser.window.GeradorCore;
const serial = JSON.stringify;
let exams=0, questions=0, legacyExams=0, geometry=0, equations=0;
for (let mask=1;mask<64;mask++) for(let l=1;l<=3;l++)
for(const n of [2,6,15,30]) for(const v of [1,2,3,4])
for(const seed of [20261205,12345,1,1073741823]) {
  const cfg={mask,l,n,v,seed,engine:2};
  const e=core.buildExam(cfg), code=core.encodeCode(cfg);
  assert.ok(code.startsWith('prova-v2-'));
  assert.equal(serial(e),serial(core.buildExam(core.decodeCode(code))));
  const old=legacy.encodeCode(cfg);
  assert.equal(core.encodeCode(core.decodeCode(old)),old);
  assert.equal(serial(legacy.buildExam(cfg)),serial(core.buildExam(core.decodeCode(old))));
  legacyExams++;
  assert.equal(e.versions.length,v);
  assert.equal(e.plan.length,n);
  for(const [j,ver] of e.versions.entries()) {
    assert.equal(ver.qs.length,n);
    assert.equal(new Set(ver.qs.map(q=>q.q)).size,n);
    for(const [i,q] of ver.qs.entries()) {
      questions++;
      assert.ok(!q.q.includes('o seu área'));
      assert.ok(!/^1 (dias|horas)$/.test(q.a));
      assert.equal(q.gid,e.plan[i].t.gens[l][e.plan[i].gi].id);
      assert.ok(!e.versions.slice(0,j).some(x=>x.qs[i].q===q.q));
      const first=e.versions[0].qs[i];
      if(/^ar1[ab]$/.test(q.gid)) {
        geometry++;
        const per=q.q.includes('perímetro');
        assert.equal(per,first.q.includes('perímetro'));
        const d=Array.from(q.q.matchAll(/<b>(\d+) cm<\/b>/g),x=>+x[1]);
        const expected=per?(d.length===1?4*d[0]:2*(d[0]+d[1])):(d.length===1?d[0]**2:d[0]*d[1]);
        assert.equal(q.a,expected+(per?' cm':' cm²'));
      }
      if(q.gid==='eq1a') {
        equations++;
        assert.equal(q.q.includes('x −'),first.q.includes('x −'));
        const a=q.q.match(/x ([+−]) (\d+) = (\d+)/);
        assert.ok(a);
        assert.equal(Number(q.a.split('=')[1]),+a[3]+(a[1]==='−'?+a[2]:-a[2]));
      }
    }
  }
  exams++;
}
for(const s of ['prova-v3-7-6-32-abc','prova-v2-0-6-32-abc','prova-v2-7-6-32-zzzzzzzzzzzz'])
  assert.equal(core.decodeCode(s),null);
const b7=core.buildExam(core.decodeCode('prova-v2-1r-u-43-20zrah'));
assert.equal(b7.versions[2].qs[17].a,'1 hora');
assert.equal(b7.versions[2].qs[23].a,'1 dia');
assert.equal(exams,12096);
assert.equal(questions,400680);
console.log(JSON.stringify({exams,questions,legacyExams,geometry,equations,status:'PASS'},null,2));
