'use strict';
// GP-2.1-A4 — actual embedded jsPDF, vector primitives, A4 bounds and export.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const lib={exports:{}};
const libEnv=vm.createContext({module:lib,exports:lib.exports,atob,btoa,TextEncoder,TextDecoder,navigator:{userAgent:''}});
vm.runInContext(scripts[0],libEnv);
const jsPDF=lib.exports.jsPDF;
assert.equal(jsPDF.version,'4.2.1');
const env=vm.createContext({window:{}});
for(const s of scripts.slice(1,-1)) vm.runInContext(s,env);
const core=env.window.GeradorVisualCore,pdf=env.window.GeradorPDF,geo=env.window.GeradorGeometry;
const header={titulo:'Avaliação de Matemática',escola:'Escola Modelo',prof:'Professor',turma:'7º ano',data:'05/12/2026',marca:true};
let docs=0,pages=0,figures=0,questions=0,labels=0,legacy=0;
for(const l of [1,2,3]) for(const mask of [8,63]) for(const n of [2,6,15,30]) for(const v of [1,4]) {
  const cfg={l,mask,n,v,seed:123456,engine:21};
  const e=core.buildExam(cfg),code=core.encodeCode(cfg);
  const expected=e.versions.flatMap(v=>v.qs).filter(q=>q.figure).map(q=>geo.scene(q.figure));
  let seen=0,inside=false,drawnLabels=[],starts=[],page=1;
  function Instrumented(options) {
    const d=new jsPDF(options),addPage=d.addPage,save=d.saveGraphicsState,restore=d.restoreGraphicsState,text=d.text;
    const check=(x,y)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&x>=49&&x<=546&&y>=40&&y<=784,'coordinates '+x+','+y);
    d.addPage=function(...args){assert.ok(!inside);page++;return addPage.apply(this,args);};
    d.saveGraphicsState=function(...args){assert.ok(!inside);inside=true;seen++;starts.push(page);return save.apply(this,args);};
    d.restoreGraphicsState=function(...args){assert.ok(inside);inside=false;return restore.apply(this,args);};
    d.text=function(t,x,y,...args){if(inside){check(x,y);drawnLabels.push(t);}return text.call(this,t,x,y,...args);};
    for(const [method,validator] of Object.entries({
      line:(x,y,x2,y2)=>{check(x,y);check(x2,y2);},
      rect:(x,y,w,h)=>{check(x,y);check(x+w,y+h);},
      circle:(x,y,r)=>{check(x-r,y-r);check(x+r,y+r);},
      lines:(deltas,x,y,scale)=>{check(x,y);for(const p of deltas){x+=p[0]*scale[0];y+=p[1]*scale[1];check(x,y);}}
    })){
      const orig=d[method];d[method]=function(...args){if(inside)validator(...args);return orig.apply(this,args);};
    }
    d.addImage=function(){throw Error('Rasterização proibida.');};
    return d;
  }
  const doc=pdf.provas(Instrumented,e,header,code,'Mathematicando');
  assert.equal(inside,false);assert.equal(seen,expected.length);
  assert.equal(JSON.stringify(drawnLabels),JSON.stringify(expected.flatMap(s=>s.elements.filter(x=>x.type==='text').map(x=>x.text))));
  const raw=doc.output();
  assert.ok(raw.startsWith('%PDF-')&&raw.trimEnd().endsWith('%%EOF'));
  assert.ok(!raw.includes('/Subtype /Image'));
  assert.ok(Math.abs(doc.internal.pageSize.getWidth()-595.28)<0.1&&Math.abs(doc.internal.pageSize.getHeight()-841.89)<0.1);
  const streams=doc.internal.pages.slice(1).map(p=>p.join('\n'));
  assert.equal(streams.reduce((a,p)=>a+(p.match(/^q$/gm)||[]).length,0),expected.length);
  assert.ok(streams.every(p=>!/\bNaN\b|\bInfinity\b/.test(p)));
  assert.ok(doc.getNumberOfPages()>=v);
  docs++;pages+=doc.getNumberOfPages();figures+=seen;questions+=n*v;labels+=drawnLabels.length;
  const ans=pdf.gabarito(jsPDF,e,header,code,'Mathematicando').output();
  assert.ok(ans.startsWith('%PDF-')&&ans.trimEnd().endsWith('%%EOF'));docs++;
}
for(const engine of [1,2]){
  const e=core.buildExam({mask:8,n:6,v:4,l:1,seed:123456,engine});
  const code=core.encodeCode({mask:8,n:6,v:4,l:1,seed:123456,engine});
  const doc=pdf.provas(jsPDF,e,header,code,'Mathematicando');
  assert.ok(doc.output().startsWith('%PDF-'));
  assert.ok(doc.internal.pages.slice(1).every(p=>!p.includes('q')));
  legacy++;docs++;
}
assert.equal(docs,98);assert.equal(legacy,2);
console.log(JSON.stringify({docs,pages,questions,figures,labels,legacy,status:'PASS'},null,2));
