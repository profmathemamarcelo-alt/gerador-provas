'use strict';
// GP-2.2-B1-R3B: simulated DOM, real jsPDF, recovery and control rollback.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const lib={exports:{}};
vm.runInContext(scripts[0],vm.createContext({module:lib,exports:lib.exports,atob,btoa,TextEncoder,TextDecoder,Blob,navigator:{userAgent:''}}));
const env=vm.createContext({window:{}});
for(const s of scripts.slice(1,-1))vm.runInContext(s,env);
const shared=env.window,core=shared.GeradorVisualCore,pdf=shared.GeradorPDF;
const cg=shared.GeradorCurricularGeneration.createGeneration(core,shared.GeradorCurriculum.createCurriculum(shared.GeradorCurriculumBundle.catalog,shared.GeradorCurriculumBundle.matrix));
function harness(hash,enable=true){
 const els=new Map(),events={},downloads=[];
 const get=s=>{if(!els.has(s))els.set(s,{value:'',checked:false,hidden:true,disabled:false,innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){this[k]=f;}});return els.get(s);};
 const loc={hash:'#'+hash,href:'http://localhost/#'+hash};
 const w={GeradorVisualCore:core,GeradorGeometry:shared.GeradorGeometry,GeradorPDF:pdf,jspdf:{jsPDF:lib.exports.jsPDF},addEventListener(k,f){events[k]=f;}};
 if(enable)Object.assign(w,{GeradorCurricularGeneration:shared.GeradorCurricularGeneration,GeradorCurriculum:shared.GeradorCurriculum,GeradorCurriculumBundle:shared.GeradorCurriculumBundle});
 const ctx=vm.createContext({window:w,document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{},appendChild(){}},createElement(){return {style:{},click(){downloads.push(this.download);},remove(){}};}},location:loc,history:{replaceState(a,b,h){loc.hash=h;}},navigator:{userAgent:''},setTimeout:()=>0,clearTimeout(){},URL:{createObjectURL:blob=>{assert.ok(blob&&blob.size>0);return 'blob:mock';},revokeObjectURL(){}},File:undefined});
 vm.runInContext(scripts.at(-1),ctx);
 return {get,loc,events,downloads};
}
const u=harness('prova-v21f-1r-u-43-20zrah'),g=u.get;
assert.equal(g('#codigo').textContent,'PROVA-V21F-1R-U-43-20ZRAH');
const original=g('#folhas').innerHTML;
g('#currGenGrade').value='9';g('#currGenCriterion').value='official';g('#currGenLevel').value='3';g('#currGenLevel').change();
assert.equal(g('#folhas').innerHTML,original);assert.ok(!g('#currGenApply').disabled);
g('#currGenApply').click();
const code=g('#codigo').textContent,folhas=g('#folhas').innerHTML;
assert.equal(code,'PROVA-V22-TS-U-43-20ZRAH-O9');
let c=cg.decodeCode(code);assert.equal(c.grade,9);assert.equal(c.n,30);assert.equal(c.v,4);
const recovered=harness(code);
assert.equal(recovered.get('#folhas').innerHTML,folhas);assert.equal(recovered.get('#currGenGrade').value,'9');
assert.equal(recovered.get('#currGenCriterion').value,'official');assert.ok(recovered.get('#currGenPanel').open);
g('#currGenGrade').value='4';g('#currGenCriterion').value='recommended';g('#currGenGrade').change();
assert.ok(g('#currGenApply').disabled);g('#currGenApply').click();assert.equal(g('#codigo').textContent,code);
g('#sortear').click();c=cg.decodeCode(g('#codigo').textContent);assert.equal(c.grade,9);
g('#nMenos').click();assert.equal(cg.decodeCode(g('#codigo').textContent).n,29);
const current=g('#codigo').textContent;
g('#segL').change({target:{value:'1'}});assert.equal(g('#codigo').textContent,current);
g('#currGenTraditional').click();assert.ok(g('#codigo').textContent.startsWith('PROVA-V21F-'));
g('#abrir').value=code;g('#abrirBtn').click();assert.equal(g('#codigo').textContent,code);assert.equal(g('#folhas').innerHTML,folhas);
g('#abrir').value='prova-v22-0-6-41-1-r7';g('#abrirBtn').click();assert.equal(g('#codigo').textContent,code);
u.loc.hash='#prova-v2-8-6-41-20zrah';u.events.hashchange();assert.equal(g('#codigo').textContent,'PROVA-V2-8-6-41-20ZRAH');
const cap={engine:22,mask:8,n:28,v:4,l:2,seed:1,grade:8,criterion:'official',pool:2**cg.variantIds.indexOf('ar2b.default')};
const capUI=harness(cg.encodeCode(cap));assert.ok(capUI.get('#nMais').disabled);
capUI.get('#nMais').click();assert.equal(cg.decodeCode(capUI.get('#codigo').textContent).n,28);
for(const legacy of ['prova-8-6-41-20zrah','prova-v2-8-6-41-20zrah','prova-v21-8-6-42-20zrah','prova-v21f-w-6-42-20zrah']){
 assert.equal(harness(legacy).get('#codigo').textContent,legacy.toUpperCase());
 assert.equal(harness(legacy,false).get('#codigo').textContent,legacy.toUpperCase());
}
// Real PDF binaries, all three layouts, vector figures and download filenames.
const header={titulo:'Avaliação de Matemática',escola:'Escola Modelo',prof:'Professor',turma:'7º ano',data:'06/12/2026',marca:true};
let docs=0,pages=0,figures=0,uiDownloads=0;
for(const options of [{grade:7,criterion:'recommended',l:1},{grade:8,criterion:'official',l:2},{grade:9,criterion:'official',l:3}]){
 const eligible=cg.eligible(options),cfg=cg.selectByGrade({...options,mask:eligible.mask,n:6,v:4,seed:20261206});
 const code=cg.encodeCode(cfg),exam=cg.buildExam(cfg),snapshot=JSON.stringify(exam);
 const visual=exam.versions.flatMap(v=>v.qs).filter(q=>q.figure).length;
 const ui=harness(code);
 for(const mode of ['compacto','padrao','ampliado']){
  let count=0;
  function Instrumented(opts){const d=new lib.exports.jsPDF(opts),save=d.saveGraphicsState;
    d.saveGraphicsState=function(...a){count++;return save.apply(this,a);};
    d.addImage=function(){throw Error('Rasterização proibida');};return d;}
  const doc=pdf.provas(Instrumented,exam,header,code,'Mathematicando',mode),raw=doc.output();
  assert.equal(count,visual);assert.ok(raw.startsWith('%PDF-')&&raw.trimEnd().endsWith('%%EOF')&&!raw.includes('/Subtype /Image'));
  assert.ok(doc.getNumberOfPages()>=4);docs++;pages+=doc.getNumberOfPages();figures+=count;
 }
 const key=pdf.gabarito(lib.exports.jsPDF,exam,header,code,'Mathematicando');
 assert.ok(key.output().startsWith('%PDF-'));docs++;pages+=key.getNumberOfPages();
 assert.equal(JSON.stringify(exam),snapshot);
 ui.get('#pdfProvas').click();ui.get('#pdfGab').click();
 assert.equal(JSON.stringify(ui.downloads),JSON.stringify([code+'-provas.pdf',code+'-gabarito.pdf']));uiDownloads+=2;
}
assert.equal(docs,12);assert.equal(uiDownloads,6);
console.log(JSON.stringify({ui:'PASS',legacyCodes:4,docs,pages,figures,uiDownloads,status:'PASS'},null,2));
