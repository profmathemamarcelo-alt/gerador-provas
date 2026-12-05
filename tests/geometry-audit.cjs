'use strict';
// GP-2.1-A1 — independent audit of all six existing geometry models.
// Execute: node tests/geometry-audit.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const legacy = scripts.find(s => s.includes('core.js - motor matemático'));
const v2 = scripts.find(s => s.includes('core-v2: mantém core v1'));
assert.ok(legacy && v2);
const browser = vm.createContext({window:{}});
vm.runInContext(legacy, browser);
vm.runInContext(v2, browser);
const core = browser.window.GeradorCore;
const counts = {ar1a:0, ar1b:0, ar2a:0, ar2b:0, ar3a:0, ar3b:0};
let exams = 0, geometry = 0;
for (let mask=1; mask<64; mask++) for(let l=1; l<=3; l++)
for(const n of [2,6,15,30]) for(const v of [1,2,3,4])
for(const seed of [20261205,12345,1,1073741823]) {
  const exam = core.buildExam({mask,l,n,v,seed,engine:2});
  exams++;
  for(const ver of exam.versions) for(const q of ver.qs) {
    if(!Object.hasOwn(counts,q.gid)) continue;
    geometry++; counts[q.gid]++;
    const measures = [...q.q.matchAll(/<b>(\d+) (cm²?)<\/b>/g)];
    const values = measures.map(m => +m[1]);
    const per = q.q.includes('perímetro');
    let a, unit='cm²';
    const dimensions = (n,u='cm') => {
      assert.equal(values.length,n,q.q);
      assert.ok(measures.every(m=>m[2]===u && +m[1]>0),q.q);
    };
    switch(q.gid) {
      case 'ar1a':
        dimensions(2); assert.notEqual(values[0],values[1]);
        a=per?2*(values[0]+values[1]):values[0]*values[1];
        if(per) unit='cm'; break;
      case 'ar1b':
        dimensions(1); a=per?4*values[0]:values[0]**2;
        if(per) unit='cm'; break;
      case 'ar2a':
        dimensions(2); a=values[0]*values[1]/2; break;
      case 'ar2b':
        dimensions(1,'cm²'); assert.ok(Number.isInteger(Math.sqrt(values[0])));
        a=4*Math.sqrt(values[0]); unit='cm'; break;
      case 'ar3a':
        dimensions(1); assert.ok(q.q.includes('3,14'));
        a=314*values[0]**2/100; break;
      case 'ar3b':
        dimensions(3); assert.ok(values[0]>values[1]);
        a=(values[0]+values[1])*values[2]/2; break;
    }
    const match=q.a.match(/^([\d.,]+) (cm²?)$/);
    assert.ok(match,q.a); assert.equal(match[2],unit,q.q);
    assert.ok(Math.abs(Number(match[1].replace(/\./g,'').replace(',','.'))-a)<1e-9,q.q);
  }
}
assert.equal(exams,12096);
assert.equal(geometry,68280);
for(const id of Object.keys(counts)) assert.equal(counts[id],id.endsWith('a')?10950:11810);
console.log(JSON.stringify({exams,geometry,models:counts,status:'PASS'},null,2));
