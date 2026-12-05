'use strict';
// B1: fraction operands, equal parts, deterministic preservation and SVG/PDF export.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const env=vm.createContext({window:{}});
for(const s of scripts.slice(1,-1))vm.runInContext(s,env);
const core=env.window.GeradorVisualCore,geo=env.window.GeradorGeometry,pdf=env.window.GeradorPDF;
const serial=JSON.stringify,counts={};
let exams=0,questions=0,fractions=0,geometry=0,parts=0;
for(let mask=1;mask<64;mask++)for(let l=1;l<=3;l++)for(const n of [2,6,15,30])for(const v of [1,2,3,4])for(const seed of [20261205,12345,1,1073741823]){
  const c={mask,l,n,v,seed,engine:211},code=core.encodeCode(c);
  assert.ok(code.startsWith('prova-v21f-'));
  const decoded=core.decodeCode(code);
  for(const k of Object.keys(c))assert.equal(decoded[k],c[k]);
  const e=core.buildExam(c),old=core.buildExam({...c,engine:21});
  assert.equal(serial(e),serial(core.buildExam(decoded)));
  exams++;
  for(let j=0;j<v;j++)for(let i=0;i<n;i++){
    const q=e.versions[j].qs[i],p=old.versions[j].qs[i];questions++;
    if(q.figure?.kind==='fraction'){
      fractions++;counts[q.gid]=(counts[q.gid]||0)+1;
      const f=q.figure,s=geo.scene(f),svg=geo.svg(f);
      const vals=[...q.q.matchAll(/class="n">(\d+)<\/span><span class="d">(\d+)<\/span>/g)].map(m=>[+m[1],+m[2]]);
      assert.equal(serial(vals),serial(f.operands));assert.ok(!/NaN|Infinity|<image/.test(svg));
      assert.ok(svg.includes('viewBox="0 0 320 '+s.height+'"'));
      const cells=s.elements.filter(x=>x.type==='rect'),labels=s.elements.filter(x=>x.type==='text').map(x=>x.text);
      let k=0;const expected=[];
      for(const [a,b] of vals){
        const row=cells.slice(k,k+b);assert.equal(row.length,b);assert.equal(row.filter(x=>x.filled).length,a);
        row.forEach((x,j)=>{assert.equal(x.filled,j<a);assert.ok(Math.abs(x.w-240/b)<1e-9);assert.ok(Math.abs(x.x-(40+j*240/b))<1e-9);});
        expected.push(a+' de '+b+' partes');k+=b;
      }
      const [a,b]=vals[0], [c,d]=vals[1]||[0,1];
      let answer;
      if(q.gid==='fr3b'){
        assert.equal(f.total,+q.q.match(/de <b>(\d+)<\/b>/)[1]);expected.push('Total: '+f.total);answer=a*f.total/b;
      }else{
        assert.ok(!Object.hasOwn(f,'total'));
        assert.equal(f.operation,q.gid==='fr1b'?'−':q.gid==='fr3a'?'÷':'+');
        answer=f.operation==='÷'?(a*d)/(b*c):a/b+(f.operation==='−'?-c/d:c/d);
      }
      const got=[...q.a.matchAll(/class="n">(\d+)<\/span><span class="d">(\d+)<\/span>/g)][0];
      assert.ok(Math.abs((got?+got[1]/+got[2]:+q.a)-answer)<1e-9);
      assert.equal(serial(labels),serial(expected));assert.equal(k,cells.length);parts+=k;
      delete q.figure;
    }else if(q.figure)geometry++;
    assert.equal(serial(q),serial(p));
  }
}
assert.equal(exams,12096);assert.equal(questions,400680);assert.equal(geometry,68280);
assert.equal(fractions,67050);assert.equal(parts,786671);assert.equal(Object.keys(counts).length,5);
for(const bad of [{schema:1,kind:'fraction',operation:'+',operands:[[3,2],[1,3]]},{schema:1,kind:'fraction',operation:'of',operands:[[1,3]],total:10}]){
 let rejected=false;try{geo.scene(bad)}catch(e){rejected=true;}assert.ok(rejected);
}
const lib={exports:{}};vm.runInContext(scripts[0],vm.createContext({module:lib,exports:lib.exports,atob,btoa,TextEncoder,TextDecoder,navigator:{userAgent:''}}));
const jsPDF=lib.exports.jsPDF;
let docs=0,pages=0,pdfFigures=0;
for(const mask of [32,63])for(const l of [1,2,3])for(const n of [6,30]){
 const c={mask,l,n,v:4,seed:20261205,engine:211},e=core.buildExam(c);
 const expected=e.versions.flatMap(v=>v.qs).filter(q=>q.figure).map(q=>geo.scene(q.figure));
 let seen=0,inside=false;const rects=[],texts=[];
 function Instrumented(options){
   const d=new jsPDF(options),save=d.saveGraphicsState,restore=d.restoreGraphicsState,rect=d.rect,text=d.text,addPage=d.addPage;
   d.saveGraphicsState=function(...args){assert.ok(!inside);inside=true;seen++;return save.apply(this,args);};
   d.restoreGraphicsState=function(...args){assert.ok(inside);inside=false;return restore.apply(this,args);};
   d.addPage=function(...args){assert.ok(!inside);return addPage.apply(this,args);};
   d.rect=function(x,y,w,h,...args){if(inside){assert.ok(x>=49&&y>=40&&x+w<=546&&y+h<=784);rects.push([w,h]);}return rect.call(this,x,y,w,h,...args);};
   d.text=function(t,x,y,...args){if(inside)texts.push(t);return text.call(this,t,x,y,...args);};
   d.addImage=function(){throw Error('Rasterização proibida');};return d;
 }
 const h={titulo:'Avaliação de Matemática'},code=core.encodeCode(c),doc=pdf.provas(Instrumented,e,h,code,'Mathematicando');
 assert.equal(seen,expected.length);assert.ok(!inside);
 assert.equal(serial(texts),serial(expected.flatMap(s=>s.elements.filter(x=>x.type==='text').map(x=>x.text))));
 assert.equal(serial(rects),serial(expected.flatMap(s=>s.elements.filter(x=>x.type==='rect').map(x=>[x.w*.7,x.h*.7]))));
 const raw=doc.output();assert.ok(raw.startsWith('%PDF-')&&raw.trimEnd().endsWith('%%EOF')&&!raw.includes('/Subtype /Image'));
 const ans=pdf.gabarito(jsPDF,e,h,code,'Mathematicando').output();assert.ok(ans.startsWith('%PDF-')&&ans.trimEnd().endsWith('%%EOF'));
 docs+=2;pages+=doc.getNumberOfPages();pdfFigures+=seen;
}
console.log(JSON.stringify({exams,questions,fractions,geometry,parts,counts,docs,pages,pdfFigures,status:'PASS'},null,2));
