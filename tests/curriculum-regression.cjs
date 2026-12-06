'use strict';
// GP-2.2-A2-R4: contract, referential integrity, filters and deterministic classification.
// Run from any directory: node tests/curriculum-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const catalog = JSON.parse(read('curriculum/bncc-ef.json'));
const matrix = JSON.parse(read('curriculum/model-alignments.json'));
const html = read('index.html');
const {createCurriculum} = require('../curriculum/curriculum-core.js');
const clone = x => JSON.parse(JSON.stringify(x));
const serial = JSON.stringify;
const inputSnapshot = serial([catalog, matrix]);
const api = createCurriculum(catalog, matrix);
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const env = vm.createContext({window:{}});
for (const marker of ['core.js - motor', 'core-v2:', 'core-v21:']) {
  const script = scripts.find(s => s.includes(marker));
  assert.ok(script, marker);
  vm.runInContext(script, env);
}
const core = env.window.GeradorVisualCore;
assert.ok(core);
assert.equal(catalog.schemaVersion, 1);
assert.equal(matrix.schemaVersion, 1);
assert.equal(matrix.catalogVersion, catalog.catalogVersion);
assert.equal(api.listSkills().length, 23);
assert.equal(new Set(catalog.skills.map(s => s.code)).size, 23);
assert.equal(matrix.models.length, 31);
assert.equal(new Set(matrix.models.map(m => m.modelId)).size, 31);
assert.equal(api.listVariants().length, 34);
const sourceModels = [];
for (const t of core.TOPICS) for (const l of [1,2,3])
  for (const g of t.gens[l]) sourceModels.push([g.id,t.id,l]);
