'use strict';
// GP-2.2-B2-R2: joint association filters, coverage and proof isolation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),catalog=JSON.parse(read('curriculum/bncc-ef.json')),matrix=JSON.parse(read('curriculum/model-alignments.json'));
const {createCurriculum}=require('../curriculum/curriculum-core.js'),{createSelection}=require('../curriculum/skill-explorer.js');
const api=createCurriculum(catalog,matrix),s=createSelection(api),skills=api.listSkills(),serial=JSON.stringify;
const alignments=['all','direct','partial','prerequisite'],roles=['all','primary','complementary'];
const leaves=matrix.models.flatMap(m=>m.variants.map(v=>({id:m.modelId+'.'+v.key,model:m.modelId,associations:v.associations})));
let cases=0;
function verify(ids,alignment,role){
 const got=s.setFilters({alignment,role}),selected=new Set(ids);
 const expected=leaves.map(v=>({...v,associations:v.associations.filter(a=>selected.has(a.skillId)&&(alignment==='all'||a.alignment===alignment)&&(role==='all'||a.role===role))})).filter(v=>v.associations.length);
 assert.equal(serial(got.variants.map(v=>[v.variantId,v.associations.map(a=>[a.skillId,a.alignment,a.role])])),serial(expected.map(v=>[v.id,v.associations.map(a=>[a.skillId,a.alignment,a.role])])));
 assert.equal(got.modelCount,new Set(expected.map(v=>v.model)).size);
 const coverage=skills.filter(x=>selected.has(x.code)).map(x=>({skillId:x.code,variantCount:expected.filter(v=>v.associations.some(a=>a.skillId===x.code)).length}));
 assert.equal(serial(got.coverage),serial(coverage));
 assert.equal(serial(got.unmatched),serial(coverage.filter(c=>!c.variantCount).map(c=>c.skillId)));
 const ass=expected.flatMap(v=>v.associations);
 assert.equal(serial(got.counts),serial({direct:ass.filter(a=>a.alignment==='direct').length,partial:ass.filter(a=>a.alignment==='partial').length,prerequisite:ass.filter(a=>a.alignment==='prerequisite').length,complementary:ass.filter(a=>a.role==='complementary').length}));
 assert.ok(Object.isFrozen(got.filters)&&Object.isFrozen(got.coverage)&&Object.isFrozen(got.unmatched));
 cases++;
}
for(const a of skills)for(const b of skills){
 s.clear();s.toggle(a.code,true);s.toggle(b.code,true);
 for(const alignment of alignments)for(const role of roles)verify([a.code,b.code],alignment,role);
}
s.clear();for(const a of skills)s.toggle(a.code,true);
for(const alignment of alignments)for(const role of roles)verify(skills.map(x=>x.code),alignment,role);
s.clear();for(const alignment of alignments)for(const role of roles)verify([],alignment,role);
assert.equal(cases,6372);
for(const f of [null,[],{}, {alignment:'none',role:'all'},{alignment:'all',role:'bad'},{alignment:'all',role:'all',extra:1}])assert.throws(()=>s.setFilters(f));
s.setFilters({alignment:'direct',role:'all'});s.toggle('EF08MA19',true);assert.equal(s.snapshot().variants.length,5);
s.toggle('EF07MA18',true);assert.equal(s.snapshot().variants.length,6);
s.toggle('EF08MA25',true);assert.ok(s.snapshot().unmatched.includes('EF08MA25'));
s.clear();assert.equal(s.snapshot().filters.alignment,'direct');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]),bundle=scripts.find(x=>x.includes('GP-2.2-B2-R1 — exploração'));
assert.ok(bundle.includes(read('curriculum/skill-explorer.js')));
const shared=vm.createContext({window:{}});
for(const x of scripts.slice(1,-1))vm.runInContext(x,shared);
function harness(code){
 const els=new Map(),get=k=>{if(!els.has(k))els.set(k,{value:'',checked:false,hidden:true,disabled:false,innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){this[k]=f;},querySelector(){return null;},focus(){}});return els.get(k);};
 const w=Object.assign({},shared.window,{addEventListener(){}}),loc={hash:'#'+code,href:'http://localhost/#'+code};
 const ctx=vm.createContext({window:w,document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{}}},location:loc,history:{replaceState(a,b,h){loc.hash=h;}},navigator:{userAgent:''},setTimeout:()=>0,clearTimeout(){}});
 vm.runInContext(bundle,ctx);vm.runInContext(scripts.at(-1),ctx);
 assert.equal(get('#codigo').textContent,code.toUpperCase());
 const before=serial([get('#folhas').innerHTML,get('#codigo').textContent,loc.hash]);
 const toggle=(value,checked)=>get('#skillList').change({target:{type:'checkbox',value,checked}});
 toggle('EF08MA19',true);toggle('EF07MA18',true);
 get('#skillAlignment').value='direct';get('#skillAlignment').change();
 assert.equal(get('#skillSummary').textContent,'2 habilidades selecionadas · 6 modelos · 6 variantes.');
 get('#skillRole').value='complementary';get('#skillRole').change();
 assert.equal(get('#skillSummary').textContent,'2 habilidades selecionadas · 0 modelos · 0 variantes.');
 assert.ok(get('#skillCoverage').textContent.includes('EF08MA19')&&get('#skillCoverage').textContent.includes('EF07MA18'));
 assert.ok(get('#skillResults').innerHTML.includes('Nenhuma variante'));
 get('#skillAlignment').value='partial';get('#skillAlignment').change();toggle('EF08MA25',true);
 assert.equal(get('#skillSummary').textContent,'3 habilidades selecionadas · 1 modelos · 1 variantes.');
 assert.ok(get('#skillResults').innerHTML.includes('m2.default'));
 get('#skillRole').value='all';get('#skillRole').change();assert.ok(get('#skillChosen').innerHTML.includes('EF08MA25'));
 get('#skillClear').click();assert.equal(get('#skillAlignment').value,'partial');
 assert.equal(serial([get('#folhas').innerHTML,get('#codigo').textContent,loc.hash]),before);
 assert.equal(get('#pdfProvas').disabled,false);
}
const codes=['prova-8-6-41-20zrah','prova-v2-8-6-41-20zrah','prova-v21-8-6-42-20zrah','prova-v21f-w-6-42-20zrah','prova-v22-ts-u-43-20zrah-o9'];
for(const code of codes)harness(code);
console.log(JSON.stringify({filterCases:cases,alignmentOptions:4,roleOptions:3,legacyAndV22Codes:codes.length,coverage:true,selectionIsolation:true,status:'PASS'},null,2));
