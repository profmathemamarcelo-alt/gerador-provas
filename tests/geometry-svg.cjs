'use strict';
// GP-2.1-A3 — verify vector scenes, SVG and UI integration without a real browser.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const env=vm.createContext({window:{}});
for(const marker of ['core.js - motor matemático','core-v2: mantém core v1','core-v21: dados geométricos','geometry-svg: cena vetorial']) {
  const s=scripts.find(x=>x.includes(marker));assert.ok(s);vm.runInContext(s,env);
}
const core=env.window.GeradorVisualCore,geo=env.window.GeradorGeometry;
let exams=0,figures=0,inverse=0;
for(let mask=1;mask<64;mask++) for(let l=1;l<=3;l++)
for(const n of [2,6,15,30]) for(const v of [1,2,3,4])
for(const seed of [20261205,12345,1,1073741823]) {
  const e=core.buildExam({mask,l,n,v,seed,engine:21});exams++;
  for(const ver of e.versions) for(const q of ver.qs) {
    if(!q.figure) continue;
    figures++;
    const f=q.figure,s=geo.scene(f),svg=geo.svg(f),m=f.measures;
    assert.equal(s.width,320);assert.equal(s.height,180);
    assert.ok(svg.startsWith('<svg ')&&svg.endsWith('</svg>')&&svg.includes('role="img"'));
    assert.ok(!/NaN|Infinity|<script|<image|onload=/.test(svg));
    const labels=s.elements.filter(e=>e.type==='text').map(e=>e.text);
    const box=(x,y)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=s.width&&y>=0&&y<=s.height);
    for(const e of s.elements) {
      if(e.type==='line'){box(e.x1,e.y1);box(e.x2,e.y2);}
      if(e.type==='polygon')e.points.forEach(p=>box(...p));
      if(e.type==='rect'){box(e.x,e.y);box(e.x+e.w,e.y+e.h);}
      if(e.type==='circle'){box(e.cx-e.r,e.cy-e.r);box(e.cx+e.r,e.cy+e.r);}
      if(e.type==='text'){box(e.x,e.y);assert.ok(svg.includes(e.text));}
    }
    if(q.gid==='ar2b'){
      inverse++;assert.equal(JSON.stringify(labels),JSON.stringify(['A = '+m.area+' cm²','x']));
      assert.ok(!svg.includes(Math.sqrt(m.area)+' cm<'));
    }else {
      for(const value of Object.values(m))assert.ok(labels.includes(value+' cm'));
      assert.equal(labels.length,Object.keys(m).length);
    }
    const shape=s.elements[0];
    if(f.kind==='rectangle')assert.ok(Math.abs(shape.w/shape.h-m.base/m.height)<1e-9);
    if(f.kind==='square')assert.equal(shape.w,shape.h);
    if(f.kind==='triangle'||f.kind==='trapezoid'){
      assert.ok(s.elements.some(e=>e.type==='line'&&e.dash&&e.x1===e.x2));
      const p=shape.points,base=p.at(-1)[0]-p[0][0],height=p[0][1]-p[1][1];
      assert.ok(Math.abs(base/height-(m.base||m.majorBase)/m.height)<1e-9);
      if(f.kind==='trapezoid')assert.ok(Math.abs((p[2][0]-p[1][0])/base-m.minorBase/m.majorBase)<1e-9);
    }
  }
}
assert.equal(exams,12096);assert.equal(figures,68280);assert.equal(inverse,11810);
for(const invalid of [null,{schema:1,kind:'circle',unit:'cm',measures:{radius:-1}},{schema:1,kind:'square',unit:'cm',measures:{area:64,side:8}},{schema:1,kind:'<script>',unit:'cm',measures:{}}]) {
  let rejected=false;try{geo.svg(invalid)}catch(e){rejected=true;}assert.ok(rejected);
}
// Minimal DOM harness: executes the real UI script and checks switching codes and export gate.
function checkUI(code,expected,visual) {
  const els=new Map(),events={};
  const get=s=>{if(!els.has(s))els.set(s,{value:'',checked:false,hidden:true,disabled:false,innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},addEventListener(k,fn){this[k]=fn;}});return els.get(s);};
  const location={hash:'#'+code,href:'http://localhost/#'+code};
  const win={GeradorVisualCore:core,GeradorGeometry:geo,addEventListener(k,fn){events[k]=fn;}};
  const ctx=vm.createContext({window:win,document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{}}},location,history:{replaceState(a,b,h){location.hash=h;}},navigator:{userAgent:''},setTimeout:()=>0,clearTimeout(){}});
  vm.runInContext(scripts.at(-1),ctx);
  assert.equal(get('#codigo').textContent,expected.toUpperCase());
  assert.equal(get('#folhas').innerHTML.includes('class="geo-figure"'),visual);
  assert.equal(get('#pdfProvas').disabled,false);
  assert.equal(get('#dicaVisual').hidden,!visual);
  assert.ok(!get('#pdfGab').disabled);
  return {get,location,events};
}
const ui=checkUI('prova-v21-8-6-41-20zrah','prova-v21-8-6-41-20zrah',true);
ui.location.hash='#prova-v2-8-6-41-20zrah';ui.events.hashchange();
assert.ok(!ui.get('#folhas').innerHTML.includes('class="geo-figure"'));
assert.ok(!ui.get('#pdfProvas').disabled);
ui.get('#sortear').click();
assert.ok(ui.get('#codigo').textContent.startsWith('PROVA-V21F-'));
assert.ok(ui.get('#folhas').innerHTML.includes('class="geo-figure"'));
checkUI('prova-8-6-41-20zrah','prova-8-6-41-20zrah',false);
checkUI('prova-v21-1-6-41-20zrah','prova-v21-1-6-41-20zrah',false);
console.log(JSON.stringify({exams,figures,inverse,ui:'PASS',status:'PASS'},null,2));
