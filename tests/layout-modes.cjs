'use strict';
// GP-2.1-C1: independent layout settings, benchmark, vector geometry and safe pagination.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const lib={exports:{}};vm.runInContext(scripts[0],vm.createContext({module:lib,exports:lib.exports,atob,btoa,TextEncoder,TextDecoder,navigator:{userAgent:''}}));
const jsPDF=lib.exports.jsPDF,env=vm.createContext({window:{}});
for(const s of scripts.slice(1,-1))vm.runInContext(s,env);
const core=env.window.GeradorVisualCore,pdf=env.window.GeradorPDF,geo=env.window.GeradorGeometry;
const header={titulo:'Avaliação de Matemática',escola:'Escola Modelo',prof:'Professor',turma:'7º ano',data:'05/12/2026',marca:true};
const benchmarks={"prova-v21-1r-u-43-20zrah":{"compacto":17,"padrao":40,"ampliado":40},"prova-v21f-1r-u-43-20zrah":{"compacto":20,"padrao":40,"ampliado":44},"prova-v21f-w-6-41-20zrah":{"compacto":8,"padrao":8,"ampliado":12},"prova-v21f-w-6-42-20zrah":{"compacto":8,"padrao":8,"ampliado":12},"prova-v21f-w-6-43-20zrah":{"compacto":8,"padrao":8,"ampliado":12},"prova-v21-8-6-42-20zrah":{"compacto":8,"padrao":12,"ampliado":16}};
let docs=0,pages=0,questions=0,figures=0;
function check(c,h){
  const code=core.encodeCode(c),e=core.buildExam(c),snapshot=JSON.stringify(e);
  const expected=e.versions.flatMap(v=>v.qs).filter(q=>q.figure).map(q=>geo.scene(q.figure));
  const result={};
  for(const mode of ['compacto','padrao','ampliado']){
    let inside=false,seen=0,qs=0,labels=[],fontSizes=[];
    function Instrumented(options){
      const d=new jsPDF(options),save=d.saveGraphicsState,restore=d.restoreGraphicsState,text=d.text,addPage=d.addPage,circle=d.circle;
      const check=(x,y)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&x>=49&&x<=547&&y>=40&&y<=784,'figure bounds '+x+','+y);
      d.saveGraphicsState=function(...args){assert.ok(!inside);inside=true;seen++;return save.apply(this,args);};
      d.restoreGraphicsState=function(...args){assert.ok(inside);inside=false;return restore.apply(this,args);};
      d.addPage=function(...args){assert.ok(!inside);return addPage.apply(this,args);};
      d.circle=function(x,y,r,...args){if(inside){check(x-r,y-r);check(x+r,y+r);}else if(x===58&&r===8){qs++;assert.ok(y+8<=784);}return circle.call(this,x,y,r,...args);};
      d.text=function(t,x,y,...args){if(inside){check(x,y);labels.push(t);}else if(x>=75&&y<784){fontSizes.push(d.getFontSize());}return text.call(this,t,x,y,...args);};
      for(const [method,validator] of Object.entries({line:(x,y,x2,y2)=>{check(x,y);check(x2,y2);},rect:(x,y,w,h)=>{check(x,y);check(x+w,y+h);},lines:(delta,x,y,k)=>{check(x,y);for(const p of delta){x+=p[0]*k[0];y+=p[1]*k[1];check(x,y);}}})){
        const orig=d[method];d[method]=function(...args){if(inside)validator(...args);return orig.apply(this,args);};
      }
      d.addImage=function(){throw Error('Rasterização proibida');};return d;
    }
    const doc=pdf.provas(Instrumented,e,h,code,'Mathematicando',mode);
    assert.equal(qs,c.n*c.v);assert.equal(seen,expected.length);assert.ok(!inside);
    assert.equal(JSON.stringify(labels),JSON.stringify(expected.flatMap(s=>s.elements.filter(x=>x.type==='text').map(x=>x.text))));
    assert.ok(fontSizes.includes(({compacto:10.5,padrao:11.2,ampliado:14})[mode]));
    const raw=doc.output();assert.ok(raw.startsWith('%PDF-')&&raw.trimEnd().endsWith('%%EOF')&&!raw.includes('/Subtype /Image'));
    assert.equal(JSON.stringify(e),snapshot);assert.equal(core.encodeCode(c),code);
    result[mode]=doc.getNumberOfPages();docs++;pages+=doc.getNumberOfPages();questions+=qs;figures+=seen;
  }
  assert.ok(result.compacto<=result.padrao&&result.padrao<=result.ampliado);
  if(h===header&&benchmarks[code])for(const mode of Object.keys(result))assert.equal(result[mode],benchmarks[code][mode]);
  return result;
}
for(const code of Object.keys(benchmarks))check(core.decodeCode(code),header);
for(const engine of [1,2,21,211])for(const l of [1,2,3])for(const mask of [8,32,63])for(const n of [2,30])check({engine,l,mask,n,v:4,seed:123456},header);
// The default and explicit standard must be identical in content streams.
const cfg=core.decodeCode('prova-v21f-1r-u-43-20zrah'),e=core.buildExam(cfg);
assert.equal(JSON.stringify(pdf.provas(jsPDF,e,header,core.encodeCode(cfg),'Mathematicando').internal.pages),JSON.stringify(pdf.provas(jsPDF,e,header,core.encodeCode(cfg),'Mathematicando','padrao').internal.pages));
// Minimal DOM harness checks preference, stable code, and the same question HTML after mode change.
const els=new Map(),store=new Map([['gp21-layout','ampliado']]);
const get=s=>{if(!els.has(s))els.set(s,{value:'',checked:false,hidden:true,disabled:false,innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},addEventListener(k,fn){this[k]=fn;}});return els.get(s);};
const win={GeradorVisualCore:core,GeradorGeometry:geo,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},addEventListener(){}};
const loc={hash:'#prova-v21f-w-6-42-20zrah',href:'http://localhost/#prova-v21f-w-6-42-20zrah'};
vm.runInContext(scripts.at(-1),vm.createContext({window:win,document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{}}},location:loc,history:{replaceState(a,b,h){loc.hash=h;}},navigator:{userAgent:''},setTimeout:()=>0,clearTimeout(){}}));
assert.equal(get('#modoLayout').value,'ampliado');const before=get('#folhas').innerHTML,code=get('#codigo').textContent;
get('#modoLayout').change({target:{value:'compacto'}});
assert.equal(store.get('gp21-layout'),'compacto');assert.equal(get('#codigo').textContent,code);
assert.equal(get('#folhas').innerHTML,before.replaceAll('data-layout="ampliado"','data-layout="compacto"'));
assert.ok(!get('#pdfProvas').disabled);
console.log(JSON.stringify({docs,pages,questions,figures,benchmarks,ui:'PASS',status:'PASS'},null,2));
