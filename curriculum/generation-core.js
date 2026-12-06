/* GP-2.2-B1-R3A — motor curricular V22, independente da interface. */
(function(root){
  'use strict';
  // ABI V22: ordem permanente, nunca reordenar nem reutilizar bits.
  const IDS=Object.freeze([
    'pc1a.default','pc1b.default','pc2a.default','pc2b.default','pc3a.default','pc3b.default',
    'rt1.default','rt2a.default','rt2b.default','rt3a.default','rt3b.default',
    'eq1a.addition','eq1a.subtraction','eq1b.default','eq2a.default','eq2b.default','eq3a.default','eq3b.default',
    'ar1a.perimeter','ar1a.area','ar1b.perimeter','ar1b.area','ar2a.default','ar2b.default','ar3a.default','ar3b.default',
    'm1.default','m2.default','m3.default','fr1a.default','fr1b.default','fr2.default','fr3a.default','fr3b.default'
  ]);
  const MAX_POOL=2**IDS.length-1, PREFIX='prova-v22-';
  const SPLITS={'eq1a.addition':0,'eq1a.subtraction':1,'ar1a.perimeter':0,'ar1a.area':1,'ar1b.perimeter':0,'ar1b.area':1};
  // Limites exatos dos bancos menores que o máximo de 30 questões.
  const CAPS={'ar1b.perimeter':23,'ar1b.area':23,'ar2b.default':28,'ar3a.default':24};
  const fail=m=>{throw Error('V22: '+m);};
  const check=(x,m)=>{if(!x)fail(m);};
  const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
  const gradeOK=x=>integer(x,4,9);
  const criterionOK=x=>['recommended','official'].includes(x);
  const bit=(bits,i)=>Math.floor(bits/2**i)%2===1;
  function createGeneration(core,curriculum){
    check(core&&Array.isArray(core.TOPICS)&&typeof core.generateVisualItem==='function','motor visual incompatível');
    check(curriculum&&typeof curriculum.listVariants==='function'&&typeof curriculum.classifyExam==='function','catálogo incompatível');
    const topics=core.TOPICS,registry=new Map();
    check(topics.length===6,'temas V22 divergentes');
    for(const [ti,t] of topics.entries())for(const l of [1,2,3])for(const [gi,g] of t.gens[l].entries())
      for(const id of IDS.filter(id=>id.split('.')[0]===g.id)){
        check(!registry.has(id),'modelo duplicado');
        registry.set(id,Object.freeze({id,index:IDS.indexOf(id),t,ti,l,gi,gen:g,subtype:Object.hasOwn(SPLITS,id)?SPLITS[id]:null,capacity:CAPS[id]||30}));
      }
    check(registry.size===IDS.length,'registro V22 incompleto');
    function entries(pool){
      check(integer(pool,1,MAX_POOL),'lista de variantes inválida');
      return IDS.filter((id,i)=>bit(pool,i)).map(id=>registry.get(id));
    }
    const maskOf=rows=>rows.reduce((m,r)=>m|(1<<r.ti),0);
    function validate(c){
      check(c&&c.engine===22&&integer(c.n,2,30)&&integer(c.v,1,4)&&integer(c.l,1,3)&&integer(c.seed,0,1073741823)&&gradeOK(c.grade)&&criterionOK(c.criterion),'configuração inválida');
      const rows=entries(c.pool);
      check(rows.every(r=>r.l===c.l)&&c.mask===maskOf(rows),'temas ou níveis incompatíveis');
      return rows;
    }
    function eligible({grade,criterion,l}){
      check(gradeOK(grade)&&criterionOK(criterion)&&integer(l,1,3),'critério escolar inválido');
      const found=new Set(curriculum.listVariants({[criterion==='official'?'officialGrade':'recommendedGrade']:grade,difficulty:l}).map(r=>r.variantId));
      const rows=IDS.filter(id=>found.has(id)).map(id=>registry.get(id));
      return Object.freeze({mask:maskOf(rows),variantIds:Object.freeze(rows.map(r=>r.id))});
    }
    function orderedTopics(c){
      const pr=core.makeRng(core.mix(c.seed,2201));
      return {pr,chosen:pr.shuffle(topics.map((t,i)=>i).filter(i=>c.mask&(1<<i)))};
    }
    function capacity(c){
      const rows=validate(c),{chosen}=orderedTopics(c);
      let max=0;
      const limits=new Map(chosen.map(ti=>[ti,rows.filter(r=>r.ti===ti).reduce((sum,r)=>sum+r.capacity,0)]));
      const used=new Map();
      for(let i=0;i<30;i++){
        const ti=chosen[i%chosen.length],n=(used.get(ti)||0)+1;
        if(n>limits.get(ti))break;
        used.set(ti,n);max++;
      }
      return max;
    }
    function selectByGrade(c){
      check(c&&integer(c.mask,1,63),'selecione temas válidos');
      const e=eligible(c);
      check((c.mask&e.mask)===c.mask,'há tema sem variantes elegíveis para o ano e nível selecionados');
      const rows=e.variantIds.map(id=>registry.get(id)).filter(r=>c.mask&(1<<r.ti));
      const cfg={engine:22,mask:c.mask,n:c.n,v:c.v,l:c.l,seed:c.seed,grade:c.grade,criterion:c.criterion,pool:rows.reduce((s,r)=>s+2**r.index,0)};
      validate(cfg);return Object.freeze(cfg);
    }
    function encodeCode(c){
      validate(c);
      check(c.n<=capacity(c),'quantidade excede o limite de enunciados distintos: '+capacity(c));
      return PREFIX+[c.pool.toString(36),c.n.toString(36),''+c.v+c.l,c.seed.toString(36),(c.criterion==='official'?'o':'r')+c.grade].join('-');
    }
    function decodeCode(input){
      const s=String(input||'').trim().toLowerCase().replace(/^#/,'');
      if(s.length>80)return null;
      const m=/^prova-v22-([0-9a-z]{1,7})-([0-9a-z]{1,2})-([1-4])([1-3])-([0-9a-z]{1,6})-([or])([4-9])$/.exec(s);
      if(!m)return null;
      try{
        const pool=parseInt(m[1],36),rows=entries(pool);
        const c={engine:22,mask:maskOf(rows),n:parseInt(m[2],36),v:+m[3],l:+m[4],seed:parseInt(m[5],36),grade:+m[7],criterion:m[6]==='o'?'official':'recommended',pool};
        return encodeCode(c)===s?Object.freeze(c):null;
      }catch(error){return null;}
    }
    function buildExam(c){
      const rows=validate(c);
      check(c.n<=capacity(c),'quantidade excede o limite de enunciados distintos: '+capacity(c));
      const {pr,chosen}=orderedTopics(c);
      const pools=new Map(chosen.map(i=>[i,pr.shuffle(rows.filter(r=>r.ti===i))]));
      const offsets=new Map(),used=new Map(),plan=[],groups=new Map();
      for(let i=0;i<c.n;i++){
        const ti=chosen[i%chosen.length],rs=pools.get(ti);
        let offset=offsets.get(ti)||0,r;
        for(let j=0;j<rs.length;j++){
          const next=rs[offset++%rs.length];
          if((used.get(next.id)||0)<next.capacity){r=next;break;}
        }
        check(r,'capacidade do tema excedida');
        offsets.set(ti,offset);used.set(r.id,(used.get(r.id)||0)+1);
        plan.push({t:r.t,gi:r.gi,subtype:r.subtype,variantId:r.id});
        if(!groups.has(r.id))groups.set(r.id,{r,positions:[]});
        groups.get(r.id).positions.push(i);
      }
      const versions=Array.from({length:c.v},(_,i)=>({letra:core.LETRAS[i],qs:Array(c.n)}));
      for(const {r,positions} of groups.values()){
        // Rotação garante unicidade por versão e por posição sem seleção gulosa.
        const need=Math.max(positions.length,c.v),samples=[],seen=new Set();
        for(let tries=0;tries<8192&&samples.length<need;tries++){
          const rng=core.makeRng(core.mix(c.seed,2202,r.index,tries));
          if(r.subtype!==null){const original=rng.int;rng.int=function(a,b){return a===0&&b===1?r.subtype:original.call(rng,a,b);};}
          const q=core.generateVisualItem(r.gen.id,rng)||r.gen.f(rng);
          q.q=q.q.replace('Calcule o seu área.','Calcule a sua área.');
          if(r.gen.id==='rt3a'&&q.a==='1 dias')q.a='1 dia';
          if(r.gen.id==='rt3b'&&q.a==='1 horas')q.a='1 hora';
          q.gid=r.gen.id;q.tema=r.t.nome;
          if(!seen.has(q.q)){seen.add(q.q);samples.push(q);}
        }
        check(samples.length===need,'banco insuficiente para '+r.id);
        for(let v=0;v<c.v;v++)for(const [j,pos] of positions.entries())
          versions[v].qs[pos]=JSON.parse(JSON.stringify(samples[(j+v)%need]));
      }
      for(const v of versions)check(new Set(v.qs.map(q=>q.q)).size===c.n,'enunciados repetidos na versão');
      for(let i=0;i<c.n;i++)check(new Set(versions.map(v=>v.qs[i].q)).size===c.v,'enunciados repetidos na posição');
      return {plan,versions};
    }
    function classifyExam(exam,c){
      const rows=validate(c),allowed=new Set(rows.map(r=>r.id));
      // Adaptador: V22 reutiliza a semântica visual V21F, não o código de recuperação.
      const result=curriculum.classifyExam(exam,Object.assign({},c,{engine:211}));
      for(const v of result)for(const q of v.questions){
        check(allowed.has(q.variantId),'questão fora da lista V22');
        check(exam.plan[q.position-1].variantId===q.variantId,'variante divergente do plano V22');
      }
      return result;
    }
    return Object.freeze({engine:22,variantIds:IDS,eligible,selectByGrade,capacity,encodeCode,decodeCode,buildExam,classifyExam});
  }
  const api=Object.freeze({createGeneration});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.GeradorCurricularGeneration=api;
})(typeof window!=='undefined'?window:globalThis);
