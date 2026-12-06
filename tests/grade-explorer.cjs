'use strict';
// GP-2.2-B1-R1 — grade explorer, offline bundle and legacy UI isolation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const html=read('index.html'),catalog=JSON.parse(read('curriculum/bncc-ef.json')),matrix=JSON.parse(read('curriculum/model-alignments.json'));
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const bundle=scripts.find(s=>s.includes('GP-2.2-B1-R1 — consulta por ano'));
assert.ok(bundle);
assert.ok(bundle.includes(read('curriculum/curriculum-core.js').replace(/\r\n/g,'\n'))||bundle.replace(/\r\n/g,'\n').includes(read('curriculum/curriculum-core.js').replace(/\r\n/g,'\n')));
const win={},env=vm.createContext({window:win});
for(const marker of ['core.js - motor','core-v2:','core-v21:','geometry-svg:']) {
  const script=scripts.find(s=>s.includes(marker));assert.ok(script);vm.runInContext(script,env);
}
const core=win.GeradorVisualCore,geo=win.GeradorGeometry;
const codes=['prova-8-6-41-20zrah','prova-v2-8-6-41-20zrah','prova-v21-8-6-42-20zrah','prova-v21f-w-6-42-20zrah','prova-v21f-1r-u-43-20zrah'];
const serial=JSON.stringify;
const expectedCounts={recommended:[34,0,0,15,26,13,3],official:[34,6,2,13,22,13,3]};
let cases=0,unchanged=0;
function harness(code) {
 const els=new Map();
 const get=s=>{if(!els.has(s))els.set(s,{value:'',checked:false,hidden:true,disabled:true,innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},addEventListener(k,fn){this[k]=fn;}});return els.get(s);};
 const w={GeradorVisualCore:core,GeradorGeometry:geo,addEventListener(){}};
 const loc={hash:'#'+code,href:'http://localhost/#'+code};
 const ctx=vm.createContext({window:w,document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{}}},location:loc,history:{replaceState(a,b,h){loc.hash=h;}},navigator:{userAgent:''},setTimeout:()=>0,clearTimeout(){}});
 vm.runInContext(bundle,ctx);
 assert.equal(serial(w.GeradorCurriculumBundle),serial({catalog,matrix}));
 vm.runInContext(scripts.at(-1),ctx);
 assert.equal(get('#codigo').textContent,code.toUpperCase());
 assert.equal(get('#currGrade').disabled,false);assert.equal(get('#currCriterion').disabled,false);
 const before=[get('#folhas').innerHTML,get('#codigo').textContent,loc.hash];
 const api=w.GeradorCurriculum.createCurriculum(catalog,matrix);
 for(const criterion of ['recommended','official']) {
  for(const [i,grade] of ['all','4','5','6','7','8','9'].entries()) {
   get('#currGrade').value=grade;get('#currCriterion').value=criterion;
   get('#currGrade').change();
   const f=grade==='all'?{}:{[criterion==='official'?'officialGrade':'recommendedGrade']:+grade};
   const list=api.listVariants(f);
   const actual=[...get('#currResults').innerHTML.matchAll(/data-variant="([^"]+)"/g)].map(m=>m[1]);
   assert.equal(serial(actual),serial(list.map(v=>v.variantId)));
   assert.equal(actual.length,expectedCounts[criterion][i]);
   assert.equal(get('#currStatus').textContent,list.length?new Set(list.map(v=>v.modelId)).size+' modelos · '+list.length+' variantes':'Nenhum modelo corresponde a este critério.');
   assert.equal(serial([get('#folhas').innerHTML,get('#codigo').textContent,loc.hash]),serial(before));
   assert.equal(get('#pdfProvas').disabled,false);
   cases++;unchanged++;
  }
 }
 get('#currGrade').value='bad';get('#currCriterion').value='bad';get('#currCriterion').change();
 assert.equal(get('#currGrade').value,'all');assert.equal(get('#currCriterion').value,'recommended');
 assert.equal(serial([get('#folhas').innerHTML,get('#codigo').textContent,loc.hash]),serial(before));
 return {w,get};
}
for(const code of codes)harness(code);
const isolated={};vm.runInContext(bundle,vm.createContext({window:isolated}));
assert.equal(isolated.GeradorGradeExplorer.mount({querySelector:()=>null}),false);
isolated.GeradorCurriculumBundle.catalog.schemaVersion=2;
const els=new Map(),get=s=>{if(!els.has(s))els.set(s,{value:'',disabled:false,textContent:'',innerHTML:'',addEventListener(){}});return els.get(s);};
assert.equal(isolated.GeradorGradeExplorer.mount({querySelector:get}),false);
assert.ok(get('#currGrade').disabled&&get('#currCriterion').disabled);
assert.ok(get('#currStatus').textContent.includes('tradicional'));
assert.equal(cases,70);assert.equal(unchanged,70);
console.log(JSON.stringify({codes:codes.length,gradeCases:cases,unchanged,offlineBundle:true,fallback:true,status:'PASS'},null,2));