assert.equal(serial(matrix.models.map(m => [m.modelId,m.topicId,m.difficulty])), serial(sourceModels));
const byCode = new Map(catalog.skills.map(s => [s.code,s]));
const leaves = matrix.models.flatMap(m => m.variants.map(v => ({
  ...v, variantId:m.modelId+'.'+v.key, modelId:m.modelId,
  topicId:m.topicId, thematicUnit:m.thematicUnit,
  recommendedGrades:m.recommendedGrades, difficulty:m.difficulty,
  visualEngines:m.visualEngines
})));
const associations = leaves.flatMap(v=>v.associations);
assert.equal(associations.length,62);
assert.equal(new Set(associations.map(a=>a.skillId)).size,23);
assert.equal(associations.filter(a=>a.alignment==='direct').length,26);
assert.equal(associations.filter(a=>a.alignment==='partial').length,35);
assert.equal(associations.filter(a=>a.alignment==='prerequisite').length,1);
assert.equal(associations.filter(a=>a.role==='complementary').length,3);
for(const s of catalog.skills) {
  assert.match(s.code,/^EF0[4-9]MA\d{2}$/);
  assert.equal(s.grade,Number(s.code.slice(2,4)));
  assert.equal(s.sourceId,catalog.source.id);
  assert.equal(s.pdfPage,s.printedPage+2);
  assert.equal(serial(api.getSkill(s.code)),serial(s));
}
for(const m of matrix.models) {
  assert.equal(serial(api.getModel(m.modelId)),serial(m));
  for(const v of m.variants) {
    const got = api.getVariant(m.modelId,v.key);
    assert.equal(got.variantId,m.modelId+'.'+v.key);
    assert.equal(serial(got.associations.map(({skill,...a})=>a)),serial(v.associations));
  }
}
assert.equal(api.getSkill('missing'),null);
assert.equal(api.getModel('missing'),null);
assert.equal(api.getVariant('ar1a'),null);
// Exhaustive single and combined association filters, checked against raw data.
let filters=0;
function verify(f) {
  const expected=leaves.filter(v=>
    (f.modelId===undefined||v.modelId===f.modelId)&&
    (f.topicId===undefined||v.topicId===f.topicId)&&
    (f.thematicUnit===undefined||v.thematicUnit===f.thematicUnit)&&
    (f.recommendedGrade===undefined||v.recommendedGrades.includes(f.recommendedGrade))&&
    (f.difficulty===undefined||v.difficulty===f.difficulty)&&
    (f.visualEngine===undefined||v.visualEngines.includes(f.visualEngine)))
    .map(v=>[v.variantId,v.associations.filter(a=>
      (f.skillId===undefined||a.skillId===f.skillId)&&
      (f.officialGrade===undefined||byCode.get(a.skillId).grade===f.officialGrade)&&
      (f.alignment===undefined||a.alignment===f.alignment)&&
      (f.role===undefined||a.role===f.role)).map(a=>a.skillId)])
    .filter(v=>v[1].length);
  const actual=api.listVariants(f).map(v=>[v.variantId,v.associations.map(a=>a.skillId)]);
  assert.equal(serial(actual),serial(expected),serial(f));
  filters++;
}
verify({});
for(const m of matrix.models) verify({modelId:m.modelId});
for(const topicId of new Set(matrix.models.map(m=>m.topicId))) verify({topicId});
for(const thematicUnit of new Set(matrix.models.map(m=>m.thematicUnit))) verify({thematicUnit});
for(const recommendedGrade of [4,5,6,7,8,9])
for(const difficulty of [1,2,3]) verify({recommendedGrade,difficulty});
for(const visualEngine of [1,2,21,211]) verify({visualEngine});
for(const skillId of byCode.keys())
for(const officialGrade of [4,5,6,7,8,9])
for(const alignment of ['direct','partial','prerequisite'])
for(const role of ['primary','complementary']) verify({skillId,officialGrade,alignment,role});
for(const officialGrade of [4,5,6,7,8,9]) {
  assert.equal(serial(api.listSkills({officialGrade})),serial(catalog.skills.filter(s=>s.grade===officialGrade)));
}
assert.equal(api.listVariants({skillId:'EF08MA19',alignment:'direct'}).length,5);
assert.equal(api.listVariants({modelId:'m2',role:'primary'}).length,0);
assert.equal(api.listVariants({modelId:'m2',role:'complementary'}).length,1);
assert.equal(api.listVariants({modelId:'rt1',recommendedGrade:7,officialGrade:8}).length,1);
assert.equal(api.listVariants({modelId:'rt1',skillId:'EF07MA17',alignment:'direct'}).length,0);
assert.equal(api.listVariants({visualEngine:21}).length,8);
assert.equal(api.listVariants({visualEngine:211}).length,13);
let negative=0;
function reject(fn) {assert.throws(fn);negative++;}
for(const f of [null,[],{year:7},{recommendedGrade:'7'},{officialGrade:0},{difficulty:4},{visualEngine:22},{alignment:'none'},{role:'other'}]) reject(()=>api.listVariants(f));
reject(()=>api.listSkills({recommendedGrade:7}));
reject(()=>api.classifyQuestion({gid:'missing',q:'?'}));
reject(()=>api.classifyQuestion({gid:'ar1a',q:'Calcule o seu volume.'}));
reject(()=>api.classifyQuestion({gid:'eq1a',q:'x + 4 = 8'},{engine:2,planSubtype:1}));
reject(()=>api.classifyQuestion({gid:'ar1a',q:'Calcule o seu perímetro.'},{engine:21,planSubtype:0}));
reject(()=>api.classifyExam({plan:[],versions:[]},{engine:1,l:1}));
reject(()=>api.classifyExam({}, {engine:99,l:1}));
function badCatalog(mutate) {const c=clone(catalog);mutate(c);reject(()=>createCurriculum(c,matrix));}
function badMatrix(mutate) {const m=clone(matrix);mutate(m);reject(()=>createCurriculum(catalog,m));}
badCatalog(c=>c.skills.push(c.skills[0]));
badCatalog(c=>c.skills[0].grade=9);
badCatalog(c=>c.skills[0].sourceId='missing');
badCatalog(c=>c.schemaVersion=2);
badMatrix(m=>m.catalogVersion='missing');
badMatrix(m=>m.models.push(m.models[0]));
badMatrix(m=>m.models[0].variants[0].associations[0].skillId='missing');
badMatrix(m=>m.models[0].variants[0].associations[0].alignment='none');
badMatrix(m=>m.models[0].variants[0].associations[0].limitations=[]);
badMatrix(m=>m.models.find(x=>x.modelId==='ar1a').variants[0].planSubtype=1);
const frozen=api.listVariants()[0];
assert.ok(Object.isFrozen(frozen)&&Object.isFrozen(frozen.associations)&&Object.isFrozen(frozen.associations[0].skill));
reject(()=>{frozen.associations[0].skill.grade=99;});
const mutable=clone(matrix);
const isolated=createCurriculum(catalog,mutable);
mutable.models[0].label='alterado';
assert.equal(isolated.getModel(matrix.models[0].modelId).label,matrix.models[0].label);
// Browser export without DOM or network.
const browser=vm.createContext({window:{}});
vm.runInContext(read('curriculum/curriculum-core.js'),browser);
assert.equal(serial(browser.window.GeradorCurriculum.createCurriculum(catalog,matrix).listVariants()),serial(api.listVariants()));
// Independent subtype oracle: geometry by answer unit, equation by expression.
function actualKey(q) {
  if (q.gid==='ar1a'||q.gid==='ar1b') {
    assert.match(q.a,/^\d+ cm²?$/u);
    return q.a.endsWith('cm²')?'area':'perimeter';
  }
  if(q.gid==='eq1a') {
    const m=/<span class="eq">x ([+−]) \d+ = \d+<\/span>/u.exec(q.q);
    assert.ok(m,q.q);
    return m[1]==='+'?'addition':'subtraction';
  }
  return 'default';
}
let exams=0,questions=0,codeRoundTrips=0,legacyMismatch=0,benchmarkMismatch=0;
const seen=new Set(),engines=new Set(),masks=new Set();
function inspect(cfg, benchmark=false) {
  const exam=core.buildExam(cfg);
  const before=serial(exam);
  const code=core.encodeCode(cfg);
  const recovered=core.decodeCode(code);
  assert.ok(recovered);
  assert.equal(core.encodeCode(recovered),code);
  assert.equal(serial(core.buildExam(recovered)),before);
  codeRoundTrips++;
  const classified=api.classifyExam(exam,cfg);
  assert.equal(serial(exam),before);
  assert.equal(classified.length,cfg.v);
  assert.ok(Object.isFrozen(classified)&&Object.isFrozen(classified[0].questions));
  for(let i=0;i<cfg.v;i++) {
    const v=classified[i];
    assert.equal(v.letter,exam.versions[i].letra);
    assert.equal(v.questions.length,cfg.n);
    for(let j=0;j<cfg.n;j++) {
      const original=exam.versions[i].qs[j], got=v.questions[j];
      const key=actualKey(original);
      assert.equal(got.position,j+1);
      assert.equal(got.modelId,original.gid);
      assert.equal(got.variantId,original.gid+'.'+key);
      assert.equal(got.visualSupport,!!original.figure);
      assert.equal(serial(got.associations),serial(api.getVariant(original.gid,key).associations));
      if(cfg.engine!==1) {
        assert.equal(got.variantId,classified[0].questions[j].variantId);
      } else if(got.variantId!==classified[0].questions[j].variantId) {
        legacyMismatch++;
        if(benchmark) benchmarkMismatch++;
      }
      seen.add(got.variantId);questions++;
    }
  }
  exams++;engines.add(cfg.engine);masks.add(cfg.mask);
}
// Preserve A2-R3 benchmark exactly.
for(const engine of [1,2,21,211])
for(const mask of [1,2,4,8,16,32,63])
for(const l of [1,2,3])
for(const seed of [1,20261206,12345])
  inspect({engine,mask,l,seed,n:30,v:4},true);
assert.equal(exams,252);assert.equal(questions,30240);assert.equal(benchmarkMismatch,231);
// Broader matrix: every nonempty topic mask; both ends of size/version range.
for(const engine of [1,2,21,211])
for(let mask=1;mask<64;mask++)
for(const l of [1,2,3])
for(const [n,v,seed] of [[2,1,1],[30,4,20261206]])
  inspect({engine,mask,l,seed,n,v});
assert.equal(exams,1764);assert.equal(questions,122472);
assert.equal(codeRoundTrips,exams);assert.equal(seen.size,34);
assert.equal(engines.size,4);assert.equal(masks.size,63);
assert.equal(serial([catalog,matrix]),inputSnapshot);
console.log(JSON.stringify({skills:23,models:31,variants:seen.size,associations:62,
  filters,negative,exams,questions,engines:engines.size,masks:masks.size,
  codeRoundTrips,benchmarkMismatch,legacyMismatch,inputMutation:false,status:'PASS'},null,2));
