/* GP-2.2-B2-R1 — exploração e seleção consultiva de habilidades. */
(function(root){
  'use strict';
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function createSelection(api){
    const all=api.listSkills(),known=new Set(all.map(s=>s.code)),selected=new Set();
    function search(query='',grade='all'){
      if(grade!=='all'&&(!Number.isInteger(grade)||grade<4||grade>9))throw Error('Ano inválido');
      const words=normalize(query).split(/\s+/).filter(Boolean);
      return Object.freeze(all.filter(s=>(grade==='all'||s.grade===grade)&&words.every(w=>normalize([s.code,s.summary,s.thematicUnit].join(' ')).includes(w))));
    }
    function toggle(code,checked){
      if(!known.has(code)||typeof checked!=='boolean')throw Error('Seleção inválida');
      if(checked)selected.add(code);else selected.delete(code);
      return snapshot();
    }
    function clear(){selected.clear();return snapshot();}
    let filters=Object.freeze({alignment:'all',role:'all'});
    function setFilters(next){
      if(!next||typeof next!=='object'||Array.isArray(next)||Object.keys(next).length!==2||!Object.hasOwn(next,'alignment')||!Object.hasOwn(next,'role')||!['all','direct','partial','prerequisite'].includes(next.alignment)||!['all','primary','complementary'].includes(next.role))throw Error('Critério de correspondência inválido');
      filters=Object.freeze({alignment:next.alignment,role:next.role});
      return snapshot();
    }
    function snapshot(){
      const skills=all.filter(s=>selected.has(s.code));
      const variants=api.listVariants().map(v=>({variantId:v.variantId,modelId:v.modelId,label:v.label,difficulty:v.difficulty,
        associations:v.associations.filter(a=>selected.has(a.skillId)&&(filters.alignment==='all'||a.alignment===filters.alignment)&&(filters.role==='all'||a.role===filters.role))})).filter(v=>v.associations.length);
      const counts={direct:0,partial:0,prerequisite:0,complementary:0};
      for(const v of variants){for(const a of v.associations){counts[a.alignment]++;if(a.role==='complementary')counts.complementary++;}Object.freeze(v.associations);Object.freeze(v);}
      const coverage=skills.map(s=>Object.freeze({skillId:s.code,variantCount:variants.filter(v=>v.associations.some(a=>a.skillId===s.code)).length}));
      const unmatched=coverage.filter(c=>c.variantCount===0).map(c=>c.skillId);
      return Object.freeze({skills:Object.freeze(skills),variants:Object.freeze(variants),modelCount:new Set(variants.map(v=>v.modelId)).size,counts:Object.freeze(counts),filters,coverage:Object.freeze(coverage),unmatched:Object.freeze(unmatched)});
    }
    return Object.freeze({search,toggle,clear,snapshot,setFilters});
  }
  function mount(doc){
    const get=id=>doc.querySelector('#'+id);
    const query=get('skillQuery'),grade=get('skillGrade'),list=get('skillList'),summary=get('skillSummary'),results=get('skillResults'),chosen=get('skillChosen'),clear=get('skillClear'),status=get('skillStatus');
    const alignment=get('skillAlignment'),role=get('skillRole'),coverage=get('skillCoverage'),counts=get('skillCounts');
    if(![query,grade,list,summary,results,chosen,clear,status,alignment,role,coverage,counts].every(Boolean))return false;
    try{
      const data=root.GeradorCurriculumBundle;
      const selection=createSelection(root.GeradorCurriculum.createCurriculum(data.catalog,data.matrix));
      const labels={direct:'direta',partial:'parcial',prerequisite:'pré-requisito'};
      function render(){
        const snapshot=selection.snapshot(),ids=new Set(snapshot.skills.map(s=>s.code));
        const g=['4','5','6','7','8','9'].includes(grade.value)?Number(grade.value):'all';
        const found=selection.search(query.value,g);
        status.textContent=found.length+' de 23 habilidades no catálogo inicial.';
        list.innerHTML=found.length?found.map(s=>'<label class="skill-option"><input type="checkbox" value="'+escape(s.code)+'"'+(ids.has(s.code)?' checked':'')+'><span><strong>'+escape(s.code)+'</strong> · '+s.grade+'º ano<small>'+escape(s.summary)+'</small><small>'+escape(s.thematicUnit)+' · BNCC, p. '+s.printedPage+'</small></span></label>').join(''):'<p class="pequeno">Nenhuma habilidade encontrada.</p>';
        chosen.innerHTML=snapshot.skills.map(s=>'<button type="button" class="btn skill-remove" data-skill="'+escape(s.code)+'" aria-label="Remover '+escape(s.code)+'">'+escape(s.code)+' ×</button>').join('');
        clear.disabled=!snapshot.skills.length;
        summary.textContent=snapshot.skills.length+' habilidades selecionadas · '+snapshot.modelCount+' modelos · '+snapshot.variants.length+' variantes.';
        counts.textContent=snapshot.counts.direct+' diretas · '+snapshot.counts.partial+' parciais · '+snapshot.counts.prerequisite+' de pré-requisito · '+snapshot.counts.complementary+' complementares (incluídas nos graus anteriores).';
        coverage.textContent=snapshot.unmatched.length?'Sem variantes neste critério: '+snapshot.unmatched.join(', ')+'. As habilidades continuam selecionadas.':'';
        results.innerHTML=snapshot.variants.length?snapshot.variants.map(v=>'<li data-variant="'+escape(v.variantId)+'"><strong>'+escape(v.label)+'</strong><small>Nível '+v.difficulty+' · '+v.associations.map(a=>escape(a.skillId)+' ('+labels[a.alignment]+(a.role==='complementary'?', complementar':'')+')').join(' · ')+'</small></li>').join(''):(snapshot.skills.length?'<li>Nenhuma variante corresponde aos critérios selecionados.</li>':'<li>Selecione uma ou mais habilidades para consultar as variantes relacionadas.</li>');
      }
      query.value='';grade.value='all';alignment.value='all';role.value='all';
      function changeFilters(){
        selection.setFilters({alignment:alignment.value,role:role.value});render();
      }
      alignment.addEventListener('change',changeFilters);role.addEventListener('change',changeFilters);
      query.addEventListener('input',render);grade.addEventListener('change',render);
      list.addEventListener('change',e=>{const t=e.target;if(t&&t.type==='checkbox'){selection.toggle(t.value,t.checked);render();const next=list.querySelector('input[value="'+t.value+'"]');if(next)next.focus();}});
      chosen.addEventListener('click',e=>{const b=e.target.closest('button[data-skill]');if(b){selection.toggle(b.dataset.skill,false);render();query.focus();}});
      clear.addEventListener('click',()=>{selection.clear();render();query.focus();});
      render();query.disabled=false;grade.disabled=false;alignment.disabled=false;role.disabled=false;return true;
    }catch(e){query.disabled=true;grade.disabled=true;clear.disabled=true;alignment.disabled=true;role.disabled=true;coverage.textContent='';counts.textContent='';list.innerHTML='';results.innerHTML='';chosen.innerHTML='';status.textContent='Consulta de habilidades indisponível. A geração de provas permanece disponível.';return false;}
  }
  const exported=Object.freeze({createSelection,mount});
  if(typeof module!=='undefined'&&module.exports)module.exports=exported;
  else root.GeradorSkillExplorer=exported;
  if(typeof document!=='undefined')mount(document);
})(typeof window!=='undefined'?window:globalThis);
